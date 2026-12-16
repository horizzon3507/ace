import { handleAiMessage as initialHandleAiMessage } from './ai/agent.js';
import { brand as initialBrand } from './brand.js';
import { replyChangelog as initialChangelog } from './changelog.js';
import { runChannelLock as initialLock } from './channel-lock.js';
import { replyGuildAsset as initialGuildAsset, replyUserAsset as initialUserAsset } from './embed.js';
import { replyEmojiDump as initialDump, replyEmojiIdDrop as initialIdDrop, replyEmojiList as initialList, replyStickerDump as initialStickerDump } from './emoji-dump.js';
import { formatAge as initialAge, formatDayStamp as initialDay, formatStamp as initialStamp } from './format.js';
import { replyGuildInfo as initialGuildInfo, replyUserInfo as initialUserInfo } from './info.js';
import { grantJoinRole as initialGrant } from './join-role.js';
import { isBareMention as initialBare, mentionMessage as initialMention, unknownCommandMessage as initialUnknown } from './mention.js';
import { startPaginator as initialPaginator } from './paginator.js';
import { prefix as initialPrefix } from './prefix.js';
import { runPurge as initialPurge } from './purge.js';
import { runModeration as initialModeration } from './punish.js';
import { moderationReason as initialReason, resolveAssetTarget as initialAsset, resolveBanTarget as initialBanResolve, resolveTarget as initialResolve, targetUserID as initialTarget } from './resolve.js';

export type RuntimeBrand = { primary: number; eyes: number; background: number };

// Módulos recarregáveis falam entre si por estes wrappers: o import estático de
// live.js sobrevive ao hot-reload, os slots apontam sempre pra última versão.
const slots = {
  prefix: initialPrefix,
  mentionMessage: initialMention,
  isBareMention: initialBare,
  unknownCommandMessage: initialUnknown,
  grantJoinRole: initialGrant,
  runModeration: initialModeration,
  runChannelLock: initialLock,
  targetUserID: initialTarget,
  resolveTarget: initialResolve,
  resolveBanTarget: initialBanResolve,
  resolveAssetTarget: initialAsset,
  moderationReason: initialReason,
  formatStamp: initialStamp,
  formatDayStamp: initialDay,
  formatAge: initialAge,
  replyUserInfo: initialUserInfo,
  replyGuildInfo: initialGuildInfo,
  replyUserAsset: initialUserAsset,
  replyGuildAsset: initialGuildAsset,
  runPurge: initialPurge,
  replyEmojiDump: initialDump,
  replyEmojiList: initialList,
  replyEmojiIdDrop: initialIdDrop,
  replyStickerDump: initialStickerDump,
  replyChangelog: initialChangelog,
  startPaginator: initialPaginator,
  handleAiMessage: initialHandleAiMessage,
};

export const brand: RuntimeBrand = {
  primary: initialBrand.primary,
  eyes: initialBrand.eyes,
  background: initialBrand.background,
};

export type RuntimeInstall = typeof slots & { brand: RuntimeBrand };

function forward<A extends unknown[], R>(get: () => (...args: A) => R) {
  return (...args: A): R => get()(...args);
}

export const prefix = forward(() => slots.prefix);
export const mentionMessage = forward(() => slots.mentionMessage);
export const isBareMention = forward(() => slots.isBareMention);
export const unknownCommandMessage = forward(() => slots.unknownCommandMessage);
export const grantJoinRole = forward(() => slots.grantJoinRole);
export const runModeration = forward(() => slots.runModeration);
export const runChannelLock = forward(() => slots.runChannelLock);
export const targetUserID = forward(() => slots.targetUserID);
export const resolveTarget = forward(() => slots.resolveTarget);
export const resolveBanTarget = forward(() => slots.resolveBanTarget);
export const resolveAssetTarget = forward(() => slots.resolveAssetTarget);
export const moderationReason = forward(() => slots.moderationReason);
export const formatStamp = forward(() => slots.formatStamp);
export const formatDayStamp = forward(() => slots.formatDayStamp);
export const formatAge = forward(() => slots.formatAge);
export const replyUserInfo = forward(() => slots.replyUserInfo);
export const replyGuildInfo = forward(() => slots.replyGuildInfo);
export const replyUserAsset = forward(() => slots.replyUserAsset);
export const replyGuildAsset = forward(() => slots.replyGuildAsset);
export const runPurge = forward(() => slots.runPurge);
export const replyEmojiDump = forward(() => slots.replyEmojiDump);
export const replyEmojiList = forward(() => slots.replyEmojiList);
export const replyEmojiIdDrop = forward(() => slots.replyEmojiIdDrop);
export const replyStickerDump = forward(() => slots.replyStickerDump);
export const replyChangelog = forward(() => slots.replyChangelog);
export const startPaginator = forward(() => slots.startPaginator);
export const handleAiMessage = forward(() => slots.handleAiMessage);

const names = Object.keys(slots) as (keyof typeof slots)[];

export function runtimeFromModules(
  modules: readonly Record<string, unknown>[],
  runModeration: RuntimeInstall['runModeration'],
  palette: RuntimeBrand,
): RuntimeInstall {
  const entries = names.map((name) => [
    name,
    name === 'runModeration' ? runModeration : modules.find((mod) => Object.hasOwn(mod, name))?.[name],
  ]);
  return { ...Object.fromEntries(entries), brand: palette } as RuntimeInstall;
}

function color(value: number, name: string): void {
  if (typeof value !== 'number' || (value & 0xffffff) !== value) {
    throw new Error(`cor ${name} inválida.`);
  }
}

export function installRuntime(next: RuntimeInstall): void {
  for (const name of names) {
    if (typeof next[name] !== 'function') throw new Error(`${name}() não é função.`);
  }
  const commandPrefix = next.prefix();
  if (typeof commandPrefix !== 'string' || commandPrefix.length === 0) {
    throw new Error('prefix() não devolveu texto.');
  }
  const mention = next.mentionMessage(commandPrefix);
  if (typeof mention !== 'string' || mention.length === 0) {
    throw new Error('mentionMessage() não devolveu texto.');
  }
  if (typeof next.isBareMention('<@1>', '1', true) !== 'boolean') {
    throw new Error('isBareMention() não devolveu boolean.');
  }
  if (typeof next.unknownCommandMessage('a.nope', 'a.', []) !== 'string' || next.unknownCommandMessage('a.ajuda', 'a.', ['ajuda']) != null) {
    throw new Error('unknownCommandMessage() não separou comando faltando de comando conhecido.');
  }
  color(next.brand.primary, 'primary');
  color(next.brand.eyes, 'eyes');
  color(next.brand.background, 'background');
  const { brand: palette, ...functions } = next;
  Object.assign(slots, functions);
  // Quem importa brand segura a referência: muta in-place, nunca troca o objeto.
  Object.assign(brand, palette);
}
