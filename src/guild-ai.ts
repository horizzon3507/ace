import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';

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
  bots?: boolean;
};

const VALID_STYLES = new Set<string>(['padrao', 'curto', 'tecnico']);

export function normalizeGuildAiConfig(raw: unknown): GuildAiConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: GuildAiConfig = {};

  if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
  if (typeof src.canvas === 'boolean') out.canvas = src.canvas;
  if (typeof src.web === 'boolean') out.web = src.web;
  if (typeof src.memory === 'boolean') out.memory = src.memory;
  if (typeof src.bots === 'boolean') out.bots = src.bots;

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

const aiStore = createGuildVariableStore<GuildAiConfig>({
  name: 'ai_config',
  normalize: normalizeGuildAiConfig,
});

export function bindGuildAi(next: Store | undefined): void {
  aiStore.bind(next);
}

export async function guildAiConfig(
  guildID: string | null | undefined,
): Promise<GuildAiConfig | undefined> {
  return aiStore.read(guildID);
}

export function setGuildAiCache(guildID: string, config: GuildAiConfig | undefined): void {
  aiStore.setCache(guildID, config ? normalizeGuildAiConfig(config) : undefined);
}

export function clearGuildAiCache(): void {
  aiStore.clearCache();
}
