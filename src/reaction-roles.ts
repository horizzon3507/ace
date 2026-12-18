import type { MessagesResources, RolesResources } from 'yuzuha';
import { guildBeta } from './guild-beta.js';
import {
  guildReactionRoles,
  type ReactionRoleConfig,
} from './guild-reaction-roles.js';
import {
  reactionEmojiTag,
  sameReactionEmoji,
} from './reaction-emoji.js';

const MAX_REACTION_USER_PAGES = 20;

export type ReactionRoleAction = 'add' | 'remove';

export type ReactionRoleResources = {
  readonly roles: Pick<RolesResources, 'add' | 'remove'>;
  readonly messages: Pick<MessagesResources, 'reactionUsersPage'>;
};

export type ReactionRoleApplyInput = {
  readonly guildID: string;
  readonly channelID: string;
  readonly messageID: string;
  readonly userID: string;
  readonly emojiKey: string;
  readonly action: ReactionRoleAction;
};

export type ReactionRoleApplyResult = {
  readonly status: 'ignored' | 'added' | 'removed' | 'kept' | 'error';
  readonly roleId?: string;
  readonly error?: unknown;
};

async function reactionIncludesUser(
  resources: ReactionRoleResources,
  channelID: string,
  messageID: string,
  emojiKey: string,
  userID: string,
): Promise<boolean> {
  const emoji = reactionEmojiTag(emojiKey);
  let after: string | undefined;
  for (let pageNumber = 0; pageNumber < MAX_REACTION_USER_PAGES; pageNumber += 1) {
    const page = await resources.messages.reactionUsersPage(channelID, messageID, emoji, 100, after);
    if (page.users.includes(userID)) return true;
    if (!page.hasMore) return false;
    if (!page.nextAfter || page.nextAfter === after) break;
    after = page.nextAfter;
  }
  throw new Error('Não foi possível conferir todas as reações do cargo.');
}

async function hasAnotherReactionForRole(
  resources: ReactionRoleResources,
  config: ReactionRoleConfig,
  input: ReactionRoleApplyInput,
  roleId: string,
): Promise<boolean> {
  for (const [messageID, panel] of Object.entries(config.messages)) {
    for (const entry of panel.entries) {
      if (entry.roleId !== roleId) continue;
      if (messageID === input.messageID && sameReactionEmoji(entry.emoji, input.emojiKey)) continue;
      if (await reactionIncludesUser(resources, panel.channelId, messageID, entry.emoji, input.userID)) {
        return true;
      }
    }
  }
  return false;
}

async function applyReactionRoleNow(
  resources: ReactionRoleResources,
  input: ReactionRoleApplyInput,
): Promise<ReactionRoleApplyResult> {
  if (!(await guildBeta(input.guildID))) return { status: 'ignored' };
  const config = await guildReactionRoles(input.guildID);
  const panel = config?.messages[input.messageID];
  if (!panel || panel.channelId !== input.channelID) return { status: 'ignored' };
  const entry = panel.entries.find((item) => sameReactionEmoji(item.emoji, input.emojiKey));
  if (!entry) return { status: 'ignored' };

  try {
    if (input.action === 'add') {
      await resources.roles.add(input.guildID, input.userID, entry.roleId);
      return { status: 'added', roleId: entry.roleId };
    }
    if (config && await hasAnotherReactionForRole(resources, config, input, entry.roleId)) {
      return { status: 'kept', roleId: entry.roleId };
    }
    await resources.roles.remove(input.guildID, input.userID, entry.roleId);
    return { status: 'removed', roleId: entry.roleId };
  } catch (error) {
    return { status: 'error', roleId: entry.roleId, error };
  }
}

const reactionRoleQueues = new Map<string, Promise<ReactionRoleApplyResult>>();

export function applyReactionRole(
  resources: ReactionRoleResources,
  input: ReactionRoleApplyInput,
): Promise<ReactionRoleApplyResult> {
  const key = `${input.guildID}:${input.userID}`;
  const previous = reactionRoleQueues.get(key);
  const run = () => applyReactionRoleNow(resources, input);
  const next = (previous ? previous.then(run) : run())
    .catch((error): ReactionRoleApplyResult => ({ status: 'error', error }));
  reactionRoleQueues.set(key, next);
  void next.then(() => {
    if (reactionRoleQueues.get(key) === next) reactionRoleQueues.delete(key);
  });
  return next;
}
