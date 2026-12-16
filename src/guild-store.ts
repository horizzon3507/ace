import type { Store } from 'yuzuha';
import { readVariable } from './variables.js';

const DEFAULT_MAX_CACHE = 2_000;

export type GuildVariableStoreOptions<T> = {
  readonly name: string;
  readonly normalize: (raw: unknown) => T | undefined;
  readonly maxCache?: number;
};

export type GuildVariableStore<T> = {
  bind(next: Store | undefined): void;
  read(guildID: string | null | undefined): Promise<T | undefined>;
  setCache(guildID: string, value: T | undefined): void;
  clearCache(): void;
  variableKey(guildID: string): string;
};

/**
 * Store + cache LRU por guild para variáveis persistidas no yuzuha.
 * Fica fora de RUNTIME_FILES para sobreviver ao hot-reload sem perder o store nem o cache aquecido.
 */
export function createGuildVariableStore<T>(
  options: GuildVariableStoreOptions<T>,
): GuildVariableStore<T> {
  const { name, normalize } = options;
  const maxCache = Math.max(1, Math.floor(options.maxCache ?? DEFAULT_MAX_CACHE));

  let store: Store | undefined;
  const cache = new Map<string, T | null>();
  const inFlight = new Map<string, Promise<T | undefined>>();

  // Mesma chave do variableKey do yuzuha: [escopo, sujeito, nome] em JSON.
  const variableKey = (guildID: string): string => JSON.stringify(['guild', guildID, name]);

  function writeCache(guildID: string, value: T | null): void {
    if (cache.has(guildID)) {
      cache.delete(guildID);
    } else if (cache.size >= maxCache) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(guildID, value);
  }

  return {
    bind(next: Store | undefined): void {
      if (next !== store) {
        inFlight.clear();
        cache.clear();
      }
      store = next;
    },

    async read(guildID: string | null | undefined): Promise<T | undefined> {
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

      const task: Promise<T | undefined> = readVariable(active, variableKey(guildID)).then((raw) => {
        const resolved = normalize(raw);
        if (inFlight.get(guildID) === task) writeCache(guildID, resolved ?? null);
        return resolved;
      }).finally(() => {
        if (inFlight.get(guildID) === task) inFlight.delete(guildID);
      });
      inFlight.set(guildID, task);
      return task;
    },

    setCache(guildID: string, value: T | undefined): void {
      inFlight.delete(guildID);
      writeCache(guildID, value ?? null);
    },

    clearCache(): void {
      inFlight.clear();
      cache.clear();
    },

    variableKey,
  };
}
