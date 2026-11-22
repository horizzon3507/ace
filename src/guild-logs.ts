import type { Store } from 'yuzuha';

const NAME = 'logs';
const MAX_CACHE = 2_000;
const ID_RE = /^\d+$/;

export const MAX_IGNORED_LOG_CHANNELS = 30;

export const LOG_CATEGORIES = ['messages', 'members', 'moderation', 'server', 'voice'] as const;
export type LogCategory = (typeof LOG_CATEGORIES)[number];

export const LOG_CATEGORY_LABELS: Readonly<Record<LogCategory, string>> = Object.freeze({
  messages: 'Mensagens',
  members: 'Membros',
  moderation: 'Moderação',
  server: 'Servidor',
  voice: 'Voz',
});

export type GuildLogsConfig = {
  enabled: boolean;
  channelId?: string;
  channels?: Partial<Record<LogCategory, string>>;
  disabled?: LogCategory[];
  ignoredChannels?: string[];
  ignoreBots?: boolean;
};

const CATEGORY_SET = new Set<string>(LOG_CATEGORIES);

// Store e cache ficam fora de RUNTIME_FILES para sobreviver ao hot-reload em dev.
let store: Store | undefined;
let epoch = 0;
const cache = new Map<string, GuildLogsConfig | null>();
const inFlight = new Map<string, Promise<GuildLogsConfig | undefined>>();

function writeCache(guildID: string, config: GuildLogsConfig | null): void {
  if (cache.has(guildID)) {
    cache.delete(guildID);
  } else if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(guildID, config);
}

export function bindGuildLogs(next: Store | undefined): void {
  store = next;
}

const variableKey = (guildID: string): string => JSON.stringify(['guild', guildID, NAME]);

export function normalizeGuildLogsConfig(raw: unknown): GuildLogsConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;

  const out: GuildLogsConfig = {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : true,
  };

  if (typeof src.channelId === 'string' && ID_RE.test(src.channelId)) {
    out.channelId = src.channelId;
  }

  if (src.channels && typeof src.channels === 'object' && !Array.isArray(src.channels)) {
    const mapped: Partial<Record<LogCategory, string>> = {};
    for (const cat of LOG_CATEGORIES) {
      const val = (src.channels as Record<string, unknown>)[cat];
      if (typeof val === 'string' && ID_RE.test(val)) {
        mapped[cat] = val;
      }
    }
    if (Object.keys(mapped).length > 0) {
      out.channels = mapped;
    }
  }

  if (Array.isArray(src.disabled)) {
    const seen = new Set<LogCategory>();
    const list: LogCategory[] = [];
    for (const item of src.disabled) {
      if (typeof item !== 'string' || !CATEGORY_SET.has(item)) continue;
      const cat = item as LogCategory;
      if (seen.has(cat)) continue;
      seen.add(cat);
      list.push(cat);
    }
    if (list.length > 0) {
      out.disabled = list;
    }
  }

  if (Array.isArray(src.ignoredChannels)) {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of src.ignoredChannels) {
      if (typeof item !== 'string' || !ID_RE.test(item) || seen.has(item)) continue;
      seen.add(item);
      list.push(item);
      if (list.length >= MAX_IGNORED_LOG_CHANNELS) break;
    }
    if (list.length > 0) {
      out.ignoredChannels = list;
    }
  }

  if (typeof src.ignoreBots === 'boolean') {
    out.ignoreBots = src.ignoreBots;
  }

  const hasAnyChannel = Boolean(out.channelId) || Boolean(out.channels && Object.keys(out.channels).length > 0);
  if (!hasAnyChannel && !out.disabled && !out.ignoredChannels && out.ignoreBots === undefined && out.enabled) {
    return undefined;
  }

  return out;
}

export function resolveLogChannel(
  config: GuildLogsConfig | undefined,
  category: LogCategory,
): string | undefined {
  if (!config || !config.enabled) return undefined;
  if (config.disabled?.includes(category)) return undefined;
  return config.channels?.[category] ?? config.channelId;
}

export function isLogChannel(config: GuildLogsConfig | undefined, channelId: string | null | undefined): boolean {
  if (!config || !channelId) return false;
  if (config.channelId === channelId) return true;
  if (!config.channels) return false;
  for (const cat of LOG_CATEGORIES) {
    if (config.channels[cat] === channelId) return true;
  }
  return false;
}

export async function guildLogsConfig(
  guildID: string | null | undefined,
): Promise<GuildLogsConfig | undefined> {
  if (!guildID) return undefined;
  if (cache.has(guildID)) {
    const hit = cache.get(guildID)!;
    cache.delete(guildID);
    cache.set(guildID, hit);
    return hit ?? undefined;
  }
  const active = store;
  if (!active) return undefined;
  const pending = inFlight.get(guildID);
  if (pending) return pending;

  const lookupEpoch = epoch;
  const task = (async () => {
    const stored = active.readVariable
      ? await active.readVariable(variableKey(guildID), Date.now)
      : await active.read((state) => state.variables[variableKey(guildID)]);
    const resolved = normalizeGuildLogsConfig(stored);
    if (epoch === lookupEpoch) writeCache(guildID, resolved ?? null);
    return resolved;
  })().finally(() => {
    if (inFlight.get(guildID) === task) inFlight.delete(guildID);
  });
  inFlight.set(guildID, task);
  return task;
}

export function setGuildLogsCache(guildID: string, config: GuildLogsConfig | undefined): void {
  epoch += 1;
  writeCache(guildID, config ? (normalizeGuildLogsConfig(config) ?? null) : null);
}

export function clearGuildLogsCache(): void {
  epoch += 1;
  cache.clear();
}
