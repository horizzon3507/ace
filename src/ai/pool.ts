import {
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_NVIDIA_NIM_BASE_URL,
  credentialProvider,
} from './config.js';
import type {
  AiConfig,
  AiCredential,
  AiProvider,
  ChatCompletionPayload,
  PoolAttemptDiagnostic,
} from './types.js';

const DETAIL_MAX_CHARS = 512;
const MAX_RETRY_AFTER_SEC = 600;
const DEFAULT_ACCOUNT_COOLDOWN_MS = 60_000;
const TIMEOUT_COOLDOWN_CAP_MS = 15_000;
const MAX_TIMEOUT_RETRIES_PER_REQUEST = 2;

const REQUEST_ID_HEADERS = [
  'cf-ray',
  'x-request-id',
  'request-id',
  'x-cf-request-id',
  'cf-aig-request-id',
] as const;

type ErrorDetail = {
  readonly code?: string;
  readonly message?: string;
};

type PreparedAccount = {
  readonly accountId: string;
  readonly apiToken: string;
  readonly provider: AiProvider;
  readonly url: string;
  readonly model?: string;
};

type AttemptOutcome = {
  readonly diagnostic: PoolAttemptDiagnostic;
  readonly raw?: unknown;
  readonly ttftMs?: number;
  readonly streamed?: boolean;
  readonly shouldCooldown: boolean;
  readonly cooldownMsOverride?: number;
  readonly shouldRotateAccount: boolean;
  readonly isTimeout?: boolean;
};

export type AiPoolOptions = {
  readonly gateway?: string;
  readonly accountCooldownMs?: number;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
  readonly onWarn?: (msg: string) => void;
};

export type AiPoolRequestResult = {
  readonly raw: unknown;
  readonly accountIndex: number;
  readonly latencyMs: number;
  readonly ttftMs?: number;
  readonly streamed?: boolean;
  readonly model?: string;
};

export function buildWorkersAiUrl(accountId: string, gateway?: string): string {
  const encodedAccount = encodeURIComponent(accountId);
  const trimmedGateway = gateway?.trim();
  if (trimmedGateway) {
    return `https://gateway.ai.cloudflare.com/v1/${encodedAccount}/${encodeURIComponent(trimmedGateway)}/workers-ai/v1/chat/completions`;
  }
  return `https://api.cloudflare.com/client/v4/accounts/${encodedAccount}/ai/v1/chat/completions`;
}

export function buildWorkersAiRunUrl(accountId: string, model: string, gateway?: string): string {
  const encodedAccount = encodeURIComponent(accountId);
  const cleanModel = model.trim().replace(/^\/+/, '');
  const trimmedGateway = gateway?.trim();
  if (trimmedGateway) {
    return `https://gateway.ai.cloudflare.com/v1/${encodedAccount}/${encodeURIComponent(trimmedGateway)}/workers-ai/${cleanModel}`;
  }
  return `https://api.cloudflare.com/client/v4/accounts/${encodedAccount}/ai/run/${cleanModel}`;
}

export function buildOpenAiChatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

export function buildChatCompletionsUrl(credential: AiCredential, gateway?: string): string {
  const provider = credentialProvider(credential);
  if (provider !== 'cloudflare' || credential.baseUrl) {
    const fallbackBaseUrl = provider === 'groq' ? DEFAULT_GROQ_BASE_URL : DEFAULT_NVIDIA_NIM_BASE_URL;
    return buildOpenAiChatCompletionsUrl(credential.baseUrl ?? fallbackBaseUrl);
  }
  return buildWorkersAiUrl(credential.accountId, gateway);
}

function payloadForAccount(payload: ChatCompletionPayload, account: PreparedAccount, effectiveModel: string): ChatCompletionPayload {
  if (account.provider !== 'nvidia') {
    return effectiveModel === payload.model ? payload : { ...payload, model: effectiveModel };
  }
  const adapted: {
    -readonly [K in keyof ChatCompletionPayload]: ChatCompletionPayload[K];
  } = { ...payload, model: effectiveModel };
  // O NIM do Kimi aceita auto/none/required, mas não tool_choice nomeado nem parallel_tool_calls.
  delete adapted.parallel_tool_calls;
  if (typeof adapted.tool_choice === 'object') {
    adapted.tool_choice = 'required';
  }
  return adapted;
}

export function parseRetryAfter(
  value: string | null | undefined,
  nowMs = Date.now(),
): number | undefined {
  if (value == null) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds) || seconds < 0) return undefined;
    return Math.min(MAX_RETRY_AFTER_SEC, seconds);
  }

  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) return undefined;
  const deltaSec = Math.ceil((parsedMs - nowMs) / 1000);
  return Math.min(MAX_RETRY_AFTER_SEC, Math.max(0, deltaSec));
}

function percentEncode(text: string, lowercase: boolean): string {
  const bytes = new TextEncoder().encode(text);
  let output = '';
  for (const byte of bytes) {
    const unreserved =
      (byte >= 0x41 && byte <= 0x5a) ||
      (byte >= 0x61 && byte <= 0x7a) ||
      (byte >= 0x30 && byte <= 0x39) ||
      byte === 0x2d ||
      byte === 0x5f ||
      byte === 0x2e ||
      byte === 0x7e;
    if (unreserved) {
      output += String.fromCharCode(byte);
    } else {
      const hex = byte.toString(16).padStart(2, '0');
      output += `%${lowercase ? hex : hex.toUpperCase()}`;
    }
  }
  return output;
}

function expandSecrets(secrets: readonly string[]): string[] {
  const variants = new Set<string>();
  for (const secret of secrets) {
    if (!secret) continue;
    variants.add(secret);
    const jsonEscaped = JSON.stringify(secret).slice(1, -1);
    if (jsonEscaped) variants.add(jsonEscaped);
    variants.add(percentEncode(secret, false));
    variants.add(percentEncode(secret, true));
  }
  return [...variants].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));
}

function isControlOrBidi(cp: number): boolean {
  return (
    cp <= 0x1f ||
    (cp >= 0x7f && cp <= 0x9f) ||
    cp === 0x2028 ||
    cp === 0x2029 ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

function escapeControlOrBidi(cp: number): string {
  if (cp === 0x0a) return '\\n';
  if (cp === 0x0d) return '\\r';
  if (cp === 0x09) return '\\t';
  return `\\u${cp.toString(16).padStart(4, '0')}`;
}

function isUrlTerminator(ch: string): boolean {
  return ch === '"' || ch === "'" || ch === '<' || ch === '>' || /\s/.test(ch);
}

function redactWithExpanded(text: string, expandedSecrets: readonly string[]): string {
  let redacted = '';
  for (let i = 0; i < text.length; ) {
    let matched: string | undefined;
    for (const secret of expandedSecrets) {
      if (text.startsWith(secret, i)) {
        matched = secret;
        break;
      }
    }
    if (matched !== undefined) {
      redacted += '[redigido]';
      i += matched.length;
    } else {
      const cp = text.codePointAt(i)!;
      const ch = String.fromCodePoint(cp);
      redacted += ch;
      i += ch.length;
    }
  }

  let safe = '';
  for (let i = 0; i < redacted.length; ) {
    if (redacted.startsWith('https://', i) || redacted.startsWith('http://', i)) {
      let end = i;
      while (end < redacted.length) {
        const cp = redacted.codePointAt(end)!;
        const ch = String.fromCodePoint(cp);
        if (isUrlTerminator(ch) || isControlOrBidi(cp)) break;
        end += ch.length;
      }
      safe += '[url redigida]';
      i = end;
      continue;
    }
    const cp = redacted.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    if (isControlOrBidi(cp)) {
      safe += escapeControlOrBidi(cp);
    } else {
      safe += ch;
    }
    i += ch.length;
  }

  const chars = Array.from(safe);
  if (chars.length > DETAIL_MAX_CHARS) {
    return `${chars.slice(0, DETAIL_MAX_CHARS).join('')}…`;
  }
  return safe;
}

export function safeRedact(text: string, secrets: readonly string[]): string {
  return redactWithExpanded(text, expandSecrets(secrets));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractErrorDetail(value: unknown): ErrorDetail {
  if (typeof value === 'string') {
    return { message: value };
  }
  if (!isRecord(value)) {
    return {};
  }
  const rawCode = value.code;
  const code =
    typeof rawCode === 'string' || typeof rawCode === 'number' ? String(rawCode) : undefined;
  const message = typeof value.message === 'string' ? value.message : undefined;
  return {
    ...(code !== undefined ? { code } : {}),
    ...(message !== undefined ? { message } : {}),
  };
}

function extractProviderError(data: unknown): ErrorDetail | undefined {
  if (!isRecord(data)) return undefined;
  const candidates: Record<string, unknown>[] = [data];
  if (isRecord(data.result)) {
    candidates.push(data.result);
  }

  for (const obj of candidates) {
    const errors = obj.errors;
    if (errors !== undefined && errors !== null) {
      if (Array.isArray(errors) && errors.length > 0) {
        return extractErrorDetail(errors[0]);
      }
      if (isRecord(errors) && Object.keys(errors).length > 0) {
        return extractErrorDetail(errors);
      }
      if (typeof errors === 'string' && errors.length > 0) {
        return extractErrorDetail(errors);
      }
    }

    if (obj.error) {
      return extractErrorDetail(obj.error);
    }

    if (obj.success === false) {
      return extractErrorDetail(obj);
    }
  }

  return undefined;
}

function hasValidCompletion(data: unknown): boolean {
  if (!isRecord(data)) return false;
  const choices =
    isRecord(data.result) && Array.isArray(data.result.choices)
      ? data.result.choices
      : data.choices;
  if (!Array.isArray(choices) || choices.length === 0) return false;
  const first = choices[0];
  if (!isRecord(first) || !isRecord(first.message)) return false;
  const message = first.message;
  const hasContent =
    typeof message.content === 'string' && message.content.trim().length > 0;
  const hasToolCalls =
    Array.isArray(message.tool_calls) && message.tool_calls.length > 0;
  return hasContent || hasToolCalls;
}

function isQuotaOrThrottle(status: number | undefined, evidence: string): boolean {
  if (status === 429) return true;
  const lower = evidence.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('neurons') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('ratelimit') ||
    lower.includes('too many requests') ||
    lower.includes('throttl') ||
    lower.includes('billing') ||
    lower.includes('payment')
  );
}

function extractRequestId(headers: Headers): string | undefined {
  for (const name of REQUEST_ID_HEADERS) {
    const value = headers.get(name)?.trim();
    if (value) return value;
  }
  return undefined;
}

type SseToolAccumulator = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

async function readSseCompletion(
  response: Response,
  startedAt: number,
  now: () => number,
  onFirstByte?: () => void,
): Promise<{ parsed: unknown; ttftMs?: number }> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('stream SSE sem body legível');
  }
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let ttftMs: number | undefined;
  let usage: unknown;
  let notifiedFirstByte = false;
  const toolCallsByIndex = new Map<number, SseToolAccumulator>();

  const markFirstByte = (): void => {
    if (!notifiedFirstByte) {
      notifiedFirstByte = true;
      onFirstByte?.();
    }
  };

  const processData = (rawData: string): void => {
    const trimmed = rawData.trim();
    if (!trimmed || trimmed === '[DONE]') return;
    let chunk: unknown;
    try {
      chunk = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (!isRecord(chunk)) return;
    const container = isRecord(chunk.result) ? chunk.result : chunk;
    if (container.usage !== undefined) {
      usage = container.usage;
    } else if (chunk.usage !== undefined) {
      usage = chunk.usage;
    }
    const choices = container.choices;
    if (!Array.isArray(choices) || choices.length === 0) return;
    const first = choices[0];
    if (!isRecord(first)) return;
    const delta = isRecord(first.delta) ? first.delta : isRecord(first.message) ? first.message : undefined;
    if (!delta) return;

    if (typeof delta.content === 'string' && delta.content.length > 0) {
      if (ttftMs === undefined) {
        ttftMs = Math.max(1, now() - startedAt);
      }
      content += delta.content;
    } else if (typeof delta.content === 'number' || typeof delta.content === 'boolean') {
      if (ttftMs === undefined) {
        ttftMs = Math.max(1, now() - startedAt);
      }
      content += String(delta.content);
    }

    if (Array.isArray(delta.tool_calls)) {
      for (let i = 0; i < delta.tool_calls.length; i += 1) {
        const tc = delta.tool_calls[i];
        if (!isRecord(tc)) continue;
        if (ttftMs === undefined) {
          ttftMs = Math.max(1, now() - startedAt);
        }
        const idx = typeof tc.index === 'number' && Number.isInteger(tc.index) ? tc.index : i;
        let acc = toolCallsByIndex.get(idx);
        if (!acc) {
          acc = { id: `call_${idx}`, type: 'function', function: { name: '', arguments: '' } };
          toolCallsByIndex.set(idx, acc);
        }
        if (typeof tc.id === 'string' && tc.id.trim().length > 0) {
          acc.id = tc.id.trim();
        }
        const fn = isRecord(tc.function) ? tc.function : tc;
        if (typeof fn.name === 'string' && fn.name.length > 0) {
          acc.function.name += fn.name;
        }
        if (typeof fn.arguments === 'string' && fn.arguments.length > 0) {
          acc.function.arguments += fn.arguments;
        } else if (isRecord(fn.arguments)) {
          acc.function.arguments = JSON.stringify(fn.arguments);
        }
      }
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        markFirstByte();
      }
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line.startsWith('data:')) {
          processData(line.slice(5));
        }
        nl = buffer.indexOf('\n');
      }
    }
    buffer += decoder.decode();
    for (const rawLine of buffer.split('\n')) {
      const line = rawLine.trim();
      if (line.startsWith('data:')) {
        processData(line.slice(5));
      }
    }
  } finally {
    reader.releaseLock();
  }

  const toolCalls = [...toolCallsByIndex.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, acc]) => ({
      id: acc.id,
      type: 'function' as const,
      function: {
        name: acc.function.name.trim(),
        arguments: acc.function.arguments.length > 0 ? acc.function.arguments : '{}',
      },
    }))
    .filter((tc) => tc.function.name.length > 0);

  const parsed: Record<string, unknown> = {
    choices: [
      {
        message: {
          role: 'assistant',
          content: content.length > 0 ? content : null,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        },
      },
    ],
    ...(usage !== undefined ? { usage } : {}),
  };

  return {
    parsed,
    ...(ttftMs !== undefined ? { ttftMs } : {}),
  };
}

export class AiPool {
  private readonly accounts: readonly PreparedAccount[];
  private readonly gateway?: string;
  private readonly providerPriority: boolean;
  private readonly expandedSecrets: readonly string[];
  private readonly accountCooldownMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly onWarn?: (msg: string) => void;
  private readonly cooldownUntil: number[];
  private readonly inFlight: number[];
  private next = 0;

  constructor(credentials: readonly AiCredential[], options?: AiPoolOptions);
  constructor(
    config: Pick<AiConfig, 'credentials' | 'gateway' | 'accountCooldownMs'>,
    options?: AiPoolOptions,
  );
  constructor(
    credentialsOrConfig:
      | readonly AiCredential[]
      | Pick<AiConfig, 'credentials' | 'gateway' | 'accountCooldownMs'>,
    options?: AiPoolOptions,
  ) {
    const isConfig = !Array.isArray(credentialsOrConfig);
    const configInput = isConfig
      ? (credentialsOrConfig as Pick<AiConfig, 'credentials' | 'gateway' | 'accountCooldownMs'>)
      : undefined;
    const credentials: readonly AiCredential[] = configInput
      ? configInput.credentials
      : (credentialsOrConfig as readonly AiCredential[]);
    const rawGateway = options?.gateway ?? configInput?.gateway;
    const rawCooldown = options?.accountCooldownMs ?? configInput?.accountCooldownMs;
    const gateway = rawGateway?.trim() || undefined;
    if (gateway !== undefined) {
      this.gateway = gateway;
    }
    const rawSecrets: string[] = [];
    this.accounts = credentials.map((cred) => {
      if (cred.accountId) rawSecrets.push(cred.accountId);
      if (cred.apiToken) rawSecrets.push(cred.apiToken);
      const provider = credentialProvider(cred);
      return {
        accountId: cred.accountId,
        apiToken: cred.apiToken,
        provider,
        url: buildChatCompletionsUrl(cred, gateway),
        ...(cred.model !== undefined ? { model: cred.model } : {}),
      };
    });
    this.providerPriority = this.accounts.some((account) => account.provider !== 'cloudflare');
    this.expandedSecrets = expandSecrets(rawSecrets);
    this.accountCooldownMs = Math.max(0, rawCooldown ?? DEFAULT_ACCOUNT_COOLDOWN_MS);
    this.fetchImpl = options?.fetchImpl ?? globalThis.fetch;
    this.now = options?.now ?? (() => Date.now());
    this.onWarn = options?.onWarn;
    this.cooldownUntil = new Array<number>(this.accounts.length).fill(0);
    this.inFlight = new Array<number>(this.accounts.length).fill(0);
  }

  len(): number {
    return this.accounts.length;
  }

  safeDetail(text: string): string {
    return redactWithExpanded(text, this.expandedSecrets);
  }

  duplicateAccountWarnings(): string[] {
    const warnings: string[] = [];
    const seen = new Map<string, number>();
    for (let index = 0; index < this.accounts.length; index++) {
      const accountId = this.accounts[index]!.accountId;
      if (!accountId) continue;
      const previous = seen.get(accountId);
      if (previous !== undefined) {
        warnings.push(
          `conta[${index}] repete o account ID de conta[${previous}]: tokens do mesmo account ID compartilham a cota de 10.000 neurons/dia e não são saldos independentes.`,
        );
      } else {
        seen.set(accountId, index);
      }
    }
    return warnings;
  }

  async request(
    payload: ChatCompletionPayload,
    options?: { readonly timeoutMs?: number; readonly firstByteTimeoutMs?: number },
  ): Promise<AiPoolRequestResult> {
    if (this.accounts.length === 0) {
      throw new Error(this.safeDetail(`nenhuma credencial configurada para ${payload.model}`));
    }

    const serializedBody = JSON.stringify(payload);
    const order = this.selectAccountOrder(this.now());
    const failures: string[] = [];
    let timeoutAttempts = 0;

    for (const index of order) {
      const account = this.accounts[index]!;
      const effectiveModel = account.model ?? payload.model;
      const effectivePayload = payloadForAccount(payload, account, effectiveModel);
      const body = effectivePayload === payload
        ? serializedBody
        : JSON.stringify(effectivePayload);
      this.inFlight[index] = (this.inFlight[index] ?? 0) + 1;
      let outcome: AttemptOutcome;
      try {
        outcome = await this.attemptAccount(
          index,
          body,
          effectiveModel,
          options?.timeoutMs,
          options?.firstByteTimeoutMs,
        );
      } finally {
        this.inFlight[index] = Math.max(0, (this.inFlight[index] ?? 1) - 1);
      }

      if (outcome.diagnostic.ok) {
        this.cooldownUntil[index] = 0;
        this.next = index;
        return {
          raw: outcome.raw,
          accountIndex: index,
          model: effectiveModel,
          latencyMs: outcome.diagnostic.latencyMs,
          ...(outcome.ttftMs !== undefined ? { ttftMs: outcome.ttftMs } : {}),
          ...(outcome.streamed !== undefined ? { streamed: outcome.streamed } : {}),
        };
      }

      if (outcome.shouldCooldown) {
        const retryAfterSec = outcome.diagnostic.retryAfterSec;
        const cooldownMs =
          retryAfterSec !== undefined && retryAfterSec > 0
            ? retryAfterSec * 1000
            : (outcome.cooldownMsOverride ?? this.accountCooldownMs);
        this.cooldownUntil[index] = this.now() + cooldownMs;
      }

      const detail = outcome.diagnostic.error ?? 'falha desconhecida';
      const entry = `conta[${index}]: ${detail}`;
      failures.push(entry);
      this.onWarn?.(this.safeDetail(`[ai/pool] ${entry}`));

      if (outcome.isTimeout) {
        timeoutAttempts += 1;
        if (timeoutAttempts >= MAX_TIMEOUT_RETRIES_PER_REQUEST) {
          break;
        }
      }

      if (!outcome.shouldRotateAccount) {
        break;
      }
    }

    throw new Error(this.safeDetail(`todas as contas falharam: ${failures.join('; ')}`));
  }

  async runNative(
    model: string,
    input: Record<string, unknown>,
    options?: { readonly timeoutMs?: number },
  ): Promise<AiPoolRequestResult> {
    if (this.accounts.length === 0) {
      throw new Error(this.safeDetail(`nenhuma credencial configurada para ${model}`));
    }

    const serializedBody = JSON.stringify(input);
    const order = this.selectAccountOrder(this.now());
    const failures: string[] = [];
    const timeoutMs = options?.timeoutMs ?? 2_500;
    let timeoutAttempts = 0;

    for (const index of order) {
      const account = this.accounts[index]!;
      if (account.provider !== 'cloudflare') {
        failures.push(`conta[${index}]: endpoint nativo indisponível no provedor ${account.provider}`);
        continue;
      }
      const url = buildWorkersAiRunUrl(account.accountId, model, this.gateway);
      const startedAt = this.now();
      this.inFlight[index] = (this.inFlight[index] ?? 0) + 1;

      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort(new Error(`timeout após ${timeoutMs}ms`));
      }, timeoutMs);

      try {
        const response = await this.fetchImpl(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${account.apiToken}`,
          },
          body: serializedBody,
          signal: controller.signal,
        });
        const latencyMs = Math.max(0, this.now() - startedAt);
        const bodyText = await response.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(bodyText);
        } catch {
          failures.push(`conta[${index}]: JSON inválido em HTTP ${response.status}`);
          continue;
        }
        if (!response.ok) {
          const detail = extractProviderError(parsed);
          const evidence = [detail?.code, detail?.message].filter(Boolean).join(' ');
          if (isQuotaOrThrottle(response.status, evidence)) {
            const retryAfterSec = parseRetryAfter(response.headers.get('retry-after'), this.now());
            const cooldownMs =
              retryAfterSec !== undefined && retryAfterSec > 0
                ? retryAfterSec * 1000
                : this.accountCooldownMs;
            this.cooldownUntil[index] = this.now() + cooldownMs;
          }
          failures.push(`conta[${index}]: ${this.formatProviderError('HTTP', response.status, detail)}`);
          if (response.status === 400 || response.status === 404 || response.status === 422) {
            break;
          }
          continue;
        }
        const logicalError = extractProviderError(parsed);
        if (logicalError) {
          failures.push(`conta[${index}]: ${this.formatProviderError('erro lógico', response.status, logicalError)}`);
          continue;
        }
        this.cooldownUntil[index] = 0;
        return {
          raw: parsed,
          accountIndex: index,
          latencyMs,
        };
      } catch (err) {
        const isTimeout =
          controller.signal.aborted ||
          (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'));
        failures.push(
          `conta[${index}]: ${isTimeout ? `timeout após ${timeoutMs}ms` : this.safeDetail(err instanceof Error ? err.message : String(err))}`,
        );
        if (isTimeout) {
          timeoutAttempts += 1;
          if (timeoutAttempts >= MAX_TIMEOUT_RETRIES_PER_REQUEST) break;
        }
      } finally {
        clearTimeout(timer);
        this.inFlight[index] = Math.max(0, (this.inFlight[index] ?? 1) - 1);
      }
    }

    throw new Error(this.safeDetail(`falha em ${model}: ${failures.join('; ')}`));
  }

  async probeAll(model: string, timeoutMs = 15_000): Promise<PoolAttemptDiagnostic[]> {
    if (this.accounts.length === 0) return [];

    const payload: ChatCompletionPayload = {
      model,
      messages: [{ role: 'user', content: 'Respond only ok. /no_think' }],
      max_tokens: 8,
      ...(this.providerPriority ? {} : { chat_template_kwargs: { enable_thinking: false } }),
    };
    const serializedBody = JSON.stringify(payload);
    const diagnostics: PoolAttemptDiagnostic[] = [];
    let firstHealthy: number | undefined;

    for (let index = 0; index < this.accounts.length; index++) {
      const outcome = await this.attemptAccount(index, serializedBody, model, timeoutMs);
      diagnostics.push(outcome.diagnostic);
      if (outcome.diagnostic.ok) {
        this.cooldownUntil[index] = 0;
        if (firstHealthy === undefined) {
          firstHealthy = index;
        }
      }
    }

    if (firstHealthy !== undefined) {
      this.next = firstHealthy;
    }

    return diagnostics;
  }

  private selectAccountOrder(nowMs: number): number[] {
    const total = this.accounts.length;
    const start = ((this.next % total) + total) % total;
    const circular: number[] = [];
    for (let offset = 0; offset < total; offset++) {
      circular.push((start + offset) % total);
    }

    const ready = circular.filter((index) => (this.cooldownUntil[index] ?? 0) <= nowMs);
    if (ready.length > 0) {
      if (this.providerPriority) {
        return [...ready].sort((a, b) => a - b);
      }
      if (ready.some((index) => (this.inFlight[index] ?? 0) > 0)) {
        return [...ready].sort((a, b) => {
          const loadDiff = (this.inFlight[a] ?? 0) - (this.inFlight[b] ?? 0);
          if (loadDiff !== 0) return loadDiff;
          return ready.indexOf(a) - ready.indexOf(b);
        });
      }
      return ready;
    }

    return [...circular].sort((a, b) => {
      const diff = (this.cooldownUntil[a] ?? 0) - (this.cooldownUntil[b] ?? 0);
      if (diff !== 0) return diff;
      return circular.indexOf(a) - circular.indexOf(b);
    });
  }

  private formatProviderError(
    kind: string,
    status: number,
    detail: ErrorDetail | undefined,
  ): string {
    let text = `${kind} ${status}`;
    if (detail && (detail.code !== undefined || detail.message !== undefined)) {
      if (detail.code !== undefined) {
        text += `; código=${this.safeDetail(detail.code)}`;
      }
      if (detail.message !== undefined) {
        text += `; mensagem=${this.safeDetail(detail.message)}`;
      }
    } else {
      text += '; erro sem detalhes em JSON reconhecido (corpo não exibido)';
    }
    return this.safeDetail(text);
  }

  private async attemptAccount(
    index: number,
    serializedBody: string,
    model: string,
    timeoutMs?: number,
    firstByteTimeoutMs?: number,
  ): Promise<AttemptOutcome> {
    const startedAt = this.now();
    const account = this.accounts[index]!;

    if (!account.accountId.trim() || !account.apiToken.trim()) {
      return {
        diagnostic: {
          accountIndex: index,
          model,
          latencyMs: Math.max(0, this.now() - startedAt),
          ok: false,
          error: 'configuração inválida: account ID ou token vazio',
        },
        shouldCooldown: false,
        shouldRotateAccount: true,
      };
    }

    let controller: AbortController | undefined;
    let totalTimer: ReturnType<typeof setTimeout> | undefined;
    let firstByteTimer: ReturnType<typeof setTimeout> | undefined;
    let abortedBy: 'first_byte' | 'total' | undefined;
    let receivedFirstByte = false;

    const effectiveTotalMs = timeoutMs !== undefined && timeoutMs > 0 ? timeoutMs : undefined;
    const effectiveFirstByteMs =
      firstByteTimeoutMs !== undefined &&
      firstByteTimeoutMs > 0 &&
      (effectiveTotalMs === undefined || firstByteTimeoutMs < effectiveTotalMs)
        ? firstByteTimeoutMs
        : undefined;

    if (effectiveTotalMs !== undefined || effectiveFirstByteMs !== undefined) {
      controller = new AbortController();
      if (effectiveTotalMs !== undefined) {
        totalTimer = setTimeout(() => {
          abortedBy = 'total';
          controller?.abort(new Error(`timeout após ${effectiveTotalMs}ms`));
        }, effectiveTotalMs);
      }
      if (effectiveFirstByteMs !== undefined) {
        firstByteTimer = setTimeout(() => {
          abortedBy = 'first_byte';
          controller?.abort(new Error(`timeout primeiro byte após ${effectiveFirstByteMs}ms`));
        }, effectiveFirstByteMs);
      }
    }

    const clearFirstByteTimer = (): void => {
      receivedFirstByte = true;
      if (firstByteTimer !== undefined) {
        clearTimeout(firstByteTimer);
        firstByteTimer = undefined;
      }
    };

    let response: Response;
    let bodyText = '';
    let streamedParsed: { parsed: unknown; ttftMs?: number } | undefined;
    let isStreamed = false;
    try {
      response = await this.fetchImpl(account.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${account.apiToken}`,
        },
        body: serializedBody,
        ...(controller ? { signal: controller.signal } : {}),
      });
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      if (response.ok && contentType.includes('text/event-stream') && response.body) {
        isStreamed = true;
        streamedParsed = await readSseCompletion(response, startedAt, this.now, clearFirstByteTimer);
      } else {
        clearFirstByteTimer();
        bodyText = await response.text();
      }
    } catch (err) {
      const latencyMs = Math.max(0, this.now() - startedAt);
      const isTimeout =
        Boolean(controller?.signal.aborted) ||
        (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'));
      const rawMessage = err instanceof Error ? err.message : String(err);
      const error = isTimeout
        ? abortedBy === 'first_byte' && effectiveFirstByteMs !== undefined
          ? `timeout primeiro byte após ${effectiveFirstByteMs}ms`
          : effectiveTotalMs !== undefined
            ? `timeout após ${effectiveTotalMs}ms`
            : 'timeout na requisição'
        : `erro de rede: ${this.safeDetail(rawMessage)}`;
      const timeoutCooldownMs = Math.min(this.accountCooldownMs, TIMEOUT_COOLDOWN_CAP_MS);
      return {
        diagnostic: {
          accountIndex: index,
          model,
          latencyMs,
          ok: false,
          error,
        },
        shouldCooldown: isTimeout && timeoutCooldownMs > 0,
        ...(isTimeout && timeoutCooldownMs > 0 ? { cooldownMsOverride: timeoutCooldownMs } : {}),
        shouldRotateAccount: !(abortedBy === 'total' && receivedFirstByte),
        isTimeout,
      };
    } finally {
      clearFirstByteTimer();
      if (totalTimer !== undefined) {
        clearTimeout(totalTimer);
      }
    }

    const latencyMs = Math.max(0, this.now() - startedAt);
    const status = response.status;
    const retryAfterSec = parseRetryAfter(response.headers.get('retry-after'), this.now());
    const rawRequestId = extractRequestId(response.headers);
    const requestId = rawRequestId ? this.safeDetail(rawRequestId) : undefined;

    const baseDiagnostic = {
      accountIndex: index,
      model,
      latencyMs,
      status,
      ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
      ...(requestId !== undefined ? { requestId } : {}),
    };

    let parsed: unknown;
    let parseError: unknown;
    if (isStreamed && streamedParsed) {
      parsed = streamedParsed.parsed;
    } else {
      try {
        parsed = JSON.parse(bodyText);
      } catch (err) {
        parseError = err;
      }
    }

    if (!response.ok) {
      const detail = parseError === undefined ? extractProviderError(parsed) : undefined;
      const evidence = [detail?.code, detail?.message].filter(Boolean).join(' ');
      const error = this.formatProviderError('HTTP', status, detail);
      const isPayloadOrModelError =
        !this.providerPriority && (status === 400 || status === 404 || status === 422);
      const providerConfigError =
        this.providerPriority && (status === 400 || status === 401 || status === 403 || status === 404 || status === 410 || status === 422);
      return {
        diagnostic: {
          ...baseDiagnostic,
          ok: false,
          error,
        },
        shouldCooldown: isQuotaOrThrottle(status, evidence) || providerConfigError,
        shouldRotateAccount: !isPayloadOrModelError,
      };
    }

    if (parseError !== undefined) {
      const message = parseError instanceof Error ? parseError.message : String(parseError);
      return {
        diagnostic: {
          ...baseDiagnostic,
          ok: false,
          error: this.safeDetail(`JSON inválido em HTTP ${status}: ${message} (corpo não exibido)`),
        },
        shouldCooldown: false,
        shouldRotateAccount: true,
      };
    }

    const logicalError = extractProviderError(parsed);
    if (logicalError) {
      const evidence = [logicalError.code, logicalError.message].filter(Boolean).join(' ');
      const error = this.formatProviderError('erro lógico do provedor', status, logicalError);
      return {
        diagnostic: {
          ...baseDiagnostic,
          ok: false,
          error,
        },
        shouldCooldown: isQuotaOrThrottle(status, evidence),
        shouldRotateAccount: true,
      };
    }

    if (!hasValidCompletion(parsed)) {
      return {
        diagnostic: {
          ...baseDiagnostic,
          ok: false,
          error: `protocolo inválido em HTTP ${status}: resposta sem conteúdo nem ferramentas (corpo não exibido)`,
        },
        shouldCooldown: false,
        shouldRotateAccount: this.providerPriority,
      };
    }

    return {
      diagnostic: {
        ...baseDiagnostic,
        ok: true,
      },
      raw: parsed,
      ...(streamedParsed?.ttftMs !== undefined ? { ttftMs: streamedParsed.ttftMs } : {}),
      streamed: isStreamed,
      shouldCooldown: false,
      shouldRotateAccount: false,
    };
  }
}
