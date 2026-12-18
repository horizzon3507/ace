import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Store } from 'yuzuha';
import { readVariable, updateVariables } from '../variables.js';
import { parseCookies } from './http.js';
import { ID_RE, type DashboardGuildSummary, type DashboardUser, type SessionRecord } from './types.js';

export const SESSION_COOKIE = 'ace_session';
export const STATE_COOKIE = 'ace_oauth_state';
export const SESSION_TTL_MS = 24 * 60 * 60_000;

const SESSIONS_STORE_KEY = JSON.stringify(['global', 'ace', 'dashboard_sessions']);
const MAX_SESSIONS = 1_000;
const SESSION_HASH_RE = /^[0-9a-f]{64}$/;

function hashSessionId(rawId: string): string {
  return crypto.createHash('sha256').update(rawId, 'utf8').digest('hex');
}

type Sessions = Map<string, SessionRecord>;

let loads = new WeakMap<Store, Promise<Sessions>>();

export function clearDashboardSessionsCache(): void {
  loads = new WeakMap();
}

function pruneSessions(sessions: Sessions): void {
  const now = Date.now();
  for (const [sid, rec] of sessions) {
    if (rec.expiresAt <= now) sessions.delete(sid);
  }
  while (sessions.size > MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (!oldest) break;
    sessions.delete(oldest);
  }
}

function loadSessions(store: Store): Promise<Sessions> {
  const pending = loads.get(store);
  if (pending) return pending;
  const load = readVariable(store, SESSIONS_STORE_KEY).then((raw) => {
    const sessions: Sessions = new Map();
    const now = Date.now();
    const entries = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? Object.values(raw as Record<string, unknown>)
        : [];
    for (const item of entries) {
      const normalized = normalizePersistedSession(item, now);
      if (!normalized) continue;
      const existing = sessions.get(normalized.id);
      if (!existing || existing.expiresAt < normalized.expiresAt) {
        sessions.set(normalized.id, normalized);
      }
    }
    pruneSessions(sessions);
    return sessions;
  }).catch((error) => {
    if (loads.get(store) === load) loads.delete(store);
    throw error;
  });
  loads.set(store, load);
  return load;
}

function normalizePersistedSession(raw: unknown, now: number): SessionRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const persistedId = typeof rec.id === 'string' ? rec.id : '';
  const expiresAt = typeof rec.expiresAt === 'number' && Number.isFinite(rec.expiresAt) ? rec.expiresAt : 0;
  if (!persistedId || expiresAt <= now) return null;
  const id = SESSION_HASH_RE.test(persistedId) ? persistedId : hashSessionId(persistedId);

  const rawUser = rec.user;
  if (!rawUser || typeof rawUser !== 'object' || Array.isArray(rawUser)) return null;
  const u = rawUser as Record<string, unknown>;
  if (typeof u.id !== 'string' || !u.id || typeof u.username !== 'string' || !u.username) return null;
  const user: DashboardUser = {
    id: u.id,
    username: u.username,
    discriminator: typeof u.discriminator === 'string' ? u.discriminator : null,
    globalName: typeof u.globalName === 'string' ? u.globalName : null,
    avatarUrl: typeof u.avatarUrl === 'string' ? u.avatarUrl : null,
  };

  const guilds: DashboardGuildSummary[] = [];
  if (Array.isArray(rec.guilds)) {
    for (const item of rec.guilds) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const g = item as Record<string, unknown>;
      if (typeof g.id !== 'string' || !ID_RE.test(g.id) || typeof g.name !== 'string') continue;
      guilds.push({
        id: g.id,
        name: g.name,
        iconUrl: typeof g.iconUrl === 'string' ? g.iconUrl : null,
        botPresent: Boolean(g.botPresent),
      });
    }
  }

  return { id, user, guilds, expiresAt };
}

const writes = new WeakMap<Store, Promise<void>>();

function persistSession(store: Store, id: string, record?: SessionRecord): Promise<void> {
  async function save(): Promise<void> {
    const sessions = new Map(await loadSessions(store));
    if (record) sessions.set(id, record);
    else sessions.delete(id);
    pruneSessions(sessions);
    await updateVariables(store, (vars) => {
      if (sessions.size) vars.set(SESSIONS_STORE_KEY, [...sessions.values()], null);
      else vars.delete(SESSIONS_STORE_KEY);
    });
    loads.set(store, Promise.resolve(sessions));
  }

  const previous = writes.get(store);
  const write = previous ? previous.then(save, save) : save();
  writes.set(store, write);
  return write;
}

export function createSession(
  store: Store,
  rawId: string,
  user: DashboardUser,
  guilds: readonly DashboardGuildSummary[],
  expiresAt: number,
): Promise<void> {
  const id = hashSessionId(rawId);
  return persistSession(store, id, { id, user, guilds: [...guilds], expiresAt });
}

export function deleteSession(store: Store, id: string): Promise<void> {
  return persistSession(store, id);
}

export async function readSession(req: IncomingMessage, store: Store): Promise<SessionRecord | null> {
  const cookies = parseCookies(req);
  const rawId = cookies[SESSION_COOKIE];
  if (!rawId) return null;
  const sessions = await loadSessions(store);
  const id = hashSessionId(rawId);
  const record = sessions.get(id);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(id);
    return null;
  }
  return record;
}
