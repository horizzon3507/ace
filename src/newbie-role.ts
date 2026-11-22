import { isGuardReason, isTransientError, YuzuhaError, type Store } from 'yuzuha';
import { guildNewbieRole, type NewbieRoleTarget } from './guild-newbie.js';

const EXPIRATIONS_KEY = JSON.stringify(['global', 'ace', 'newbie_expirations']);
const MAX_PENDING_ENTRIES = 5_000;
const MAX_TIMER_DELAY_MS = 30 * 60_000; // 30 min (evita overflow de 32-bit em durações longas)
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
let activeRemover: NewbieRoleRemover | undefined;
let activeOptions: NewbieSweeperOptions | undefined;
let sweepTimer: ReturnType<typeof setTimeout> | undefined;
let sweeping = false;

export function bindNewbieStore(next: Store | undefined): void {
  store = next;
}

function entryKey(entry: Pick<NewbieExpirationEntry, 'guildId' | 'userId' | 'roleId'>): string {
  return `${entry.guildId}:${entry.userId}:${entry.roleId}`;
}

function normalizeEntries(raw: unknown): NewbieExpirationEntry[] {
  if (!Array.isArray(raw)) return [];
  const dedup = new Map<string, NewbieExpirationEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.guildId !== 'string' ||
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
  return [...dedup.values()]
    .sort((a, b) => a.expiresAt - b.expiresAt)
    .slice(0, MAX_PENDING_ENTRIES);
}

async function readExpirations(): Promise<NewbieExpirationEntry[]> {
  const active = store;
  if (!active) return [];
  try {
    const raw = active.readVariable
      ? await active.readVariable(EXPIRATIONS_KEY, Date.now)
      : await active.read((state) => state.variables[EXPIRATIONS_KEY]);
    return normalizeEntries(raw);
  } catch {
    return [];
  }
}

async function writeExpirations(entries: readonly NewbieExpirationEntry[]): Promise<void> {
  const active = store;
  if (!active) return;
  const trimmed = [...entries]
    .sort((a, b) => a.expiresAt - b.expiresAt)
    .slice(0, MAX_PENDING_ENTRIES);
  try {
    if (active.updateVariables) {
      await active.updateVariables((variables) => {
        if (trimmed.length === 0) {
          variables.delete(EXPIRATIONS_KEY);
        } else {
          variables.set(EXPIRATIONS_KEY, trimmed, null);
        }
      });
    } else {
      await active.update((state) => {
        if (trimmed.length === 0) {
          delete state.variables[EXPIRATIONS_KEY];
        } else {
          state.variables[EXPIRATIONS_KEY] = trimmed;
        }
        if (state.variableExpirations) {
          delete state.variableExpirations[EXPIRATIONS_KEY];
        }
      });
    }
  } catch {
    // Persistência de fila é best-effort.
  }
}

async function mutateExpirations(
  mutator: (current: NewbieExpirationEntry[]) => NewbieExpirationEntry[],
): Promise<NewbieExpirationEntry[]> {
  const current = await readExpirations();
  const next = mutator(current);
  await writeExpirations(next);
  return next;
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

function armNextSweep(entries: readonly NewbieExpirationEntry[], nowFn: () => number): void {
  if (sweepTimer !== undefined) {
    clearTimeout(sweepTimer);
    sweepTimer = undefined;
  }
  if (!activeRemover || entries.length === 0) return;

  const nextDue = entries[0]!.expiresAt;
  const delay = Math.max(0, Math.min(MAX_TIMER_DELAY_MS, nextDue - nowFn()));
  sweepTimer = setTimeout(() => {
    sweepTimer = undefined;
    if (!activeRemover) return;
    void sweepExpiredNewbieRoles(activeRemover, activeOptions).catch(() => {});
  }, delay);
  sweepTimer.unref?.();
}

export async function grantNewbieRole(
  member: NewbieMember,
  now = Date.now(),
): Promise<{ granted: boolean; roleId?: string; expiresAt?: number }> {
  const guildId = member.guild?.id;
  if (!guildId) return { granted: false };

  const config = await guildNewbieRole(guildId);
  if (!config || !config.enabled) return { granted: false };

  const isBot = Boolean(member.user?.bot);
  if (!matchesTarget(config.target, isBot)) return { granted: false };

  const userId = member.user?.id ?? member.id;
  if (!userId || !ID_RE.test(userId)) return { granted: false };

  if (!member.roles.has(config.roleId)) {
    await member.roles.add(config.roleId);
  }

  const expiresAt = Math.trunc(now + config.durationMs);
  const entry: NewbieExpirationEntry = {
    guildId,
    userId,
    roleId: config.roleId,
    expiresAt,
  };

  const next = await mutateExpirations((current) => {
    const key = entryKey(entry);
    const filtered = current.filter((item) => entryKey(item) !== key);
    filtered.push(entry);
    return filtered;
  });

  armNextSweep(next, activeOptions?.now ?? Date.now);
  return { granted: true, roleId: config.roleId, expiresAt };
}

export async function cancelNewbieRoleForMember(
  guildId: string | null | undefined,
  userId: string | null | undefined,
): Promise<number> {
  if (!guildId || !userId) return 0;
  let removed = 0;
  const next = await mutateExpirations((current) => {
    const kept = current.filter((item) => !(item.guildId === guildId && item.userId === userId));
    removed = current.length - kept.length;
    return kept;
  });
  if (removed > 0) {
    armNextSweep(next, activeOptions?.now ?? Date.now);
  }
  return removed;
}

export async function listGuildNewbieExpirations(
  guildId: string,
): Promise<NewbieExpirationEntry[]> {
  if (!guildId) return [];
  const all = await readExpirations();
  return all.filter((item) => item.guildId === guildId);
}

export async function clearGuildNewbieExpirations(guildId: string): Promise<number> {
  if (!guildId) return 0;
  let removed = 0;
  const next = await mutateExpirations((current) => {
    const kept = current.filter((item) => item.guildId !== guildId);
    removed = current.length - kept.length;
    return kept;
  });
  if (removed > 0) {
    armNextSweep(next, activeOptions?.now ?? Date.now);
  }
  return removed;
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
    const entries = await readExpirations();
    if (entries.length === 0) {
      armNextSweep([], nowFn);
      return { removed: 0, retried: 0, dropped: 0 };
    }

    const due = entries.filter((item) => item.expiresAt <= now);
    if (due.length === 0) {
      armNextSweep(entries, nowFn);
      return { removed: 0, retried: 0, dropped: 0 };
    }

    const handledKeys = new Set<string>();
    const removedEntries: NewbieExpirationEntry[] = [];
    const retryUpdates = new Map<string, NewbieExpirationEntry>();

    for (const item of due) {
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

    const updated = await mutateExpirations((latest) => {
      const next: NewbieExpirationEntry[] = [];
      for (const item of latest) {
        const key = entryKey(item);
        const retryEntry = retryUpdates.get(key);
        if (retryEntry) {
          // Só aplica retry se não houve re-entrada mais nova do mesmo membro.
          if (item.expiresAt <= now) {
            next.push(retryEntry);
          } else {
            next.push(item);
          }
          continue;
        }
        if (handledKeys.has(key) && item.expiresAt <= now) {
          continue;
        }
        next.push(item);
      }
      return next;
    });

    for (const item of removedEntries) {
      options?.onRemoved?.(item);
    }

    armNextSweep(updated, nowFn);
    return { removed, retried, dropped };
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
