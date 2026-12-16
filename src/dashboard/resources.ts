import type { Payload } from 'yuzuha';
import { loadAiConfig, summarizeAiProviders } from '../ai/config.js';
import { readGuildMemos } from '../ai/memory.js';
import { guildAiConfig } from '../guild-ai.js';
import { guildAutorole } from '../guild-autorole.js';
import { guildLogsConfig } from '../guild-logs.js';
import { guildNewbieRole } from '../guild-newbie.js';
import { guildPrefix } from '../guild-prefix.js';
import { prefix } from '../prefix.js';
import { shortModelName } from '../metrics.js';
import { listGuildNewbieExpirations } from '../newbie-role.js';
import { getFluxerApiBase } from './env.js';
import {
  ID_RE,
  type BotBridge,
  type DashboardBotInfo,
  type DashboardChannel,
  type DashboardGuildSummary,
  type DashboardRole,
  type GuildResourcesResult,
} from './types.js';

const GUILD_RESOURCES_TTL_MS = 45_000;
const MAX_GUILD_RESOURCES_CACHE = 500;

type AsyncEntry<T> = {
  expiresAt: number;
  task: Promise<T>;
};

const guildResources = new WeakMap<BotBridge, Map<string, AsyncEntry<GuildResourcesResult>>>();
const botInfoEntries = new WeakMap<BotBridge, AsyncEntry<DashboardBotInfo | null>>();
const botGuildIdEntries = new WeakMap<BotBridge, AsyncEntry<Set<string> | null>>();

export function buildAiRuntimeSummary() {
  const cfg = loadAiConfig();
  return {
    enabled: cfg.enabled,
    accountsCount: cfg.credentials.length,
    providers: summarizeAiProviders(cfg.credentials),
    classifierEnabled: cfg.classifierEnabled,
    models: {
      ultraFast: shortModelName(cfg.models.ultra_fast),
      fast: shortModelName(cfg.models.fast),
      agent: shortModelName(cfg.models.agent),
      deep: shortModelName(cfg.models.deep),
      fallback: shortModelName(cfg.models.fallback),
      classifier: shortModelName(cfg.classifierModel),
    },
  };
}

function normalizeChannels(raw: unknown): DashboardChannel[] {
  if (!Array.isArray(raw)) return [];
  const categories = new Map<string, { name: string; position: number }>();
  for (const item of raw) {
    if (item?.type === 4 && typeof item.name === 'string') {
      categories.set(item.id, { name: item.name.trim(), position: Number(item.position) || 0 });
    }
  }
  const out: DashboardChannel[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const type = typeof rec.type === 'number' && Number.isFinite(rec.type) ? Math.trunc(rec.type) : -1;
    const position =
      typeof rec.position === 'number' && Number.isFinite(rec.position) ? Math.trunc(rec.position) : 0;
    if (!ID_RE.test(id) || !name || seen.has(id)) continue;
    if (type < 0 || type === 4) continue;
    seen.add(id);
    const parent = rec.parentID ?? rec.parentId ?? rec.parent_id;
    const category = typeof parent === 'string' ? categories.get(parent) : undefined;
    out.push({ id, name, type, position,
      ...(category && typeof parent === 'string' ? {
        parentID: parent, category: category.name, categoryPosition: category.position,
      } : {}),
    });
  }
  out.sort((a, b) => (a.categoryPosition ?? -1) - (b.categoryPosition ?? -1)
    || a.position - b.position || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
  return out;
}

function normalizeRoles(raw: unknown): DashboardRole[] {
  if (!Array.isArray(raw)) return [];
  const out: DashboardRole[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const color =
      typeof rec.color === 'number' && Number.isFinite(rec.color) ? Math.trunc(rec.color) : 0;
    const position =
      typeof rec.position === 'number' && Number.isFinite(rec.position) ? Math.trunc(rec.position) : 0;
    const managed = Boolean(rec.managed);
    if (!ID_RE.test(id) || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, color, position, managed,
      ...(rec.hoist === true ? { hoist: true } : {}),
      ...(typeof rec.category === 'string' ? { category: rec.category.trim() } : {}),
    });
  }
  out.sort((a, b) => b.position - a.position || a.name.localeCompare(b.name));
  return out;
}

async function fetchRestGuildResource(
  guildId: string,
  kind: 'channels' | 'roles',
): Promise<{ ok: boolean; items: unknown[] }> {
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return { ok: false, items: [] };
  try {
    const res = await fetch(`${getFluxerApiBase()}/guilds/${guildId}/${kind}`, {
      headers: { authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, items: [] };
    const data = (await res.json()) as unknown;
    return { ok: Array.isArray(data), items: Array.isArray(data) ? data : [] };
  } catch {
    return { ok: false, items: [] };
  }
}

export function fetchGuildResources(bridge: BotBridge, guildId: string): Promise<GuildResourcesResult> {
  let cache = guildResources.get(bridge);
  if (!cache) {
    cache = new Map();
    guildResources.set(bridge, cache);
  }
  const hit = cache.get(guildId);
  if (hit && hit.expiresAt > Date.now()) return hit.task;
  cache.delete(guildId);
  if (cache.size >= MAX_GUILD_RESOURCES_CACHE) cache.delete(cache.keys().next().value!);

  const entry: AsyncEntry<GuildResourcesResult> = {
    expiresAt: Infinity,
    task: Promise.all([load('channels'), load('roles')]).then(([channels, roles]) => {
      if (channels.ok && roles.ok) entry.expiresAt = Date.now() + GUILD_RESOURCES_TTL_MS;
      else if (cache.get(guildId) === entry) cache.delete(guildId);
      const allChannels = normalizeChannels(channels.items);
      const allRoles = normalizeRoles(roles.items);
      const textChannel = (item: DashboardChannel) => item.type === 0 || item.type === 5;
      const assignable = (item: DashboardRole) => item.id !== guildId && item.name !== '@everyone' && !item.managed;
      return {
        channels: allChannels.filter(textChannel),
        roles: allRoles.filter(assignable),
        unavailableChannels: allChannels.filter((item) => !textChannel(item)),
        unavailableRoles: allRoles.filter((item) => !assignable(item)),
      };
    }).catch((error) => {
      if (cache.get(guildId) === entry) cache.delete(guildId);
      throw error;
    }),
  };
  cache.set(guildId, entry);
  return entry.task;

  async function load(kind: 'channels' | 'roles'): Promise<{ ok: boolean; items: unknown[] }> {
    try {
      const list = kind === 'channels'
        ? await bridge.listChannels?.(guildId)
        : await bridge.listRoles?.(guildId);
      if (Array.isArray(list)) return { ok: true, items: list };
    } catch {
      // REST fallback below.
    }
    return fetchRestGuildResource(guildId, kind);
  }
}

export async function sendTestLogMessage(
  bridge: BotBridge,
  channelId: string,
  payload: Payload,
): Promise<boolean> {
  if (bridge.sendMessage) {
    try {
      await bridge.sendMessage(channelId, payload);
      return true;
    } catch {
      return false;
    }
  }
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return false;
  try {
    const res = await fetch(`${getFluxerApiBase()}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        authorization: `Bot ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function readGuildConfigPayload(guildId: string) {
  const [prefixValue, ai, autorole, newbie, logs, pendingExpirations, guildMemos] = await Promise.all([
    guildPrefix(guildId),
    guildAiConfig(guildId),
    guildAutorole(guildId),
    guildNewbieRole(guildId),
    guildLogsConfig(guildId),
    listGuildNewbieExpirations(guildId),
    readGuildMemos(guildId),
  ]);
  return {
    guildId,
    prefix: prefixValue ?? prefix(),
    ai: ai ?? {},
    autorole: autorole ?? {},
    newbie: newbie ?? null,
    logs: logs ?? null,
    pendingNewbies: {
      count: pendingExpirations.length,
      entries: pendingExpirations.slice(0, 20).map((entry) => ({
        userId: entry.userId,
        roleId: entry.roleId,
        expiresAt: entry.expiresAt,
      })),
    },
    guildMemos,
    aiRuntime: buildAiRuntimeSummary(),
  };
}

function readBotResource<T>(
  bridge: BotBridge,
  cache: WeakMap<BotBridge, AsyncEntry<T | null>>,
  path: string,
  ttl: number,
  parse: (raw: unknown) => T | null,
): Promise<T | null> {
  const hit = cache.get(bridge);
  if (hit && hit.expiresAt > Date.now()) return hit.task;
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return Promise.resolve(null);
  const entry: AsyncEntry<T | null> = {
    expiresAt: Infinity,
    task: fetch(`${getFluxerApiBase()}/users/@me${path}`, {
      headers: { authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(10_000),
    })
      .then(async (res) => (res.ok ? parse(await res.json()) : null))
      .catch(() => null)
      .then((value) => {
        if (value !== null) entry.expiresAt = Date.now() + ttl;
        else if (cache.get(bridge) === entry) cache.delete(bridge);
        return value;
      }),
  };
  cache.set(bridge, entry);
  return entry.task;
}

export function fetchBotInfo(bridge: BotBridge): Promise<DashboardBotInfo | null> {
  try {
    const live = bridge.getBotUser?.();
    if (live?.id && live.username) return Promise.resolve(live);
  } catch {
    // Fallback to REST lookup below.
  }
  return readBotResource(bridge, botInfoEntries, '', 5 * 60_000, (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const data = raw as { id?: unknown; username?: unknown };
    return typeof data.id === 'string' && data.id.length > 0 && typeof data.username === 'string' && data.username.length > 0
      ? { id: data.id, username: data.username }
      : null;
  });
}

function fetchBotGuildIds(bridge: BotBridge): Promise<Set<string> | null> {
  return readBotResource(bridge, botGuildIdEntries, '/guilds', 60_000, (raw) => {
    if (!Array.isArray(raw)) return null;
    const ids = new Set<string>();
    for (const guild of raw) {
      if (!guild || typeof guild !== 'object') return null;
      const id = (guild as { id?: unknown }).id;
      if (typeof id !== 'string' || !ID_RE.test(id)) return null;
      ids.add(id);
    }
    return ids;
  });
}

function safeGatewayHasGuild(bridge: BotBridge, guildId: string): boolean {
  if (!bridge.hasGuild) return false;
  try {
    return Boolean(bridge.hasGuild(guildId));
  } catch {
    return false;
  }
}

export async function resolveBotPresence(
  bridge: BotBridge,
  guilds: readonly DashboardGuildSummary[],
): Promise<DashboardGuildSummary[]> {
  const gatewayPresence = guilds.map((guild) => safeGatewayHasGuild(bridge, guild.id));
  if (gatewayPresence.every(Boolean)) {
    return guilds.map((guild) => ({ ...guild, botPresent: true }));
  }
  const restIds = await fetchBotGuildIds(bridge);
  return guilds.map((guild, index) => ({
    ...guild,
    botPresent: gatewayPresence[index] || (restIds?.has(guild.id) ?? false),
  }));
}

