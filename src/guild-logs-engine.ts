import { embed, formatDuration, type Embed, type Payload } from 'yuzuha';
import { brand } from './brand.js';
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
import {
  cancelPendingFusion,
  fusionKey,
  markFusionLogged,
  markFusionSuppressed,
  resetLogFusion,
  scheduleDomainFusion,
  wasFusionLoggedByOther,
  type LogFusionData,
} from './guild-logs-fusion.js';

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
  readonly selfMute: boolean;
  readonly selfDeaf: boolean;
  readonly selfStream: boolean;
  readonly selfVideo: boolean;
};

let transport: LogSender | undefined;
const messageCache = new Map<string, CachedMessageSnapshot>();
const voiceStateByUser = new Map<string, CachedVoiceState>();
const emojiCacheByGuild = new Map<string, Map<string, string>>();
const stickerCacheByGuild = new Map<string, Map<string, string>>();
const recentModActions = new Map<string, number>();

function setLru<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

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

function extractAttachmentNames(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') return [];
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

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${twoDigits(d.getDate())}/${twoDigits(d.getMonth() + 1)}/${d.getFullYear()} ${twoDigits(d.getHours())}:${twoDigits(d.getMinutes())}`;
}

function formatDurationSeconds(rawSeconds: number, zeroLabel = 'desativado'): string {
  const total = Math.max(0, Math.floor(rawSeconds));
  if (total === 0) return zeroLabel;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}min`);
  if (seconds > 0 && parts.length < 2) parts.push(`${seconds}s`);
  return parts.slice(0, 2).join(' ');
}

function booleanLabel(value: boolean): string {
  return value ? 'sim' : 'não';
}

function extractPermissionBits(role: RoleLikeForLog | null | undefined): bigint | undefined {
  if (!role) return undefined;
  const raw = role.permissions;
  if (raw !== undefined && raw !== null) {
    if (typeof raw === 'bigint') return raw;
    if (typeof raw === 'number') return Number.isFinite(raw) ? BigInt(Math.trunc(raw)) : undefined;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (/^\d+$/.test(trimmed)) return BigInt(trimmed);
    }
    if (typeof raw === 'object') {
      const bf = raw.bitfield;
      if (typeof bf === 'bigint') return bf;
      if (typeof bf === 'number') return Number.isFinite(bf) ? BigInt(Math.trunc(bf)) : undefined;
      if (typeof bf === 'string' && /^\d+$/.test(bf.trim())) return BigInt(bf.trim());
    }
  }
  const fallback = role._permissions;
  if (typeof fallback === 'bigint') return fallback;
  if (typeof fallback === 'number') return Number.isFinite(fallback) ? BigInt(Math.trunc(fallback)) : undefined;
  if (typeof fallback === 'string' && /^\d+$/.test(fallback.trim())) return BigInt(fallback.trim());
  return undefined;
}

function formatPermissionLabels(labels: readonly string[]): string {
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
  const cleaned = names.map((name) => `\`${sanitizeText(name, '—')}\``);
  const shown = cleaned.slice(0, MAX_LISTED_ITEMS).join(', ');
  return cleaned.length > MAX_LISTED_ITEMS ? `${shown} e mais ${cleaned.length - MAX_LISTED_ITEMS}` : shown;
}

export function recordModDedup(guildId: string, action: string, targetId: string): void {
  const key = `${guildId}:${action}:${targetId}`;
  setLru(recentModActions, key, Date.now(), MAX_RECENT_MOD);
}

export function hasRecentModDedup(guildId: string, action: string, targetId: string): boolean {
  const key = `${guildId}:${action}:${targetId}`;
  const at = recentModActions.get(key);
  if (at === undefined) return false;
  if (Date.now() - at <= MOD_DEDUP_MS) return true;
  recentModActions.delete(key);
  return false;
}

/**
 * Compatível com a checagem antiga, mas sem consumir o marcador: o mesmo
 * comando pode ser suprimido tanto no evento de domínio quanto na auditoria.
 */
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
  const config = await guildLogsConfig(guildId);
  const targetChannel = resolveLogChannel(config, category);
  if (!targetChannel) return false;

  // Nunca loga eventos originados nos próprios canais de log (evita loop infinito).
  if (sourceChannelId && isLogChannel(config, sourceChannelId)) {
    return false;
  }
  if (
    category === 'messages' &&
    sourceChannelId &&
    config?.ignoredChannels?.includes(sourceChannelId)
  ) {
    return false;
  }

  try {
    await transport.send(targetChannel, { embeds: [card] });
    return true;
  } catch {
    return false;
  }
}

function scheduleCardFusion(params: {
  readonly key: string;
  readonly kind: string;
  readonly guildId: string;
  readonly targetId?: string;
  readonly data?: LogFusionData;
  readonly category: LogCategory;
  readonly card: Embed;
  readonly sourceChannelId?: string | null;
}): boolean {
  return scheduleDomainFusion({
    key: params.key,
    kind: params.kind,
    guildId: params.guildId,
    ...(params.targetId !== undefined ? { targetId: params.targetId } : {}),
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
  const snapshot: CachedMessageSnapshot = {
    id: message.id,
    guildId: message.guildId,
    channelId: message.channelId,
    ...(message.author?.id ? { authorId: message.author.id } : {}),
    ...(message.author?.globalName || message.author?.username
      ? { authorTag: (message.author.globalName || message.author.username)! }
      : {}),
    authorBot: Boolean(message.author?.bot),
    content: message.content ?? '',
    attachments: extractAttachmentNames(message.attachments),
  };
  setLru(messageCache, message.id, snapshot, MAX_MESSAGE_CACHE);
}

export async function logMessageEdit(
  oldMessage: MessageLikeForLog | null | undefined,
  newMessage: MessageLikeForLog,
): Promise<boolean> {
  const cached = newMessage.id ? messageCache.get(newMessage.id) : undefined;
  const guildId = newMessage.guildId ?? oldMessage?.guildId ?? cached?.guildId;
  const channelId = newMessage.channelId ?? oldMessage?.channelId ?? cached?.channelId;
  if (!guildId || !channelId) return false;

  const isBot = Boolean(newMessage.author?.bot ?? oldMessage?.author?.bot ?? cached?.authorBot);
  const config = await guildLogsConfig(guildId);
  if ((config?.ignoreBots ?? true) && isBot) return false;

  const before = oldMessage?.content ?? cached?.content;
  const after = newMessage.content ?? undefined;

  // Atualiza cache com o conteúdo novo mesmo se o edit for só embed/unfurl.
  if (newMessage.id && after !== undefined) {
    rememberMessageForLogs({
      id: newMessage.id,
      guildId,
      channelId,
      content: after,
      author: newMessage.author ?? (cached?.authorId ? { id: cached.authorId, username: cached.authorTag, bot: cached.authorBot } : null),
      attachments: newMessage.attachments,
    });
  }

  if (after === undefined || (before !== undefined && before === after)) {
    return false;
  }

  const authorText = newMessage.author
    ? formatUserLabel(newMessage.author)
    : cached?.authorId
      ? formatUserLabel({ id: cached.authorId, username: cached.authorTag })
      : '_desconhecido_';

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

  return dispatchLog(guildId, 'messages', card, channelId);
}

export async function logMessageDelete(message: MessageLikeForLog): Promise<boolean> {
  const cached = message.id ? messageCache.get(message.id) : undefined;
  if (message.id) messageCache.delete(message.id);

  const guildId = message.guildId ?? cached?.guildId;
  const channelId = message.channelId ?? cached?.channelId;
  if (!guildId || !channelId) return false;

  const isBot = Boolean(message.author?.bot ?? cached?.authorBot);
  const config = await guildLogsConfig(guildId);
  if ((config?.ignoreBots ?? true) && isBot) return false;

  const content = message.content ?? cached?.content;
  const attachments = extractAttachmentNames(message.attachments);
  const effectiveAttachments = attachments.length > 0 ? attachments : (cached?.attachments ?? []);

  const authorText = message.author
    ? formatUserLabel(message.author)
    : cached?.authorId
      ? formatUserLabel({ id: cached.authorId, username: cached.authorTag })
      : '_desconhecido_';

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

  return dispatchLog(guildId, 'messages', card, channelId);
}

export async function logMessageDeleteBulk(payload: {
  readonly guildId?: string | null;
  readonly channelId?: string;
  readonly ids?: readonly string[];
}): Promise<boolean> {
  const { guildId, channelId } = payload;
  const ids = payload.ids ?? [];
  if (!guildId || !channelId || ids.length === 0) return false;

  const previews: string[] = [];
  for (const id of ids) {
    const snap = messageCache.get(id);
    if (snap) {
      messageCache.delete(id);
      if (previews.length < 5 && snap.content.trim()) {
        const who = snap.authorTag ?? snap.authorId ?? 'usuário';
        previews.push(`• **${who}**: ${sanitizeText(snap.content).slice(0, 110)}`);
      }
    }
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

  return dispatchLog(guildId, 'messages', card, channelId);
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
    const key = fusionKey('botadd', guildId, userId);
    return scheduleCardFusion({
      key,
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

  const key = fusionKey('leave', guildId, userId);
  if (hasRecentModDedup(guildId, 'kick', userId) || hasRecentModDedup(guildId, 'ban', userId)) {
    cancelPendingFusion(key);
    markFusionSuppressed(key);
    return false;
  }
  if (wasFusionLoggedByOther(key, 'domain')) return false;

  return scheduleCardFusion({
    key,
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

  const key = userId ? fusionKey(action, guildId, userId) : undefined;
  if (userId && hasRecentModDedup(guildId, action, userId)) {
    if (key) markFusionLogged(key, 'domain');
    if (action === 'ban' && userId) {
      const leaveKey = fusionKey('leave', guildId, userId);
      cancelPendingFusion(leaveKey);
      markFusionSuppressed(leaveKey);
    }
    return false;
  }

  const isBan = action === 'ban';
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

  if (!userId || !key) return dispatchLog(guildId, 'moderation', card);
  if (action === 'ban') {
    const leaveKey = fusionKey('leave', guildId, userId);
    cancelPendingFusion(leaveKey);
    markFusionSuppressed(leaveKey);
  }
  if (wasFusionLoggedByOther(key, 'domain')) return false;

  const targetName = ban.user?.globalName?.trim() || ban.user?.username?.trim() || undefined;
  return scheduleCardFusion({
    key,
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
    if (!targetId) return dispatchLog(guildId, 'server', card);
    const targetName = channel.name ?? first.name ?? undefined;
    return scheduleCardFusion({
      key: fusionKey('channel:update', guildId, targetId),
      kind: 'channel:update',
      guildId,
      targetId,
      data: targetName ? { targetName } : {},
      category: 'server',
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
  if (!targetId) return dispatchLog(guildId, 'server', card);
  const targetName = channel.name ?? first.name ?? undefined;
  return scheduleCardFusion({
    key: fusionKey(`channel:${kind}`, guildId, targetId),
    kind: `channel:${kind}`,
    guildId,
    targetId,
    data: targetName ? { targetName } : {},
    category: 'server',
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
    if (!roleId) return dispatchLog(guildId, 'server', card);
    const targetName = params.role.name ?? params.oldRole.name ?? undefined;
    return scheduleCardFusion({
      key: fusionKey('role:update', guildId, roleId),
      kind: 'role:update',
      guildId,
      targetId: roleId,
      data: targetName ? { targetName } : {},
      category: 'server',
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
  if (!roleId) return dispatchLog(guildId, 'server', card);
  return scheduleCardFusion({
    key: fusionKey(`role:${kind}`, guildId, roleId),
    kind: `role:${kind}`,
    guildId,
    targetId: roleId,
    data: name ? { targetName: name } : {},
    category: 'server',
    card,
  });
}

type VoiceFlagKey = 'selfMute' | 'selfDeaf' | 'selfStream' | 'selfVideo';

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
    selfMute: data.self_mute ?? prev?.selfMute ?? false,
    selfDeaf: data.self_deaf ?? prev?.selfDeaf ?? false,
    selfStream: data.self_stream ?? prev?.selfStream ?? false,
    selfVideo: data.self_video ?? prev?.selfVideo ?? false,
  };

  if (nextChannel) {
    setLru(voiceStateByUser, key, nextState, MAX_VOICE_CACHE);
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

  // Mesmo canal: só loga transições discretas quando há estado anterior cacheado.
  if (!prev) return false;

  let logged = false;
  const channelText = nextChannel ? `<#${nextChannel}>` : '—';
  for (const flag of ['selfMute', 'selfDeaf', 'selfStream', 'selfVideo'] as const) {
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
  return dispatchLog(guildId, 'server', card, channelId && channelId !== '0' ? channelId : undefined);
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
  return dispatchLog(guildId, 'server', card, channelId ?? undefined);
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
  // Sem baseline (primeiro evento após o boot): apenas registra a lista atual
  // e não loga, evitando spam falso de "N adicionados" no startup.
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
  return dispatchLog(params.guildId, 'server', card);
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
    key: fusionKey('pin:update', guildId, channelId),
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
    key: fusionKey('webhook:update', guildId, channelId),
    kind: 'webhook:update',
    guildId,
    targetId: channelId,
    data: { channelId },
    category: 'server',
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
