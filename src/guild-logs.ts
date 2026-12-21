import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';

const ID_RE = /^\d+$/;

export const MAX_IGNORED_LOG_CHANNELS = 30;

export const SERVER_LOG_CATEGORIES = ['channels', 'permissions', 'roles', 'invites', 'webhooks', 'expressions'] as const;
export const OPT_IN_LOG_CATEGORIES = ['reactions', 'automation', 'tickets', 'deletions'] as const;
export const LOG_CATEGORIES = ['messages', 'members', 'moderation', 'server', 'voice', ...SERVER_LOG_CATEGORIES, ...OPT_IN_LOG_CATEGORIES] as const;
export type LogCategory = (typeof LOG_CATEGORIES)[number];

export const LOG_CATEGORY_LABELS: Readonly<Record<LogCategory, string>> = Object.freeze({
  messages: 'Mensagens',
  members: 'Membros',
  moderation: 'Moderação',
  server: 'Servidor',
  voice: 'Voz',
  channels: 'Canais',
  permissions: 'Permissões',
  roles: 'Cargos',
  invites: 'Convites',
  webhooks: 'Webhooks',
  expressions: 'Emojis e figurinhas',
  deletions: 'Auditoria de exclusões',
  reactions: 'Reações',
  automation: 'Automações',
  tickets: 'Tickets',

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

  if (!out.channelId && !out.channels && !out.disabled && !out.ignoredChannels && out.ignoreBots === undefined && out.enabled) {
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
  const dedicated = config.channels?.[category];
  if (dedicated) return dedicated;
  if (OPT_IN_LOG_CATEGORIES.some(id => id === category)) return undefined;
  if (SERVER_LOG_CATEGORIES.some(id => id === category)) return resolveLogChannel(config, 'server');
  return config.channelId;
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

const logsStore = createGuildVariableStore<GuildLogsConfig>({
  name: 'logs',
  normalize: normalizeGuildLogsConfig,
});

export function bindGuildLogs(next: Store | undefined): void {
  logsStore.bind(next);
}

export function guildLogsConfig(
  guildID: string | null | undefined,
): Promise<GuildLogsConfig | undefined> {
  return logsStore.read(guildID);
}

export function setGuildLogsCache(guildID: string, config: GuildLogsConfig | undefined): void {
  logsStore.setCache(guildID, config ? normalizeGuildLogsConfig(config) : undefined);
}

export function clearGuildLogsCache(): void {
  logsStore.clearCache();
}
