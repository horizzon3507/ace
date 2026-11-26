import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';

const WHITESPACE_RE = /\s/;

const prefixStore = createGuildVariableStore<string>({
  name: 'prefix',
  normalize: (stored) =>
    typeof stored === 'string' && stored.trim() && !WHITESPACE_RE.test(stored)
      ? stored.trim()
      : undefined,
});

export function bindGuildPrefixes(next: Store): void {
  prefixStore.bind(next);
}

export async function guildPrefix(guildID: string | null | undefined): Promise<string | undefined> {
  return prefixStore.read(guildID);
}

export function setGuildPrefixCache(guildID: string, value: string | undefined): void {
  prefixStore.setCache(guildID, value);
}

export function clearGuildPrefixCache(): void {
  prefixStore.clearCache();
}
