import { readVariable, updateVariables } from '../variables.js';
import type { Store } from 'yuzuha';
import { resetConfirmations } from './admin.js';
import { AiPool } from './pool.js';
import { resetConversations } from './social.js';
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

let store: Store | undefined;
let sharedPool: AiPool | undefined;

const seenMessages = new Map<string, number>();
const userRateWindows = new Map<string, number[]>();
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
  if (!sharedPool?.matchesConfig(config)) sharedPool = new AiPool(config, options);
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

function retryDelay(hits: number[] | undefined, limit: number, now: number): number {
  if (!hits || limit <= 0 || hits.length < limit) return 0;
  return hits[hits.length - limit] + RATE_WINDOW_MS - now;
}

function recordHit(windows: Map<string, number[]>, key: string, maxKeys: number, now: number): void {
  const hits = windows.get(key) ?? [];
  let expired = 0;
  while (expired < hits.length && now - hits[expired] >= RATE_WINDOW_MS) expired++;
  if (expired) hits.splice(0, expired);
  hits.push(now);
  setLru(windows, key, hits, maxKeys);
}

export function checkAiRateLimit(params: AiRateLimitParams): AiRateLimitResult {
  if (params.isOwner) return { allowed: true };

  const { config, userId, guildId, now = Date.now() } = params;
  const userHits = userRateWindows.get(userId);
  if (userHits && config.userCooldownMs > 0) {
    const cooldown = userHits[userHits.length - 1] + config.userCooldownMs - now;
    if (cooldown > 0) return { allowed: false, retryAfterMs: cooldown, scope: 'user' };
  }
  const userDelay = retryDelay(userHits, config.userMaxPerMinute, now);
  if (userDelay > 0) return { allowed: false, retryAfterMs: userDelay, scope: 'user' };

  if (guildId !== null) {
    const guildDelay = retryDelay(guildRateWindows.get(guildId), config.guildMaxPerMinute, now);
    if (guildDelay > 0) return { allowed: false, retryAfterMs: guildDelay, scope: 'guild' };
    recordHit(guildRateWindows, guildId, MAX_GUILD_RATE_KEYS, now);
  }
  recordHit(userRateWindows, userId, MAX_USER_RATE_KEYS, now);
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

function pruneExpiredTurns(turns: AiTurn[], ttlMs: number, now: number): void {
  if (ttlMs <= 0) {
    turns.length = 0;
    return;
  }
  let kept = 0;
  for (const turn of turns) {
    if (now - turn.at < ttlMs) turns[kept++] = turn;
  }
  turns.length = kept;
}

export function getChannelTurns(channelId: string, ttlMs: number, now = Date.now()): readonly AiTurn[] {
  const existing = channelTurns.get(channelId);
  if (!existing) return [];
  pruneExpiredTurns(existing.turns, ttlMs, now);
  if (!existing.turns.length) {
    channelTurns.delete(channelId);
    return [];
  }
  setLru(channelTurns, channelId, existing, MAX_CHANNELS);
  return existing.turns.slice();
}

export function appendChannelTurn(channelId: string, turn: AiTurn, maxTurns: number): readonly AiTurn[] {
  const cap = Math.max(0, Math.floor(maxTurns) * 2);
  if (cap === 0) {
    channelTurns.delete(channelId);
    return [];
  }
  const entry = channelTurns.get(channelId) ?? { turns: [] };
  const turns: AiTurn[] = entry.turns;
  turns.push(turn);
  if (turns.length > cap) turns.splice(0, turns.length - cap);
  setLru(channelTurns, channelId, entry, MAX_CHANNELS);
  return turns.slice();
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
  const removed = existing.turns.splice(0, existing.turns.length - keep);
  if (keep === 0) channelTurns.delete(channelId);
  else setLru(channelTurns, channelId, existing, MAX_CHANNELS);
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


export function rememberChannelGuild(
  channelId: string,
  guildId: string | null | undefined,
  ttlMs?: number,
  now = Date.now(),
): void {
  if (!channelId) return;
  const entry: ChannelTurnsEntry = channelTurns.get(channelId) ?? { turns: [] };
  if (ttlMs !== undefined) pruneExpiredTurns(entry.turns, ttlMs, now);
  entry.guildId = guildId;
  setLru(channelTurns, channelId, entry, MAX_CHANNELS);
}

export function clearUserTurns(userId: string): number {
  if (!userId) return 0;
  let removed = 0;
  for (const [channelId, { turns }] of channelTurns) {
    let kept = 0;
    for (const turn of turns) {
      if (turn.authorId !== userId) turns[kept++] = turn;
    }
    removed += turns.length - kept;
    turns.length = kept;
    if (kept === 0) channelTurns.delete(channelId);
  }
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
  resetConversations();
  resetConfirmations();
  store = undefined;
  sharedPool = undefined;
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

const privateAgentKey = (channel: string) => JSON.stringify(['channel', channel, 'agent_disabled']);
const privateTurns = new Map<string, Set<AbortController>>();

export async function setPrivateAgent(store: Store, channel: string, enabled: boolean) {
  const key = privateAgentKey(channel);
  await updateVariables(store, vars => {
    if (enabled) vars.delete(key);
    else vars.set(key, true, null);
  });
  if (!enabled) for (const turn of privateTurns.get(channel) ?? []) turn.abort();
}

export async function privateAgentDisabled(store: Store | undefined, channel: string) {
  return store && await readVariable(store, privateAgentKey(channel)) === true;
}

export function watchPrivateTurn(channel: string) {
  const turn = new AbortController();
  const turns = privateTurns.get(channel) ?? new Set<AbortController>();
  turns.add(turn);
  privateTurns.set(channel, turns);
  return {
    signal: turn.signal,
    release() {
      turns.delete(turn);
      if (!turns.size) privateTurns.delete(channel);
    },
  };
}
