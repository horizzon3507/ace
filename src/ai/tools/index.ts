import type { Embed } from 'yuzuha';

import { logAiTool } from '../../metrics.js';
import { formatExternalToolData } from '../prompt.js';
import type {
  AiAttachment,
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
import { canvasTool } from './canvas.js';
import { embedTool } from './embed.js';
import { marketTool } from './market.js';
import { sportsTool } from './sports.js';
import { weatherTool } from './weather.js';
import { fetchPageTool, webSearchTool } from './web.js';

const MAX_EMBEDS_PER_RESPONSE = 4;
const MAX_FILES_PER_RESPONSE = 4;
const DISALLOWED_TOOL_ERROR = 'ferramenta não permitida neste turno';

export const ALL_TOOLS: Readonly<Record<AiToolName, ToolDefinition>> = Object.freeze({
  calculate: calcTool,
  weather: weatherTool,
  market_quote: marketTool,
  sports: sportsTool,
  web_search: webSearchTool,
  fetch_page: fetchPageTool,
  create_embed: embedTool,
  render_canvas: canvasTool,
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
  let trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {};
  }

  if (trimmed.startsWith('```')) {
    trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const cleaned = trimmed.replace(/,\s*([}\]])/g, '$1');
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`Argumentos JSON inválidos: ${detail}`);
    }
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
): Promise<{
  message: ChatMessage;
  result: ToolResult;
  timing: { readonly name: string; readonly ms: number; readonly ok: boolean };
}> {
  const toolName = call.function.name;
  const startedAt = performance.now();
  const inputBytes = Buffer.byteLength(call.function.arguments ?? '', 'utf8');

  if (!allowedSet.has(toolName) || !isKnownToolName(toolName)) {
    const result: ToolResult = {
      ok: false,
      error: DISALLOWED_TOOL_ERROR,
    };
    const content = safeJsonStringify(result);
    const ms = Math.max(0.1, performance.now() - startedAt);
    logAiTool({
      name: toolName,
      ok: false,
      ms,
      inputBytes,
      outputBytes: Buffer.byteLength(content, 'utf8'),
    });
    return {
      result,
      timing: { name: toolName, ms, ok: false },
      message: {
        role: 'tool',
        tool_call_id: call.id,
        name: toolName,
        content,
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

  // Nunca serializa bytes crus de anexos (`files`) no histórico JSON enviado ao LLM.
  const llmPayload: ToolResult =
    result.files !== undefined
      ? {
          ok: result.ok,
          ...(result.data !== undefined ? { data: result.data } : {}),
          ...(result.error !== undefined ? { error: result.error } : {}),
          ...(result.sources !== undefined ? { sources: result.sources } : {}),
          ...(result.externalData !== undefined ? { externalData: result.externalData } : {}),
        }
      : result;

  const content = result.externalData
    ? formatExternalToolData(toolName, llmPayload)
    : safeJsonStringify(llmPayload);
  const ms = Math.max(0.1, performance.now() - startedAt);
  logAiTool({
    name: toolName,
    ok: result.ok,
    ms,
    inputBytes,
    outputBytes: Buffer.byteLength(content, 'utf8'),
  });

  return {
    result,
    timing: { name: toolName, ms, ok: result.ok },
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
): Promise<{
  messages: ChatMessage[];
  embeds: Embed[];
  files: AiAttachment[];
  sources: SourceLink[];
  timings: { readonly name: string; readonly ms: number; readonly ok: boolean }[];
}> {
  const allowedSet = new Set<string>(allowedNames);

  const executions = await Promise.all(
    calls.map((call) => executeSingleToolCall(call, allowedSet, ctx)),
  );

  const messages: ChatMessage[] = [];
  const embeds: Embed[] = [];
  const files: AiAttachment[] = [];
  const sources: SourceLink[] = [];
  const timings: { readonly name: string; readonly ms: number; readonly ok: boolean }[] = [];
  const seenSourceUrls = new Set<string>();

  for (const { message, result, timing } of executions) {
    messages.push(message);
    timings.push(timing);

    if (result.embeds) {
      for (const item of result.embeds) {
        if (embeds.length >= MAX_EMBEDS_PER_RESPONSE) {
          break;
        }
        embeds.push(item);
      }
    }

    if (result.files) {
      for (const file of result.files) {
        if (files.length >= MAX_FILES_PER_RESPONSE) {
          break;
        }
        files.push(file);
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

  return { messages, embeds, files, sources, timings };
}
