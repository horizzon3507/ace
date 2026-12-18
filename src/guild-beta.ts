import { createGuildVariableStore } from './guild-store.js';

export const BETA_VARIABLE = 'beta';

export function normalizeGuildBeta(raw: unknown): boolean | undefined {
  return typeof raw === 'boolean' ? raw : undefined;
}

export const {
  bind: bindGuildBeta,
  read: guildBeta,
  setCache: setGuildBetaCache,
  clearCache: clearGuildBetaCache,
} = createGuildVariableStore<boolean>({
  name: BETA_VARIABLE,
  normalize: normalizeGuildBeta,
});
