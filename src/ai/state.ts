import type { Store } from 'yuzuha';
import { configSignature } from './config.js';
import { AiPool } from './pool.js';
import type { AiConfig, AiTurn, ToolExecutionContext } from './types.js';

const DEDUP_TTL_MS = 2 * 60_000;
const MAX_DEDUP_IDS = 2_000;

const RATE_WINDOW_MS = 60_000;
const MAX_USER_RATE_KEYS = 4_000;
const MAX_GUILD_RATE_KEYS = 1_000;

const MAX_TOOL_CACHE = 500;
const MAX_CHANNELS = 500;
const MAX_AGENT_MESSAGES = 2_000;

const MAX_BOT_CHAIN_AUTHORS = 32;
const BOT_CHAIN_TTL_MS = 10 * 60_000;
export const MAX_BOT_CHAIN_TURNS = 6;

type BotChainAuthorEntry = {
  count: number;
  lastAt: number;
};

const botChains = new Map<string, Map<string, BotChainAuthorEntry>>();

type SharedPoolOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
  readonly onWarn?: (msg: string) => void;
};

type UserRateEntry = {
  readonly lastAt: number;
  readonly hits: number[];
};

type ToolCacheEntry = {
  readonly promise: Promise<unknown>;
  expiresAt: number;
};

export type AiRateLimitParams = {
  readonly userId: string;
  readonly guildId: string | null;
  readonly isOwner: boolean;
  readonly config: AiConfig;
  readonly now?: number;
};

export type AiRateLimitResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterMs: number; readonly scope: 'user' | 'guild' };

export type ConversationAdmission =
  | { readonly admitted: true; readonly release: () => void; readonly activeAuthors: number }
  | { readonly admitted: false; readonly reason: 'flood' | 'busy'; readonly activeAuthors: number };

// Estado compartilhado fora de RUNTIME_FILES: sobrevive ao hot-reload em dev.
let store: Store | undefined;
let sharedPool: AiPool | undefined;
let sharedPoolSignature: string | undefined;

const seenMessages = new Map<string, number>();
const userRateWindows = new Map<string, UserRateEntry>();
const guildRateWindows = new Map<string, number[]>();
const activeChannelLocks = new Map<string, symbol>();
const activeAuthors = new Map<string, symbol>();
let toolCaches = new WeakMap<typeof fetch, Map<string, ToolCacheEntry>>();
type ChannelTurnsEntry = {
  turns: AiTurn[];
  guildId?: string | null;
};

const channelTurns = new Map<string, ChannelTurnsEntry>();
const agentMessages = new Set<string>();

function setLru<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (maxSize <= 0) return;
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

export function bindAiStore(next: Store | undefined): void {
  store = next;
}

export function getAiStore(): Store | undefined {
  return store;
}

export function getSharedPool(config: AiConfig, options?: SharedPoolOptions): AiPool {
  if (options?.fetchImpl) {
    return new AiPool(config, options);
  }
  const signature = configSignature(config);
  if (sharedPool && sharedPoolSignature === signature) {
    return sharedPool;
  }
  sharedPool = options ? new AiPool(config, options) : new AiPool(config);
  sharedPoolSignature = signature;
  return sharedPool;
}

export function isDuplicateMessage(messageId: string, now = Date.now()): boolean {
  if (!messageId) return false;
  const seenAt = seenMessages.get(messageId);
  if (seenAt !== undefined && now - seenAt < DEDUP_TTL_MS) {
    setLru(seenMessages, messageId, seenAt, MAX_DEDUP_IDS);
    return true;
  }
  setLru(seenMessages, messageId, now, MAX_DEDUP_IDS);
  return false;
}

export function checkAiRateLimit(params: AiRateLimitParams): AiRateLimitResult {
  if (params.isOwner) {
    return { allowed: true };
  }

  const now = params.now ?? Date.now();
  const { config, userId, guildId } = params;

  const userEntry = userRateWindows.get(userId);
  if (userEntry && config.userCooldownMs > 0) {
    const elapsed = now - userEntry.lastAt;
    if (elapsed < config.userCooldownMs) {
      return {
        allowed: false,
        retryAfterMs: Math.max(1, config.userCooldownMs - elapsed),
        scope: 'user',
      };
    }
  }

  const userHits = userEntry
    ? userEntry.hits.filter((ts) => now - ts < RATE_WINDOW_MS)
    : [];

  if (config.userMaxPerMinute > 0 && userHits.length >= config.userMaxPerMinute) {
    const oldestRelevant = userHits[userHits.length - config.userMaxPerMinute] ?? userHits[0]!;
    return {
      allowed: false,
      retryAfterMs: Math.max(1, oldestRelevant + RATE_WINDOW_MS - now),
      scope: 'user',
    };
  }

  let guildHits: number[] | undefined;
  if (guildId !== null) {
    const existingGuildHits = guildRateWindows.get(guildId);
    guildHits = existingGuildHits
      ? existingGuildHits.filter((ts) => now - ts < RATE_WINDOW_MS)
      : [];

    if (config.guildMaxPerMinute > 0 && guildHits.length >= config.guildMaxPerMinute) {
      const oldestRelevant = guildHits[guildHits.length - config.guildMaxPerMinute] ?? guildHits[0]!;
      return {
        allowed: false,
        retryAfterMs: Math.max(1, oldestRelevant + RATE_WINDOW_MS - now),
        scope: 'guild',
      };
    }
  }

  // Só consome cota depois de passar por todas as checagens.
  userHits.push(now);
  setLru(userRateWindows, userId, { lastAt: now, hits: userHits }, MAX_USER_RATE_KEYS);

  if (guildId !== null && guildHits !== undefined) {
    guildHits.push(now);
    setLru(guildRateWindows, guildId, guildHits, MAX_GUILD_RATE_KEYS);
  }

  return { allowed: true };
}

export function admitConversation(params: {
  readonly userId: string;
  readonly maxConcurrentAuthors: number;
}): ConversationAdmission {
  const { userId } = params;
  const maxAuthors = Math.max(1, Math.floor(params.maxConcurrentAuthors));

  if (activeAuthors.has(userId)) {
    return {
      admitted: false,
      reason: 'flood',
      activeAuthors: activeAuthors.size,
    };
  }

  if (activeAuthors.size >= maxAuthors) {
    return {
      admitted: false,
      reason: 'busy',
      activeAuthors: activeAuthors.size,
    };
  }

  const token = Symbol(userId);
  activeAuthors.set(userId, token);
  let released = false;

  return {
    admitted: true,
    activeAuthors: activeAuthors.size,
    release: () => {
      if (released) return;
      released = true;
      if (activeAuthors.get(userId) === token) {
        activeAuthors.delete(userId);
      }
    },
  };
}

export function getActiveAuthorsCount(): number {
  return activeAuthors.size;
}

export function acquireChannelLock(channelId: string): (() => void) | null {
  if (activeChannelLocks.has(channelId)) {
    return null;
  }
  const token = Symbol(channelId);
  activeChannelLocks.set(channelId, token);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (activeChannelLocks.get(channelId) === token) {
      activeChannelLocks.delete(channelId);
    }
  };
}

export function cachedTool<T>(
  ctx: ToolExecutionContext,
  key: string,
  ttl: number,
  load: () => Promise<T>,
): Promise<T> {
  const transport = ctx.fetchImpl ?? fetch;
  let cache = toolCaches.get(transport);
  if (!cache) {
    cache = new Map();
    toolCaches.set(transport, cache);
  }
  const now = ctx.now ?? Date.now;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now()) {
    setLru(cache, key, hit, MAX_TOOL_CACHE);
    return hit.promise as Promise<T>;
  }

  const entry: ToolCacheEntry = {
    promise: Promise.resolve()
      .then(load)
      .then(
        (value) => {
          if (value != null && !(typeof value === 'object' && 'ok' in value && value.ok === false)) {
            entry.expiresAt = now() + ttl;
          } else if (cache.get(key) === entry) {
            cache.delete(key);
          }
          return value;
        },
        (error) => {
          if (cache.get(key) === entry) cache.delete(key);
          throw error;
        },
      ),
    expiresAt: Infinity,
  };
  setLru(cache, key, entry, MAX_TOOL_CACHE);
  return entry.promise as Promise<T>;
}

export function getChannelTurns(channelId: string, ttlMs: number, now = Date.now()): readonly AiTurn[] {
  const existing = channelTurns.get(channelId);
  if (!existing || existing.turns.length === 0) return [];
  if (ttlMs <= 0) {
    channelTurns.delete(channelId);
    return [];
  }
  const fresh = existing.turns.filter((turn) => now - turn.at < ttlMs);
  if (fresh.length === 0) {
    channelTurns.delete(channelId);
    return [];
  }
  setLru(channelTurns, channelId, { ...existing, turns: fresh }, MAX_CHANNELS);
  return [...fresh];
}

export function appendChannelTurn(channelId: string, turn: AiTurn, maxTurns: number): readonly AiTurn[] {
  const cap = Math.max(0, Math.floor(maxTurns) * 2);
  if (cap === 0) {
    channelTurns.delete(channelId);
    return [];
  }
  const existing = channelTurns.get(channelId);
  const next = [...(existing?.turns ?? []), turn];
  if (next.length > cap) {
    next.splice(0, next.length - cap);
  }
  setLru(channelTurns, channelId, { turns: next, guildId: existing?.guildId }, MAX_CHANNELS);
  return [...next];
}

export function botChainDepth(channelId: string, authorId: string, now = Date.now()): number {
  if (!channelId || !authorId) return 0;
  const authors = botChains.get(channelId);
  if (!authors) return 0;
  const entry = authors.get(authorId);
  if (!entry) return 0;
  if (now - entry.lastAt >= BOT_CHAIN_TTL_MS) {
    authors.delete(authorId);
    if (authors.size === 0) botChains.delete(channelId);
    return 0;
  }
  return entry.count;
}

export function noteBotChainTurn(channelId: string, authorId: string, now = Date.now()): void {
  if (!channelId || !authorId) return;
  let authors = botChains.get(channelId);
  if (!authors) {
    authors = new Map<string, BotChainAuthorEntry>();
  }
  const entry = authors.get(authorId);
  const stale = !entry || now - entry.lastAt >= BOT_CHAIN_TTL_MS;
  const next: BotChainAuthorEntry = {
    count: stale ? 1 : entry.count + 1,
    lastAt: now,
  };
  setLru(authors, authorId, next, MAX_BOT_CHAIN_AUTHORS);
  setLru(botChains, channelId, authors, MAX_CHANNELS);
}

export function resetBotChain(channelId: string): void {
  if (!channelId) return;
  botChains.delete(channelId);
}

export function trimChannelTurns(channelId: string, keepLast: number): AiTurn[] {
  const existing = channelTurns.get(channelId);
  if (!existing || existing.turns.length === 0) return [];
  const keep = Math.max(0, Math.floor(keepLast));
  if (existing.turns.length <= keep) return [];
  const cutCount = existing.turns.length - keep;
  const removed = existing.turns.slice(0, cutCount);
  const remaining = existing.turns.slice(cutCount);
  if (remaining.length === 0) {
    channelTurns.delete(channelId);
  } else {
    setLru(channelTurns, channelId, { ...existing, turns: remaining }, MAX_CHANNELS);
  }
  return removed;
}

export function markAgentMessage(messageId: string): void {
  if (!messageId) return;
  if (agentMessages.has(messageId)) {
    agentMessages.delete(messageId);
  } else if (agentMessages.size >= MAX_AGENT_MESSAGES) {
    const oldest = agentMessages.keys().next().value;
    if (oldest !== undefined) agentMessages.delete(oldest);
  }
  agentMessages.add(messageId);
}

export function isAgentMessage(messageId: string): boolean {
  if (!messageId || !agentMessages.has(messageId)) return false;
  agentMessages.delete(messageId);
  agentMessages.add(messageId);
  return true;
}


export function rememberChannelGuild(channelId: string, guildId: string | null | undefined): void {
  if (!channelId) return;
  const priorTurns = channelTurns.get(channelId)?.turns ?? [];
  setLru(channelTurns, channelId, { turns: priorTurns, guildId }, MAX_CHANNELS);
}

export function clearUserTurns(userId: string): number {
  if (!userId) return 0;
  let removed = 0;
  const emptyChannels: string[] = [];
  for (const [channelId, entry] of channelTurns) {
    const remaining = entry.turns.filter((turn) => turn.authorId !== userId);
    removed += entry.turns.length - remaining.length;
    if (remaining.length === 0) emptyChannels.push(channelId);
    else if (remaining.length !== entry.turns.length) entry.turns = remaining;
  }
  for (const channelId of emptyChannels) channelTurns.delete(channelId);
  return removed;
}

export function clearGuildTurns(guildId: string): readonly string[] {
  if (!guildId) return [];
  const cleared: string[] = [];
  for (const [channelId, entry] of channelTurns) {
    if (entry.guildId !== guildId) continue;
    channelTurns.delete(channelId);
    cleared.push(channelId);
  }
  return cleared;
}

export function clearChannelTurns(channelId: string): void {
  if (!channelId) return;
  channelTurns.delete(channelId);
}

export function resetAiState(): void {
  store = undefined;
  sharedPool = undefined;
  sharedPoolSignature = undefined;
  seenMessages.clear();
  userRateWindows.clear();
  guildRateWindows.clear();
  activeChannelLocks.clear();
  activeAuthors.clear();
  toolCaches = new WeakMap();
  channelTurns.clear();
  agentMessages.clear();
  botChains.clear();
}
