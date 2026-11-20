import type { AiConfig, AiCredential, AiModelMap } from './types.js';

export const DEFAULT_MODELS: AiModelMap = Object.freeze({
  ultra_fast: '@cf/google/gemma-4-26b-a4b-it',
  fast: '@cf/zai-org/glm-4.7-flash',
  agent: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  deep: '@cf/qwen/qwen3.8-27b',
  fallback: '@cf/google/gemma-4-26b-a4b-it',
});

export const DEFAULT_CLASSIFIER_MODEL = '@cf/cloudflare/clef-flash';

const MAX_TAVILY_KEYS = 5;

const DEFAULTS = Object.freeze({
  userCooldownMs: 5_000,
  userMaxPerMinute: 8,
  guildMaxPerMinute: 24,
  maxConcurrentAuthors: 3,
  maxToolSteps: 4,
  requestTimeoutMs: 15_000,
  firstByteTimeoutMs: 5_500,
  toolTimeoutMs: 8_000,
  maxCompletionTokens: 900,
  maxMemoryTurns: 12,
  memoryTtlMs: 1_800_000,
  accountCooldownMs: 30_000,
});

export function parseCommaList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function pickTrimmed(env: Readonly<NodeJS.ProcessEnv>, ...keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const raw = env[key];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return undefined;
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  const normalized = raw?.trim().toLowerCase();
  if (!normalized) return fallback;
  if (normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on') {
    return true;
  }
  if (normalized === '0' || normalized === 'false' || normalized === 'no' || normalized === 'off') {
    return false;
  }
  return fallback;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const trimmed = raw?.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function parseReasoningEffort(raw: string | undefined): AiConfig['reasoningEffort'] {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'low' || normalized === 'medium' || normalized === 'high') {
    return normalized;
  }
  return 'low';
}

function parseTavilyKeys(raw: string | undefined): readonly string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const key of parseCommaList(raw)) {
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
    if (keys.length >= MAX_TAVILY_KEYS) break;
  }
  return Object.freeze(keys);
}

function pickCommaList(env: Readonly<NodeJS.ProcessEnv>, ...keys: readonly string[]): string[] {
  for (const key of keys) {
    const items = parseCommaList(env[key]);
    if (items.length > 0) return items;
  }
  return [];
}

function readCredentialLists(env: Readonly<NodeJS.ProcessEnv>): {
  readonly accountIds: string[];
  readonly apiTokens: string[];
} {
  const accountIds = pickCommaList(env, 'CF_ACCOUNT_ID', 'CLOUDFLARE_ACCOUNT_ID');
  const apiTokens = pickCommaList(env, 'CF_API_TOKEN', 'CLOUDFLARE_API_TOKEN');
  return { accountIds, apiTokens };
}

export function credentialConfigError(env: Readonly<NodeJS.ProcessEnv> = process.env): string | undefined {
  const { accountIds, apiTokens } = readCredentialLists(env);
  if (accountIds.length !== apiTokens.length) {
    return `CF_ACCOUNT_ID (${accountIds.length}) e CF_API_TOKEN (${apiTokens.length}) precisam ter a mesma quantidade de itens.`;
  }
  return undefined;
}

export function loadAiConfig(env: Readonly<NodeJS.ProcessEnv> = process.env): AiConfig {
  const { accountIds, apiTokens } = readCredentialLists(env);
  const credentials: readonly AiCredential[] =
    accountIds.length > 0 && accountIds.length === apiTokens.length
      ? Object.freeze(
          accountIds.map((accountId, index) =>
            Object.freeze({
              accountId,
              apiToken: apiTokens[index]!,
            }),
          ),
        )
      : Object.freeze([]);

  const gateway = pickTrimmed(env, 'CF_AI_GATEWAY', 'CLOUDFLARE_AI_GATEWAY');
  const brapiToken = pickTrimmed(env, 'BRAPI_TOKEN');

  const models: AiModelMap = Object.freeze({
    ultra_fast: pickTrimmed(env, 'ACE_AI_MODEL_ULTRA_FAST') ?? DEFAULT_MODELS.ultra_fast,
    fast: pickTrimmed(env, 'ACE_AI_MODEL_FAST') ?? DEFAULT_MODELS.fast,
    agent: pickTrimmed(env, 'ACE_AI_MODEL_AGENT') ?? DEFAULT_MODELS.agent,
    deep: pickTrimmed(env, 'ACE_AI_MODEL_DEEP') ?? DEFAULT_MODELS.deep,
    fallback: pickTrimmed(env, 'ACE_AI_MODEL_FALLBACK') ?? DEFAULT_MODELS.fallback,
  });

  const enabled = credentials.length > 0 && parseBoolean(env.ACE_AI_ENABLED, true);

  return Object.freeze({
    enabled,
    credentials,
    ...(gateway !== undefined ? { gateway } : {}),
    models,
    classifierEnabled: parseBoolean(env.ACE_AI_CLASSIFIER_ENABLED, true),
    classifierModel: pickTrimmed(env, 'ACE_AI_CLASSIFIER_MODEL') ?? DEFAULT_CLASSIFIER_MODEL,
    reasoningEffort: parseReasoningEffort(env.ACE_AI_REASONING_EFFORT),
    tavilyApiKeys: parseTavilyKeys(env.TAVILY_API_KEY),
    ...(brapiToken !== undefined ? { brapiToken } : {}),
    allowDms: parseBoolean(env.ACE_AI_ALLOW_DMS, true),
    ownersOnly: parseBoolean(env.ACE_AI_OWNERS_ONLY, false),
    userCooldownMs: parsePositiveInt(env.ACE_AI_USER_COOLDOWN_MS, DEFAULTS.userCooldownMs),
    userMaxPerMinute: parsePositiveInt(env.ACE_AI_USER_MAX_PER_MINUTE, DEFAULTS.userMaxPerMinute),
    guildMaxPerMinute: parsePositiveInt(env.ACE_AI_GUILD_MAX_PER_MINUTE, DEFAULTS.guildMaxPerMinute),
    maxConcurrentAuthors: parsePositiveInt(
      env.ACE_AI_MAX_CONCURRENT_AUTHORS,
      DEFAULTS.maxConcurrentAuthors,
    ),
    maxToolSteps: parsePositiveInt(env.ACE_AI_MAX_TOOL_STEPS, DEFAULTS.maxToolSteps),
    requestTimeoutMs: parsePositiveInt(env.ACE_AI_REQUEST_TIMEOUT_MS, DEFAULTS.requestTimeoutMs),
    firstByteTimeoutMs: parsePositiveInt(
      env.ACE_AI_FIRST_BYTE_TIMEOUT_MS,
      DEFAULTS.firstByteTimeoutMs,
    ),
    toolTimeoutMs: parsePositiveInt(env.ACE_AI_TOOL_TIMEOUT_MS, DEFAULTS.toolTimeoutMs),
    maxCompletionTokens: parsePositiveInt(env.ACE_AI_MAX_COMPLETION_TOKENS, DEFAULTS.maxCompletionTokens),
    maxMemoryTurns: parsePositiveInt(env.ACE_AI_MAX_MEMORY_TURNS, DEFAULTS.maxMemoryTurns),
    memoryTtlMs: parsePositiveInt(env.ACE_AI_MEMORY_TTL_MS, DEFAULTS.memoryTtlMs),
    accountCooldownMs: parsePositiveInt(env.ACE_AI_ACCOUNT_COOLDOWN_MS, DEFAULTS.accountCooldownMs),
  });
}

function fnv1a64(input: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function configSignature(config: AiConfig): string {
  const credsPart = config.credentials
    .map((cred) => `${cred.accountId}:${cred.apiToken.length}:${fnv1a64(cred.apiToken)}`)
    .join(',');
  const gatewayPart = encodeURIComponent(config.gateway ?? '');
  return `v1|n=${config.credentials.length}|c=${credsPart}|g=${gatewayPart}|cd=${config.accountCooldownMs}`;
}
