import { createGuildVariableStore } from './guild-store.js';

const WHITESPACE_RE = /\s/;

export const {
  bind: bindGuildPrefixes,
  read: guildPrefix,
  setCache: setGuildPrefixCache,
  clearCache: clearGuildPrefixCache,
} = createGuildVariableStore<string>({
  name: 'prefix',
  normalize: (stored) =>
    typeof stored === 'string' && stored && !WHITESPACE_RE.test(stored) ? stored : undefined,
});
