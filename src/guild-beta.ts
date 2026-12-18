import type { CommandCheck } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';
import { guildPrefix } from './guild-prefix.js';
import { prefix } from './prefix.js';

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

export const betaOnly: CommandCheck = async (ctx) => {
  if (!ctx.guildID) return;
  if (await guildBeta(ctx.guildID)) return;
  const p = (await guildPrefix(ctx.guildID)) ?? prefix();
  return `${ctx.emoji.unhappy} Este comando está no canal beta. Ative o acesso antecipado com \`${p}beta\` para usar.`;
};
