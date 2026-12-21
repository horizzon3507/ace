import { embed, formatDuration, type Embed, type Payload } from 'yuzuha';
import { brand } from './brand.js';
import { track } from './guild-metrics.js';
import { emoji } from './emoji.js';
import {
  LOG_CATEGORIES,
  LOG_CATEGORY_LABELS,
  guildLogsConfig,
  isLogChannel,
  resolveLogChannel,
  type GuildLogsConfig,
  type LogCategory,
} from './guild-logs.js';
import { diffPermissionLabels } from './permissions.js';
import { LogCache } from './guild-logs-cache.js';
import {
  cancelPendingFusion,
  fusionKey,
  markFusionLogged,
  markFusionSuppressed,
  resetLogFusion,
  scheduleDomainFusion,
  type LogFusionData,
} from './guild-logs-fusion.js';
import { guildBeta } from './guild-beta.js';
import { isTicketChannel } from './tickets.js';

export { LOG_CATEGORIES, LOG_CATEGORY_LABELS };
export type { GuildLogsConfig, LogCategory };

const MAX_MESSAGE_CACHE = 3_000;
const MAX_VOICE_CACHE = 4_000;
const MAX_RECENT_MOD = 256;
const MOD_DEDUP_MS = 4_000;
const MAX_FIELD_TEXT = 900;
const MAX_LISTED_ITEMS = 10;

export type LogSender = {
  send(channelID: string, payload: Payload): Promise<unknown>;
};

export type CachedMessageSnapshot = {
  readonly id: string;
  readonly guildId: string;
  readonly channelId: string;
  readonly authorId?: string;
  readonly authorTag?: string;
  readonly authorBot: boolean;
  readonly content: string;
  readonly attachments: readonly string[];
};

export type MessageLikeForLog = {
  readonly id?: string;
  readonly guildId?: string | null;
  readonly channelId?: string;
  readonly content?: string | null;
  readonly author?: {
    readonly id?: string;
    readonly username?: string;
    readonly globalName?: string | null;
    readonly bot?: boolean;
  } | null;
  readonly attachments?: unknown;
};

export type MemberLikeForLog = {
  readonly id?: string;
  readonly nick?: string | null;
  readonly guild?: { readonly id?: string } | null;
  readonly user?: {
    readonly id?: string;
    readonly username?: string;
    readonly globalName?: string | null;
    readonly bot?: boolean;
  } | null;
  readonly roles?: { readonly cache?: Map<string, { readonly id: string }> | Iterable<unknown> } | readonly string[] | null;
  readonly communicationDisabledUntil?: Date | string | number | null;
  readonly communication_disabled_until?: Date | string | number | null;
};

export type BanLikeForLog = {
  readonly guildId?: string;
  readonly reason?: string | null;
  readonly user?: {
    readonly id?: string;
    readonly username?: string;
    readonly globalName?: string | null;
  } | null;
};

export type ChannelLikeForLog = {
  readonly id?: string;
  readonly guildId?: string | null;
  readonly name?: string | null;
  readonly type?: number;
  readonly topic?: string | null;
  readonly rateLimitPerUser?: number | null;
  readonly rate_limit_per_user?: number | null;
  readonly nsfw?: boolean | null;
  readonly parentId?: string | null;
  readonly parent_id?: string | null;
  readonly position?: number;
};

export type PermissionBitsLike =
  | string
  | number
  | bigint
  | { readonly bitfield?: bigint | string | number }
  | null;

export type RoleLikeForLog = {
  readonly id?: string;
  readonly guildId?: string;
  readonly name?: string;
  readonly color?: number;
  readonly permissions?: PermissionBitsLike;
  readonly _permissions?: string | number | bigint;
  readonly hoist?: boolean;
  readonly mentionable?: boolean;
  readonly position?: number;
};

export type VoiceStateLikeForLog = {
  readonly guild_id?: string | null;
  readonly channel_id?: string | null;
  readonly user_id?: string;
  readonly mute?: boolean;
  readonly deaf?: boolean;
  readonly self_mute?: boolean;
  readonly self_deaf?: boolean;
  readonly self_stream?: boolean;
  readonly self_video?: boolean;
  readonly member?: {
    readonly user?: { readonly id?: string; readonly username?: string; readonly globalName?: string | null; readonly bot?: boolean };
  };
};

export type InviteLikeForLog = {
  readonly code?: string;
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly channelId?: string | null;
  readonly channel_id?: string | null;
  readonly guildSnapshot?: { readonly id?: string | null; readonly name?: string | null } | null;
  readonly channelSnapshot?: { readonly id?: string | null; readonly name?: string | null } | null;
  readonly inviter?: {
    readonly id?: string;
    readonly username?: string;
    readonly globalName?: string | null;
    readonly bot?: boolean;
  } | null;
  readonly maxUses?: number | null;
  readonly maxAge?: number | null;
  readonly temporary?: boolean | null;
};

export type InviteDeleteLikeForLog = {
  readonly code?: string;
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly channelId?: string | null;
  readonly channel_id?: string | null;
};

export type EmojiLikeForLog = {
  readonly id?: string;
  readonly name?: string;
};

export type EmojisUpdateLikeForLog = {
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly emojis?: readonly EmojiLikeForLog[] | null;
};

export type StickerLikeForLog = {
  readonly id?: string;
  readonly name?: string;
};

export type StickersUpdateLikeForLog = {
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly stickers?: readonly StickerLikeForLog[] | null;
};

export type GuildLikeForLog = {
  readonly id?: string;
  readonly name?: string;
  readonly icon?: string | null;
  readonly banner?: string | null;
  readonly splash?: string | null;
  readonly vanityURLCode?: string | null;
  readonly ownerId?: string | null;
  readonly verificationLevel?: number;
  readonly defaultMessageNotifications?: number;
  readonly explicitContentFilter?: number;
  readonly afkChannelId?: string | null;
  readonly afkTimeout?: number;
  readonly systemChannelId?: string | null;
  readonly rulesChannelId?: string | null;
  readonly nsfwLevel?: number;
  readonly nsfw?: boolean;
  readonly contentWarningText?: string | null;
  readonly mfaLevel?: number;
};

export type ChannelPinsUpdateLikeForLog = {
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly channelId?: string | null;
  readonly channel_id?: string | null;
  readonly lastPinTimestamp?: string | null;
  readonly last_pin_timestamp?: string | null;
};

export type WebhooksUpdateLikeForLog = {
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
  readonly channelId?: string | null;
  readonly channel_id?: string | null;
};

export type ModerationLogEntry = {
  readonly guildId: string;
  readonly action: 'kick' | 'ban' | 'softban' | 'timeout' | 'unban' | 'lock' | 'unlock' | 'clear' | 'purge';
  readonly moderatorId: string;
  readonly moderatorName?: string;
  readonly targetId?: string;
  readonly targetLabel?: string;
  readonly channelId?: string;
  readonly reason?: string;
  readonly detail?: string;
};

type CachedVoiceState = {
  readonly channelId: string | null;
  readonly serverMute: boolean;
  readonly serverDeaf: boolean;
  readonly selfMute: boolean;
  readonly selfDeaf: boolean;
  readonly selfStream: boolean;
  readonly selfVideo: boolean;
};

let transport: LogSender | undefined;
const messageCache = new LogCache<CachedMessageSnapshot>(MAX_MESSAGE_CACHE);
const voiceStateByUser = new LogCache<CachedVoiceState>(MAX_VOICE_CACHE);
const emojiCacheByGuild = new Map<string, Map<string, string>>();
const stickerCacheByGuild = new Map<string, Map<string, string>>();
const recentModActions = new LogCache<number>(MAX_RECENT_MOD);

export function bindLogTransport(next: LogSender | undefined): void {
  transport = next;
}

export function resetGuildLogsRuntime(): void {
  transport = undefined;
  messageCache.clear();
  voiceStateByUser.clear();
  emojiCacheByGuild.clear();
  stickerCacheByGuild.clear();
  recentModActions.clear();
  resetLogFusion();
}

export function sanitizeText(raw: string | null | undefined, fallback = '_vazio_'): string {
  const cleaned = (raw ?? '')
    .replace(/@(everyone|here)\b/gi, '@\u200b$1')
    .trim();
  if (!cleaned) return fallback;
  if (cleaned.length <= MAX_FIELD_TEXT) return cleaned;
  return `${cleaned.slice(0, MAX_FIELD_TEXT - 1).trimEnd()}…`;
}

export function formatUserLabel(user?: { readonly id?: string; readonly username?: string; readonly globalName?: string | null } | null, fallbackId?: string): string {
  const id = user?.id ?? fallbackId;
  const name = user?.globalName?.trim() || user?.username?.trim();
  if (id && name) return `<@${id}> (**${name}**)`;
  if (id) return `<@${id}>`;
  if (name) return `**${name}**`;
  return '_desconhecido_';
}

const NO_ATTACHMENTS: readonly string[] = [];

function extractAttachmentNames(raw: unknown): readonly string[] {
  if (!raw || typeof raw !== 'object') return NO_ATTACHMENTS;
  const names: string[] = [];
  const iter = typeof (raw as { values?: unknown }).values === 'function'
    ? (raw as { values(): Iterable<unknown> }).values()
    : Symbol.iterator in raw
      ? (raw as Iterable<unknown>)
      : null;
  if (!iter) return [];
  for (const item of iter) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { filename?: unknown; name?: unknown };
    const label =
      typeof rec.filename === 'string' && rec.filename.trim()
        ? rec.filename.trim()
        : typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : '';
    if (label) names.push(label);
    if (names.length >= 6) break;
  }
  return names;
}

function extractMemberRoleIds(roles: MemberLikeForLog['roles']): string[] {
  if (!roles) return [];
  if (Array.isArray(roles)) {
    return roles.filter((id): id is string => typeof id === 'string');
  }
  const cache = (roles as { cache?: unknown }).cache;
  if (cache instanceof Map) {
    return [...cache.keys()].filter((id): id is string => typeof id === 'string');
  }
  if (cache && typeof (cache as Iterable<unknown>)[Symbol.iterator] === 'function') {
    const out: string[] = [];
    for (const item of cache as Iterable<unknown>) {
      if (typeof item === 'string') out.push(item);
      else if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
        out.push((item as { id: string }).id);
      }
    }
    return out;
  }
  return [];
}

function twoDigits(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${twoDigits(d.getDate())}/${twoDigits(d.getMonth() + 1)}/${d.getFullYear()} ${twoDigits(d.getHours())}:${twoDigits(d.getMinutes())}`;
}

export function formatDurationSeconds(rawSeconds: number, zeroLabel = 'desativado'): string {
  const total = Math.max(0, Math.floor(rawSeconds));
  if (total === 0) return zeroLabel;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}min`);
  if (seconds > 0 && parts.length < 2) parts.push(`${seconds}s`);
  return parts.join(' ') || zeroLabel;
}

function booleanLabel(value: boolean): string {
  return value ? 'sim' : 'não';
}

export function parsePermissionBits(value: unknown): bigint | undefined {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value));
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return BigInt(trimmed);
  }
  return undefined;
}

function extractPermissionBits(role: RoleLikeForLog): bigint | undefined {
  const raw = role.permissions;
  return parsePermissionBits(typeof raw === 'object' ? raw?.bitfield : raw) ?? parsePermissionBits(role._permissions);
}

export function formatPermissionLabels(labels: readonly string[]): string {
  const shown = labels.slice(0, MAX_LISTED_ITEMS).join(', ');
  return labels.length > MAX_LISTED_ITEMS ? `${shown} e mais ${labels.length - MAX_LISTED_ITEMS}` : shown;
}

function parseTimeoutValue(member: MemberLikeForLog): number | null {
  const raw = member.communicationDisabledUntil ?? member.communication_disabled_until;
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    const time = raw.getTime();
    return Number.isFinite(time) && time > 0 ? time : null;
  }
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw === 'string' && raw.trim()) {
    const time = Date.parse(raw);
    return Number.isFinite(time) && time > 0 ? time : null;
  }
  return null;
}

function channelTypeLabel(type: number | undefined): string {
  if (type === undefined) return '—';
  switch (type) {
    case 0: return 'Texto';
    case 1: return 'DM';
    case 2: return 'Voz';
    case 3: return 'Grupo DM';
    case 4: return 'Categoria';
    case 5: return 'Anúncio';
    case 10: return 'Thread de anúncio';
    case 11: return 'Thread pública';
    case 12: return 'Thread privada';
    case 15: return 'Fórum';
    case 16: return 'Mídia';
    case 998: return 'Link';
    case 999: return 'Notas pessoais';
    default: return `Tipo ${type}`;
  }
}

function isThreadType(type: number | undefined): boolean {
  return type === 10 || type === 11 || type === 12;
}

function readChannelSlowmode(channel: ChannelLikeForLog): number | undefined {
  const value = channel.rateLimitPerUser ?? channel.rate_limit_per_user;
  if (value === undefined || value === null || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.floor(value));
}

function channelRef(id: string | null | undefined): string {
  return id ? `<#${id}>` : '`nenhum`';
}

function pushEnumChange(
  changes: string[],
  label: string,
  before: number | undefined,
  after: number | undefined,
  labels: Readonly<Record<number, string>>,
): void {
  if (before === after) return;
  if (before === undefined && after === undefined) return;
  const fmt = (value: number | undefined) => (value === undefined ? '—' : labels[value] ?? `Valor ${value}`);
  changes.push(`${emoji.dot} **${label}**: \`${fmt(before)}\` → \`${fmt(after)}\``);
}

function pushAssetChange(
  changes: string[],
  label: string,
  before: string | null | undefined,
  after: string | null | undefined,
): void {
  if (before === after) return;
  if (before === undefined && after === undefined) return;
  const oldVal = before ?? null;
  const newVal = after ?? null;
  if (oldVal === newVal) return;
  let state: string;
  if (!oldVal && newVal) state = 'definido';
  else if (oldVal && !newVal) state = 'removido';
  else state = 'atualizado';
  changes.push(`${emoji.dot} **${label}**: ${state}`);
}

function formatListedNames(names: readonly string[]): string {
  const shown = names.slice(0, MAX_LISTED_ITEMS).map((name) => `\`${sanitizeText(name, '—')}\``).join(', ');
  return names.length > MAX_LISTED_ITEMS ? `${shown} e mais ${names.length - MAX_LISTED_ITEMS}` : shown;
}

export function recordModDedup(guildId: string, action: string, targetId: string): void {
  const key = `${guildId}:${action}:${targetId}`;
  recentModActions.set(key, Date.now());
  if (action === 'kick' || action === 'ban') cancelPendingFusion(fusionKey('leave', guildId, targetId));
  if (action === 'ban' || action === 'unban') cancelPendingFusion(fusionKey(action, guildId, targetId));
}

export function hasRecentModDedup(guildId: string, action: string, targetId: string): boolean {
  const key = `${guildId}:${action}:${targetId}`;
  const at = recentModActions.get(key);
  if (at === undefined) return false;
  if (Date.now() - at <= MOD_DEDUP_MS) return true;
  recentModActions.delete(key);
  return false;
}

export function wasRecentlyLoggedByMod(guildId: string, action: string, targetId: string): boolean {
  return hasRecentModDedup(guildId, action, targetId);
}

export async function dispatchLog(
  guildId: string | null | undefined,
  category: LogCategory,
  card: Embed,
  sourceChannelId?: string | null,
): Promise<boolean> {
  if (!guildId || !transport) return false;
  if (!(await guildBeta(guildId))) return false;
  const target = logDestination(await guildLogsConfig(guildId), category, sourceChannelId);
  return target ? sendLog(target, card) : false;
}

function logDestination(
  config: GuildLogsConfig | undefined,
  category: LogCategory,
  sourceChannelId?: string | null,
): string | undefined {
  const target = resolveLogChannel(config, category);
  if (!target || !sourceChannelId) return target;
  if (isLogChannel(config, sourceChannelId)) return undefined;
  if ((category === 'messages' || category === 'reactions' || category === 'deletions') && config?.ignoredChannels?.includes(sourceChannelId)) return undefined;
  return target;
}

async function sendLog(targetChannel: string, card: Embed): Promise<boolean> {
  if (!transport) return false;
  try {
    await transport.send(targetChannel, { embeds: [card] });
    return true;
  } catch {
    return false;
  }
}

function scheduleCardFusion(params: {
  readonly kind: string;
  readonly guildId: string;
  readonly targetId: string;
  readonly data?: LogFusionData;
  readonly category: LogCategory;
  readonly card: Embed;
  readonly sourceChannelId?: string | null;
}): boolean {
  return scheduleDomainFusion({
    key: fusionKey(params.kind, params.guildId, params.targetId),
    kind: params.kind,
    guildId: params.guildId,
    targetId: params.targetId,
    data: params.data ?? {},
    flush: () => dispatchLog(params.guildId, params.category, params.card, params.sourceChannelId),
  });
}

function memberDisplayName(member: MemberLikeForLog): string | undefined {
  const name = member.user?.globalName?.trim() || member.user?.username?.trim();
  return name || undefined;
}

export function rememberMessageForLogs(message: MessageLikeForLog): void {
  if (!message.id || !message.guildId || !message.channelId) return;
  const { id, guildId, channelId, author } = message;
  messageCache.set(id, {
    id, guildId, channelId,
    authorId: author?.id,
    authorTag: author?.globalName || author?.username,
    authorBot: Boolean(author?.bot),
    content: message.content ?? '',
    attachments: extractAttachmentNames(message.attachments),
  });
}

export async function logMessageEdit(
  oldMessage: MessageLikeForLog | null | undefined,
  newMessage: MessageLikeForLog,
): Promise<boolean> {
  const cached = newMessage.id ? messageCache.get(newMessage.id) : undefined;
  const guildId = newMessage.guildId ?? oldMessage?.guildId ?? cached?.guildId;
  const channelId = newMessage.channelId ?? oldMessage?.channelId ?? cached?.channelId;
  if (!guildId || !channelId) return false;

  const author = newMessage.author ?? oldMessage?.author;
  const isBot = author?.bot ?? cached?.authorBot ?? false;
  const before = oldMessage?.content ?? cached?.content;
  const after = newMessage.content ?? undefined;
  const authorId = author?.id ?? cached?.authorId;
  const authorTag = author?.globalName || author?.username || cached?.authorTag;

  if (newMessage.id && (after !== undefined || (cached && newMessage.attachments !== undefined))) {
    messageCache.set(newMessage.id, {
      id: newMessage.id, guildId, channelId, authorId, authorTag, authorBot: isBot,
      content: after ?? before ?? '',
      attachments: newMessage.attachments === undefined && cached
        ? cached.attachments
        : extractAttachmentNames(newMessage.attachments ?? oldMessage?.attachments),
    });
  }
  if (after === undefined || before === after || !transport) return false;
  const config = await guildLogsConfig(guildId);
  if (isBot && config?.ignoreBots !== false) return false;
  const target = logDestination(config, 'messages', channelId);
  if (!target || await isTicketChannel(guildId, channelId)) return false;

  const authorText = formatUserLabel({ id: authorId, username: authorTag });

  const card = embed({
    color: brand.primary,
    title: `${emoji.quillPen} Mensagem editada`,
    description: `${emoji.dot} **Autor**: ${authorText}\n${emoji.dot} **Canal**: <#${channelId}>`,
    fields: [
      { name: 'Antes', value: sanitizeText(before, '_não estava em cache_'), inline: false },
      { name: 'Depois', value: sanitizeText(after), inline: false },
    ],
    footer: { text: `Mensagem ID: ${newMessage.id ?? '—'}` },
    timestamp: new Date().toISOString(),
  });

  return sendLog(target, card);
}

export async function logMessageDelete(message: MessageLikeForLog): Promise<boolean> {
  const cached = message.id ? messageCache.get(message.id) : undefined;
  if (message.id) messageCache.delete(message.id);

  const guildId = message.guildId ?? cached?.guildId;
  const channelId = message.channelId ?? cached?.channelId;
  if (!guildId || !channelId) return false;

  if (!transport) return false;
  const config = await guildLogsConfig(guildId);
  if ((message.author?.bot ?? cached?.authorBot) && config?.ignoreBots !== false) return false;
  const target = logDestination(config, 'messages', channelId);
  if (!target || await isTicketChannel(guildId, channelId)) return false;

  const content = message.content ?? cached?.content;
  const attachments = extractAttachmentNames(message.attachments);
  const effectiveAttachments = attachments.length > 0 ? attachments : (cached?.attachments ?? NO_ATTACHMENTS);
  const authorText = formatUserLabel(message.author ?? { id: cached?.authorId, username: cached?.authorTag });

  const fields: { name: string; value: string; inline?: boolean }[] = [
    {
      name: 'Conteúdo',
      value: sanitizeText(content, effectiveAttachments.length > 0 ? '_somente anexos_' : '_não estava em cache_'),
      inline: false,
    },
  ];
  if (effectiveAttachments.length > 0) {
    fields.push({
      name: `Anexos (${effectiveAttachments.length})`,
      value: effectiveAttachments.map((name) => `\`${name}\``).join(', '),
      inline: false,
    });
  }

  const card = embed({
    color: brand.error,
    title: `${emoji.purge} Mensagem apagada`,
    description: `${emoji.dot} **Autor**: ${authorText}\n${emoji.dot} **Canal**: <#${channelId}>`,
    fields,
    footer: { text: `Mensagem ID: ${message.id ?? '—'}` },
    timestamp: new Date().toISOString(),
  });

  return sendLog(target, card);
}

export async function logMessageDeleteBulk(payload: {
  readonly guildId?: string | null;
  readonly channelId?: string;
  readonly ids?: readonly string[];
}): Promise<boolean> {
  const { guildId, channelId } = payload;
  const ids = payload.ids ?? [];
  if (!guildId || !channelId || ids.length === 0) return false;

  const samples: CachedMessageSnapshot[] = [];
  let humanCount = 0;
  for (const id of ids) {
    const snap = messageCache.get(id);
    if (!snap) continue;
    messageCache.delete(id);
    if (humanCount === 5 || (snap.authorBot && samples.length >= 5) || !snap.content.trim()) continue;
    samples.push(snap);
    if (!snap.authorBot) humanCount++;
  }

  if (!transport) return false;
  const config = await guildLogsConfig(guildId);
  const target = logDestination(config, 'messages', channelId);
  if (!target || await isTicketChannel(guildId, channelId)) return false;
  const previews: string[] = [];
  for (const snap of samples) {
    if (snap.authorBot && config?.ignoreBots !== false) continue;
    const who = snap.authorTag ?? snap.authorId ?? 'usuário';
    previews.push(`• **${who}**: ${sanitizeText(snap.content).slice(0, 110)}`);
    if (previews.length === 5) break;
  }
  const fields: { name: string; value: string; inline?: boolean }[] = [];
  if (previews.length > 0) {
    fields.push({
      name: 'Amostra em cache',
      value: previews.join('\n'),
      inline: false,
    });
  }

  const card = embed({
    color: brand.canary,
    title: `${emoji.purge} Mensagens apagadas em massa`,
    description: `${emoji.dot} **Canal**: <#${channelId}>\n${emoji.dot} **Quantidade**: **${ids.length}** mensagem(ns)`,
    ...(fields.length > 0 ? { fields } : {}),
    timestamp: new Date().toISOString(),
  });

  return sendLog(target, card);
}

export async function logMemberJoin(member: MemberLikeForLog): Promise<boolean> {
  const guildId = member.guild?.id;
  if (!guildId) return false;
  const userId = member.user?.id ?? member.id;
  const isBot = Boolean(member.user?.bot);
  const kind = isBot ? 'Bot / App' : 'Membro';

  const card = embed({
    color: brand.online,
    title: `${emoji.loginBox} ${kind} entrou no servidor`,
    description: `${emoji.dot} **Usuário**: ${formatUserLabel(member.user, userId)}\n${emoji.dot} **ID**: \`${userId ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });

  if (isBot && userId) {
    return scheduleCardFusion({
      kind: 'botadd',
      guildId,
      targetId: userId,
      data: { targetName: memberDisplayName(member) },
      category: 'members',
      card,
    });
  }

  return dispatchLog(guildId, 'members', card);
}

export async function logMemberLeave(member: MemberLikeForLog): Promise<boolean> {
  const guildId = member.guild?.id;
  if (!guildId) return false;
  const userId = member.user?.id ?? member.id;
  const roleIds = extractMemberRoleIds(member.roles).filter((id) => id !== guildId);

  const lines = [
    `${emoji.dot} **Usuário**: ${formatUserLabel(member.user, userId)}`,
    `${emoji.dot} **ID**: \`${userId ?? '—'}\``,
  ];
  if (roleIds.length > 0) {
    lines.push(`${emoji.dot} **Cargos**: ${roleIds.slice(0, 12).map((id) => `<@&${id}>`).join(' ')}`);
  }

  const card = embed({
    color: brand.error,
    title: `${emoji.doorOpen} Membro saiu do servidor`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });

  if (!userId) return dispatchLog(guildId, 'members', card);

  if (hasRecentModDedup(guildId, 'kick', userId) || hasRecentModDedup(guildId, 'ban', userId)) {
    markFusionSuppressed(fusionKey('leave', guildId, userId));
    return false;
  }

  return scheduleCardFusion({
    kind: 'leave',
    guildId,
    targetId: userId,
    data: { targetName: memberDisplayName(member) },
    category: 'members',
    card,
  });
}

export async function logMemberUpdate(
  oldMember: MemberLikeForLog | null | undefined,
  newMember: MemberLikeForLog,
): Promise<boolean> {
  const guildId = newMember.guild?.id ?? oldMember?.guild?.id;
  if (!guildId || !oldMember) return false;

  const changes: string[] = [];
  const oldNick = oldMember.nick ?? null;
  const newNick = newMember.nick ?? null;
  if (oldNick !== newNick) {
    changes.push(
      `${emoji.dot} **Apelido**: \`${oldNick ?? 'nenhum'}\` → \`${newNick ?? 'nenhum'}\``,
    );
  }

  const prevRoles = new Set(extractMemberRoleIds(oldMember.roles));
  const nextRoles = new Set(extractMemberRoleIds(newMember.roles));
  const added = [...nextRoles].filter((id) => !prevRoles.has(id) && id !== guildId);
  const removed = [...prevRoles].filter((id) => !nextRoles.has(id) && id !== guildId);
  if (added.length > 0) {
    changes.push(`${emoji.dot} **Cargos adicionados**: ${added.map((id) => `<@&${id}>`).join(' ')}`);
  }
  if (removed.length > 0) {
    changes.push(`${emoji.dot} **Cargos removidos**: ${removed.map((id) => `<@&${id}>`).join(' ')}`);
  }

  const oldTimeout = parseTimeoutValue(oldMember);
  const newTimeout = parseTimeoutValue(newMember);
  if (oldTimeout !== newTimeout) {
    const now = Date.now();
    if (oldTimeout === null && newTimeout !== null) {
      const durationMs = Math.max(1_000, Math.ceil((newTimeout - now) / 1_000) * 1_000);
      let durationText: string;
      try {
        durationText = formatDuration(durationMs);
      } catch {
        durationText = formatDurationSeconds(Math.ceil(durationMs / 1_000), '—');
      }
      changes.push(
        `${emoji.dot} **Timeout aplicado**: até \`${formatDateTime(newTimeout)}\` (duração: ${durationText})`,
      );
    } else if (oldTimeout !== null && newTimeout === null) {
      if (oldTimeout <= now) {
        changes.push(`${emoji.dot} **Timeout expirado** (expirava em \`${formatDateTime(oldTimeout)}\`)`);
      } else {
        changes.push(`${emoji.dot} **Timeout removido** (expirava em \`${formatDateTime(oldTimeout)}\`)`);
      }
    } else if (oldTimeout !== null && newTimeout !== null) {
      const remainingMs = Math.ceil((newTimeout - now) / 1_000) * 1_000;
      let durationText = '';
      if (remainingMs > 0) {
        try {
          durationText = formatDuration(remainingMs);
        } catch {
          durationText = '';
        }
      }
      changes.push(
        `${emoji.dot} **Timeout alterado**: \`${formatDateTime(oldTimeout)}\` → \`${formatDateTime(newTimeout)}\`${durationText ? ` (duração: ${durationText})` : ''}`,
      );
    }
  }

  if (changes.length === 0) return false;

  const userId = newMember.user?.id ?? newMember.id;
  const card = embed({
    color: brand.primary,
    title: `${emoji.accountCircle} Membro atualizado`,
    description: [`${emoji.dot} **Usuário**: ${formatUserLabel(newMember.user, userId)}`, ...changes].join('\n'),
    timestamp: new Date().toISOString(),
  });

  return dispatchLog(guildId, 'members', card);
}

export async function logGuildBan(ban: BanLikeForLog, action: 'ban' | 'unban'): Promise<boolean> {
  const guildId = ban.guildId;
  const userId = ban.user?.id;
  if (!guildId) return false;

  const isBan = action === 'ban';
  if (userId && isBan) markFusionSuppressed(fusionKey('leave', guildId, userId));
  if (userId && hasRecentModDedup(guildId, action, userId)) {
    markFusionLogged(fusionKey(action, guildId, userId), 'domain');
    return false;
  }
  const lines = [
    `${emoji.dot} **Usuário**: ${formatUserLabel(ban.user, userId)}`,
    `${emoji.dot} **ID**: \`${userId ?? '—'}\``,
  ];
  if (ban.reason?.trim()) {
    lines.push(`${emoji.dot} **Motivo**: ${sanitizeText(ban.reason)}`);
  }

  const card = embed({
    color: isBan ? brand.error : brand.online,
    title: isBan ? `${emoji.ban} Membro banido` : `${emoji.unban} Membro desbanido`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });

  if (!userId) return dispatchLog(guildId, 'moderation', card);
  const targetName = ban.user?.globalName?.trim() || ban.user?.username?.trim() || undefined;
  return scheduleCardFusion({
    kind: action,
    guildId,
    targetId: userId,
    data: { ...(targetName ? { targetName } : {}), reason: ban.reason ?? null },
    category: 'moderation',
    card,
  });
}

const MOD_META: Readonly<Record<ModerationLogEntry['action'], { readonly title: string; readonly icon: keyof typeof emoji; readonly color: number }>> = Object.freeze({
  kick: { title: 'Membro expulso', icon: 'kick', color: brand.error },
  ban: { title: 'Membro banido', icon: 'ban', color: brand.error },
  softban: { title: 'Softban aplicado', icon: 'ban', color: brand.error },
  timeout: { title: 'Membro silenciado', icon: 'time', color: brand.canary },
  unban: { title: 'Membro desbanido', icon: 'unban', color: brand.online },
  lock: { title: 'Canal trancado', icon: 'lock', color: brand.canary },
  unlock: { title: 'Canal destrancado', icon: 'unlock', color: brand.online },
  clear: { title: 'Limpeza de canal', icon: 'purge', color: brand.canary },
  purge: { title: 'Limpeza por membro', icon: 'purge', color: brand.canary },
});

export async function logModerationAction(entry: ModerationLogEntry): Promise<boolean> {
  if (!entry.guildId) return false;

  track(entry.guildId, 'moderation');
  if ((entry.action === 'ban' || entry.action === 'softban' || entry.action === 'unban' || entry.action === 'kick') && entry.targetId) {
    if (entry.action === 'softban') {
      recordModDedup(entry.guildId, 'ban', entry.targetId);
      recordModDedup(entry.guildId, 'unban', entry.targetId);
    } else {
      recordModDedup(entry.guildId, entry.action, entry.targetId);
    }
  }
  if ((entry.action === 'lock' || entry.action === 'unlock') && entry.channelId) {
    recordModDedup(entry.guildId, entry.action, entry.channelId);
  }

  const meta = MOD_META[entry.action];
  const lines: string[] = [
    `${emoji.dot} **Moderador**: ${formatUserLabel({ id: entry.moderatorId, username: entry.moderatorName })}`,
  ];
  if (entry.targetId || entry.targetLabel) {
    lines.push(
      `${emoji.dot} **Alvo**: ${formatUserLabel({ id: entry.targetId, username: entry.targetLabel })}`,
    );
  }
  if (entry.channelId) {
    lines.push(`${emoji.dot} **Canal**: <#${entry.channelId}>`);
  }
  if (entry.detail) {
    lines.push(`${emoji.dot} **Detalhes**: ${entry.detail}`);
  }
  if (entry.reason) {
    lines.push(`${emoji.dot} **Motivo**: ${sanitizeText(entry.reason)}`);
  }

  const card = embed({
    color: meta.color,
    title: `${emoji[meta.icon]} ${meta.title}`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });

  return dispatchLog(entry.guildId, 'moderation', card);
}

export async function logChannelEvent(
  kind: 'create' | 'delete' | 'update',
  first: ChannelLikeForLog,
  second?: ChannelLikeForLog,
): Promise<boolean> {
  const channel = kind === 'update' ? (second ?? first) : first;
  const guildId = channel.guildId ?? first.guildId;
  if (!guildId) return false;
  const isThread = isThreadType(channel.type ?? first.type);
  const containerLabel = isThread ? 'Thread' : 'Canal';
  const icon = isThread ? emoji.chatThread : emoji.hashtag;

  if (kind === 'update') {
    const changes: string[] = [];
    if (first.name !== channel.name) {
      changes.push(`${emoji.dot} **Nome**: \`${first.name ?? '—'}\` → \`${channel.name ?? '—'}\``);
    }
    if ((first.topic ?? '') !== (channel.topic ?? '')) {
      changes.push(`${emoji.dot} **Tópico atualizado**`);
    }
    const oldSlowmode = readChannelSlowmode(first) ?? 0;
    const newSlowmode = readChannelSlowmode(channel) ?? 0;
    if (oldSlowmode !== newSlowmode) {
      changes.push(
        `${emoji.dot} **Modo lento**: \`${formatDurationSeconds(oldSlowmode)}\` → \`${formatDurationSeconds(newSlowmode)}\``,
      );
    }
    if (Boolean(first.nsfw) !== Boolean(channel.nsfw)) {
      changes.push(
        `${emoji.dot} **NSFW**: \`${booleanLabel(Boolean(first.nsfw))}\` → \`${booleanLabel(Boolean(channel.nsfw))}\``,
      );
    }
    const oldParent = first.parentId ?? first.parent_id ?? null;
    const newParent = channel.parentId ?? channel.parent_id ?? null;
    if (oldParent !== newParent) {
      changes.push(`${emoji.dot} **Categoria**: ${channelRef(oldParent)} → ${channelRef(newParent)}`);
    }
    if (first.type !== undefined && channel.type !== undefined && first.type !== channel.type) {
      changes.push(
        `${emoji.dot} **Tipo**: \`${channelTypeLabel(first.type)}\` → \`${channelTypeLabel(channel.type)}\``,
      );
    }
    if (
      (first.position !== undefined || channel.position !== undefined) &&
      first.position !== channel.position
    ) {
      changes.push(`${emoji.dot} **Posição**: \`${first.position ?? '—'}\` → \`${channel.position ?? '—'}\``);
    }
    if (changes.length === 0) return false;

    const card = embed({
      color: brand.primary,
      title: `${icon} ${isThread ? 'Thread atualizada' : 'Canal atualizado'}`,
      description: [`${emoji.dot} **${containerLabel}**: ${channel.id ? `<#${channel.id}>` : `\`${channel.name ?? '—'}\``}`, ...changes].join('\n'),
      timestamp: new Date().toISOString(),
    });
    const targetId = channel.id ?? first.id;
    if (!targetId) return dispatchLog(guildId, 'channels', card);
    const targetName = channel.name ?? first.name ?? undefined;
    return scheduleCardFusion({
      kind: 'channel:update',
      guildId,
      targetId,
      data: targetName ? { targetName } : {},
      category: 'channels',
      card,
    });
  }

  const isCreate = kind === 'create';
  const card = embed({
    color: isCreate ? brand.online : brand.error,
    title: `${icon} ${isCreate ? (isThread ? 'Thread criada' : 'Canal criado') : (isThread ? 'Thread removida' : 'Canal removido')}`,
    description: `${emoji.dot} **${containerLabel}**: ${isCreate && channel.id ? `<#${channel.id}> (**${channel.name ?? channel.id}**)` : `**${channel.name ?? channel.id ?? '—'}**`}\n${emoji.dot} **ID**: \`${channel.id ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });
  const targetId = channel.id ?? first.id;
  if (!targetId) return dispatchLog(guildId, 'channels', card);
  const targetName = channel.name ?? first.name ?? undefined;
  return scheduleCardFusion({
    kind: `channel:${kind}`,
    guildId,
    targetId,
    data: targetName ? { targetName } : {},
    category: 'channels',
    card,
  });
}

export async function logRoleEvent(
  kind: 'create' | 'delete' | 'update',
  params: {
    readonly guildId?: string;
    readonly roleId?: string;
    readonly oldRole?: RoleLikeForLog | null;
    readonly role?: RoleLikeForLog | null;
  },
): Promise<boolean> {
  const guildId = params.guildId ?? params.role?.guildId ?? params.oldRole?.guildId;
  if (!guildId) return false;
  const roleId = params.roleId ?? params.role?.id ?? params.oldRole?.id;

  if (kind === 'update') {
    if (!params.oldRole || !params.role) return false;
    const changes: string[] = [];
    if (params.oldRole.name !== params.role.name) {
      changes.push(`${emoji.dot} **Nome**: \`${params.oldRole.name ?? '—'}\` → \`${params.role.name ?? '—'}\``);
    }
    if (params.oldRole.color !== params.role.color) {
      const hex = (n?: number) => `#${((n ?? 0) >>> 0).toString(16).padStart(6, '0')}`;
      changes.push(`${emoji.dot} **Cor**: \`${hex(params.oldRole.color)}\` → \`${hex(params.role.color)}\``);
    }
    const oldPerms = extractPermissionBits(params.oldRole);
    const newPerms = extractPermissionBits(params.role);
    if (oldPerms !== undefined && newPerms !== undefined && oldPerms !== newPerms) {
      const { added, removed } = diffPermissionLabels(oldPerms, newPerms);
      if (added.length > 0) {
        changes.push(`${emoji.dot} **Permissões adicionadas**: ${formatPermissionLabels(added)}`);
      }
      if (removed.length > 0) {
        changes.push(`${emoji.dot} **Permissões removidas**: ${formatPermissionLabels(removed)}`);
      }
      if (added.length === 0 && removed.length === 0) {
        changes.push(`${emoji.dot} **Permissões atualizadas**`);
      }
    }
    if (
      (params.oldRole.hoist !== undefined || params.role.hoist !== undefined) &&
      Boolean(params.oldRole.hoist) !== Boolean(params.role.hoist)
    ) {
      changes.push(
        `${emoji.dot} **Exibido separadamente**: \`${booleanLabel(Boolean(params.oldRole.hoist))}\` → \`${booleanLabel(Boolean(params.role.hoist))}\``,
      );
    }
    if (
      (params.oldRole.mentionable !== undefined || params.role.mentionable !== undefined) &&
      Boolean(params.oldRole.mentionable) !== Boolean(params.role.mentionable)
    ) {
      changes.push(
        `${emoji.dot} **Mencionável**: \`${booleanLabel(Boolean(params.oldRole.mentionable))}\` → \`${booleanLabel(Boolean(params.role.mentionable))}\``,
      );
    }
    if (
      (params.oldRole.position !== undefined || params.role.position !== undefined) &&
      params.oldRole.position !== params.role.position
    ) {
      changes.push(
        `${emoji.dot} **Posição**: \`${params.oldRole.position ?? '—'}\` → \`${params.role.position ?? '—'}\``,
      );
    }
    if (changes.length === 0) return false;

    const card = embed({
      color: brand.primary,
      title: `${emoji.priceTag} Cargo atualizado`,
      description: [`${emoji.dot} **Cargo**: ${roleId ? `<@&${roleId}>` : `**${params.role.name ?? '—'}**`}`, ...changes].join('\n'),
      timestamp: new Date().toISOString(),
    });
    if (!roleId) return dispatchLog(guildId, 'roles', card);
    const targetName = params.role.name ?? params.oldRole.name ?? undefined;
    return scheduleCardFusion({
      kind: 'role:update',
      guildId,
      targetId: roleId,
      data: targetName ? { targetName } : {},
      category: 'roles',
      card,
    });
  }

  const isCreate = kind === 'create';
  const name = params.role?.name ?? params.oldRole?.name;
  const card = embed({
    color: isCreate ? brand.online : brand.error,
    title: isCreate ? `${emoji.priceTag} Cargo criado` : `${emoji.priceTag} Cargo removido`,
    description: `${emoji.dot} **Cargo**: ${isCreate && roleId ? `<@&${roleId}>` : `**${name ?? roleId ?? '—'}**`}\n${emoji.dot} **ID**: \`${roleId ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });
  if (!roleId) return dispatchLog(guildId, 'roles', card);
  return scheduleCardFusion({
    kind: `role:${kind}`,
    guildId,
    targetId: roleId,
    data: name ? { targetName: name } : {},
    category: 'roles',
    card,
  });
}

type VoiceFlagKey = 'serverMute' | 'serverDeaf' | 'selfMute' | 'selfDeaf' | 'selfStream' | 'selfVideo';

const VOICE_FLAG_CHANGES: Readonly<
  Record<
    VoiceFlagKey,
    {
      readonly onTitle: string;
      readonly offTitle: string;
      readonly icon: keyof typeof emoji;
      readonly onColor: number;
      readonly offColor: number;
    }
  >
> = Object.freeze({
  serverMute: {
    onTitle: 'Microfone bloqueado pelo servidor',
    offTitle: 'Microfone liberado pelo servidor',
    icon: 'volumeMute',
    onColor: brand.canary,
    offColor: brand.online,
  },
  serverDeaf: {
    onTitle: 'Áudio bloqueado pelo servidor',
    offTitle: 'Áudio liberado pelo servidor',
    icon: 'volumeMute',
    onColor: brand.canary,
    offColor: brand.online,
  },
  selfMute: {
    onTitle: 'Membro silenciou-se',
    offTitle: 'Membro reativou o microfone',
    icon: 'micOff',
    onColor: brand.canary,
    offColor: brand.online,
  },
  selfDeaf: {
    onTitle: 'Membro desativou o áudio',
    offTitle: 'Membro reativou o áudio',
    icon: 'volumeMute',
    onColor: brand.canary,
    offColor: brand.online,
  },
  selfStream: {
    onTitle: 'Membro iniciou transmissão',
    offTitle: 'Membro encerrou transmissão',
    icon: 'links',
    onColor: brand.primary,
    offColor: brand.online,
  },
  selfVideo: {
    onTitle: 'Membro ativou vídeo',
    offTitle: 'Membro desativou vídeo',
    icon: 'shining',
    onColor: brand.primary,
    offColor: brand.online,
  },
});

export async function logVoiceState(data: VoiceStateLikeForLog): Promise<boolean> {
  const guildId = data.guild_id;
  const userId = data.user_id ?? data.member?.user?.id;
  if (!guildId || !userId) return false;
  if (data.member?.user?.bot) return false;

  const key = `${guildId}:${userId}`;
  const prev = voiceStateByUser.get(key);
  const prevChannel = prev?.channelId ?? null;
  const nextChannel = data.channel_id ?? null;
  const nextState: CachedVoiceState = {
    channelId: nextChannel,
    serverMute: data.mute ?? prev?.serverMute ?? false,
    serverDeaf: data.deaf ?? prev?.serverDeaf ?? false,
    selfMute: data.self_mute ?? prev?.selfMute ?? false,
    selfDeaf: data.self_deaf ?? prev?.selfDeaf ?? false,
    selfStream: data.self_stream ?? prev?.selfStream ?? false,
    selfVideo: data.self_video ?? prev?.selfVideo ?? false,
  };

  if (nextChannel) {
    voiceStateByUser.set(key, nextState);
  } else {
    voiceStateByUser.delete(key);
  }

  const userLabel = formatUserLabel(data.member?.user, userId);

  if (prevChannel !== nextChannel) {
    if (!prevChannel && nextChannel) {
      const card = embed({
        color: brand.online,
        title: `${emoji.openArm} Entrou em canal de voz`,
        description: `${emoji.dot} **Membro**: ${userLabel}\n${emoji.dot} **Canal**: <#${nextChannel}>`,
        timestamp: new Date().toISOString(),
      });
      return dispatchLog(guildId, 'voice', card);
    }

    if (prevChannel && !nextChannel) {
      const card = embed({
        color: brand.error,
        title: `${emoji.volumeMute} Saiu de canal de voz`,
        description: `${emoji.dot} **Membro**: ${userLabel}\n${emoji.dot} **Canal**: <#${prevChannel}>`,
        timestamp: new Date().toISOString(),
      });
      return dispatchLog(guildId, 'voice', card);
    }

    const card = embed({
      color: brand.primary,
      title: `${emoji.links} Trocou de canal de voz`,
      description: `${emoji.dot} **Membro**: ${userLabel}\n${emoji.dot} **De**: <#${prevChannel}>\n${emoji.dot} **Para**: <#${nextChannel}>`,
      timestamp: new Date().toISOString(),
    });
    return dispatchLog(guildId, 'voice', card);
  }

  if (!prev) return false;

  let logged = false;
  const channelText = nextChannel ? `<#${nextChannel}>` : '—';
  for (const flag of ['selfMute', 'serverDeaf', 'serverMute', 'selfDeaf', 'selfStream', 'selfVideo'] as const) {
    if (prev[flag] === nextState[flag]) continue;
    const meta = VOICE_FLAG_CHANGES[flag];
    const active = nextState[flag];
    const card = embed({
      color: active ? meta.onColor : meta.offColor,
      title: `${emoji[meta.icon]} ${active ? meta.onTitle : meta.offTitle}`,
      description: `${emoji.dot} **Membro**: ${userLabel}\n${emoji.dot} **Canal**: ${channelText}`,
      timestamp: new Date().toISOString(),
    });
    if (await dispatchLog(guildId, 'voice', card)) logged = true;
  }
  return logged;
}

export async function logInviteCreate(invite: InviteLikeForLog): Promise<boolean> {
  const guildId = invite.guildSnapshot?.id ?? invite.guildId ?? invite.guild_id;
  const code = invite.code?.trim();
  if (!guildId || guildId === '0' || !code) return false;
  const channelId = invite.channelSnapshot?.id ?? invite.channelId ?? invite.channel_id;

  const lines = [
    `${emoji.dot} **Código**: \`${sanitizeText(code)}\``,
    `${emoji.dot} **Canal**: ${channelId && channelId !== '0' ? `<#${channelId}>` : '`desconhecido`'}`,
  ];
  if (invite.inviter) {
    lines.push(`${emoji.dot} **Criado por**: ${formatUserLabel(invite.inviter)}`);
  }
  if (typeof invite.maxUses === 'number') {
    lines.push(
      `${emoji.dot} **Máximo de usos**: ${invite.maxUses > 0 ? `\`${invite.maxUses}\`` : '`ilimitado`'}`,
    );
  }
  if (typeof invite.maxAge === 'number') {
    lines.push(
      `${emoji.dot} **Duração máxima**: \`${formatDurationSeconds(invite.maxAge, 'nunca expira')}\``,
    );
  }
  if (invite.temporary === true) {
    lines.push(`${emoji.dot} **Temporário**: \`sim\``);
  }

  const card = embed({
    color: brand.online,
    title: `${emoji.links} Convite criado`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });
  return dispatchLog(guildId, 'invites', card, channelId && channelId !== '0' ? channelId : undefined);
}

export async function logInviteDelete(payload: InviteDeleteLikeForLog): Promise<boolean> {
  const guildId = payload.guildId ?? payload.guild_id;
  const code = payload.code?.trim();
  if (!guildId || !code) return false;
  const channelId = payload.channelId ?? payload.channel_id;

  const lines = [
    `${emoji.dot} **Código**: \`${sanitizeText(code)}\``,
    `${emoji.dot} **Canal**: ${channelId ? `<#${channelId}>` : '`desconhecido`'}`,
  ];
  const card = embed({
    color: brand.error,
    title: `${emoji.links} Convite removido`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });
  return dispatchLog(guildId, 'invites', card, channelId ?? undefined);
}

function snapshotExpressions(
  items: readonly { readonly id?: string; readonly name?: string }[] | null | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items ?? []) {
    if (!item?.id) continue;
    map.set(item.id, item.name ?? '—');
  }
  return map;
}

async function logExpressionCollectionChange(params: {
  readonly guildId: string;
  readonly cache: Map<string, Map<string, string>>;
  readonly next: Map<string, string>;
  readonly icon: keyof typeof emoji;
  readonly title: string;
  readonly addedLabel: string;
  readonly removedLabel: string;
  readonly renamedLabel: string;
}): Promise<boolean> {
  const previous = params.cache.get(params.guildId);
  if (!previous) {
    params.cache.set(params.guildId, params.next);
    return false;
  }
  params.cache.set(params.guildId, params.next);

  const added: string[] = [];
  const removed: string[] = [];
  const renamed: string[] = [];
  for (const [id, name] of params.next) {
    const oldName = previous.get(id);
    if (oldName === undefined) added.push(name);
    else if (oldName !== name) renamed.push(`\`${sanitizeText(oldName)}\` → \`${sanitizeText(name)}\``);
  }
  for (const [id, name] of previous) {
    if (!params.next.has(id)) removed.push(name);
  }
  if (added.length === 0 && removed.length === 0 && renamed.length === 0) return false;

  const lines: string[] = [];
  if (added.length > 0) lines.push(`${emoji.dot} **${params.addedLabel}**: ${formatListedNames(added)}`);
  if (removed.length > 0) lines.push(`${emoji.dot} **${params.removedLabel}**: ${formatListedNames(removed)}`);
  if (renamed.length > 0) {
    const shown = renamed.slice(0, MAX_LISTED_ITEMS).join(', ');
    const suffix = renamed.length > MAX_LISTED_ITEMS ? ` e mais ${renamed.length - MAX_LISTED_ITEMS}` : '';
    lines.push(`${emoji.dot} **${params.renamedLabel}**: ${shown}${suffix}`);
  }

  const card = embed({
    color: brand.primary,
    title: `${emoji[params.icon]} ${params.title}`,
    description: lines.join('\n'),
    timestamp: new Date().toISOString(),
  });
  return dispatchLog(params.guildId, 'expressions', card);
}

export async function logEmojisUpdate(payload: EmojisUpdateLikeForLog): Promise<boolean> {
  const guildId = payload.guildId ?? payload.guild_id;
  if (!guildId) return false;
  return logExpressionCollectionChange({
    guildId,
    cache: emojiCacheByGuild,
    next: snapshotExpressions(payload.emojis),
    icon: 'shining',
    title: 'Emojis atualizados',
    addedLabel: 'Emojis adicionados',
    removedLabel: 'Emojis removidos',
    renamedLabel: 'Emojis renomeados',
  });
}

export async function logStickersUpdate(payload: StickersUpdateLikeForLog): Promise<boolean> {
  const guildId = payload.guildId ?? payload.guild_id;
  if (!guildId) return false;
  return logExpressionCollectionChange({
    guildId,
    cache: stickerCacheByGuild,
    next: snapshotExpressions(payload.stickers),
    icon: 'sparkling',
    title: 'Figurinhas atualizadas',
    addedLabel: 'Figurinhas adicionadas',
    removedLabel: 'Figurinhas removidas',
    renamedLabel: 'Figurinhas renomeadas',
  });
}

const VERIFICATION_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'Nenhum',
  1: 'Baixo',
  2: 'Médio',
  3: 'Alto',
  4: 'Muito alto',
});
const NOTIFICATION_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'Todas as mensagens',
  1: 'Somente menções',
});
const CONTENT_FILTER_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'Desativado',
  1: 'Membros sem cargos',
  2: 'Todos os membros',
});
const NSFW_LEVEL_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'Seguro',
  3: 'Restrito',
});
const MFA_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'Desativado',
  1: 'Elevado',
});

export async function logGuildUpdate(
  oldGuild: GuildLikeForLog | null | undefined,
  newGuild: GuildLikeForLog,
): Promise<boolean> {
  const guildId = newGuild.id ?? oldGuild?.id;
  if (!guildId || !oldGuild) return false;

  const changes: string[] = [];
  if (oldGuild.name !== undefined && newGuild.name !== undefined && oldGuild.name !== newGuild.name) {
    changes.push(
      `${emoji.dot} **Nome**: \`${sanitizeText(oldGuild.name, '—')}\` → \`${sanitizeText(newGuild.name, '—')}\``,
    );
  }
  pushAssetChange(changes, 'Ícone', oldGuild.icon, newGuild.icon);
  pushAssetChange(changes, 'Banner', oldGuild.banner, newGuild.banner);
  pushAssetChange(changes, 'Splash', oldGuild.splash, newGuild.splash);

  if (
    (oldGuild.vanityURLCode !== undefined || newGuild.vanityURLCode !== undefined) &&
    (oldGuild.vanityURLCode ?? null) !== (newGuild.vanityURLCode ?? null)
  ) {
    changes.push(
      `${emoji.dot} **URL personalizada**: \`${oldGuild.vanityURLCode ?? 'nenhuma'}\` → \`${newGuild.vanityURLCode ?? 'nenhuma'}\``,
    );
  }
  if (
    (oldGuild.ownerId !== undefined || newGuild.ownerId !== undefined) &&
    (oldGuild.ownerId ?? null) !== (newGuild.ownerId ?? null)
  ) {
    changes.push(
      `${emoji.dot} **Proprietário**: ${oldGuild.ownerId ? `<@${oldGuild.ownerId}>` : '`—`'} → ${newGuild.ownerId ? `<@${newGuild.ownerId}>` : '`—`'}`,
    );
  }
  if (
    (oldGuild.systemChannelId !== undefined || newGuild.systemChannelId !== undefined) &&
    (oldGuild.systemChannelId ?? null) !== (newGuild.systemChannelId ?? null)
  ) {
    changes.push(
      `${emoji.dot} **Canal de sistema**: ${channelRef(oldGuild.systemChannelId)} → ${channelRef(newGuild.systemChannelId)}`,
    );
  }
  if (
    (oldGuild.rulesChannelId !== undefined || newGuild.rulesChannelId !== undefined) &&
    (oldGuild.rulesChannelId ?? null) !== (newGuild.rulesChannelId ?? null)
  ) {
    changes.push(
      `${emoji.dot} **Canal de regras**: ${channelRef(oldGuild.rulesChannelId)} → ${channelRef(newGuild.rulesChannelId)}`,
    );
  }
  if (
    (oldGuild.afkChannelId !== undefined || newGuild.afkChannelId !== undefined) &&
    (oldGuild.afkChannelId ?? null) !== (newGuild.afkChannelId ?? null)
  ) {
    changes.push(
      `${emoji.dot} **Canal AFK**: ${channelRef(oldGuild.afkChannelId)} → ${channelRef(newGuild.afkChannelId)}`,
    );
  }
  if (
    (oldGuild.afkTimeout !== undefined || newGuild.afkTimeout !== undefined) &&
    oldGuild.afkTimeout !== newGuild.afkTimeout
  ) {
    changes.push(
      `${emoji.dot} **Tempo AFK**: \`${formatDurationSeconds(oldGuild.afkTimeout ?? 0)}\` → \`${formatDurationSeconds(newGuild.afkTimeout ?? 0)}\``,
    );
  }
  pushEnumChange(
    changes,
    'Nível de verificação',
    oldGuild.verificationLevel,
    newGuild.verificationLevel,
    VERIFICATION_LABELS,
  );
  pushEnumChange(
    changes,
    'Notificações padrão',
    oldGuild.defaultMessageNotifications,
    newGuild.defaultMessageNotifications,
    NOTIFICATION_LABELS,
  );
  pushEnumChange(
    changes,
    'Filtro de conteúdo',
    oldGuild.explicitContentFilter,
    newGuild.explicitContentFilter,
    CONTENT_FILTER_LABELS,
  );
  pushEnumChange(changes, 'Nível de NSFW', oldGuild.nsfwLevel, newGuild.nsfwLevel, NSFW_LEVEL_LABELS);
  if (
    (oldGuild.nsfw !== undefined || newGuild.nsfw !== undefined) &&
    Boolean(oldGuild.nsfw) !== Boolean(newGuild.nsfw)
  ) {
    changes.push(
      `${emoji.dot} **NSFW**: \`${booleanLabel(Boolean(oldGuild.nsfw))}\` → \`${booleanLabel(Boolean(newGuild.nsfw))}\``,
    );
  }
  if (
    (oldGuild.contentWarningText !== undefined || newGuild.contentWarningText !== undefined) &&
    (oldGuild.contentWarningText ?? null) !== (newGuild.contentWarningText ?? null)
  ) {
    changes.push(
      `${emoji.dot} **Aviso de conteúdo**: \`${sanitizeText(oldGuild.contentWarningText, 'nenhum')}\` → \`${sanitizeText(newGuild.contentWarningText, 'nenhum')}\``,
    );
  }
  pushEnumChange(changes, 'Nível de MFA', oldGuild.mfaLevel, newGuild.mfaLevel, MFA_LABELS);

  if (changes.length === 0) return false;

  const card = embed({
    color: brand.primary,
    title: `${emoji.settings} Servidor atualizado`,
    description: [
      `${emoji.dot} **Servidor**: ${sanitizeText(newGuild.name ?? oldGuild.name, '_desconhecido_')}`,
      ...changes,
    ].join('\n'),
    timestamp: new Date().toISOString(),
  });
  return dispatchLog(guildId, 'server', card);
}

export async function logChannelPinsUpdate(payload: ChannelPinsUpdateLikeForLog): Promise<boolean> {
  const guildId = payload.guildId ?? payload.guild_id;
  const channelId = payload.channelId ?? payload.channel_id;
  if (!guildId || !channelId) return false;

  const card = embed({
    color: brand.primary,
    title: `${emoji.stickyNote} Mensagens fixadas atualizadas`,
    description: `${emoji.dot} **Canal**: <#${channelId}>`,
    timestamp: new Date().toISOString(),
  });
  return scheduleCardFusion({
    kind: 'pin:update',
    guildId,
    targetId: channelId,
    data: { channelId },
    category: 'messages',
    card,
    sourceChannelId: channelId,
  });
}

export async function logWebhooksUpdate(payload: WebhooksUpdateLikeForLog): Promise<boolean> {
  const guildId = payload.guildId ?? payload.guild_id;
  const channelId = payload.channelId ?? payload.channel_id;
  if (!guildId || !channelId) return false;

  const card = embed({
    color: brand.primary,
    title: `${emoji.settings} Webhooks do canal atualizados`,
    description: `${emoji.dot} **Canal**: <#${channelId}>`,
    timestamp: new Date().toISOString(),
  });
  return scheduleCardFusion({
    kind: 'webhook:update',
    guildId,
    targetId: channelId,
    data: { channelId },
    category: 'webhooks',
    card,
    sourceChannelId: channelId,
  });
}

export type DashboardConfigChangeLogEntry = {
  readonly guildId: string;
  readonly userId: string;
  readonly username?: string;
  readonly sections: readonly string[];
};

export async function logDashboardConfigChange(entry: DashboardConfigChangeLogEntry): Promise<boolean> {
  if (!entry.guildId || !entry.userId) return false;
  const cleanedSections = entry.sections
    .map((section) => section.trim())
    .filter((section, idx, arr) => section.length > 0 && arr.indexOf(section) === idx);
  if (cleanedSections.length === 0) return false;

  const actor = formatUserLabel({ id: entry.userId, username: entry.username });
  const sectionsText = cleanedSections.map((section) => `\`${sanitizeText(section)}\``).join(', ');
  const card = embed({
    color: brand.primary,
    title: `${emoji.settings} Configuração atualizada pelo painel`,
    description: `${emoji.dot} **Responsável**: ${actor}\n${emoji.dot} **Seções**: ${sectionsText}`,
    timestamp: new Date().toISOString(),
  });

  if (await dispatchLog(entry.guildId, 'moderation', card)) {
    return true;
  }
  return dispatchLog(entry.guildId, 'server', card);
}

export async function logSystemEvent(guildId: string, category: 'reactions' | 'automation' | 'tickets',
  title: string, userId: string, channelId?: string, detail?: string): Promise<boolean> {
  if (!transport || !resolveLogChannel(await guildLogsConfig(guildId), category)) return false;
  if (channelId && await isTicketChannel(guildId, channelId)) return false;
  return dispatchLog(guildId, category, embed({
    color: brand.primary,
    title: `${emoji.settings} ${title}`,
    description: [`**Usuário**: <@${userId}>`, channelId && `**Canal**: <#${channelId}>`, detail].filter(Boolean).join('\n'),
    timestamp: new Date().toISOString(),
  }), channelId);
}
