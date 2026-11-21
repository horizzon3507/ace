import type { Store } from 'yuzuha';

const NAME = 'ai_config';
const MAX_CACHE = 2_000;
const ID_RE = /^\d+$/;

export const MAX_GUILD_AI_CHANNELS = 20;
export const MIN_GUILD_AI_COOLDOWN_SEC = 1;
export const MAX_GUILD_AI_COOLDOWN_SEC = 120;

export type GuildAiStyle = 'padrao' | 'curto' | 'tecnico';

export type GuildAiConfig = {
  enabled?: boolean;
  channels?: string[];
  cooldownSec?: number;
  style?: GuildAiStyle;
  canvas?: boolean;
  web?: boolean;
  memory?: boolean;
};

const VALID_STYLES = new Set<string>(['padrao', 'curto', 'tecnico']);

// Store e cache ficam fora de RUNTIME_FILES para sobreviver ao hot-reload em dev.
let store: Store | undefined;
let epoch = 0;
const cache = new Map<string, GuildAiConfig | null>();
const inFlight = new Map<string, Promise<GuildAiConfig | undefined>>();

function writeCache(guildID: string, config: GuildAiConfig | null): void {
  if (cache.has(guildID)) {
    cache.delete(guildID);
  } else if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(guildID, config);
}

export function bindGuildAi(next: Store | undefined): void {
  store = next;
}

const variableKey = (guildID: string): string => JSON.stringify(['guild', guildID, NAME]);

export function normalizeGuildAiConfig(raw: unknown): GuildAiConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: GuildAiConfig = {};

  if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
  if (typeof src.canvas === 'boolean') out.canvas = src.canvas;
  if (typeof src.web === 'boolean') out.web = src.web;
  if (typeof src.memory === 'boolean') out.memory = src.memory;

  if (
    typeof src.cooldownSec === 'number' &&
    Number.isSafeInteger(src.cooldownSec) &&
    src.cooldownSec >= MIN_GUILD_AI_COOLDOWN_SEC &&
    src.cooldownSec <= MAX_GUILD_AI_COOLDOWN_SEC
  ) {
    out.cooldownSec = src.cooldownSec;
  }

  if (typeof src.style === 'string' && VALID_STYLES.has(src.style)) {
    out.style = src.style as GuildAiStyle;
  }

  if (Array.isArray(src.channels)) {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of src.channels) {
      if (typeof item !== 'string' || !ID_RE.test(item) || seen.has(item)) continue;
      seen.add(item);
      unique.push(item);
      if (unique.length >= MAX_GUILD_AI_CHANNELS) break;
    }
    if (unique.length > 0) {
      out.channels = unique;
    }
  }

  return Object.keys(out).length > 0 ? Object.freeze(out) : undefined;
}

export async function guildAiConfig(
  guildID: string | null | undefined,
): Promise<GuildAiConfig | undefined> {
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

  const lookupEpoch = epoch;
  const task = (async () => {
    const stored = active.readVariable
      ? await active.readVariable(variableKey(guildID), Date.now)
      : await active.read((state) => state.variables[variableKey(guildID)]);
    const resolved = normalizeGuildAiConfig(stored);
    if (epoch === lookupEpoch) writeCache(guildID, resolved ?? null);
    return resolved;
  })().finally(() => {
    if (inFlight.get(guildID) === task) inFlight.delete(guildID);
  });
  inFlight.set(guildID, task);
  return task;
}

export function setGuildAiCache(guildID: string, config: GuildAiConfig | undefined): void {
  epoch += 1;
  writeCache(guildID, config ? (normalizeGuildAiConfig(config) ?? null) : null);
}

export function clearGuildAiCache(): void {
  epoch += 1;
  cache.clear();
}
