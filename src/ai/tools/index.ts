import type { Embed } from 'yuzuha';

import { formatExternalToolData } from '../prompt.js';
import type {
  AiToolName,
  ChatMessage,
  SourceLink,
  ToolCall,
  ToolDefinition,
  ToolExecutionContext,
  ToolResult,
  ToolSchema,
} from '../types.js';
import { calcTool } from './calc.js';
import { embedTool } from './embed.js';
import { marketTool } from './market.js';
import { sportsTool } from './sports.js';
import { weatherTool } from './weather.js';
import { fetchPageTool, webSearchTool } from './web.js';

const MAX_EMBEDS_PER_RESPONSE = 4;
const DISALLOWED_TOOL_ERROR = 'ferramenta não permitida neste turno';

export const ALL_TOOLS: Readonly<Record<AiToolName, ToolDefinition>> = Object.freeze({
  calculate: calcTool,
  weather: weatherTool,
  market_quote: marketTool,
  sports: sportsTool,
  web_search: webSearchTool,
  fetch_page: fetchPageTool,
  create_embed: embedTool,
});

function isKnownToolName(name: string): name is AiToolName {
  return Object.prototype.hasOwnProperty.call(ALL_TOOLS, name);
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ ok: false, error: 'falha ao serializar retorno da ferramenta' });
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, toolName: string): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`tempo limite excedido ao executar ${toolName} (${timeoutMs}ms)`));
    }, timeoutMs);
    timer.unref?.();
  });

  // Absorve eventual rejeição tardia caso o timeout vença a corrida.
  promise.catch(() => undefined);

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function getToolSchemas(names: readonly AiToolName[]): ToolSchema[] {
  const seen = new Set<AiToolName>();
  const schemas: ToolSchema[] = [];

  for (const name of names) {
    if (seen.has(name) || !isKnownToolName(name)) {
      continue;
    }
    seen.add(name);
    schemas.push(ALL_TOOLS[name].schema);
  }

  return schemas;
}

export function parseToolArguments(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Argumentos JSON inválidos: ${detail}`);
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {};
  }

  return parsed as Record<string, unknown>;
}

async function executeSingleToolCall(
  call: ToolCall,
  allowedSet: ReadonlySet<string>,
  ctx: ToolExecutionContext,
): Promise<{ message: ChatMessage; result: ToolResult }> {
  const toolName = call.function.name;

  if (!allowedSet.has(toolName) || !isKnownToolName(toolName)) {
    const result: ToolResult = {
      ok: false,
      error: DISALLOWED_TOOL_ERROR,
    };
    return {
      result,
      message: {
        role: 'tool',
        tool_call_id: call.id,
        name: toolName,
        content: safeJsonStringify(result),
      },
    };
  }

  let result: ToolResult;
  try {
    const args = parseToolArguments(call.function.arguments);
    const tool = ALL_TOOLS[toolName];
    result = await withTimeout(tool.execute(args, ctx), ctx.config.toolTimeoutMs, toolName);
  } catch (err) {
    const errorMessage =
      err instanceof Error && err.message.trim().length > 0
        ? err.message
        : 'erro inesperado ao executar ferramenta';
    result = {
      ok: false,
      error: errorMessage,
    };
  }

  const content = result.externalData
    ? formatExternalToolData(toolName, result)
    : safeJsonStringify(result);

  return {
    result,
    message: {
      role: 'tool',
      tool_call_id: call.id,
      name: toolName,
      content,
    },
  };
}

export async function executeToolCalls(
  calls: readonly ToolCall[],
  allowedNames: readonly AiToolName[],
  ctx: ToolExecutionContext,
): Promise<{ messages: ChatMessage[]; embeds: Embed[]; sources: SourceLink[] }> {
  const allowedSet = new Set<string>(allowedNames);

  const executions = await Promise.all(
    calls.map((call) => executeSingleToolCall(call, allowedSet, ctx)),
  );

  const messages: ChatMessage[] = [];
  const embeds: Embed[] = [];
  const sources: SourceLink[] = [];
  const seenSourceUrls = new Set<string>();

  for (const { message, result } of executions) {
    messages.push(message);

    if (result.embeds) {
      for (const item of result.embeds) {
        if (embeds.length >= MAX_EMBEDS_PER_RESPONSE) {
          break;
        }
        embeds.push(item);
      }
    }

    if (result.sources) {
      for (const source of result.sources) {
        const url = source.url.trim();
        if (url.length === 0 || seenSourceUrls.has(url)) {
          continue;
        }
        seenSourceUrls.add(url);
        sources.push(source);
      }
    }
  }

  return { messages, embeds, sources };
}
