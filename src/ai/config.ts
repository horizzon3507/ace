import type { AiConfig, AiCredential, AiModelMap, AiProvider } from './types.js';

export const DEFAULT_MODELS: AiModelMap = Object.freeze({
  ultra_fast: '@cf/zai-org/glm-4.7-flash',
  fast: '@cf/google/gemma-4-26b-a4b-it',
  agent: '@cf/qwen/qwen3.8-27b',
  deep: '@cf/openai/gpt-oss-120b',
  fallback: '@cf/google/gemma-4-26b-a4b-it',
});

export const OPENAI_COMPAT_DEFAULT_MODEL = 'openai/gpt-oss-20b';

export const DEFAULT_OPENAI_MODELS: AiModelMap = Object.freeze({
  ultra_fast: OPENAI_COMPAT_DEFAULT_MODEL,
  fast: OPENAI_COMPAT_DEFAULT_MODEL,
  agent: OPENAI_COMPAT_DEFAULT_MODEL,
  deep: OPENAI_COMPAT_DEFAULT_MODEL,
  fallback: OPENAI_COMPAT_DEFAULT_MODEL,
});

export const DEFAULT_CLASSIFIER_MODEL = '@cf/cloudflare/clef-flash';
export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_NVIDIA_NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NVIDIA_NIM_MODEL = 'moonshotai/kimi-k3.1-pro';
export const DEFAULT_CEREBRAS_BASE_URL = 'https://api.cerebras.ai/v1';
export const DEFAULT_CEREBRAS_MODEL = 'inkling-2-small';

const MAX_TAVILY_KEYS = 5;

export const DEFAULT_MEMORY_SUMMARY_TTL_MS = 7 * 24 * 60 * 60_000;
export const DEFAULT_MEMORY_MEMO_TTL_MS = 90 * 24 * 60 * 60_000;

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

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw?.trim() || fallback).replace(/\/+$/, '');
}

function readOpenAiCredentials(
  env: Readonly<NodeJS.ProcessEnv>,
  provider: Exclude<AiProvider, 'cloudflare'>,
  keyNames: readonly string[],
  baseUrl: string,
  model?: string,
): readonly AiCredential[] {
  const keys = pickCommaList(env, ...keyNames);
  return Object.freeze(
    keys.map((apiToken, index) =>
      Object.freeze({
        accountId: `${provider}-${index + 1}`,
        apiToken,
        provider,
        baseUrl,
        ...(model !== undefined ? { model } : {}),
      }),
    ),
  );
}

function readProviderCredentials(env: Readonly<NodeJS.ProcessEnv>): {
  readonly credentials: readonly AiCredential[];
  readonly cloudflareCredentials: readonly AiCredential[];
} {
  const cerebrasBaseUrl = normalizeBaseUrl(
    pickTrimmed(env, 'CEREBRAS_BASE_URL', 'CEREBRAS_API_BASE_URL'),
    DEFAULT_CEREBRAS_BASE_URL,
  );
  const cerebrasModel = pickTrimmed(env, 'CEREBRAS_MODEL') ?? DEFAULT_CEREBRAS_MODEL;
  const cerebras = readOpenAiCredentials(
    env,
    'cerebras',
    ['CEREBRAS_API_KEY'],
    cerebrasBaseUrl,
    cerebrasModel,
  );
  const groqBaseUrl = normalizeBaseUrl(
    pickTrimmed(env, 'GROQ_BASE_URL', 'GROQ_API_BASE_URL'),
    DEFAULT_GROQ_BASE_URL,
  );
  const nvidiaBaseUrl = normalizeBaseUrl(
    pickTrimmed(env, 'NVIDIA_NIM_BASE_URL', 'NVIDIA_BASE_URL'),
    DEFAULT_NVIDIA_NIM_BASE_URL,
  );
  const groq = readOpenAiCredentials(env, 'groq', ['GROQ_API_KEY'], groqBaseUrl);
  const nvidiaModel = pickTrimmed(env, 'NVIDIA_NIM_MODEL', 'NVIDIA_MODEL') ?? DEFAULT_NVIDIA_NIM_MODEL;
  const nvidia = readOpenAiCredentials(
    env,
    'nvidia',
    ['NVIDIA_NIM_API_KEY', 'NVIDIA_API_KEY'],
    nvidiaBaseUrl,
    nvidiaModel,
  );
  if (cerebras.length + groq.length + nvidia.length > 0) {
    return {
      credentials: Object.freeze([...cerebras, ...groq, ...nvidia]),
      cloudflareCredentials: Object.freeze([]),
    };
  }

  const { accountIds, apiTokens } = readCredentialLists(env);
  const cloudflareCredentials: readonly AiCredential[] =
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
  return { credentials: cloudflareCredentials, cloudflareCredentials };
}

export function credentialProvider(credential: AiCredential): AiProvider {
  return credential.provider ?? 'cloudflare';
}

const PROVIDER_LABELS: Readonly<Record<AiProvider, string>> = Object.freeze({
  cloudflare: 'Cloudflare',
  cerebras: 'Cerebras',
  groq: 'Groq',
  nvidia: 'NVIDIA NIM',
});

export function aiProviderNames(credentials: readonly AiCredential[]): string {
  const seen = new Set<AiProvider>();
  const names: string[] = [];
  for (const credential of credentials) {
    const provider = credentialProvider(credential);
    if (seen.has(provider)) continue;
    seen.add(provider);
    names.push(PROVIDER_LABELS[provider]);
  }
  return names.join(' + ');
}

export function summarizeAiProviders(credentials: readonly AiCredential[]): string {
  const counts = new Map<AiProvider, number>();
  for (const credential of credentials) {
    const provider = credentialProvider(credential);
    counts.set(provider, (counts.get(provider) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([provider, count]) => `${count} ${count === 1 ? 'credencial' : 'credenciais'} ${PROVIDER_LABELS[provider]}`)
    .join(' + ');
}

export function hasOpenAiCredential(env: Readonly<NodeJS.ProcessEnv>): boolean {
  return (
    parseCommaList(env.CEREBRAS_API_KEY).length > 0 ||
    parseCommaList(env.GROQ_API_KEY).length > 0 ||
    parseCommaList(env.NVIDIA_NIM_API_KEY).length > 0 ||
    parseCommaList(env.NVIDIA_API_KEY).length > 0
  );
}

export function credentialConfigError(env: Readonly<NodeJS.ProcessEnv> = process.env): string | undefined {
  if (hasOpenAiCredential(env)) return undefined;
  const { accountIds, apiTokens } = readCredentialLists(env);
  if (accountIds.length !== apiTokens.length) {
    return `CF_ACCOUNT_ID (${accountIds.length}) e CF_API_TOKEN (${apiTokens.length}) precisam ter a mesma quantidade de itens.`;
  }
  return undefined;
}

export function memorySummaryTtlMs(env: Readonly<NodeJS.ProcessEnv> = process.env): number {
  return parsePositiveInt(env.ACE_AI_MEMORY_SUMMARY_TTL_MS, DEFAULT_MEMORY_SUMMARY_TTL_MS);
}

export function memoryMemoTtlMs(env: Readonly<NodeJS.ProcessEnv> = process.env): number {
  return parsePositiveInt(env.ACE_AI_MEMORY_MEMO_TTL_MS, DEFAULT_MEMORY_MEMO_TTL_MS);
}

export function loadAiConfig(env: Readonly<NodeJS.ProcessEnv> = process.env): AiConfig {
  const { credentials, cloudflareCredentials } = readProviderCredentials(env);
  const usesOpenAiProviders = credentials.some((credential) => credentialProvider(credential) !== 'cloudflare');
  const defaultModels = usesOpenAiProviders ? DEFAULT_OPENAI_MODELS : DEFAULT_MODELS;

  const gateway = pickTrimmed(env, 'CF_AI_GATEWAY', 'CLOUDFLARE_AI_GATEWAY');
  const brapiToken = pickTrimmed(env, 'BRAPI_TOKEN');

  const models: AiModelMap = Object.freeze({
    ultra_fast: pickTrimmed(env, 'ACE_AI_MODEL_ULTRA_FAST') ?? defaultModels.ultra_fast,
    fast: pickTrimmed(env, 'ACE_AI_MODEL_FAST') ?? defaultModels.fast,
    agent: pickTrimmed(env, 'ACE_AI_MODEL_AGENT') ?? defaultModels.agent,
    deep: pickTrimmed(env, 'ACE_AI_MODEL_DEEP') ?? defaultModels.deep,
    fallback: pickTrimmed(env, 'ACE_AI_MODEL_FALLBACK') ?? defaultModels.fallback,
  });

  const enabled = credentials.length > 0 && parseBoolean(env.ACE_AI_ENABLED, true);
  const canUseCloudflareClassifier = cloudflareCredentials.length > 0;

  return Object.freeze({
    enabled,
    credentials,
    ...(gateway !== undefined && canUseCloudflareClassifier ? { gateway } : {}),
    models,
    classifierEnabled: parseBoolean(env.ACE_AI_CLASSIFIER_ENABLED, true) && canUseCloudflareClassifier,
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
    memorySummaryTtlMs: memorySummaryTtlMs(env),
    memoryMemoTtlMs: memoryMemoTtlMs(env),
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
    .map((cred) => `${credentialProvider(cred)}:${cred.accountId}:${cred.apiToken.length}:${fnv1a64(cred.apiToken)}:${cred.baseUrl ?? ''}:${cred.model ?? ''}`)
    .join(',');
  const gatewayPart = encodeURIComponent(config.gateway ?? '');
  return `v1|n=${config.credentials.length}|c=${credsPart}|g=${gatewayPart}|cd=${config.accountCooldownMs}`;
}
