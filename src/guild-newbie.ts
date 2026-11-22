import type { Store } from 'yuzuha';

const NAME = 'newbie_role';
const MAX_CACHE = 2_000;
const ID_RE = /^\d+$/;

export const MIN_NEWBIE_DURATION_MS = 60_000; // 1 minuto
export const MAX_NEWBIE_DURATION_MS = 30 * 24 * 60 * 60_000; // 30 dias

export type NewbieRoleTarget = 'user' | 'all' | 'app';

export type NewbieRoleConfig = {
  enabled: boolean;
  roleId: string;
  durationMs: number;
  target?: NewbieRoleTarget;
};

const VALID_TARGETS = new Set<string>(['user', 'all', 'app']);

// Store e cache ficam fora de RUNTIME_FILES para sobreviver ao hot-reload em dev.
let store: Store | undefined;
let epoch = 0;
const cache = new Map<string, NewbieRoleConfig | null>();
const inFlight = new Map<string, Promise<NewbieRoleConfig | undefined>>();

function writeCache(guildID: string, config: NewbieRoleConfig | null): void {
  if (cache.has(guildID)) {
    cache.delete(guildID);
  } else if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(guildID, config);
}

export function bindGuildNewbie(next: Store | undefined): void {
  store = next;
}

const variableKey = (guildID: string): string => JSON.stringify(['guild', guildID, NAME]);

export function normalizeNewbieRoleConfig(raw: unknown): NewbieRoleConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  if (typeof src.roleId !== 'string' || !ID_RE.test(src.roleId)) return undefined;
  if (
    typeof src.durationMs !== 'number' ||
    !Number.isFinite(src.durationMs) ||
    src.durationMs < MIN_NEWBIE_DURATION_MS ||
    src.durationMs > MAX_NEWBIE_DURATION_MS
  ) {
    return undefined;
  }

  const out: NewbieRoleConfig = {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : true,
    roleId: src.roleId,
    durationMs: Math.trunc(src.durationMs),
  };

  if (typeof src.target === 'string' && VALID_TARGETS.has(src.target)) {
    out.target = src.target as NewbieRoleTarget;
  }

  return out;
}

export async function guildNewbieRole(
  guildID: string | null | undefined,
): Promise<NewbieRoleConfig | undefined> {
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
    const resolved = normalizeNewbieRoleConfig(stored);
    if (epoch === lookupEpoch) writeCache(guildID, resolved ?? null);
    return resolved;
  })().finally(() => {
    if (inFlight.get(guildID) === task) inFlight.delete(guildID);
  });
  inFlight.set(guildID, task);
  return task;
}

export function setGuildNewbieCache(guildID: string, config: NewbieRoleConfig | undefined): void {
  epoch += 1;
  writeCache(guildID, config ? (normalizeNewbieRoleConfig(config) ?? null) : null);
}

export function clearGuildNewbieCache(): void {
  epoch += 1;
  cache.clear();
}
