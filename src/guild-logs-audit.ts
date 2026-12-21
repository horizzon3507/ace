import { embed, type Embed } from 'yuzuha';
import { isTicketChannel } from './tickets.js';
import { brand } from './brand.js';
import { emoji } from './emoji.js';
import {
  dispatchLog,
  formatDateTime,
  formatDurationSeconds,
  formatPermissionLabels,
  formatUserLabel,
  hasRecentModDedup,
  parsePermissionBits,
  sanitizeText,
  type LogCategory,
} from './guild-logs-engine.js';
import {
  cancelPendingFusion,
  flushCancelledFusion,
  flushPendingFusion,
  fusionKey,
  runFusion,
  markFusionSuppressed,
  peekPendingFusion,
  resetLogFusion,
  wasFusionLoggedByOther,
  type LogFusionData,
} from './guild-logs-fusion.js';
import { diffPermissionLabels } from './permissions.js';

export type AuditLogChangeLike = {
  readonly key?: string;
  readonly oldValue?: string | number | boolean | null;
  readonly newValue?: string | number | boolean | null;
  readonly old_value?: string | number | boolean | null;
  readonly new_value?: string | number | boolean | null;
};

export type AuditLogEntryLike = {
  readonly id?: string;
  readonly actionType?: number;
  readonly action_type?: number;
  readonly userId?: string | null;
  readonly user_id?: string | null;
  readonly targetId?: string | null;
  readonly target_id?: string | null;
  readonly reason?: string | null;
  readonly options?: Record<string, unknown> | null;
  readonly changes?: readonly AuditLogChangeLike[] | null;
  readonly guildId?: string | null;
  readonly guild_id?: string | null;
};

type NormalizedChange = {
  readonly key: string;
  readonly oldValue: string | number | boolean | null | undefined;
  readonly newValue: string | number | boolean | null | undefined;
};

type NormalizedAuditEntry = {
  readonly id?: string;
  readonly actionType: number;
  readonly userId?: string;
  readonly targetId?: string;
  readonly reason?: string;
  readonly options: Record<string, unknown> | null;
  readonly changes: readonly NormalizedChange[];
};

type AuditActionMeta = {
  readonly title: string;
  readonly icon: keyof typeof emoji;
  readonly color: number;
  readonly category: LogCategory;
};

const ACTION_META: Readonly<Record<number, AuditActionMeta>> = Object.freeze({
  10: { title: 'Canal criado', icon: 'hashtag', color: brand.online, category: 'channels' },
  11: { title: 'Canal atualizado', icon: 'hashtag', color: brand.primary, category: 'channels' },
  12: { title: 'Canal removido', icon: 'hashtag', color: brand.error, category: 'channels' },
  13: { title: 'Permissão de canal criada', icon: 'lock', color: brand.online, category: 'permissions' },
  14: { title: 'Permissão de canal atualizada', icon: 'lock', color: brand.primary, category: 'permissions' },
  15: { title: 'Permissão de canal removida', icon: 'unlock', color: brand.error, category: 'permissions' },
  20: { title: 'Membro expulso', icon: 'kick', color: brand.error, category: 'moderation' },
  21: { title: 'Membros inativos removidos', icon: 'purge', color: brand.canary, category: 'moderation' },
  22: { title: 'Membro banido', icon: 'ban', color: brand.error, category: 'moderation' },
  23: { title: 'Membro desbanido', icon: 'unban', color: brand.online, category: 'moderation' },
  24: { title: 'Membro atualizado', icon: 'accountCircle', color: brand.primary, category: 'members' },
  25: { title: 'Cargos de membro atualizados', icon: 'accountCircle', color: brand.primary, category: 'members' },
  26: { title: 'Membros movidos em canal de voz', icon: 'links', color: brand.primary, category: 'moderation' },
  27: { title: 'Membros desconectados de canal de voz', icon: 'volumeMute', color: brand.canary, category: 'moderation' },
  28: { title: 'Bot adicionado', icon: 'loginBox', color: brand.online, category: 'moderation' },
  30: { title: 'Cargo criado', icon: 'priceTag', color: brand.online, category: 'roles' },
  31: { title: 'Cargo atualizado', icon: 'priceTag', color: brand.primary, category: 'roles' },
  32: { title: 'Cargo removido', icon: 'priceTag', color: brand.error, category: 'roles' },
  41: { title: 'Convite atualizado', icon: 'links', color: brand.primary, category: 'invites' },
  50: { title: 'Webhook criado', icon: 'settings', color: brand.online, category: 'webhooks' },
  51: { title: 'Webhook atualizado', icon: 'settings', color: brand.primary, category: 'webhooks' },
  52: { title: 'Webhook removido', icon: 'settings', color: brand.error, category: 'webhooks' },
  72: { title: 'Mensagem excluída pela moderação', icon: 'purge', color: brand.error, category: 'deletions' },
  73: { title: 'Exclusão em massa pela moderação', icon: 'purge', color: brand.error, category: 'deletions' },
  74: { title: 'Mensagem fixada', icon: 'stickyNote', color: brand.primary, category: 'messages' },
  75: { title: 'Mensagem desafixada', icon: 'stickyNote', color: brand.canary, category: 'messages' },
  110: { title: 'Thread criada', icon: 'chatThread', color: brand.online, category: 'channels' },
  111: { title: 'Thread atualizada', icon: 'chatThread', color: brand.primary, category: 'channels' },
  112: { title: 'Thread removida', icon: 'chatThread', color: brand.error, category: 'channels' },
});

const FUSION_KIND: Readonly<Record<number, string>> = {
  10: 'channel:create', 11: 'channel:update', 12: 'channel:delete',
  110: 'channel:create', 111: 'channel:update', 112: 'channel:delete',
  20: 'leave', 22: 'ban', 23: 'unban', 28: 'botadd',
  30: 'role:create', 31: 'role:update', 32: 'role:delete',
  50: 'webhook:update', 51: 'webhook:update', 52: 'webhook:update',
  74: 'pin:update', 75: 'pin:update',
};

const MEMBER_ACTIONS = new Set([20, 21, 22, 23, 24, 25, 26, 27, 28]);
const CHANNEL_ACTIONS = new Set([10, 11, 12, 13, 14, 15, 110, 111, 112]);
const ROLE_ACTIONS = new Set([30, 31, 32]);

const CHANGE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  name: 'Nome',
  topic: 'Tópico',
  rate_limit_per_user: 'Modo lento',
  nsfw: 'NSFW',
  permissions: 'Permissões',
  color: 'Cor',
  hoist: 'Exibido separadamente',
  mentionable: 'Mencionável',
  icon: 'Ícone',
  icon_hash: 'Ícone',
  banner: 'Banner',
  banner_hash: 'Banner',
  splash: 'Splash',
  splash_hash: 'Splash',
  vanity_url_code: 'URL personalizada',
  communication_disabled_until: 'Timeout',
  nick: 'Apelido',
  mute: 'Silenciado no servidor',
  deaf: 'Surdo no servidor',
  channel_id: 'Canal',
  owner_id: 'Proprietário',
  afk_channel_id: 'Canal AFK',
  afk_timeout: 'Tempo AFK',
  system_channel_id: 'Canal de sistema',
  rules_channel_id: 'Canal de regras',
  position: 'Posição',
  type: 'Tipo',
  user_limit: 'Limite de usuários',
  bitrate: 'Bitrate',
  parent_id: 'Categoria',
  default_message_notifications: 'Notificações padrão',
  explicit_content_filter: 'Filtro de conteúdo',
  verification_level: 'Nível de verificação',
  mfa_level: 'Nível de MFA',
  content_warning_text: 'Aviso de conteúdo',
  code: 'Código',
  uses: 'Usos',
  max_uses: 'Máximo de usos',
  max_age: 'Duração máxima',
  temporary: 'Temporário',
  inviter_id: 'Convidante',
  $add: 'Cargos adicionados',
  $remove: 'Cargos removidos',
  roles: 'Cargos',
  allow: 'Permissões permitidas',
  deny: 'Permissões negadas',
  id: 'ID',
});

const ASSET_KEYS = new Set(['icon', 'icon_hash', 'banner', 'banner_hash', 'splash', 'splash_hash']);
const BOOLEAN_KEYS = new Set([
  'nsfw',
  'hoist',
  'mentionable',
  'mute',
  'deaf',
  'temporary',
  'view_channel',
  'send_messages',
]);
const CHANNEL_ID_KEYS = new Set([
  'channel_id',
  'afk_channel_id',
  'system_channel_id',
  'rules_channel_id',
  'parent_id',
]);
const USER_ID_KEYS = new Set(['owner_id', 'inviter_id']);
const ROLE_ID_KEYS = new Set(['$add', '$remove']);
const DURATION_SECONDS_KEYS = new Set(['rate_limit_per_user', 'max_age', 'afk_timeout']);

const MAX_CHANGES_PER_EMBED = 6;

function normalizeEntry(entry: AuditLogEntryLike, actionType: number): NormalizedAuditEntry {
  const changes = (entry.changes ?? []).map((change) => ({
    key: typeof change.key === 'string' ? change.key.trim() : '',
    oldValue: change.oldValue !== undefined ? change.oldValue : change.old_value,
    newValue: change.newValue !== undefined ? change.newValue : change.new_value,
  }));
  return {
    id: entry.id,
    actionType,
    userId: entry.userId ?? entry.user_id ?? undefined,
    targetId: entry.targetId ?? entry.target_id ?? undefined,
    reason: entry.reason?.trim() || undefined,
    options: entry.options ?? null,
    changes,
  };
}

function optionValue(options: Record<string, unknown> | null, ...keys: string[]): string | undefined {
  if (!options) return undefined;
  for (const key of keys) {
    const value = options[key];
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return undefined;
}

function fusionDataOf(record: { readonly data?: unknown } | undefined): LogFusionData | undefined {
  if (!record?.data || typeof record.data !== 'object') return undefined;
  return record.data as LogFusionData;
}

function parseDateValue(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const numeric = Number(trimmed);
      return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function formatColor(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(numeric)) return sanitizeText(String(value), '—');
  return `#${(numeric >>> 0).toString(16).padStart(6, '0')}`;
}

function formatMentionId(id: string, kind: 'channel' | 'role' | 'user'): string {
  const cleaned = id.trim();
  if (!/^\d+$/.test(cleaned) && !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
    return `\`${sanitizeText(cleaned)}\``;
  }
  if (kind === 'channel') return `<#${cleaned}>`;
  if (kind === 'role') return `<@&${cleaned}>`;
  return `<@${cleaned}>`;
}

function formatRawValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  if (typeof value === 'number') {
    if (DURATION_SECONDS_KEYS.has(key)) return formatDurationSeconds(value);
    return String(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (BOOLEAN_KEYS.has(key) && (trimmed === 'true' || trimmed === 'false')) {
      return trimmed === 'true' ? 'sim' : 'não';
    }
    if (DURATION_SECONDS_KEYS.has(key) && /^\d+$/.test(trimmed)) {
      return formatDurationSeconds(Number(trimmed));
    }
    if (CHANNEL_ID_KEYS.has(key)) return formatMentionId(trimmed, 'channel');
    if (USER_ID_KEYS.has(key)) return formatMentionId(trimmed, 'user');
    if (ROLE_ID_KEYS.has(key)) return /^\d+$/.test(trimmed) ? `<@&${trimmed}>` : `\`${sanitizeText(trimmed)}\``;
    return sanitizeText(trimmed, '—');
  }
  try {
    return sanitizeText(JSON.stringify(value), '—');
  } catch {
    return sanitizeText(String(value), '—');
  }
}

function renderChange(change: NormalizedChange): string | undefined {
  const key = change.key;
  if (!key) return undefined;
  const oldValue = change.oldValue;
  const newValue = change.newValue;

  if (ASSET_KEYS.has(key)) {
    const before = Boolean(oldValue);
    const after = Boolean(newValue);
    if (oldValue === newValue || (!before && !after)) return undefined;
    const label = CHANGE_LABELS[key] ?? sanitizeText(key);
    const state = !before ? 'definido' : !after ? 'removido' : 'atualizado';
    return `${emoji.dot} **${label}**: ${state}`;
  }

  if (key === 'permissions') {
    const before = parsePermissionBits(oldValue);
    const after = parsePermissionBits(newValue);
    if (before !== undefined && after !== undefined) {
      const { added, removed } = diffPermissionLabels(before, after);
      if (added.length === 0 && removed.length === 0) {
        return `${emoji.dot} **Permissões**: atualizadas`;
      }
      const parts: string[] = [];
      if (added.length > 0) parts.push(`adicionadas: ${formatPermissionLabels(added)}`);
      if (removed.length > 0) parts.push(`removidas: ${formatPermissionLabels(removed)}`);
      return `${emoji.dot} **Permissões**: ${parts.join('; ')}`;
    }
    return `${emoji.dot} **Permissões**: \`${formatRawValue('permissions', oldValue)}\` → \`${formatRawValue('permissions', newValue)}\``;
  }

  if (key === 'communication_disabled_until') {
    const before = parseDateValue(oldValue);
    const after = parseDateValue(newValue);
    if (before === null && after !== null) {
      return `${emoji.dot} **Timeout**: aplicado até \`${formatDateTime(after)}\``;
    }
    if (before !== null && after === null) {
      return `${emoji.dot} **Timeout**: removido`;
    }
    if (before !== null && after !== null) {
      if (before === after) return undefined;
      return `${emoji.dot} **Timeout**: \`${formatDateTime(before)}\` → \`${formatDateTime(after)}\``;
    }
    return undefined;
  }

  if (key === 'color') {
    const before = formatColor(oldValue);
    const after = formatColor(newValue);
    if (before === after) return undefined;
    return `${emoji.dot} **Cor**: \`${before}\` → \`${after}\``;
  }

  const label = CHANGE_LABELS[key] ?? sanitizeText(key);
  const before = formatRawValue(key, oldValue);
  const after = formatRawValue(key, newValue);
  if (before === after) return undefined;
  return `${emoji.dot} **${label}**: \`${before}\` → \`${after}\``;
}

function renderOptionLines(actionType: number, options: Record<string, unknown> | null): string[] {
  const lines: string[] = [];
  if (actionType === 21) {
    const removed = optionValue(options, 'members_removed', 'membersRemoved', 'count');
    if (removed) lines.push(`${emoji.dot} **Membros removidos**: **${sanitizeText(removed)}**`);
    const days = optionValue(options, 'delete_member_days', 'deleteMemberDays');
    if (days) lines.push(`${emoji.dot} **Dias sem atividade**: ${sanitizeText(days)}`);
    return lines;
  }
  if (actionType === 26 || actionType === 27) {
    const channelId = optionValue(options, 'channel_id', 'channelId');
    if (channelId) lines.push(`${emoji.dot} **Canal**: ${formatMentionId(channelId, 'channel')}`);
    const count = optionValue(options, 'count', 'member_count', 'memberCount', 'members_removed', 'membersRemoved');
    if (count) lines.push(`${emoji.dot} **Membros afetados**: **${sanitizeText(count)}**`);
    const members = optionValue(options, 'members');
    if (members) lines.push(`${emoji.dot} **Membros**: ${sanitizeText(members)}`);
    return lines;
  }
  if (actionType === 72 || actionType === 73) {
    const count = optionValue(options, 'count', 'message_count', 'messageCount');
    if (count) lines.push(`${emoji.dot} **Mensagens excluídas**: ${sanitizeText(count)}`);
  }
  if (actionType >= 72 && actionType <= 75) {
    const channelId = optionValue(options, 'channel_id', 'channelId');
    if (channelId) lines.push(`${emoji.dot} **Canal**: ${formatMentionId(channelId, 'channel')}`);
    const messageId = optionValue(options, 'message_id', 'messageId');
    if (messageId) lines.push(`${emoji.dot} **Mensagem ID**: \`${sanitizeText(messageId)}\``);
  }
  return lines;
}

function formatTarget(actionType: number, targetId: string | undefined, targetName: string | undefined): string | undefined {
  if (!targetId && !targetName) return undefined;
  if (MEMBER_ACTIONS.has(actionType) && targetId) {
    return formatUserLabel(targetName ? { id: targetId, username: targetName } : { id: targetId }, targetId);
  }
  if (CHANNEL_ACTIONS.has(actionType) && targetId) {
    const ref = formatMentionId(targetId, 'channel');
    return targetName ? `${ref} (**${sanitizeText(targetName)}**)` : ref;
  }
  if (ROLE_ACTIONS.has(actionType) && targetId) {
    const ref = formatMentionId(targetId, 'role');
    return targetName ? `${ref} (**${sanitizeText(targetName)}**)` : ref;
  }
  if (actionType === 41 && targetId) return `\`${sanitizeText(targetId)}\``;
  if (targetId) {
    const suffix = targetName ? ` (**${sanitizeText(targetName)}**)` : '';
    return `\`${sanitizeText(targetId)}\`${suffix}`;
  }
  return `**${sanitizeText(targetName ?? '—')}**`;
}

function buildAuditCard(entry: NormalizedAuditEntry, meta: AuditActionMeta, data?: LogFusionData): Embed {
  const { actionType, userId: actorId, targetId } = entry;
  const targetName = data?.targetName ?? optionValue(entry.options, 'name', 'role_name', 'channel_name', 'nick');
  const reason = entry.reason ?? data?.reason?.trim();

  const lines: string[] = [
    `${emoji.dot} **Ator**: ${formatUserLabel(actorId ? { id: actorId } : null, actorId)}`,
  ];

  const targetText = formatTarget(actionType, targetId, targetName);
  if (targetText) lines.push(`${emoji.dot} **Alvo**: ${targetText}`);
  if (reason) lines.push(`${emoji.dot} **Motivo**: ${sanitizeText(reason)}`);

  for (const optionLine of renderOptionLines(actionType, entry.options)) {
    lines.push(optionLine);
  }

  let rendered = 0;
  for (const change of entry.changes) {
    const line = renderChange(change);
    if (line && ++rendered <= MAX_CHANGES_PER_EMBED) lines.push(line);
  }
  if (rendered > MAX_CHANGES_PER_EMBED) {
    lines.push(`${emoji.dot} **+${rendered - MAX_CHANGES_PER_EMBED} outras alterações**`);
  }

  return embed({
    color: meta.color,
    title: `${emoji[meta.icon]} ${meta.title}`,
    description: lines.join('\n'),
    ...(entry.id ? { footer: { text: `Auditoria ID: ${entry.id}` } } : {}),
    timestamp: new Date().toISOString(),
  });
}

function deriveChannelId(entry: NormalizedAuditEntry): string | undefined {
  const fromOptions = optionValue(entry.options, 'channel_id', 'channelId');
  if (fromOptions) return fromOptions;
  for (const change of entry.changes) {
    if (change.key === 'channel_id' || change.key === 'channelId') {
      const value = change.newValue ?? change.oldValue;
      if (value !== null && value !== undefined && String(value).trim()) return String(value).trim();
    }
  }
  return undefined;
}

export async function handleAuditLogEntry(
  rawEntry: AuditLogEntryLike,
  context?: { readonly botId?: string },
): Promise<boolean> {
  const guildId = rawEntry.guildId ?? rawEntry.guild_id;
  const actionType = rawEntry.actionType ?? rawEntry.action_type;
  if (!guildId || typeof actionType !== 'number') return false;
  const meta = ACTION_META[actionType];
  if (!meta) return false;

  const entry = normalizeEntry(rawEntry, actionType);
  if (
    actionType === 24 &&
    entry.changes.length > 0 &&
    entry.changes.every((change) => change.key === 'communication_disabled_until')
  ) return false;

  const kind = FUSION_KIND[actionType];
  const byChannel = kind === 'pin:update' || kind === 'webhook:update';
  const channelId = byChannel || meta.category === 'deletions'
    ? deriveChannelId(entry) ?? (actionType === 73 ? entry.targetId : undefined)
    : undefined;
  if (meta.category === 'deletions' && (!channelId || await isTicketChannel(guildId, channelId))) return false;
  const targetId = byChannel ? channelId : entry.targetId;
  const key = kind && targetId ? fusionKey(kind, guildId, targetId) : undefined;
  const leaveKey = actionType === 22 && targetId ? fusionKey('leave', guildId, targetId) : undefined;

  if (!context?.botId || entry.userId === context.botId) {
    if (actionType >= 13 && actionType <= 15) {
      const channel = deriveChannelId(entry) ?? targetId;
      if (channel && (hasRecentModDedup(guildId, 'lock', channel) || hasRecentModDedup(guildId, 'unlock', channel))) {
        return false;
      }
    } else if (targetId && key && (actionType === 20 || actionType === 22 || actionType === 23)) {
      if (hasRecentModDedup(guildId, actionType === 20 ? 'kick' : kind, targetId)) {
        markFusionSuppressed(key);
        if (leaveKey) markFusionSuppressed(leaveKey);
        return false;
      }
    }
  }

  if (!key) return dispatchLog(guildId, meta.category, buildAuditCard(entry, meta), channelId);
  if (wasFusionLoggedByOther(key, 'audit')) {
    if (leaveKey) markFusionSuppressed(leaveKey);
    return false;
  }

  const pendingRecord = peekPendingFusion(key);
  const data = fusionDataOf(pendingRecord) ?? (leaveKey ? fusionDataOf(peekPendingFusion(leaveKey)) : undefined);
  const sent = await runFusion(
    key,
    'audit',
    () => dispatchLog(guildId, meta.category, buildAuditCard(entry, meta, data), channelId),
    leaveKey,
  );
  if (!sent && pendingRecord && peekPendingFusion(key) === pendingRecord) {
    await flushCancelledFusion(cancelPendingFusion(key));
  }
  return sent;
}

export function resetGuildLogsAudit(): void {
  resetLogFusion();
}

export async function flushGuildLogsAudit(): Promise<void> {
  await flushPendingFusion();
}
