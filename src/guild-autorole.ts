import { createGuildVariableStore } from './guild-store.js';

const ID_RE = /^\d+$/;
const CATEGORIES = ['all', 'user', 'app'] as const;

export type AutoroleCategory = 'all' | 'user' | 'app';
export type AutoroleConfig = Partial<Record<AutoroleCategory, string[] | 'off'>>;

const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && ID_RE.test(item));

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

export const {
  bind: bindGuildAutoroles,
  read: guildAutorole,
  setCache: setGuildAutoroleCache,
  clearCache: clearGuildAutoroleCache,
} = createGuildVariableStore<AutoroleConfig>({ name: 'autorole', normalize });
