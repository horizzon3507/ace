import { embed, type Embed, type Payload } from 'yuzuha';
import { brand } from './brand.js';
import { emoji } from './emoji.js';
import {
  guildLogsConfig,
  isLogChannel,
  resolveLogChannel,
  type LogCategory,
} from './guild-logs.js';

const MAX_MESSAGE_CACHE = 3_000;
const MAX_VOICE_CACHE = 4_000;
const MAX_RECENT_MOD = 256;
const MOD_DEDUP_MS = 4_000;
const MAX_FIELD_TEXT = 900;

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
};

export type RoleLikeForLog = {
  readonly id?: string;
  readonly guildId?: string;
  readonly name?: string;
  readonly color?: number;
};

export type VoiceStateLikeForLog = {
  readonly guild_id?: string | null;
  readonly channel_id?: string | null;
  readonly user_id?: string;
  readonly member?: {
    readonly user?: { readonly id?: string; readonly username?: string; readonly globalName?: string | null; readonly bot?: boolean };
  };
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

let transport: LogSender | undefined;
const messageCache = new Map<string, CachedMessageSnapshot>();
const voiceChannelByUser = new Map<string, string>();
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
  voiceChannelByUser.clear();
  recentModActions.clear();
}

function sanitizeText(raw: string | null | undefined, fallback = '_vazio_'): string {
  const cleaned = (raw ?? '')
    .replace(/@(everyone|here)\b/gi, '@\u200b$1')
    .trim();
  if (!cleaned) return fallback;
  if (cleaned.length <= MAX_FIELD_TEXT) return cleaned;
  return `${cleaned.slice(0, MAX_FIELD_TEXT - 1).trimEnd()}…`;
}

function formatUserLabel(user?: { readonly id?: string; readonly username?: string; readonly globalName?: string | null } | null, fallbackId?: string): string {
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

function recordModDedup(guildId: string, action: string, targetId: string): void {
  const key = `${guildId}:${action}:${targetId}`;
  setLru(recentModActions, key, Date.now(), MAX_RECENT_MOD);
}

function wasRecentlyLoggedByMod(guildId: string, action: string, targetId: string): boolean {
  const key = `${guildId}:${action}:${targetId}`;
  const at = recentModActions.get(key);
  if (at === undefined) return false;
  if (Date.now() - at <= MOD_DEDUP_MS) {
    recentModActions.delete(key);
    return true;
  }
  recentModActions.delete(key);
  return false;
}

async function dispatchLog(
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
  const kind = member.user?.bot ? 'Bot / App' : 'Membro';

  const card = embed({
    color: brand.online,
    title: `${emoji.loginBox} ${kind} entrou no servidor`,
    description: `${emoji.dot} **Usuário**: ${formatUserLabel(member.user, userId)}\n${emoji.dot} **ID**: \`${userId ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });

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

  return dispatchLog(guildId, 'members', card);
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

  if (userId && wasRecentlyLoggedByMod(guildId, action, userId)) {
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

  return dispatchLog(guildId, 'moderation', card);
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

  if ((entry.action === 'ban' || entry.action === 'softban' || entry.action === 'unban') && entry.targetId) {
    if (entry.action === 'softban') {
      recordModDedup(entry.guildId, 'ban', entry.targetId);
      recordModDedup(entry.guildId, 'unban', entry.targetId);
    } else {
      recordModDedup(entry.guildId, entry.action, entry.targetId);
    }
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

  if (kind === 'update') {
    const changes: string[] = [];
    if (first.name !== channel.name) {
      changes.push(`${emoji.dot} **Nome**: \`${first.name ?? '—'}\` → \`${channel.name ?? '—'}\``);
    }
    if ((first.topic ?? '') !== (channel.topic ?? '')) {
      changes.push(`${emoji.dot} **Tópico atualizado**`);
    }
    if (changes.length === 0) return false;

    const card = embed({
      color: brand.primary,
      title: `${emoji.hashtag} Canal atualizado`,
      description: [`${emoji.dot} **Canal**: ${channel.id ? `<#${channel.id}>` : `\`${channel.name ?? '—'}\``}`, ...changes].join('\n'),
      timestamp: new Date().toISOString(),
    });
    return dispatchLog(guildId, 'server', card);
  }

  const isCreate = kind === 'create';
  const card = embed({
    color: isCreate ? brand.online : brand.error,
    title: isCreate ? `${emoji.hashtag} Canal criado` : `${emoji.hashtag} Canal removido`,
    description: `${emoji.dot} **Canal**: ${isCreate && channel.id ? `<#${channel.id}> (**${channel.name ?? channel.id}**)` : `**${channel.name ?? channel.id ?? '—'}**`}\n${emoji.dot} **ID**: \`${channel.id ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });

  return dispatchLog(guildId, 'server', card);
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
    if (changes.length === 0) return false;

    const card = embed({
      color: brand.primary,
      title: `${emoji.priceTag} Cargo atualizado`,
      description: [`${emoji.dot} **Cargo**: ${roleId ? `<@&${roleId}>` : `**${params.role.name ?? '—'}**`}`, ...changes].join('\n'),
      timestamp: new Date().toISOString(),
    });
    return dispatchLog(guildId, 'server', card);
  }

  const isCreate = kind === 'create';
  const name = params.role?.name ?? params.oldRole?.name;
  const card = embed({
    color: isCreate ? brand.online : brand.error,
    title: isCreate ? `${emoji.priceTag} Cargo criado` : `${emoji.priceTag} Cargo removido`,
    description: `${emoji.dot} **Cargo**: ${isCreate && roleId ? `<@&${roleId}>` : `**${name ?? roleId ?? '—'}**`}\n${emoji.dot} **ID**: \`${roleId ?? '—'}\``,
    timestamp: new Date().toISOString(),
  });

  return dispatchLog(guildId, 'server', card);
}

export async function logVoiceState(data: VoiceStateLikeForLog): Promise<boolean> {
  const guildId = data.guild_id;
  const userId = data.user_id ?? data.member?.user?.id;
  if (!guildId || !userId) return false;
  if (data.member?.user?.bot) return false;

  const key = `${guildId}:${userId}`;
  const prevChannel = voiceChannelByUser.get(key) ?? null;
  const nextChannel = data.channel_id ?? null;

  if (prevChannel === nextChannel) return false;
  if (nextChannel) {
    setLru(voiceChannelByUser, key, nextChannel, MAX_VOICE_CACHE);
  } else {
    voiceChannelByUser.delete(key);
  }

  const userLabel = formatUserLabel(data.member?.user, userId);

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
