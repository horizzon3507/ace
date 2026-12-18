import { isGuardReason, isTransientError, YuzuhaError, type Store } from 'yuzuha';
import { guildNewbieRole, type NewbieRoleTarget } from './guild-newbie.js';
import { readVariable, updateVariables, valueOf } from './variables.js';

const EXPIRATIONS_KEY = JSON.stringify(['global', 'ace', 'newbie_expirations']);
const MAX_PENDING_ENTRIES = 5_000;
const MAX_TIMER_DELAY_MS = 30 * 60_000;
const RETRY_DELAY_MS = 60_000;
const MAX_RETRY_ATTEMPTS = 5;
const ID_RE = /^\d+$/;

export type NewbieExpirationEntry = {
  guildId: string;
  userId: string;
  roleId: string;
  expiresAt: number;
  attempts?: number;
};

export type NewbieMember = {
  id?: string;
  guild: { id: string };
  user?: { id?: string; bot?: boolean };
  roles: {
    has(roleId: string): boolean;
    add(roleId: string): Promise<void>;
  };
};

export type NewbieRoleRemover = {
  roles: {
    remove(guildID: string, userID: string, roleID: string): Promise<void>;
  };
};

export type NewbieSweeperOptions = {
  readonly now?: () => number;
  readonly onRemoved?: (entry: NewbieExpirationEntry) => void;
  readonly onError?: (entry: NewbieExpirationEntry, err: unknown) => void;
};

let store: Store | undefined;
type ExpirationLists = Map<string, NewbieExpirationEntry[]>;
let pendingBatch: { lists: ExpirationLists; ready: Promise<void> } | undefined;
let activeRemover: NewbieRoleRemover | undefined;
let activeOptions: NewbieSweeperOptions | undefined;
let sweepTimer: ReturnType<typeof setTimeout> | undefined;
let sweeping = false;

export function bindNewbieStore(next: Store | undefined): void {
  if (store !== next) pendingBatch = undefined;
  store = next;
}

function entryKey(entry: Pick<NewbieExpirationEntry, 'guildId' | 'userId' | 'roleId'>): string {
  return `${entry.guildId}:${entry.userId}:${entry.roleId}`;
}

function normalizeEntries(raw: unknown, requested?: ExpirationLists): NewbieExpirationEntry[] {
  if (!Array.isArray(raw)) return [];
  const dedup = new Map<string, NewbieExpirationEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.guildId !== 'string' ||
      (requested && !requested.has(rec.guildId)) ||
      !ID_RE.test(rec.guildId) ||
      typeof rec.userId !== 'string' ||
      !ID_RE.test(rec.userId) ||
      typeof rec.roleId !== 'string' ||
      !ID_RE.test(rec.roleId) ||
      typeof rec.expiresAt !== 'number' ||
      !Number.isFinite(rec.expiresAt)
    ) {
      continue;
    }
    const entry: NewbieExpirationEntry = {
      guildId: rec.guildId,
      userId: rec.userId,
      roleId: rec.roleId,
      expiresAt: Math.trunc(rec.expiresAt),
      ...(typeof rec.attempts === 'number' && Number.isFinite(rec.attempts) && rec.attempts > 0
        ? { attempts: Math.trunc(rec.attempts) }
        : {}),
    };
    dedup.set(entryKey(entry), entry);
  }
  return [...dedup.values()];
}

async function mutateExpirations(
  mutator: (current: NewbieExpirationEntry[]) => NewbieExpirationEntry[] | undefined,
): Promise<NewbieExpirationEntry[]> {
  const active = store;
  if (!active) return [];
  pendingBatch = undefined;
  return updateVariables(active, vars => {
    pendingBatch = undefined;
    const current = normalizeEntries(valueOf(vars, EXPIRATIONS_KEY));
    const next = mutator(current);
    if (!next) return current;
    next.sort((a, b) => a.expiresAt - b.expiresAt);
    if (next.length) vars.set(EXPIRATIONS_KEY, next, null);
    else vars.delete(EXPIRATIONS_KEY);
    return next;
  });
}

async function removeExpirationsMatching(
  predicate: (item: NewbieExpirationEntry) => boolean,
): Promise<number> {
  let removed = 0;
  const next = await mutateExpirations((current) => {
    const kept = current.filter((item) => !predicate(item));
    removed = current.length - kept.length;
    return removed ? kept : undefined;
  });
  if (removed > 0) {
    armNextSweep(next, activeOptions?.now ?? Date.now);
  }
  return removed;
}

function matchesTarget(target: NewbieRoleTarget | undefined, isBot: boolean): boolean {
  const effective = target ?? 'user';
  if (effective === 'all') return true;
  if (effective === 'app') return isBot;
  return !isBot;
}

function isPermanentRemovalFailure(err: unknown): boolean {
  if (isGuardReason(err, 'MEMBER_NOT_FOUND') || isGuardReason(err, 'PERMISSION_MISSING_BOT')) {
    return true;
  }
  if (err instanceof YuzuhaError) {
    if (
      err.code === 'MEMBER_NOT_FOUND' ||
      err.code === 'ROLE_NOT_FOUND' ||
      err.code === 'NOT_FOUND' ||
      err.code === 'FORBIDDEN' ||
      err.code === 'MISSING_PERMISSIONS'
    ) {
      return true;
    }
  }
  if (err && typeof err === 'object') {
    const status = (err as { status?: unknown; statusCode?: unknown }).status
      ?? (err as { statusCode?: unknown }).statusCode;
    if (status === 403 || status === 404) return true;
  }
  if (isTransientError(err)) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return /(?:unknown\s+(?:member|role|guild)|missing\s+(?:permissions|access)|404|403)/i.test(msg);
}

function scheduleSweep(delay: number | undefined): void {
  if (sweepTimer !== undefined) {
    clearTimeout(sweepTimer);
    sweepTimer = undefined;
  }
  if (!activeRemover || delay === undefined) return;
  sweepTimer = setTimeout(() => {
    sweepTimer = undefined;
    if (!activeRemover) return;
    void sweepExpiredNewbieRoles(activeRemover, activeOptions).catch(() => {});
  }, delay);
  sweepTimer.unref?.();
}

function armNextSweep(entries: readonly NewbieExpirationEntry[], nowFn: () => number): void {
  if (entries.length === 0) {
    scheduleSweep(undefined);
    return;
  }
  const nextDue = entries[0]!.expiresAt;
  scheduleSweep(Math.max(0, Math.min(MAX_TIMER_DELAY_MS, nextDue - nowFn())));
}

export async function grantNewbieRole(
  member: NewbieMember,
  now = Date.now(),
): Promise<{ granted: boolean; roleId?: string; expiresAt?: number }> {
  const guildId = member.guild?.id;
  if (!guildId || !ID_RE.test(guildId) || !store) return { granted: false };

  const config = await guildNewbieRole(guildId);
  if (!config || !config.enabled) return { granted: false };

  const isBot = Boolean(member.user?.bot);
  if (!matchesTarget(config.target, isBot)) return { granted: false };

  const userId = member.user?.id ?? member.id;
  if (!userId || !ID_RE.test(userId)) return { granted: false };

  const expiresAt = Math.trunc(now + config.durationMs);
  const entry: NewbieExpirationEntry = {
    guildId,
    userId,
    roleId: config.roleId,
    expiresAt,
  };
  const key = entryKey(entry);
  let previous: NewbieExpirationEntry | undefined;
  const next = await mutateExpirations((current) => {
    const index = current.findIndex((item) => item.guildId === guildId && item.userId === userId && item.roleId === entry.roleId);
    if (index >= 0) {
      previous = current[index];
      current[index] = entry;
    } else {
      if (current.length >= MAX_PENDING_ENTRIES) throw new Error('Fila de novatos cheia.');
      current.push(entry);
    }
    return current;
  });
  armNextSweep(next, activeOptions?.now ?? Date.now);

  try {
    if (!member.roles.has(config.roleId)) await member.roles.add(config.roleId);
  } catch (error) {
    const restored = await mutateExpirations((current) => current.flatMap((item) => (
      entryKey(item) === key && item.expiresAt === expiresAt
        ? previous
          ? [previous]
          : []
        : [item]
    )));
    armNextSweep(restored, activeOptions?.now ?? Date.now);
    throw error;
  }

  return { granted: true, roleId: config.roleId, expiresAt };
}

export async function cancelNewbieRoleForMember(
  guildId: string | null | undefined,
  userId: string | null | undefined,
): Promise<number> {
  if (!guildId || !userId) return 0;
  return removeExpirationsMatching((item) => item.guildId === guildId && item.userId === userId);
}

export async function listGuildNewbieExpirations(
  guildId: string,
): Promise<NewbieExpirationEntry[]> {
  if (!guildId || !store) return [];
  try {
    if (!pendingBatch) {
      const lists: ExpirationLists = new Map();
      const ready = readVariable(store, EXPIRATIONS_KEY).finally(() => {
        if (pendingBatch?.lists === lists) pendingBatch = undefined;
      }).then(raw => {
        for (const entry of normalizeEntries(raw, lists)) lists.get(entry.guildId)!.push(entry);
        for (const entries of lists.values()) entries.sort((a, b) => a.expiresAt - b.expiresAt);
      });
      pendingBatch = { lists, ready };
    }
    const { lists, ready } = pendingBatch;
    const shared = lists.get(guildId);
    const entries = shared ?? [];
    if (!shared) lists.set(guildId, entries);
    await ready;
    return shared ? entries.map(entry => ({ ...entry })) : entries;
  } catch {
    return [];
  }
}

export async function clearGuildNewbieExpirations(guildId: string): Promise<number> {
  if (!guildId) return 0;
  return removeExpirationsMatching((item) => item.guildId === guildId);
}

export async function sweepExpiredNewbieRoles(
  remover: NewbieRoleRemover,
  options?: NewbieSweeperOptions,
): Promise<{ removed: number; retried: number; dropped: number }> {
  if (sweeping) return { removed: 0, retried: 0, dropped: 0 };
  sweeping = true;

  const nowFn = options?.now ?? Date.now;
  let removed = 0;
  let retried = 0;
  let dropped = 0;

  try {
    const now = nowFn();
    const entries = store ? normalizeEntries(await readVariable(store, EXPIRATIONS_KEY)) : [];
    entries.sort((a, b) => a.expiresAt - b.expiresAt);
    if (!entries.length || entries[0]!.expiresAt > now) {
      armNextSweep(entries, nowFn);
      return { removed: 0, retried: 0, dropped: 0 };
    }

    const handledKeys = new Set<string>();
    const removedEntries: NewbieExpirationEntry[] = [];
    const retryUpdates = new Map<string, NewbieExpirationEntry>();

    for (const item of entries) {
      if (item.expiresAt > now) break;
      const key = entryKey(item);
      try {
        await remover.roles.remove(item.guildId, item.userId, item.roleId);
        handledKeys.add(key);
        removedEntries.push(item);
        removed += 1;
      } catch (err) {
        options?.onError?.(item, err);
        const attempts = (item.attempts ?? 0) + 1;
        if (isPermanentRemovalFailure(err) || attempts >= MAX_RETRY_ATTEMPTS) {
          handledKeys.add(key);
          dropped += 1;
        } else {
          retryUpdates.set(key, {
            ...item,
            attempts,
            expiresAt: Math.trunc(nowFn() + RETRY_DELAY_MS * attempts),
          });
          retried += 1;
        }
      }
    }

    const updated = await mutateExpirations((latest) => latest.flatMap((item) => {
      if (item.expiresAt > now) return [item];
      const key = entryKey(item);
      if (handledKeys.has(key)) return [];
      return [retryUpdates.get(key) ?? item];
    }));

    for (const item of removedEntries) {
      options?.onRemoved?.(item);
    }

    armNextSweep(updated, nowFn);
    return { removed, retried, dropped };
  } catch (error) {
    scheduleSweep(RETRY_DELAY_MS);
    throw error;
  } finally {
    sweeping = false;
  }
}

export function startNewbieRoleSweeper(
  remover: NewbieRoleRemover,
  options?: NewbieSweeperOptions,
): () => void {
  stopNewbieRoleSweeper();
  activeRemover = remover;
  activeOptions = options;
  void sweepExpiredNewbieRoles(remover, options).catch(() => {});
  return () => stopNewbieRoleSweeper();
}

export function stopNewbieRoleSweeper(): void {
  if (sweepTimer !== undefined) {
    clearTimeout(sweepTimer);
    sweepTimer = undefined;
  }
  activeRemover = undefined;
  activeOptions = undefined;
}
