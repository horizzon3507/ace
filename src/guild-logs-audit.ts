import { embed } from 'yuzuha';
import { brand } from './brand.js';
import { emoji } from './emoji.js';
import {
  dispatchLog,
  formatUserLabel,
  hasRecentModDedup,
  sanitizeText,
  type LogCategory,
} from './guild-logs-engine.js';
import {
  cancelPendingFusion,
  flushCancelledFusion,
  flushPendingFusion,
  fusionKey,
  markFusionLogged,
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
  readonly actionType?: number;
  readonly guildId?: string;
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
  1: { title: 'Servidor atualizado', icon: 'settings', color: brand.primary, category: 'server' },
  10: { title: 'Canal criado', icon: 'hashtag', color: brand.online, category: 'server' },
  11: { title: 'Canal atualizado', icon: 'hashtag', color: brand.primary, category: 'server' },
  12: { title: 'Canal removido', icon: 'hashtag', color: brand.error, category: 'server' },
  13: { title: 'Permissão de canal criada', icon: 'lock', color: brand.online, category: 'server' },
  14: { title: 'Permissão de canal atualizada', icon: 'lock', color: brand.primary, category: 'server' },
  15: { title: 'Permissão de canal removida', icon: 'unlock', color: brand.error, category: 'server' },
  20: { title: 'Membro expulso', icon: 'kick', color: brand.error, category: 'moderation' },
  21: { title: 'Membros inativos removidos', icon: 'purge', color: brand.canary, category: 'moderation' },
  22: { title: 'Membro banido', icon: 'ban', color: brand.error, category: 'moderation' },
  23: { title: 'Membro desbanido', icon: 'unban', color: brand.online, category: 'moderation' },
  24: { title: 'Membro atualizado', icon: 'accountCircle', color: brand.primary, category: 'members' },
  25: { title: 'Cargos de membro atualizados', icon: 'accountCircle', color: brand.primary, category: 'members' },
  26: { title: 'Membros movidos em canal de voz', icon: 'links', color: brand.primary, category: 'moderation' },
  27: { title: 'Membros desconectados de canal de voz', icon: 'volumeMute', color: brand.canary, category: 'moderation' },
  28: { title: 'Bot adicionado', icon: 'loginBox', color: brand.online, category: 'moderation' },
  30: { title: 'Cargo criado', icon: 'priceTag', color: brand.online, category: 'server' },
  31: { title: 'Cargo atualizado', icon: 'priceTag', color: brand.primary, category: 'server' },
  32: { title: 'Cargo removido', icon: 'priceTag', color: brand.error, category: 'server' },
  41: { title: 'Convite atualizado', icon: 'links', color: brand.primary, category: 'server' },
  50: { title: 'Webhook criado', icon: 'settings', color: brand.online, category: 'server' },
  51: { title: 'Webhook atualizado', icon: 'settings', color: brand.primary, category: 'server' },
  52: { title: 'Webhook removido', icon: 'settings', color: brand.error, category: 'server' },
  74: { title: 'Mensagem fixada', icon: 'stickyNote', color: brand.primary, category: 'messages' },
  75: { title: 'Mensagem desafixada', icon: 'stickyNote', color: brand.canary, category: 'messages' },
  110: { title: 'Thread criada', icon: 'chatThread', color: brand.online, category: 'server' },
  111: { title: 'Thread atualizada', icon: 'chatThread', color: brand.primary, category: 'server' },
  112: { title: 'Thread removida', icon: 'chatThread', color: brand.error, category: 'server' },
});

/**
 * O domínio da onda 1 já cobre estes eventos com mais detalhes. Mensagens
 * apagadas em massa/canal mantêm o conteúdo pelo cache do domínio.
 */
const DOMAIN_COVERED_ACTIONS = new Set([
  1, // GuildUpdate
  40, 42, // InviteCreate/Delete (InviteCreate tem inviter no domínio)
  60, 61, 62, // Emoji*
  72, 73, // MessageDelete / BulkDelete
  90, 91, 92, // Sticker*
]);

const MEMBER_ACTIONS = new Set([20, 21, 22, 23, 24, 25, 26, 27, 28]);
const CHANNEL_ACTIONS = new Set([10, 11, 12, 13, 14, 15, 110, 111, 112]);
const ROLE_ACTIONS = new Set([30, 31, 32]);
const WEBHOOK_ACTIONS = new Set([50, 51, 52]);
const PIN_ACTIONS = new Set([74, 75]);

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
const MAX_PERMISSION_LABELS = 10;

function normalizeEntry(entry: AuditLogEntryLike): NormalizedAuditEntry {
  const actionType = entry.actionType ?? entry.action_type;
  const changes = (entry.changes ?? []).map((change) => ({
    key: typeof change.key === 'string' ? change.key.trim() : '',
    oldValue: change.oldValue !== undefined ? change.oldValue : change.old_value,
    newValue: change.newValue !== undefined ? change.newValue : change.new_value,
  }));
  const userId = entry.userId ?? entry.user_id ?? undefined;
  const targetId = entry.targetId ?? entry.target_id ?? undefined;
  const guildId = entry.guildId ?? entry.guild_id ?? undefined;
  const reason = entry.reason?.trim() || undefined;
  return {
    ...(entry.id ? { id: entry.id } : {}),
    ...(typeof actionType === 'number' && Number.isFinite(actionType) ? { actionType } : {}),
    ...(guildId ? { guildId } : {}),
    ...(userId ? { userId } : {}),
    ...(targetId ? { targetId } : {}),
    ...(reason ? { reason } : {}),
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

function formatSeconds(raw: number, zeroLabel = 'desativado'): string {
  const total = Math.max(0, Math.floor(raw));
  if (total === 0) return zeroLabel;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}min`);
  if (seconds > 0 && parts.length < 2) parts.push(`${seconds}s`);
  return parts.slice(0, 2).join(' ') || zeroLabel;
}

function twoDigits(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function formatDateTime(ms: number): string {
  const date = new Date(ms);
  return `${twoDigits(date.getDate())}/${twoDigits(date.getMonth() + 1)}/${date.getFullYear()} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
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

function parsePermissionBits(value: unknown): bigint | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? BigInt(Math.trunc(value)) : undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return BigInt(trimmed);
  }
  return undefined;
}

function formatColor(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(numeric)) return sanitizeText(String(value), '—');
  return `#${(numeric >>> 0).toString(16).padStart(6, '0')}`;
}

function formatPermissionList(labels: readonly string[]): string {
  const shown = labels.slice(0, MAX_PERMISSION_LABELS).join(', ');
  return labels.length > MAX_PERMISSION_LABELS
    ? `${shown} e mais ${labels.length - MAX_PERMISSION_LABELS}`
    : shown;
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
    if (DURATION_SECONDS_KEYS.has(key)) return formatSeconds(value);
    return String(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (BOOLEAN_KEYS.has(key) && (trimmed === 'true' || trimmed === 'false')) {
      return trimmed === 'true' ? 'sim' : 'não';
    }
    if (DURATION_SECONDS_KEYS.has(key) && /^\d+$/.test(trimmed)) {
      return formatSeconds(Number(trimmed));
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
    if (before === after) return undefined;
    const label = CHANGE_LABELS[key] ?? sanitizeText(key);
    const state = !before && after ? 'definido' : before && !after ? 'removido' : 'atualizado';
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
      if (added.length > 0) parts.push(`adicionadas: ${formatPermissionList(added)}`);
      if (removed.length > 0) parts.push(`removidas: ${formatPermissionList(removed)}`);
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
  if (actionType === 74 || actionType === 75) {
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

function buildAuditCard(params: {
  readonly entry: NormalizedAuditEntry;
  readonly actionType: number;
  readonly meta: AuditActionMeta;
  readonly targetName?: string;
  readonly pendingReason?: string | null;
  readonly actorId?: string;
}): ReturnType<typeof embed> {
  const { entry, actionType, meta } = params;
  const actorId = params.actorId ?? entry.userId;
  const targetId = entry.targetId;
  const targetName = params.targetName;
  const reason = entry.reason ?? params.pendingReason?.trim() ?? undefined;

  const lines: string[] = [
    `${emoji.dot} **Ator**: ${formatUserLabel(actorId ? { id: actorId } : null, actorId)}`,
  ];

  const targetText = formatTarget(actionType, targetId, targetName);
  if (targetText) lines.push(`${emoji.dot} **Alvo**: ${targetText}`);
  if (reason) lines.push(`${emoji.dot} **Motivo**: ${sanitizeText(reason)}`);

  for (const optionLine of renderOptionLines(actionType, entry.options)) {
    lines.push(optionLine);
  }

  const renderedChanges: string[] = [];
  for (const change of entry.changes) {
    const line = renderChange(change);
    if (line) renderedChanges.push(line);
  }
  if (renderedChanges.length > 0) {
    const shown = renderedChanges.slice(0, MAX_CHANGES_PER_EMBED);
    for (const line of shown) lines.push(line);
    const remaining = renderedChanges.length - shown.length;
    if (remaining > 0) {
      lines.push(`${emoji.dot} **+${remaining} outras alterações**`);
    }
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

function suppressFusionKeysForAction(actionType: number, guildId: string, targetId: string | undefined): void {
  if (!targetId) return;
  if (actionType === 20) {
    const leaveKey = fusionKey('leave', guildId, targetId);
    cancelPendingFusion(leaveKey);
    markFusionSuppressed(leaveKey);
  } else if (actionType === 22) {
    const banKey = fusionKey('ban', guildId, targetId);
    cancelPendingFusion(banKey);
    markFusionSuppressed(banKey);
    const leaveKey = fusionKey('leave', guildId, targetId);
    cancelPendingFusion(leaveKey);
    markFusionSuppressed(leaveKey);
  } else if (actionType === 23) {
    const unbanKey = fusionKey('unban', guildId, targetId);
    cancelPendingFusion(unbanKey);
    markFusionSuppressed(unbanKey);
  }
}

function modDedupActions(actionType: number): readonly string[] {
  if (actionType === 20) return ['kick'];
  if (actionType === 22) return ['ban'];
  if (actionType === 23) return ['unban'];
  if (actionType === 13 || actionType === 14 || actionType === 15) return ['lock', 'unlock'];
  return [];
}

function modDedupTarget(actionType: number, entry: NormalizedAuditEntry): string | undefined {
  if (actionType === 13 || actionType === 14 || actionType === 15) {
    return deriveChannelId(entry) ?? entry.targetId;
  }
  return entry.targetId;
}

export async function handleAuditLogEntry(
  rawEntry: AuditLogEntryLike,
  context?: { readonly botId?: string },
): Promise<boolean> {
  const entry = normalizeEntry(rawEntry);
  if (!entry.guildId) return false;
  const actionType = entry.actionType;
  if (actionType === undefined) return false;

  if (DOMAIN_COVERED_ACTIONS.has(actionType)) return false;

  if (
    actionType === 24 &&
    entry.changes.length > 0 &&
    entry.changes.every((change) => change.key === 'communication_disabled_until')
  ) {
    return false;
  }

  const meta = ACTION_META[actionType];
  if (!meta) return false;

  const guildId = entry.guildId;
  const targetId = entry.targetId;
  const actorId = entry.userId;

  const dedupActions = modDedupActions(actionType);
  const dedupTarget = modDedupTarget(actionType, entry);
  const actorMatchesBot = !context?.botId || actorId === context.botId;
  if (
    dedupActions.length > 0 &&
    dedupTarget &&
    actorMatchesBot &&
    dedupActions.some((action) => hasRecentModDedup(guildId, action, dedupTarget))
  ) {
    suppressFusionKeysForAction(actionType, guildId, targetId);
    return false;
  }

  let fusionKeyForLog: string | undefined;
  let pendingData: LogFusionData | undefined;
  let pendingRecord: ReturnType<typeof cancelPendingFusion> = undefined;
  let secondarySuppressKey: string | undefined;

  if (actionType === 20 && targetId) {
    fusionKeyForLog = fusionKey('leave', guildId, targetId);
    if (wasFusionLoggedByOther(fusionKeyForLog, 'audit')) return false;
    pendingRecord = cancelPendingFusion(fusionKeyForLog);
    pendingData = fusionDataOf(pendingRecord);
  } else if ((actionType === 22 || actionType === 23) && targetId) {
    const kind = actionType === 22 ? 'ban' : 'unban';
    fusionKeyForLog = fusionKey(kind, guildId, targetId);
    if (wasFusionLoggedByOther(fusionKeyForLog, 'audit')) {
      if (actionType === 22) suppressFusionKeysForAction(22, guildId, targetId);
      return false;
    }
    pendingRecord = cancelPendingFusion(fusionKeyForLog);
    pendingData = fusionDataOf(pendingRecord);
    if (actionType === 22) {
      secondarySuppressKey = fusionKey('leave', guildId, targetId);
      if (!pendingData) {
        pendingData = fusionDataOf(peekPendingFusion(secondarySuppressKey));
      }
    }
  } else if (actionType === 28 && targetId) {
    fusionKeyForLog = fusionKey('botadd', guildId, targetId);
    if (wasFusionLoggedByOther(fusionKeyForLog, 'audit')) return false;
    pendingRecord = cancelPendingFusion(fusionKeyForLog);
    pendingData = fusionDataOf(pendingRecord);
  } else if ((actionType === 10 || actionType === 110) && targetId) {
    fusionKeyForLog = fusionKey('channel:create', guildId, targetId);
  } else if ((actionType === 11 || actionType === 111) && targetId) {
    fusionKeyForLog = fusionKey('channel:update', guildId, targetId);
  } else if ((actionType === 12 || actionType === 112) && targetId) {
    fusionKeyForLog = fusionKey('channel:delete', guildId, targetId);
  } else if (actionType === 30 && targetId) {
    fusionKeyForLog = fusionKey('role:create', guildId, targetId);
  } else if (actionType === 31 && targetId) {
    fusionKeyForLog = fusionKey('role:update', guildId, targetId);
  } else if (actionType === 32 && targetId) {
    fusionKeyForLog = fusionKey('role:delete', guildId, targetId);
  } else if (WEBHOOK_ACTIONS.has(actionType)) {
    const channelId = deriveChannelId(entry);
    if (channelId) fusionKeyForLog = fusionKey('webhook:update', guildId, channelId);
  } else if (PIN_ACTIONS.has(actionType)) {
    const channelId = deriveChannelId(entry);
    if (channelId) fusionKeyForLog = fusionKey('pin:update', guildId, channelId);
  }

  if (
    fusionKeyForLog &&
    actionType !== 20 &&
    actionType !== 22 &&
    actionType !== 23 &&
    actionType !== 28
  ) {
    if (wasFusionLoggedByOther(fusionKeyForLog, 'audit')) return false;
    pendingRecord = cancelPendingFusion(fusionKeyForLog);
    pendingData = fusionDataOf(pendingRecord);
  }

  const targetName =
    pendingData?.targetName ??
    optionValue(entry.options, 'name', 'role_name', 'channel_name', 'nick');
  const pendingReason = pendingData?.reason ?? undefined;
  const channelIdForLog =
    actionType === 74 || actionType === 75
      ? deriveChannelId(entry) ?? pendingData?.channelId
      : undefined;

  const card = buildAuditCard({
    entry,
    actionType,
    meta,
    ...(targetName ? { targetName } : {}),
    ...(pendingReason !== null ? { pendingReason } : {}),
    actorId,
  });

  let sent = false;
  if (fusionKeyForLog) {
    sent = await dispatchLog(guildId, meta.category, card, channelIdForLog);
    if (sent) {
      markFusionLogged(fusionKeyForLog, 'audit');
      if (secondarySuppressKey) {
        cancelPendingFusion(secondarySuppressKey);
        markFusionSuppressed(secondarySuppressKey);
      }
      if (actionType === 22 && targetId) {
        const leaveKey = fusionKey('leave', guildId, targetId);
        cancelPendingFusion(leaveKey);
        markFusionSuppressed(leaveKey);
      }
    } else {
      await flushCancelledFusion(pendingRecord);
    }
    return sent;
  }

  sent = await dispatchLog(guildId, meta.category, card, channelIdForLog);
  return sent;
}

export function resetGuildLogsAudit(): void {
  resetLogFusion();
}

/** Envia imediatamente os logs de fusão pendentes; usado no shutdown para não perder eventos da janela. */
export async function flushGuildLogsAudit(): Promise<void> {
  await flushPendingFusion();
}
