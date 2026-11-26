import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';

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

const newbieStore = createGuildVariableStore<NewbieRoleConfig>({
  name: 'newbie_role',
  normalize: normalizeNewbieRoleConfig,
});

export function bindGuildNewbie(next: Store | undefined): void {
  newbieStore.bind(next);
}

export async function guildNewbieRole(
  guildID: string | null | undefined,
): Promise<NewbieRoleConfig | undefined> {
  return newbieStore.read(guildID);
}

export function setGuildNewbieCache(guildID: string, config: NewbieRoleConfig | undefined): void {
  newbieStore.setCache(guildID, config ? normalizeNewbieRoleConfig(config) : undefined);
}

export function clearGuildNewbieCache(): void {
  newbieStore.clearCache();
}
