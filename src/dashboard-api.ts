import crypto from 'node:crypto';
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { embed, type JsonValue, type Payload, type Store } from 'yuzuha';
import { loadAiConfig } from './ai/config.js';
import { clearGuildMemos, readGuildMemos } from './ai/memory.js';
import { brand } from './brand.js';
import { emoji } from './emoji.js';
import {
  guildAiConfig,
  normalizeGuildAiConfig,
  setGuildAiCache,
  type GuildAiConfig,
} from './guild-ai.js';
import {
  guildAutorole,
  setGuildAutoroleCache,
  type AutoroleCategory,
  type AutoroleConfig,
} from './guild-autorole.js';
import {
  guildLogsConfig,
  normalizeGuildLogsConfig,
  resolveLogChannel,
  setGuildLogsCache,
  type GuildLogsConfig,
} from './guild-logs.js';
import {
  guildNewbieRole,
  normalizeNewbieRoleConfig,
  setGuildNewbieCache,
  type NewbieRoleConfig,
} from './guild-newbie.js';
import { guildPrefix, setGuildPrefixCache } from './guild-prefix.js';
import { shortModelName } from './metrics.js';
import { listGuildNewbieExpirations } from './newbie-role.js';
import { readPackageVersion } from './version.js';

const APP_VERSION = readPackageVersion('package.json', '0.0.0');
const DEFAULT_CLIENT_ID = '1565400101596172288';
const DEFAULT_PORT = 3480;
const SESSION_COOKIE = 'ace_session';
const STATE_COOKIE = 'ace_oauth_state';
const SESSION_TTL_MS = 24 * 60 * 60_000;
const MAX_SESSIONS = 1_000;
const MAX_PREFIX_LEN = 16;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 40;
const GUILD_RESOURCES_TTL_MS = 45_000;
const MAX_GUILD_RESOURCES_CACHE = 500;
const MANAGE_GUILD = 0x20n;
const ADMINISTRATOR = 0x8n;
const ID_RE = /^\d+$/;
const WHITESPACE_RE = /\s/;
const SAFE_HOST_RE = /^[a-z0-9.\-:\[\]]+$/i;

const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
});

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: IncomingMessage, bucketKey: string): boolean {
  const now = Date.now();
  const ip =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const key = `${bucketKey}:${ip}`;
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (rateBuckets.size > 2_000) rateBuckets.clear();
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function pruneSessions(): void {
  const now = Date.now();
  for (const [sid, rec] of sessions) {
    if (rec.expiresAt <= now) sessions.delete(sid);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (!oldest) break;
    sessions.delete(oldest);
  }
}

function getFluxerWebBase(): string {
  return (process.env.FLUXER_WEB_BASE || 'https://web.fluxer.app').replace(/\/+$/, '');
}

function getFluxerApiBase(): string {
  return (process.env.FLUXER_API_BASE || 'https://api.fluxer.app/v1').replace(/\/+$/, '');
}

function getFluxerCdnBase(): string {
  return (process.env.FLUXER_CDN_BASE || 'https://fluxerusercontent.com').replace(/\/+$/, '');
}

function buildAvatarUrl(userId: string, hash?: string | null): string | null {
  if (!hash) return null;
  const ext = hash.startsWith('a_') ? 'gif' : 'png';
  return `${getFluxerCdnBase()}/avatars/${userId}/${hash}.${ext}?size=128`;
}

function buildGuildIconUrl(guildId: string, hash?: string | null): string | null {
  if (!hash) return null;
  const ext = hash.startsWith('a_') ? 'gif' : 'png';
  return `${getFluxerCdnBase()}/icons/${guildId}/${hash}.${ext}?size=128`;
}

export type DashboardUser = {
  id: string;
  username: string;
  discriminator: string | null;
  globalName: string | null;
  avatarUrl: string | null;
};

export type DashboardGuildSummary = {
  id: string;
  name: string;
  iconUrl: string | null;
  botPresent: boolean;
};

export type DashboardBotInfo = {
  id: string;
  username: string;
};

export type DashboardChannel = {
  id: string;
  name: string;
  type: number;
  position: number;
};

export type DashboardRole = {
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
};

export type DashboardBotStatus = {
  guilds: number;
  ping: number | null;
  commandsCount: number;
};

export type DashboardApiStatus = {
  enabled: boolean;
  running: boolean;
  port: number;
  oauthConfigured: boolean;
};

type GuildResourcesResult = {
  channels: DashboardChannel[];
  roles: DashboardRole[];
};

type SessionRecord = {
  id: string;
  user: DashboardUser;
  guilds: DashboardGuildSummary[];
  expiresAt: number;
};

export type BotBridge = {
  readonly store: Store;
  readonly hasGuild?: (guildID: string) => boolean;
  readonly getBotUser?: () => DashboardBotInfo | null;
  readonly listChannels?: (guildID: string) => Promise<readonly DashboardChannel[]>;
  readonly listRoles?: (guildID: string) => Promise<readonly DashboardRole[]>;
  readonly sendMessage?: (channelID: string, payload: Payload) => Promise<unknown>;
  readonly getStatus?: () => DashboardBotStatus;
};

const sessions = new Map<string, SessionRecord>();
let activeServer: Server | undefined;
let activePort: number | undefined;
let botGuildIdsCache: { ids: Set<string>; expiresAt: number } | undefined;
let botInfoCache: { info: DashboardBotInfo | null; expiresAt: number } | undefined;
const guildResourcesCache = new Map<string, { data: GuildResourcesResult; expiresAt: number }>();

function buildAiRuntimeSummary() {
  const cfg = loadAiConfig();
  return {
    enabled: cfg.enabled,
    accountsCount: cfg.credentials.length,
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
    if (type !== 0 && type !== 5) continue;
    seen.add(id);
    out.push({ id, name, type, position });
  }
  out.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  return out;
}

function normalizeRoles(raw: unknown, guildId: string): DashboardRole[] {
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
    if (id === guildId || name === '@everyone' || managed) continue;
    seen.add(id);
    out.push({ id, name, color, position, managed });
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
    });
    if (!res.ok) return { ok: false, items: [] };
    const data = (await res.json()) as unknown;
    return { ok: true, items: Array.isArray(data) ? data : [] };
  } catch {
    return { ok: false, items: [] };
  }
}

async function fetchGuildResources(bridge: BotBridge, guildId: string): Promise<GuildResourcesResult> {
  const now = Date.now();
  const cached = guildResourcesCache.get(guildId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const loadChannels = async (): Promise<{ ok: boolean; items: DashboardChannel[] }> => {
    if (bridge.listChannels) {
      try {
        const list = await bridge.listChannels(guildId);
        return { ok: true, items: normalizeChannels(list) };
      } catch {
        // Fallback to Fluxer REST below.
      }
    }
    const rest = await fetchRestGuildResource(guildId, 'channels');
    return { ok: rest.ok, items: normalizeChannels(rest.items) };
  };

  const loadRoles = async (): Promise<{ ok: boolean; items: DashboardRole[] }> => {
    if (bridge.listRoles) {
      try {
        const list = await bridge.listRoles(guildId);
        return { ok: true, items: normalizeRoles(list, guildId) };
      } catch {
        // Fallback to Fluxer REST below.
      }
    }
    const rest = await fetchRestGuildResource(guildId, 'roles');
    return { ok: rest.ok, items: normalizeRoles(rest.items, guildId) };
  };

  const [channelsRes, rolesRes] = await Promise.all([loadChannels(), loadRoles()]);
  const data: GuildResourcesResult = {
    channels: channelsRes.items,
    roles: rolesRes.items,
  };

  if (channelsRes.ok || rolesRes.ok) {
    if (guildResourcesCache.size >= MAX_GUILD_RESOURCES_CACHE) {
      const oldest = guildResourcesCache.keys().next().value;
      if (oldest !== undefined) guildResourcesCache.delete(oldest);
    }
    guildResourcesCache.set(guildId, { data, expiresAt: now + GUILD_RESOURCES_TTL_MS });
  }

  return data;
}

async function sendTestLogMessage(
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
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function readGuildConfigPayload(guildId: string) {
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
    prefix: prefixValue ?? 'a.',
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

async function fetchBotInfo(bridge: BotBridge): Promise<DashboardBotInfo | null> {
  try {
    const live = bridge.getBotUser?.();
    if (live?.id && live.username) return live;
  } catch {
    // Fallback to REST lookup below.
  }
  const now = Date.now();
  if (botInfoCache && botInfoCache.expiresAt > now) {
    return botInfoCache.info;
  }
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const res = await fetch(`${getFluxerApiBase()}/users/@me`, {
      headers: { authorization: `Bot ${token}` },
    });
    if (!res.ok) return botInfoCache?.info ?? null;
    const data = (await res.json()) as { id?: string; username?: string };
    const info = data.id && data.username ? { id: data.id, username: data.username } : null;
    botInfoCache = { info, expiresAt: now + 5 * 60_000 };
    return info;
  } catch {
    return botInfoCache?.info ?? null;
  }
}

async function fetchBotGuildIds(): Promise<Set<string>> {
  const now = Date.now();
  if (botGuildIdsCache && botGuildIdsCache.expiresAt > now) {
    return botGuildIdsCache.ids;
  }
  const token = process.env.FLUXER_BOT_TOKEN?.trim();
  if (!token) return new Set();
  try {
    const res = await fetch(`${getFluxerApiBase()}/users/@me/guilds`, {
      headers: { authorization: `Bot ${token}` },
    });
    if (!res.ok) return botGuildIdsCache?.ids ?? new Set();
    const list = (await res.json()) as { id?: string }[];
    const ids = new Set(
      (Array.isArray(list) ? list : [])
        .map((g) => g.id)
        .filter((id): id is string => typeof id === 'string' && ID_RE.test(id)),
    );
    botGuildIdsCache = { ids, expiresAt: now + 60_000 };
    return ids;
  } catch {
    return botGuildIdsCache?.ids ?? new Set();
  }
}

function safeGatewayHasGuild(bridge: BotBridge, guildId: string): boolean {
  if (!bridge.hasGuild) return false;
  try {
    return Boolean(bridge.hasGuild(guildId));
  } catch {
    return false;
  }
}

async function resolveBotPresence(
  bridge: BotBridge,
  guilds: readonly DashboardGuildSummary[],
): Promise<DashboardGuildSummary[]> {
  const restIds = await fetchBotGuildIds();
  return guilds.map((g) => ({
    ...g,
    botPresent: safeGatewayHasGuild(bridge, g.id) || restIds.has(g.id),
  }));
}

function getClientId(): string {
  return process.env.FLUXER_CLIENT_ID?.trim() || DEFAULT_CLIENT_ID;
}

function getClientSecret(): string {
  return process.env.FLUXER_CLIENT_SECRET?.trim() || '';
}

function sanitizeProto(raw?: string): 'http' | 'https' {
  const first = raw?.split(',')[0]?.trim().toLowerCase();
  return first === 'https' ? 'https' : 'http';
}

function sanitizeHost(raw?: string): string | null {
  const first = raw?.split(',')[0]?.trim();
  if (!first || !SAFE_HOST_RE.test(first)) return null;
  return first;
}

function getWebOrigin(req?: IncomingMessage): string {
  const configured = process.env.ACE_DASHBOARD_WEB_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (req) {
    const proto = sanitizeProto(req.headers['x-forwarded-proto'] as string | undefined);
    const host =
      sanitizeHost(req.headers['x-forwarded-host'] as string | undefined) ||
      sanitizeHost(req.headers.host);
    if (host) return `${proto}://${host}`;
  }
  return 'http://localhost:5173';
}

function getRedirectUri(req: IncomingMessage): string {
  const configured = process.env.FLUXER_REDIRECT_URI?.trim();
  if (configured) return configured;
  const proto = sanitizeProto(req.headers['x-forwarded-proto'] as string | undefined);
  const host =
    sanitizeHost(req.headers['x-forwarded-host'] as string | undefined) ||
    sanitizeHost(req.headers.host) ||
    `localhost:${DEFAULT_PORT}`;
  return `${proto}://${host}/api/auth/callback`;
}

function isSecureRequest(req: IncomingMessage): boolean {
  if (sanitizeProto(req.headers['x-forwarded-proto'] as string | undefined) === 'https') {
    return true;
  }
  return getWebOrigin(req).startsWith('https://');
}

function isSameOriginMutation(req: IncomingMessage): boolean {
  const expected = getWebOrigin(req);
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim().replace(/\/+$/, '') === expected;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin === expected;
    } catch {
      return false;
    }
  }
  return false;
}

function parseCookies(req: IncomingMessage): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      continue;
    }
  }
  return out;
}

function sendJson(res: ServerResponse, status: number, body: unknown, extraHeaders?: Record<string, string | string[]>): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendRedirect(res: ServerResponse, location: string, cookies?: string[]): void {
  const headers: Record<string, string | string[]> = {
    ...SECURITY_HEADERS,
    location,
    'cache-control': 'no-store',
  };
  if (cookies && cookies.length > 0) headers['set-cookie'] = cookies;
  res.writeHead(302, headers);
  res.end();
}

function cookieHeader(name: string, value: string, maxAgeSec: number, secure = false): string {
  const securePart = secure ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${securePart}; Max-Age=${maxAgeSec}`;
}

function readSession(req: IncomingMessage): SessionRecord | null {
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE];
  if (!sid) return null;
  const record = sessions.get(sid);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return record;
}

function canManageGuild(
  raw: {
    owner?: boolean;
    owner_id?: string | null;
    permissions?: string | number | null;
    permissions_new?: string | number | null;
  },
  userId?: string,
): boolean {
  if (raw.owner) return true;
  if (userId && raw.owner_id && raw.owner_id === userId) return true;
  const rawPerms = raw.permissions ?? raw.permissions_new;
  if (rawPerms === undefined || rawPerms === null) return false;
  try {
    const bits = BigInt(rawPerms);
    return (bits & ADMINISTRATOR) !== 0n || (bits & MANAGE_GUILD) !== 0n;
  } catch {
    return false;
  }
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > 64 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

async function writeVariable(store: Store, key: string, value: unknown): Promise<void> {
  const jsonValue = value as JsonValue | undefined;
  if (store.updateVariables) {
    await store.updateVariables((variables) => {
      if (jsonValue === undefined) variables.delete(key);
      else variables.set(key, jsonValue, null);
    });
    return;
  }
  await store.update((state) => {
    if (jsonValue === undefined) delete state.variables[key];
    else state.variables[key] = jsonValue;
  });
}

function normalizeAutoroleInput(raw: unknown): AutoroleConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: AutoroleConfig = {};
  for (const cat of ['all', 'user', 'app'] as const satisfies readonly AutoroleCategory[]) {
    const val = src[cat];
    if (val === 'off') {
      out[cat] = 'off';
    } else if (Array.isArray(val)) {
      const ids = val.filter((item): item is string => typeof item === 'string' && ID_RE.test(item)).slice(0, 15);
      if (ids.length > 0) out[cat] = ids;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

async function handleRequest(req: IncomingMessage, res: ServerResponse, bridge: BotBridge): Promise<void> {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET' && pathname === '/api/status') {
    let status: DashboardBotStatus = { guilds: 0, ping: null, commandsCount: 0 };
    try {
      const live = bridge.getStatus?.();
      if (live) {
        status = {
          guilds:
            typeof live.guilds === 'number' && Number.isFinite(live.guilds)
              ? Math.max(0, Math.trunc(live.guilds))
              : 0,
          ping:
            typeof live.ping === 'number' && Number.isFinite(live.ping) && live.ping >= 0
              ? Math.round(live.ping)
              : null,
          commandsCount:
            typeof live.commandsCount === 'number' && Number.isFinite(live.commandsCount)
              ? Math.max(0, Math.trunc(live.commandsCount))
              : 0,
        };
      }
    } catch {
      // Keep zeroed fallback on unexpected hook failure.
    }

    sendJson(res, 200, {
      online: true,
      version: APP_VERSION,
      uptimeSec: Math.floor(process.uptime()),
      guilds: status.guilds,
      ping: status.ping,
      commandsCount: status.commandsCount,
      ai: buildAiRuntimeSummary(),
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/me') {
    const configured = Boolean(getClientSecret());
    const [session, bot] = [readSession(req), await fetchBotInfo(bridge)];
    if (!session) {
      sendJson(res, 200, {
        configured,
        authenticated: false,
        clientId: getClientId(),
        redirectUri: getRedirectUri(req),
        bot,
        user: null,
        guilds: [],
      });
      return;
    }
    const guilds = await resolveBotPresence(bridge, session.guilds);
    sendJson(res, 200, {
      configured,
      authenticated: true,
      clientId: getClientId(),
      redirectUri: getRedirectUri(req),
      bot,
      user: session.user,
      guilds,
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/login') {
    if (!checkRateLimit(req, 'auth')) {
      sendJson(res, 429, { error: 'Muitas tentativas. Tente novamente em instantes.' });
      return;
    }
    const secret = getClientSecret();
    if (!secret) {
      sendRedirect(res, `${getWebOrigin(req)}/#/dashboard?auth_error=missing_secret`);
      return;
    }
    const state = crypto.randomBytes(24).toString('base64url');
    const redirectUri = getRedirectUri(req);
    const authorizeUrl = new URL(`${getFluxerWebBase()}/oauth2/authorize`);
    authorizeUrl.searchParams.set('client_id', getClientId());
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('scope', 'identify guilds');
    authorizeUrl.searchParams.set('state', state);
    sendRedirect(res, authorizeUrl.toString(), [
      cookieHeader(STATE_COOKIE, state, 600, isSecureRequest(req)),
    ]);
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/callback') {
    if (!checkRateLimit(req, 'auth')) {
      sendJson(res, 429, { error: 'Muitas tentativas. Tente novamente em instantes.' });
      return;
    }
    const secret = getClientSecret();
    const webOrigin = getWebOrigin(req);
    const fluxerApiBase = getFluxerApiBase();
    const secure = isSecureRequest(req);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const cookies = parseCookies(req);
    const savedState = cookies[STATE_COOKIE] || '';
    if (!secret || !code || !state || !savedState || !timingSafeStringEqual(savedState, state)) {
      sendRedirect(res, `${webOrigin}/#/dashboard?auth_error=invalid_state`, [
        cookieHeader(STATE_COOKIE, '', 0, secure),
      ]);
      return;
    }

    try {
      const tokenBody = new URLSearchParams({
        client_id: getClientId(),
        client_secret: secret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(req),
      });
      const tokenRes = await fetch(`${fluxerApiBase}/oauth2/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: tokenBody,
      });
      if (!tokenRes.ok) {
        let detail = `HTTP ${tokenRes.status}`;
        try {
          const errBody = (await tokenRes.json()) as { error?: string; error_description?: string; code?: string; message?: string };
          detail = errBody.error_description || errBody.message || errBody.error || errBody.code || detail;
        } catch {
          // Keep HTTP status fallback.
        }
        console.error('[dashboard-oauth] token_exchange failed:', tokenRes.status, detail);
        const errParams = new URLSearchParams({ auth_error: 'token_exchange', auth_detail: detail.slice(0, 180) });
        sendRedirect(res, `${webOrigin}/#/dashboard?${errParams.toString()}`, [
          cookieHeader(STATE_COOKIE, '', 0, secure),
        ]);
        return;
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      const accessToken = tokenData.access_token;
      if (!accessToken) {
        sendRedirect(res, `${webOrigin}/#/dashboard?auth_error=no_token`, [
          cookieHeader(STATE_COOKIE, '', 0, secure),
        ]);
        return;
      }

      const authHeaders = { authorization: `Bearer ${accessToken}` };
      const [userRes, guildsRes] = await Promise.all([
        fetch(`${fluxerApiBase}/users/@me`, { headers: authHeaders }),
        fetch(`${fluxerApiBase}/users/@me/guilds`, { headers: authHeaders }),
      ]);
      if (!userRes.ok || !guildsRes.ok) {
        const detail = `user=${userRes.status} guilds=${guildsRes.status}`;
        console.error('[dashboard-oauth] profile_fetch failed:', detail);
        const errParams = new URLSearchParams({ auth_error: 'profile_fetch', auth_detail: detail });
        sendRedirect(res, `${webOrigin}/#/dashboard?${errParams.toString()}`, [
          cookieHeader(STATE_COOKIE, '', 0, secure),
        ]);
        return;
      }

      const rawUser = (await userRes.json()) as {
        id: string;
        username: string;
        discriminator?: string | null;
        global_name?: string | null;
        avatar?: string | null;
      };
      const rawGuilds = (await guildsRes.json()) as {
        id: string;
        name: string;
        icon?: string | null;
        owner?: boolean;
        owner_id?: string | null;
        permissions?: string | number | null;
        permissions_new?: string | number | null;
      }[];

      const user: DashboardUser = {
        id: rawUser.id,
        username: rawUser.username,
        discriminator: rawUser.discriminator ?? null,
        globalName: rawUser.global_name ?? null,
        avatarUrl: buildAvatarUrl(rawUser.id, rawUser.avatar),
      };

      const rawManageable: DashboardGuildSummary[] = (Array.isArray(rawGuilds) ? rawGuilds : [])
        .filter((g) => canManageGuild(g, rawUser.id))
        .map((g) => ({
          id: g.id,
          name: g.name,
          iconUrl: buildGuildIconUrl(g.id, g.icon),
          botPresent: false,
        }));
      const guilds = await resolveBotPresence(bridge, rawManageable);

      pruneSessions();
      const sid = crypto.randomBytes(32).toString('base64url');
      sessions.set(sid, {
        id: sid,
        user,
        guilds,
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      sendRedirect(res, `${webOrigin}/#/dashboard`, [
        cookieHeader(STATE_COOKIE, '', 0, secure),
        cookieHeader(SESSION_COOKIE, sid, Math.floor(SESSION_TTL_MS / 1000), secure),
      ]);
      return;
    } catch {
      sendRedirect(res, `${webOrigin}/#/dashboard?auth_error=oauth_failed`, [
        cookieHeader(STATE_COOKIE, '', 0, secure),
      ]);
      return;
    }
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { error: 'Origem inválida.' });
      return;
    }
    const session = readSession(req);
    if (session) sessions.delete(session.id);
    sendJson(
      res,
      200,
      { ok: true },
      { 'set-cookie': cookieHeader(SESSION_COOKIE, '', 0, isSecureRequest(req)) },
    );
    return;
  }

  const guildMatch = /^\/api\/guilds\/(\d+)\/config$/.exec(pathname);
  if (guildMatch) {
    const session = readSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    const guildId = guildMatch[1]!;
    const allowed = session.guilds.some((g) => g.id === guildId);
    if (!allowed) {
      sendJson(res, 403, { error: 'Sem permissão para gerenciar este servidor.' });
      return;
    }

    if (method === 'GET') {
      sendJson(res, 200, await readGuildConfigPayload(guildId));
      return;
    }

    if (method === 'PUT') {
      if (!isSameOriginMutation(req)) {
        sendJson(res, 403, { error: 'Origem inválida.' });
        return;
      }
      if (!checkRateLimit(req, 'config_write')) {
        sendJson(res, 429, { error: 'Muitas alterações seguidas. Aguarde alguns segundos.' });
        return;
      }
      let body: Record<string, unknown>;
      try {
        const parsed = await readJsonBody(req);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          sendJson(res, 400, { error: 'Corpo JSON inválido.' });
          return;
        }
        body = parsed as Record<string, unknown>;
      } catch {
        sendJson(res, 400, { error: 'JSON inválido.' });
        return;
      }

      if (typeof body.prefix === 'string') {
        const trimmed = body.prefix.trim().slice(0, MAX_PREFIX_LEN);
        const nextPrefix = !trimmed || trimmed === 'a.' || WHITESPACE_RE.test(trimmed) ? undefined : trimmed;
        await writeVariable(bridge.store, JSON.stringify(['guild', guildId, 'prefix']), nextPrefix);
        setGuildPrefixCache(guildId, nextPrefix);
      }

      if ('ai' in body) {
        const nextAi: GuildAiConfig | undefined = normalizeGuildAiConfig(body.ai);
        await writeVariable(bridge.store, JSON.stringify(['guild', guildId, 'ai_config']), nextAi);
        setGuildAiCache(guildId, nextAi);
      }

      if ('autorole' in body) {
        const nextAutorole = normalizeAutoroleInput(body.autorole);
        await writeVariable(bridge.store, JSON.stringify(['guild', guildId, 'autorole']), nextAutorole);
        setGuildAutoroleCache(guildId, nextAutorole);
      }

      if ('newbie' in body) {
        const nextNewbie: NewbieRoleConfig | undefined =
          body.newbie === null ? undefined : normalizeNewbieRoleConfig(body.newbie);
        await writeVariable(bridge.store, JSON.stringify(['guild', guildId, 'newbie_role']), nextNewbie);
        setGuildNewbieCache(guildId, nextNewbie);
      }

      if ('logs' in body) {
        const nextLogs: GuildLogsConfig | undefined =
          body.logs === null ? undefined : normalizeGuildLogsConfig(body.logs);
        await writeVariable(bridge.store, JSON.stringify(['guild', guildId, 'logs']), nextLogs);
        setGuildLogsCache(guildId, nextLogs);
      }

      sendJson(res, 200, {
        ok: true,
        ...(await readGuildConfigPayload(guildId)),
      });
      return;
    }
  }

  const resourcesMatch = /^\/api\/guilds\/(\d+)\/resources$/.exec(pathname);
  if (resourcesMatch && method === 'GET') {
    const session = readSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    const guildId = resourcesMatch[1]!;
    if (!session.guilds.some((g) => g.id === guildId)) {
      sendJson(res, 403, { error: 'Sem permissão para gerenciar este servidor.' });
      return;
    }
    const resources = await fetchGuildResources(bridge, guildId);
    sendJson(res, 200, resources);
    return;
  }

  const logsTestMatch = /^\/api\/guilds\/(\d+)\/logs\/test$/.exec(pathname);
  if (logsTestMatch && method === 'POST') {
    const session = readSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    const guildId = logsTestMatch[1]!;
    if (!session.guilds.some((g) => g.id === guildId)) {
      sendJson(res, 403, { error: 'Sem permissão para gerenciar este servidor.' });
      return;
    }
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { error: 'Origem inválida.' });
      return;
    }
    if (!checkRateLimit(req, 'logs_test')) {
      sendJson(res, 429, { error: 'Muitos testes seguidos. Aguarde alguns segundos.' });
      return;
    }

    let body: Record<string, unknown> = {};
    try {
      const parsed = await readJsonBody(req);
      if (parsed && (typeof parsed !== 'object' || Array.isArray(parsed))) {
        sendJson(res, 400, { error: 'Corpo JSON inválido.' });
        return;
      }
      if (parsed) body = parsed as Record<string, unknown>;
    } catch {
      sendJson(res, 400, { error: 'JSON inválido.' });
      return;
    }

    const cfg = await guildLogsConfig(guildId);
    const requestedChannel =
      typeof body.channelId === 'string' && ID_RE.test(body.channelId.trim())
        ? body.channelId.trim()
        : undefined;

    if (requestedChannel) {
      const savedMatches =
        cfg?.channelId === requestedChannel ||
        Object.values(cfg?.channels ?? {}).includes(requestedChannel);
      if (!savedMatches) {
        const resources = await fetchGuildResources(bridge, guildId);
        if (resources.channels.length > 0 && !resources.channels.some((c) => c.id === requestedChannel)) {
          sendJson(res, 400, {
            error: 'O canal informado não pertence a este servidor ou não aceita mensagens de texto.',
          });
          return;
        }
      }
    }

    const targetChannel =
      requestedChannel ??
      resolveLogChannel(cfg, 'moderation') ??
      resolveLogChannel(cfg, 'messages') ??
      resolveLogChannel(cfg, 'members') ??
      resolveLogChannel(cfg, 'server') ??
      resolveLogChannel(cfg, 'voice') ??
      cfg?.channelId;

    if (!targetChannel) {
      sendJson(res, 400, { error: 'Nenhum canal de logs configurado para testar.' });
      return;
    }

    const actor = session.user.globalName || session.user.username;
    const testCard = embed({
      color: brand.online,
      title: `${emoji.shield} Teste de logs do Ace`,
      description: `Tudo certo por aqui! Teste disparado pelo painel por <@${session.user.id}> (**${actor}**).`,
      timestamp: new Date().toISOString(),
    });

    const sent = await sendTestLogMessage(bridge, targetChannel, { embeds: [testCard] });
    if (!sent) {
      sendJson(res, 502, {
        error: 'Não foi possível enviar o teste no canal de logs. Verifique se o Ace tem permissão para enviar mensagens e embeds lá.',
      });
      return;
    }

    sendJson(res, 200, { ok: true, channelId: targetChannel });
    return;
  }

  const memosMatch = /^\/api\/guilds\/(\d+)\/memos$/.exec(pathname);
  if (memosMatch && method === 'DELETE') {
    const session = readSession(req);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    const guildId = memosMatch[1]!;
    if (!session.guilds.some((g) => g.id === guildId)) {
      sendJson(res, 403, { error: 'Sem permissão para gerenciar este servidor.' });
      return;
    }
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { error: 'Origem inválida.' });
      return;
    }
    if (!checkRateLimit(req, 'config_write')) {
      sendJson(res, 429, { error: 'Muitas alterações seguidas. Aguarde alguns segundos.' });
      return;
    }
    await clearGuildMemos(guildId);
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: 'Rota não encontrada.' });
}

export function createDashboardRequestHandler(
  bridge: BotBridge,
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    void handleRequest(req, res, bridge).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { error: 'Erro interno na API do painel.' });
    });
  };
}

export function getDashboardStatus(): DashboardApiStatus {
  const enabled = process.env.ACE_DASHBOARD_ENABLED !== '0';
  const envPort = Number.parseInt(process.env.ACE_DASHBOARD_PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT;
  let port = activePort ?? envPort;
  if (activeServer?.listening) {
    const addr = activeServer.address();
    if (addr && typeof addr === 'object') {
      port = (addr as AddressInfo).port;
    }
  }
  return {
    enabled,
    running: Boolean(activeServer && activeServer.listening),
    port,
    oauthConfigured: Boolean(getClientSecret()),
  };
}

export function startDashboardApi(
  bridge: BotBridge,
  options?: { readonly port?: number; readonly host?: string },
): Server | undefined {
  if (activeServer) return activeServer;
  if (process.env.ACE_DASHBOARD_ENABLED === '0') return undefined;

  const port =
    options?.port !== undefined
      ? options.port
      : Number.parseInt(process.env.ACE_DASHBOARD_PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT;
  const host = options?.host ?? '127.0.0.1';
  const server = http.createServer(createDashboardRequestHandler(bridge));

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && activeServer === server) {
      activeServer = undefined;
      activePort = undefined;
    }
  });
  server.on('listening', () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      activePort = (addr as AddressInfo).port;
    }
  });
  server.on('close', () => {
    if (activeServer === server) {
      activeServer = undefined;
      activePort = undefined;
    }
  });
  server.listen(port, host);
  activeServer = server;
  activePort = port;
  return server;
}

export function stopDashboardApi(): void {
  if (!activeServer) return;
  const server = activeServer;
  activeServer = undefined;
  activePort = undefined;
  server.close();
}
