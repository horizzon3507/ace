import { logAiWarn, shortModelName } from '../metrics.js';
import type { AiPool } from './pool.js';
import type {
  AiConfig,
  AiProfile,
  ChatCompletionPayload,
  ChatCompletionResult,
  ChatMessage,
  ToolCall,
  ToolChoice,
  ToolSchema,
} from './types.js';

export type BuildChatPayloadOptions = {
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly tools?: readonly ToolSchema[];
  readonly toolChoice?: ToolChoice;
  readonly disableThinking?: boolean;
  readonly reasoningEffort?: 'low' | 'medium' | 'high';
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly stream?: boolean;
};

export type CompleteChatOptions = {
  readonly profile: AiProfile;
  readonly messages: readonly ChatMessage[];
  readonly tools?: readonly ToolSchema[];
  readonly toolChoice?: ToolChoice;
  readonly disableThinking?: boolean;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly timeoutMs?: number;
  readonly firstByteTimeoutMs?: number;
  readonly stream?: boolean;
};

const MAX_ERROR_REASON_LEN = 240;
const VALID_TOOL_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const INLINE_TOOL_CALL_TAG_RE = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
const STANDALONE_FENCE_RE = /^```(?:json|tool_call)?\s*([\s\S]*?)\s*```$/i;
const ALLOWED_TOOL_WRAPPER_KEYS = new Set([
  'name',
  'arguments',
  'parameters',
  'id',
  'type',
  'function',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function stripThinkingTags(text: string): string | null {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  if (/<\/think>/i.test(cleaned)) {
    cleaned = cleaned.replace(/^[\s\S]*?<\/think>/i, '');
  }
  if (/^\s*<think>/i.test(cleaned)) {
    cleaned = '';
  }
  const trimmed = cleaned.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractContent(rawContent: unknown): string | null {
  if (typeof rawContent === 'string') {
    return stripThinkingTags(rawContent);
  }
  if (Array.isArray(rawContent)) {
    const parts: string[] = [];
    for (const part of rawContent) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (isRecord(part) && typeof part.text === 'string') {
        parts.push(part.text);
      }
    }
    if (parts.length > 0) {
      return stripThinkingTags(parts.join(''));
    }
  }
  return null;
}

function normalizeToolCalls(rawToolCalls: unknown): readonly ToolCall[] {
  if (!Array.isArray(rawToolCalls)) {
    return [];
  }

  const normalized: ToolCall[] = [];
  for (let i = 0; i < rawToolCalls.length; i += 1) {
    const item = rawToolCalls[i];
    if (!isRecord(item)) {
      continue;
    }

    const fnRecord = isRecord(item.function) ? item.function : item;
    const rawName = fnRecord.name;
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
      continue;
    }

    const rawId = item.id;
    const id = typeof rawId === 'string' && rawId.trim().length > 0 ? rawId.trim() : `call_${i}`;

    const rawArgs = fnRecord.arguments;
    let argsString: string;
    if (typeof rawArgs === 'string') {
      argsString = rawArgs.length > 0 ? rawArgs : '{}';
    } else if (rawArgs === undefined || rawArgs === null) {
      argsString = '{}';
    } else {
      try {
        argsString = JSON.stringify(rawArgs);
      } catch {
        argsString = '{}';
      }
    }

    normalized.push({
      id,
      type: 'function',
      function: {
        name: rawName.trim(),
        arguments: argsString,
      },
    });
  }

  return normalized;
}

function tryParseInlineJson(raw: string): unknown {
  let trimmed = raw.trim();
  if (!trimmed) return undefined;
  const fenced = STANDALONE_FENCE_RE.exec(trimmed);
  if (fenced?.[1]) {
    trimmed = fenced[1].trim();
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    try {
      return JSON.parse(trimmed.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return undefined;
    }
  }
}

function hasOnlyWrapperKeys(record: Record<string, unknown>): boolean {
  for (const key of Object.keys(record)) {
    if (!ALLOWED_TOOL_WRAPPER_KEYS.has(key)) {
      return false;
    }
  }
  return true;
}

function parseInlineToolCallObject(value: unknown, index: number): ToolCall | null {
  if (!isRecord(value) || !hasOnlyWrapperKeys(value)) {
    return null;
  }

  const fnRecord = isRecord(value.function) ? value.function : value;
  if (fnRecord !== value && !hasOnlyWrapperKeys(fnRecord)) {
    return null;
  }

  const rawName = fnRecord.name;
  if (typeof rawName !== 'string') {
    return null;
  }
  const name = rawName.trim();
  if (!VALID_TOOL_NAME_RE.test(name)) {
    return null;
  }

  const hasArguments = 'arguments' in fnRecord;
  const hasParameters = 'parameters' in fnRecord;
  if (!hasArguments && !hasParameters) {
    return null;
  }

  const rawArgs = hasArguments ? fnRecord.arguments : fnRecord.parameters;
  let argsString: string;
  if (isRecord(rawArgs)) {
    try {
      argsString = JSON.stringify(rawArgs);
    } catch {
      return null;
    }
  } else if (typeof rawArgs === 'string') {
    const trimmedArgs = rawArgs.trim();
    if (trimmedArgs.length > 0 && !trimmedArgs.startsWith('{')) {
      return null;
    }
    argsString = trimmedArgs.length > 0 ? trimmedArgs : '{}';
  } else {
    return null;
  }

  const rawId = value.id;
  const id =
    typeof rawId === 'string' && rawId.trim().length > 0 ? rawId.trim() : `call_inline_${index}`;

  return {
    id,
    type: 'function',
    function: {
      name,
      arguments: argsString,
    },
  };
}

function parseInlineToolCallPayload(raw: string, startIndex: number): ToolCall[] {
  const parsed = tryParseInlineJson(raw);
  if (parsed === undefined) {
    return [];
  }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return [];
    const calls: ToolCall[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const tc = parseInlineToolCallObject(parsed[i], startIndex + i);
      if (!tc) return [];
      calls.push(tc);
    }
    return calls;
  }
  const single = parseInlineToolCallObject(parsed, startIndex);
  return single ? [single] : [];
}

function extractInlineToolCalls(content: string): {
  readonly content: string | null;
  readonly toolCalls: readonly ToolCall[];
} {
  const trimmed = content.trim();
  if (
    !trimmed.includes('<tool_call') &&
    !trimmed.startsWith('{') &&
    !trimmed.startsWith('[') &&
    !trimmed.startsWith('```')
  ) {
    return { content, toolCalls: [] };
  }

  // 1) Blocos explícitos <tool_call>{...}</tool_call>
  if (trimmed.includes('<tool_call')) {
    const recovered: ToolCall[] = [];
    const strippedRanges: Array<{ readonly start: number; readonly end: number }> = [];
    INLINE_TOOL_CALL_TAG_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = INLINE_TOOL_CALL_TAG_RE.exec(content)) !== null) {
      const inner = match[1] ?? '';
      const calls = parseInlineToolCallPayload(inner, recovered.length);
      if (calls.length > 0) {
        recovered.push(...calls);
        strippedRanges.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    if (recovered.length > 0) {
      let remaining = '';
      let cursor = 0;
      for (const range of strippedRanges) {
        remaining += content.slice(cursor, range.start);
        cursor = range.end;
      }
      remaining += content.slice(cursor);
      const cleaned = remaining.trim();
      return {
        content: cleaned.length > 0 ? cleaned : null,
        toolCalls: recovered,
      };
    }
  }

  // 2) JSON puro ou único bloco fenced JSON sem prosa ao redor
  const fenced = STANDALONE_FENCE_RE.exec(trimmed);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  if (candidate.startsWith('{') || candidate.startsWith('[')) {
    const recovered = parseInlineToolCallPayload(candidate, 0);
    if (recovered.length > 0) {
      return { content: null, toolCalls: recovered };
    }
  }

  return { content, toolCalls: [] };
}

function parseUsage(rawUsage: unknown): ChatCompletionResult['usage'] {
  if (!isRecord(rawUsage)) {
    return undefined;
  }

  const promptTokens = toFiniteNumber(rawUsage.prompt_tokens);
  const completionTokens = toFiniteNumber(rawUsage.completion_tokens);
  const totalTokens = toFiniteNumber(rawUsage.total_tokens);
  const neurons = toFiniteNumber(rawUsage.neurons);

  if (
    promptTokens === undefined &&
    completionTokens === undefined &&
    totalTokens === undefined &&
    neurons === undefined
  ) {
    return undefined;
  }

  return {
    ...(promptTokens !== undefined ? { promptTokens } : {}),
    ...(completionTokens !== undefined ? { completionTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
    ...(neurons !== undefined ? { neurons } : {}),
  };
}

function isReflectionBeamModel(model: string): boolean {
  return model.startsWith('reflection-ai/beam-');
}

function isOpenAiReasoningModel(model: string): boolean {
  return model.startsWith('@cf/openai/gpt-oss-');
}

function isQwenEffortModel(model: string): boolean {
  const match = /^@cf\/qwen\/qwen(\d+)(?:\.(\d+))?/.exec(model);
  if (!match) {
    return false;
  }
  const major = Number(match[1]);
  const minor = Number(match[2] ?? '0');
  return major > 3 || (major === 3 && minor >= 8);
}

function mapQwenReasoningEffort(effort: 'low' | 'medium' | 'high'): 'low' | 'medium' | 'xhigh' {
  return effort === 'high' ? 'xhigh' : effort;
}

function isWorkersAiModel(model: string): boolean {
  return model.startsWith('@cf/');
}

function resolveModelCandidates(config: AiConfig, profile: AiProfile): readonly string[] {
  const primaryModel = config.models[profile];
  const models: string[] = [];

  const pushUnique = (candidate: string): void => {
    const trimmed = candidate.trim();
    if (trimmed.length > 0 && !models.includes(trimmed)) {
      models.push(trimmed);
    }
  };

  pushUnique(primaryModel);
  pushUnique(config.models.fallback);

  if (profile === 'agent') {
    pushUnique(config.models.deep);
    pushUnique(config.models.fast);
  } else if (profile === 'ultra_fast') {
    pushUnique(config.models.fast);
  }

  return models;
}

function sanitizeErrorCause(err: unknown, config: AiConfig): string {
  const rawMessage = err instanceof Error ? err.message : String(err);
  let sanitized = rawMessage;

  const secrets: string[] = [];
  for (const cred of config.credentials) {
    if (cred.apiToken) secrets.push(cred.apiToken);
  }
  for (const key of config.tavilyApiKeys) {
    if (key) secrets.push(key);
  }
  if (config.brapiToken) {
    secrets.push(config.brapiToken);
  }

  for (const secret of secrets) {
    if (secret.length > 0 && sanitized.includes(secret)) {
      sanitized = sanitized.split(secret).join('[redacted]');
    }
  }

  sanitized = sanitized
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/(api[_-]?key|token|authorization)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .replace(/\s+/g, ' ')
    .trim();

  if (sanitized.length === 0) {
    return 'erro desconhecido';
  }
  if (sanitized.length > MAX_ERROR_REASON_LEN) {
    return `${sanitized.slice(0, MAX_ERROR_REASON_LEN - 3)}...`;
  }
  return sanitized;
}

export function parseCompletionEnvelope(
  raw: unknown,
  model: string,
  accountIndex: number,
  latencyMs: number,
  timing?: { readonly ttftMs?: number; readonly streamed?: boolean },
): ChatCompletionResult {
  if (!isRecord(raw)) {
    throw new Error('Envelope de completion inválido: esperado objeto.');
  }

  const container =
    isRecord(raw.result) && Array.isArray(raw.result.choices) ? raw.result : raw;

  if (!Array.isArray(container.choices) || container.choices.length === 0) {
    throw new Error('Envelope de completion inválido: choices ausente ou vazio.');
  }

  const firstChoice = container.choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    throw new Error('Envelope de completion inválido: message ausente em choices[0].');
  }

  let content = extractContent(firstChoice.message.content);
  let toolCalls = normalizeToolCalls(firstChoice.message.tool_calls);
  if (toolCalls.length === 0 && content !== null) {
    const recovered = extractInlineToolCalls(content);
    if (recovered.toolCalls.length > 0) {
      content = recovered.content;
      toolCalls = recovered.toolCalls;
    }
  }
  const usage = parseUsage(container.usage ?? raw.usage);

  const ttftMs = timing?.ttftMs;
  const genMs = ttftMs !== undefined ? Math.max(1, latencyMs - ttftMs) : undefined;
  const inputTokPerSec =
    usage?.promptTokens && (ttftMs ?? latencyMs) > 0
      ? usage.promptTokens / ((ttftMs ?? latencyMs) / 1_000)
      : undefined;
  const outputTokPerSec =
    usage?.completionTokens && (genMs ?? latencyMs) > 0
      ? usage.completionTokens / ((genMs ?? latencyMs) / 1_000)
      : undefined;

  return {
    content,
    toolCalls,
    model,
    accountIndex,
    latencyMs,
    ...(ttftMs !== undefined ? { ttftMs } : {}),
    ...(genMs !== undefined ? { genMs } : {}),
    ...(inputTokPerSec !== undefined ? { inputTokPerSec } : {}),
    ...(outputTokPerSec !== undefined ? { outputTokPerSec } : {}),
    ...(timing?.streamed !== undefined ? { streamed: timing.streamed } : {}),
    ...(usage !== undefined ? { usage } : {}),
  };
}

export function buildChatPayload(options: BuildChatPayloadOptions): ChatCompletionPayload {
  const isBeam = isReflectionBeamModel(options.model);
  const isOpenAiReasoning = isOpenAiReasoningModel(options.model);
  const isWorkersAi = isWorkersAiModel(options.model);
  const hasTools = Boolean(options.tools && options.tools.length > 0);
  const useStream = options.stream !== false;
  const normalizedMessages = isWorkersAi
    ? options.messages.map((msg) => (msg.content === null ? { ...msg, content: '' } : msg))
    : options.messages;

  return {
    model: options.model,
    messages: normalizedMessages,
    ...(useStream
      ? {
          stream: true,
          stream_options: { include_usage: true },
        }
      : {}),
    ...(hasTools
      ? {
          tools: options.tools,
          tool_choice: options.toolChoice ?? ('auto' as const),
          parallel_tool_calls: true,
        }
      : {}),
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(isBeam
      ? {
          ...(options.maxTokens !== undefined ? { max_completion_tokens: options.maxTokens } : {}),
          ...(options.reasoningEffort !== undefined
            ? { reasoning_effort: options.reasoningEffort }
            : {}),
        }
      : isOpenAiReasoning
        ? {
            ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
            reasoning_effort: options.reasoningEffort ?? 'low',
          }
        : isQwenEffortModel(options.model)
          ? {
              ...(options.maxTokens !== undefined ? { max_completion_tokens: options.maxTokens } : {}),
              reasoning_effort: mapQwenReasoningEffort(options.reasoningEffort ?? 'low'),
            }
          : {
              ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
              ...(isWorkersAi && options.disableThinking === true
                ? { chat_template_kwargs: { enable_thinking: false } }
                : {}),
            }),
  };
}

export async function completeChat(
  pool: AiPool,
  config: AiConfig,
  options: CompleteChatOptions,
): Promise<ChatCompletionResult> {
  const resolvedCandidates = resolveModelCandidates(config, options.profile);
  const hasOpenAiCredentials = config.credentials.some(
    (credential) => credential.provider !== undefined && credential.provider !== 'cloudflare',
  );
  const candidates = hasOpenAiCredentials ? resolvedCandidates.slice(0, 1) : resolvedCandidates;
  if (candidates.length === 0) {
    throw new Error(`Nenhum modelo configurado para o perfil "${options.profile}".`);
  }

  const timeoutMs = options.timeoutMs ?? config.requestTimeoutMs;
  const firstByteTimeoutMs = options.firstByteTimeoutMs ?? config.firstByteTimeoutMs;
  const maxTokens = options.maxTokens ?? config.maxCompletionTokens;
  const failures: string[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i]!;
    const payload = buildChatPayload({
      model,
      messages: options.messages,
      ...(options.tools !== undefined ? { tools: options.tools } : {}),
      ...(options.toolChoice !== undefined ? { toolChoice: options.toolChoice } : {}),
      ...(options.disableThinking !== undefined
        ? { disableThinking: options.disableThinking }
        : {}),
      reasoningEffort: config.reasoningEffort,
      maxTokens,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
      ...(options.stream !== undefined ? { stream: options.stream } : {}),
    });

    try {
      const response = await pool.request(payload, { timeoutMs, firstByteTimeoutMs });
      return parseCompletionEnvelope(
        response.raw,
        response.model ?? model,
        response.accountIndex,
        response.latencyMs,
        {
          ...(response.ttftMs !== undefined ? { ttftMs: response.ttftMs } : {}),
          ...(response.streamed !== undefined ? { streamed: response.streamed } : {}),
        },
      );
    } catch (err) {
      const reason = sanitizeErrorCause(err, config);
      failures.push(`${model}: ${reason}`);
      if (i + 1 < candidates.length) {
        logAiWarn(`${shortModelName(model)} falhou -> tentando ${shortModelName(candidates[i + 1]!)} (${reason})`);
      }
    }
  }

  throw new Error(
    `Falha ao completar chat após tentar ${candidates.length} modelo(s): ${failures.join(' | ')}`,
  );
}
