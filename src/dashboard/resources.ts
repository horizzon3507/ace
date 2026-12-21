import { metricsConfig } from '../guild-metrics.js';
import { metricsOff } from '../metrics-model.js';
import { activityConfig } from '../activity-roles.js';
import type { Payload } from 'yuzuha';
import { aiProviderNames, loadAiConfig, summarizeAiProviders } from '../ai/config.js';
import { readGuildMemos } from '../ai/memory.js';
import { guildAiConfig } from '../guild-ai.js';
import { guildAutorole } from '../guild-autorole.js';
import { guildLogsConfig } from '../guild-logs.js';
import { guildNewbieRole } from '../guild-newbie.js';
import { guildReactionRoles } from '../guild-reaction-roles.js';
import { acceptsTextMessages } from '../channel-types.js';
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
const channelNames = new Intl.Collator('pt-BR', { numeric: true });

function compareChannels(a: DashboardChannel, b: DashboardChannel): number {
  return (a.categoryPosition ?? -1) - (b.categoryPosition ?? -1)
    || a.position - b.position || channelNames.compare(a.name, b.name);
}

function compareRoles(a: DashboardRole, b: DashboardRole): number {
  return b.position - a.position || a.name.localeCompare(b.name);
}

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
    providerLabel: aiProviderNames(cfg.credentials),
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

function normalizeChannels(raw: unknown, result: GuildResourcesResult): void {
  if (!Array.isArray(raw)) return;
  const categories = new Map<string, { name: string; position: number }>();
  for (const item of raw) {
    if (item?.type === 4 && typeof item.name === 'string') {
      categories.set(item.id, { name: item.name.trim(), position: Number(item.position) || 0 });
    }
  }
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
    const out = acceptsTextMessages(type) ? result.channels : result.unavailableChannels;
    out.push({ id, name, type, position,
      ...(category && typeof parent === 'string' ? {
        parentID: parent, category: category.name, categoryPosition: category.position,
      } : {}),
    });
  }
  result.channels.sort(compareChannels);
  result.unavailableChannels.sort(compareChannels);
}

function normalizeRoles(raw: unknown, guildId: string, result: GuildResourcesResult): void {
  if (!Array.isArray(raw)) return;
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
    const out = id === guildId || name === '@everyone' || managed ? result.unavailableRoles : result.roles;
    out.push({ id, name, color, position, managed,
      ...(rec.hoist === true ? { hoist: true } : {}),
      ...(typeof rec.category === 'string' ? { category: rec.category.trim() } : {}),
    });
  }
  result.roles.sort(compareRoles);
  result.unavailableRoles.sort(compareRoles);
}

async function fetchRestGuildResource(
  guildId: string,
  kind: 'channels' | 'roles',
): Promise<unknown[] | undefined> {
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return undefined;
  try {
    const res = await fetch(`${getFluxerApiBase()}/guilds/${guildId}/${kind}`, {
      headers: { authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return undefined;
    const data = await res.json();
    return Array.isArray(data) ? data : undefined;
  } catch {
    return undefined;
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
      const result: GuildResourcesResult = { channels: [], roles: [], unavailableChannels: [], unavailableRoles: [] };
      normalizeChannels(channels, result);
      normalizeRoles(roles, guildId, result);
      if (channels && roles) entry.expiresAt = Date.now() + GUILD_RESOURCES_TTL_MS;
      else if (cache.get(guildId) === entry) cache.delete(guildId);
      return result;
    }).catch((error) => {
      if (cache.get(guildId) === entry) cache.delete(guildId);
      throw error;
    }),
  };
  cache.set(guildId, entry);
  return entry.task;

  async function load(kind: 'channels' | 'roles'): Promise<unknown[] | undefined> {
    try {
      const list = kind === 'channels'
        ? await bridge.listChannels?.(guildId)
        : await bridge.listRoles?.(guildId);
      if (Array.isArray(list)) return list;
    } catch {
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
  const [prefixValue, ai, autorole, activityRoles, metrics, newbie, logs, reactionRoles, pendingExpirations, guildMemos] = await Promise.all([
    guildPrefix(guildId),
    guildAiConfig(guildId),
    guildAutorole(guildId),
    activityConfig.read(guildId),
    metricsConfig.read(guildId),
    guildNewbieRole(guildId),
    guildLogsConfig(guildId),
    guildReactionRoles(guildId),
    listGuildNewbieExpirations(guildId),
    readGuildMemos(guildId),
  ]);
  return {
    guildId,
    prefix: prefixValue ?? prefix(),
    ai: ai ?? {},
    autorole: autorole ?? {},
    metrics: metrics ?? metricsOff,
    activityRoles: activityRoles ?? [],
    newbie: newbie ?? null,
    logs: logs ?? null,
    reactionRoles: reactionRoles ?? { messages: {} },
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

export async function hasLiveBotPresence(bridge: BotBridge, guildId: string): Promise<boolean> {
  return safeGatewayHasGuild(bridge, guildId) || (await fetchBotGuildIds(bridge))?.has(guildId) === true;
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

