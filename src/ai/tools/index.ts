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
const MAX_JSON_REPAIR_CLOSERS = 3;
const DISALLOWED_TOOL_ERROR = 'ferramenta não permitida neste turno';

const TOOL_NAME_ALIASES: Readonly<Record<string, AiToolName>> = Object.freeze({
  canvas: 'render_canvas',
  draw: 'render_canvas',
  generate_image: 'render_canvas',
  create_image: 'render_canvas',
  embed: 'create_embed',
  search: 'web_search',
  google: 'web_search',
  internet_search: 'web_search',
  fetch: 'fetch_page',
  open_url: 'fetch_page',
  read_page: 'fetch_page',
  calc: 'calculate',
  math: 'calculate',
  clima: 'weather',
  forecast: 'weather',
  quote: 'market_quote',
  stock: 'market_quote',
  crypto: 'market_quote',
  price: 'market_quote',
  placar: 'sports',
  football: 'sports',
});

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

function resolveAllowedToolName(
  rawName: string,
  allowedSet: ReadonlySet<string>,
): AiToolName | null {
  const trimmed = rawName.trim();
  if (allowedSet.has(trimmed) && isKnownToolName(trimmed)) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (allowedSet.has(lower) && isKnownToolName(lower)) {
    return lower;
  }
  const aliased = TOOL_NAME_ALIASES[lower];
  if (aliased && allowedSet.has(aliased) && isKnownToolName(aliased)) {
    return aliased;
  }
  return null;
}

function buildToolErrorHint(
  toolName: string,
  error: string,
  allowedSet: ReadonlySet<string>,
): string {
  if (error === DISALLOWED_TOOL_ERROR) {
    const allowed = Array.from(allowedSet);
    return allowed.length > 0
      ? `use apenas uma ferramenta disponível neste turno: ${allowed.join(', ')}`
      : 'nenhuma ferramenta disponível neste turno; responda diretamente';
  }
  if (error.startsWith('Argumentos JSON inválidos')) {
    return 'envie um objeto JSON válido com todos os campos obrigatórios e chaves fechadas';
  }
  if (error.includes('tempo limite excedido')) {
    return 'a ferramenta demorou demais; tente uma consulta mais simples ou responda com o que já tem';
  }
  if (toolName === 'render_canvas') {
    return 'corrija os parâmetros de render_canvas (verifique mode e data/nodes/ops/expr) e tente novamente';
  }
  if (toolName === 'create_embed') {
    return 'corrija os parâmetros de create_embed (title/description/fields/color) e tente novamente';
  }
  return 'corrija os parâmetros informados e tente novamente, ou responda sem a ferramenta se o dado não existir';
}

function stripTrailingCommas(text: string): string {
  return text.replace(/,\s*([}\]])/g, '$1');
}

function extractOutermostJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return text.slice(start);
}

function repairTruncatedJson(text: string): string | null {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return null;
      }
      stack.pop();
    }
  }

  if (inString || stack.length === 0 || stack.length > MAX_JSON_REPAIR_CLOSERS) {
    return null;
  }

  const base = stripTrailingCommas(text).replace(/,\s*$/, '');
  return `${base}${stack.reverse().join('')}`;
}

function tryParseJsonWithRecovery(input: string): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly err: unknown } {
  const candidates: string[] = [input];
  const noTrailing = stripTrailingCommas(input);
  if (noTrailing !== input) {
    candidates.push(noTrailing);
  }

  const extracted = extractOutermostJsonObject(input);
  if (extracted && extracted !== input) {
    candidates.push(extracted);
    const extractedNoTrailing = stripTrailingCommas(extracted);
    if (extractedNoTrailing !== extracted) {
      candidates.push(extractedNoTrailing);
    }
  }

  let firstErr: unknown;
  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(candidate) };
    } catch (err) {
      if (firstErr === undefined) {
        firstErr = err;
      }
    }
  }

  const repairTarget = extracted ?? input;
  const repaired = repairTruncatedJson(repairTarget);
  if (repaired) {
    try {
      return { ok: true, value: JSON.parse(repaired) };
    } catch {
      // Mantém erro original para diagnóstico
    }
  }

  return { ok: false, err: firstErr };
}

export function parseToolArguments(raw: string): Record<string, unknown> {
  let current = raw.trim();
  if (current.length === 0) {
    return {};
  }

  for (let depth = 0; depth < 3; depth += 1) {
    if (current.startsWith('```')) {
      current = current.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }

    const attempt = tryParseJsonWithRecovery(current);
    if (!attempt.ok) {
      const detail = attempt.err instanceof Error ? attempt.err.message : String(attempt.err);
      throw new Error(`Argumentos JSON inválidos: ${detail}`);
    }

    const parsed = attempt.value;
    if (typeof parsed === 'string') {
      const unwrapped = parsed.trim();
      if (unwrapped.length === 0) {
        return {};
      }
      if (unwrapped.includes('{') && depth < 2) {
        current = unwrapped;
        continue;
      }
      return {};
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }

    return parsed as Record<string, unknown>;
  }

  return {};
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
  const rawToolName = call.function.name;
  const resolvedToolName = resolveAllowedToolName(rawToolName, allowedSet);
  const startedAt = performance.now();
  const inputBytes = Buffer.byteLength(call.function.arguments ?? '', 'utf8');

  if (!resolvedToolName) {
    const result: ToolResult = {
      ok: false,
      error: DISALLOWED_TOOL_ERROR,
    };
    const content = safeJsonStringify({
      ...result,
      hint: buildToolErrorHint(rawToolName, DISALLOWED_TOOL_ERROR, allowedSet),
    });
    const ms = Math.max(0.1, performance.now() - startedAt);
    logAiTool({
      name: rawToolName,
      ok: false,
      ms,
      inputBytes,
      outputBytes: Buffer.byteLength(content, 'utf8'),
    });
    return {
      result,
      timing: { name: rawToolName, ms, ok: false },
      message: {
        role: 'tool',
        tool_call_id: call.id,
        name: rawToolName,
        content,
      },
    };
  }

  const toolName = resolvedToolName;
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
  const llmPayload: Record<string, unknown> = {
    ok: result.ok,
    ...(result.data !== undefined ? { data: result.data } : {}),
    ...(result.error !== undefined ? { error: result.error } : {}),
    ...(!result.ok
      ? { hint: buildToolErrorHint(toolName, result.error ?? '', allowedSet) }
      : {}),
    ...(result.sources !== undefined ? { sources: result.sources } : {}),
    ...(result.embeds !== undefined && result.files === undefined ? { embeds: result.embeds } : {}),
    ...(result.externalData !== undefined ? { externalData: result.externalData } : {}),
  };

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
