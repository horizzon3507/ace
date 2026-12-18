import { createGuildVariableStore } from './guild-store.js';
import { parseReactionEmojiInput, reactionEmojiIdentity } from './reaction-emoji.js';

const ID_RE = /^\d+$/;

export const REACTION_ROLE_VARIABLE = 'reaction_roles';
export const MAX_REACTION_ROLE_MESSAGES = 25;
export const MAX_REACTION_ROLE_ENTRIES = 20;

export type ReactionRoleEntry = {
  emoji: string;
  roleId: string;
};

export type ReactionRoleMessage = {
  channelId: string;
  entries: ReactionRoleEntry[];
};

export type ReactionRoleConfig = {
  messages: Record<string, ReactionRoleMessage>;
};

export function emptyReactionRoleConfig(): ReactionRoleConfig {
  return { messages: {} };
}

export function normalizeReactionRoleConfig(raw: unknown): ReactionRoleConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const source = (raw as Record<string, unknown>).messages;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;

  const messages: Record<string, ReactionRoleMessage> = {};
  let count = 0;
  for (const [messageId, value] of Object.entries(source as Record<string, unknown>)) {
    if (count >= MAX_REACTION_ROLE_MESSAGES) break;
    if (!ID_RE.test(messageId) || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    if (typeof record.channelId !== 'string' || !ID_RE.test(record.channelId)) continue;
    if (!Array.isArray(record.entries)) continue;

    const seen = new Set<string>();
    const entries: ReactionRoleEntry[] = [];
    for (const item of record.entries) {
      if (entries.length >= MAX_REACTION_ROLE_ENTRIES) break;
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const entry = item as Record<string, unknown>;
      if (typeof entry.emoji !== 'string') continue;
      const emoji = parseReactionEmojiInput(entry.emoji);
      if (!emoji) continue;
      const identity = reactionEmojiIdentity(emoji);
      if (seen.has(identity)) continue;
      if (typeof entry.roleId !== 'string' || !ID_RE.test(entry.roleId)) continue;
      seen.add(identity);
      entries.push({ emoji, roleId: entry.roleId });
    }
    if (!entries.length) continue;
    messages[messageId] = { channelId: record.channelId, entries };
    count += 1;
  }

  return count ? { messages } : undefined;
}

export const {
  bind: bindGuildReactionRoles,
  read: guildReactionRoles,
  setCache: setGuildReactionRolesCache,
  clearCache: clearGuildReactionRolesCache,
} = createGuildVariableStore<ReactionRoleConfig>({
  name: REACTION_ROLE_VARIABLE,
  normalize: normalizeReactionRoleConfig,
});
