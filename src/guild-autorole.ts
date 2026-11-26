import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';

const ID_RE = /^\d+$/;
const CATEGORIES = ['all', 'user', 'app'] as const;

export type AutoroleCategory = 'all' | 'user' | 'app';
/** string[] = cargos da categoria; 'off' = desligado explícito; ausente = nunca configurado. */
export type AutoroleConfig = Partial<Record<AutoroleCategory, string[] | 'off'>>;

const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && ID_RE.test(item));

// Lê formatos antigos também: 'off' e o ID solto da época de um cargo só.
function normalize(raw: unknown): AutoroleConfig | undefined {
  if (typeof raw === 'string') {
    if (raw === 'off') return { all: 'off' };
    return ID_RE.test(raw) ? { all: [raw] } : undefined;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const config: AutoroleConfig = {};
  for (let i = 0; i < CATEGORIES.length; i += 1) {
    const key = CATEGORIES[i]!;
    const value = (raw as Record<string, unknown>)[key];
    if (value === 'off' || isIds(value)) config[key] = value;
  }
  return Object.keys(config).length ? config : undefined;
}

const autoroleStore = createGuildVariableStore<AutoroleConfig>({
  name: 'autorole',
  normalize,
});

export function bindGuildAutoroles(next: Store): void {
  autoroleStore.bind(next);
}

/**
 * Config crua do servidor; 'off' por categoria é gravado em vez de deletar —
 * apagar a chave reativaria o par fixo do servidor original. Quem lê decide
 * o fallback (joinRole).
 */
export async function guildAutorole(guildID: string | null | undefined): Promise<AutoroleConfig | undefined> {
  return autoroleStore.read(guildID);
}

export function setGuildAutoroleCache(guildID: string, config: AutoroleConfig | undefined): void {
  autoroleStore.setCache(guildID, config);
}

export function clearGuildAutoroleCache(): void {
  autoroleStore.clearCache();
}
