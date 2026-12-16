import { GuardError, type ChannelInfo, type RoleInfo } from 'yuzuha';
import type { AceContext } from './context.js';
import { parseChannelRef } from './channel-lock.js';
import { guildPrefix } from './guild-prefix.js';
import { prefix, resolveTarget } from './live.js';

const COLOR_RE = /^#?[0-9a-f]{6}$/i;
const ROLE_NAME_MAX = 100;
const CHANNEL_NAME_MAX = 100;
const GUILD_NAME_MAX = 100;
const MAX_SLOWMODE_SEC = 21_600;
const AFK_TIMEOUTS = new Set([60, 300, 900, 1800, 3600]);

const PERMISSION_NAMES = Object.freeze([
  'CreateInstantInvite', 'KickMembers', 'BanMembers', 'Administrator', 'ManageChannels',
  'ManageGuild', 'AddReactions', 'ViewAuditLog', 'PrioritySpeaker', 'Stream', 'ViewChannel',
  'SendMessages', 'SendTtsMessages', 'ManageMessages', 'EmbedLinks', 'AttachFiles',
  'ReadMessageHistory', 'MentionEveryone', 'UseExternalEmojis', 'Connect', 'Speak',
  'MuteMembers', 'DeafenMembers', 'MoveMembers', 'UseVad', 'ChangeNickname',
  'ManageNicknames', 'ManageRoles', 'ManageWebhooks', 'ManageExpressions',
  'UseExternalStickers', 'ModerateMembers', 'CreateExpressions', 'PinMessages',
  'BypassSlowmode', 'UpdateRtcRegion', 'ViewChannelMembers',
] as const);

const PERMISSION_LOOKUP = new Map(
  PERMISSION_NAMES.map((name) => [name.replaceAll('_', '').toLowerCase(), name] as const),
);

const normalize = (raw?: string): string =>
  (raw ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const compactPermission = (raw: string): string | undefined =>
  PERMISSION_LOOKUP.get(raw.replaceAll('_', '').toLowerCase());

function parseColor(raw: string | undefined): number | undefined {
  if (!raw || !COLOR_RE.test(raw)) return undefined;
  return Number.parseInt(raw.replace('#', ''), 16);
}

function parseBoolean(raw: string | undefined): boolean | undefined {
  const value = normalize(raw);
  if (['on', 'ligar', 'ligado', 'ativar', 'ativo', 'sim', 'true', '1'].includes(value)) return true;
  if (['off', 'desligar', 'desligado', 'desativar', 'inativo', 'nao', 'false', '0'].includes(value)) return false;
  return undefined;
}

function parseInteger(raw: string | undefined, min: number, max: number): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const value = Number.parseInt(raw, 10);
  return value >= min && value <= max ? value : undefined;
}

function reasonOrDefault(tokens: readonly string[], start: number): string {
  return tokens.slice(start).join(' ').trim() || 'Sem motivo informado.';
}

async function commandPrefix(guildID: string): Promise<string> {
  return await guildPrefix(guildID) ?? prefix();
}

async function replyUsage(ctx: AceContext, kind: 'cargo' | 'canal' | 'servidor'): Promise<void> {
  const guildID = ctx.requireGuild();
  const p = await commandPrefix(guildID);
  const lines = {
    cargo: [
      `${ctx.emoji.priceTag} Administração de cargos:`,
      `${ctx.emoji.dot} \`${p}cargo criar <nome> [#rrggbb] [perms=A,B]\``,
      `${ctx.emoji.dot} \`${p}cargo dar <cargo> <usuário> [motivo]\` · \`${p}cargo tirar <cargo> <usuário> [motivo]\``,
      `${ctx.emoji.dot} \`${p}cargo renomear <cargo> <novo nome>\` · \`${p}cargo cor <cargo> <#rrggbb|0>\``,
      `${ctx.emoji.dot} \`${p}cargo separar <cargo> <on|off>\` · \`${p}cargo mencionar <cargo> <on|off>\``,
      `${ctx.emoji.dot} \`${p}cargo perms <cargo> <perm1,perm2|nenhuma>\` · \`${p}cargo mover <cargo> <posição>\``,
      `${ctx.emoji.dot} \`${p}cargo apagar <cargo> [motivo]\``,
      `-# ╰ Use menção ou ID quando o nome do cargo tiver espaços.`,
    ].join('\n'),
    canal: [
      `${ctx.emoji.hashtag} Administração de canais:`,
      `${ctx.emoji.dot} \`${p}canal criar <texto|voz|anuncio|categoria> <nome> [#categoria]\``,
      `${ctx.emoji.dot} \`${p}canal renomear [#canal] <novo nome>\` · \`${p}canal topico [#canal] <texto|limpar>\``,
      `${ctx.emoji.dot} \`${p}canal slowmode [#canal] <0-21600|off>\` · \`${p}canal nsfw [#canal] <on|off>\``,
      `${ctx.emoji.dot} \`${p}canal categoria [#canal] <#categoria|nenhuma>\` · \`${p}canal mover [#canal] <posição>\``,
      `${ctx.emoji.dot} \`${p}canal apagar <#canal> [motivo]\``,
      `-# ╰ Sem canal informado, renomear/tópico/slowmode/nsfw/categoria/mover usam o canal atual.`,
    ].join('\n'),
    servidor: [
      `${ctx.emoji.settings} Administração do servidor:`,
      `${ctx.emoji.dot} \`${p}servidor nome <novo nome>\``,
      `${ctx.emoji.dot} \`${p}servidor sistema <#canal|off>\``,
      `${ctx.emoji.dot} \`${p}servidor afk <#canal-de-voz|off> [60|300|900|1800|3600]\``,
      `${ctx.emoji.dot} \`${p}servidor afktempo <60|300|900|1800|3600>\``,
      `-# ╰ Ícone e banner ainda não entram aqui porque dependem de upload/mídia.`,
    ].join('\n'),
  } as const;
  await ctx.reply(lines[kind]);
}

async function replyGuard(ctx: AceContext, error: unknown): Promise<boolean> {
  if (!(error instanceof GuardError)) return false;
  await ctx.reply(`${ctx.emoji.unhappy} ${error.message}`);
  return true;
}

async function resolveRole(ctx: AceContext, guildID: string, token: string | undefined): Promise<RoleInfo | null> {
  if (!token) {
    await ctx.reply(`${ctx.emoji.unhappy} Me informe o cargo por menção, ID ou nome exato...`);
    return null;
  }
  try {
    return await ctx.resources.roles.resolve(guildID, token);
  } catch {
    await ctx.reply(`${ctx.emoji.unhappy} Eu não encontrei nenhum cargo como ${token}! Use menção, ID ou nome exato...`);
    return null;
  }
}

async function resolveMemberTarget(ctx: AceContext, guildID: string, token: string | undefined): Promise<{ id: string; label?: string } | null> {
  if (!token) {
    await ctx.reply(`${ctx.emoji.unhappy} Me informe o membro por menção, ID ou nome...`);
    return null;
  }
  const target = await resolveTarget(ctx, guildID, [token]);
  if (target.status === 'found') return { id: target.id, ...(target.label ? { label: target.label } : {}) };
  if (target.status === 'ambiguous') {
    await ctx.reply(`${ctx.emoji.unhappy} Eu encontrei vários membros como ${target.query}! Use menção ou ID...`);
  } else {
    await ctx.reply(`${ctx.emoji.unhappy} Eu não encontrei ninguém como ${'query' in target ? target.query : token}! Use menção ou ID de usuário...`);
  }
  return null;
}

function parsePermissionsInput(raw: string): string[] | null | undefined {
  const normalized = normalize(raw);
  if (['nenhuma', 'nenhum', 'vazio', 'reset', 'off', 'limpar'].includes(normalized)) return null;
  const parts = raw.split(/[,\s]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return undefined;
  const parsed: string[] = [];
  for (const part of parts) {
    const permission = compactPermission(part);
    if (!permission) return undefined;
    if (!parsed.includes(permission)) parsed.push(permission);
  }
  return parsed;
}

export async function runRoleAdmin(ctx: AceContext): Promise<void> {
  const guildID = ctx.requireGuild();
  const [actionRaw, ...tokens] = ctx.tokens;
  const action = normalize(actionRaw);
  const p = await commandPrefix(guildID);

  if (!action || action === 'ajuda' || action === 'help') {
    await replyUsage(ctx, 'cargo');
    return;
  }

  try {
    if (action === 'criar' || action === 'create' || action === 'novo') {
      const parts = [...tokens];
      let permissions: string[] | undefined;
      const permsIndex = parts.findIndex((token) => /^perms?=/i.test(token));
      if (permsIndex !== -1) {
        const token = parts.splice(permsIndex, 1)[0]!;
        const raw = token.replace(/^perms?=/i, '');
        const parsed = parsePermissionsInput(raw);
        if (!parsed) {
          await ctx.reply(`${ctx.emoji.unhappy} Permissão desconhecida em \`${token}\`. Use nomes como \`ManageMessages,KickMembers\`...`);
          return;
        }
        permissions = parsed ?? [];
      }
      let color: number | undefined;
      if (parts.length > 1) {
        const parsedColor = parseColor(parts.at(-1));
        if (parsedColor !== undefined) {
          color = parsedColor;
          parts.pop();
        }
      }
      const name = parts.join(' ').trim();
      if (!name || name.length > ROLE_NAME_MAX) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um nome de cargo de 1 a ${ROLE_NAME_MAX} caracteres...\n-# ╰ Ex: \`${p}cargo criar Membro Verificado #57f287\``);
        return;
      }
      const role = await ctx.resources.roles.create(guildID, {
        name,
        ...(color !== undefined ? { color } : {}),
        ...(permissions !== undefined ? { permissions } : {}),
        reason: `${ctx.authorName}: cargo criado pelo comando`,
      });
      await ctx.reply(`${ctx.emoji.happy} Cargo **${role.name}** criado!\n-# ╰ ID: \`${role.id}\``);
      return;
    }

    if (action === 'dar' || action === 'add' || action === 'give' || action === 'tirar' || action === 'remover' || action === 'remove') {
      const give = action === 'dar' || action === 'add' || action === 'give';
      const [roleToken, userToken] = tokens;
      if (!roleToken || !userToken) {
        await ctx.reply(`${ctx.emoji.unhappy} Use: \`${p}cargo ${give ? 'dar' : 'tirar'} <cargo> <usuário> [motivo]\``);
        return;
      }
      const [role, member] = await Promise.all([
        resolveRole(ctx, guildID, roleToken),
        resolveMemberTarget(ctx, guildID, userToken),
      ]);
      if (!role || !member) return;
      if (give) await ctx.resources.roles.add(guildID, member.id, role.id);
      else await ctx.resources.roles.remove(guildID, member.id, role.id);
      const label = member.label ?? member.id;
      await ctx.reply(`${ctx.emoji.happy} Cargo **${role.name}** ${give ? 'entregue para' : 'removido de'} **${label}**!\n-# ╰ Motivo: ${reasonOrDefault(tokens, 2)} | ID do cargo: \`${role.id}\``);
      return;
    }

    if (action === 'renomear' || action === 'rename' || action === 'nome') {
      const [roleToken, ...nameParts] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const name = nameParts.join(' ').trim();
      if (!name || name.length > ROLE_NAME_MAX) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um novo nome de 1 a ${ROLE_NAME_MAX} caracteres...\n-# ╰ Ex: \`${p}cargo renomear <@&${role.id}> Membro Verificado\``);
        return;
      }
      const updated = await ctx.resources.roles.edit(guildID, role.id, { name, reason: `${ctx.authorName}: renomear cargo` });
      await ctx.reply(`${ctx.emoji.happy} Cargo **${role.name}** renomeado para **${updated.name}**!`);
      return;
    }

    if (action === 'cor' || action === 'color') {
      const [roleToken, colorToken] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const color = normalize(colorToken) === 'reset' || colorToken === '0' ? 0 : parseColor(colorToken);
      if (color === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe uma cor hexadecimal tipo \`#57f287\` (ou \`0\` para padrão)...`);
        return;
      }
      const updated = await ctx.resources.roles.edit(guildID, role.id, { color, reason: `${ctx.authorName}: cor do cargo` });
      await ctx.reply(`${ctx.emoji.happy} Cor do cargo **${updated.name}** atualizada para \`#${color.toString(16).padStart(6, '0')}\`!`);
      return;
    }

    if (action === 'separar' || action === 'hoist' || action === 'mencionar' || action === 'mentionable') {
      const hoistAction = action === 'separar' || action === 'hoist';
      const [roleToken, stateToken] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const state = parseBoolean(stateToken);
      if (state === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Use \`on\` ou \`off\`...\n-# ╰ Ex: \`${p}cargo ${hoistAction ? 'separar' : 'mencionar'} <@&${role.id}> on\``);
        return;
      }
      const updated = await ctx.resources.roles.edit(guildID, role.id, {
        ...(hoistAction ? { hoist: state } : { mentionable: state }),
        reason: `${ctx.authorName}: ${hoistAction ? 'separação' : 'menção'} do cargo`,
      });
      await ctx.reply(`${ctx.emoji.happy} Cargo **${updated.name}** agora ${hoistAction ? (state ? 'fica separado na lista' : 'não fica mais separado') : (state ? 'pode ser mencionado' : 'não pode mais ser mencionado')}!`);
      return;
    }

    if (action === 'perms' || action === 'permissoes' || action === 'permissions') {
      const [roleToken, raw] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const parsed = raw ? parsePermissionsInput(raw) : undefined;
      if (parsed === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Informe permissões separadas por vírgula ou \`nenhuma\`...\n-# ╰ Ex: \`${p}cargo perms <@&${role.id}> ManageMessages,KickMembers\``);
        return;
      }
      const updated = await ctx.resources.roles.edit(guildID, role.id, {
        permissions: parsed ?? [],
        reason: `${ctx.authorName}: permissões do cargo`,
      });
      await ctx.reply(`${ctx.emoji.happy} Permissões do cargo **${updated.name}** atualizadas${parsed ? `: \`${parsed.join(', ')}\`` : ' e limpas'}!`);
      return;
    }

    if (action === 'mover' || action === 'move' || action === 'posicao') {
      const [roleToken, positionToken] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const position = parseInteger(positionToken, 1, 999);
      if (position === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe uma posição inteira de 1 a 999...\n-# ╰ Ex: \`${p}cargo mover <@&${role.id}> 3\``);
        return;
      }
      await ctx.resources.roles.move(guildID, role.id, position);
      await ctx.reply(`${ctx.emoji.happy} Cargo **${role.name}** movido para a posição **${position}**!`);
      return;
    }

    if (action === 'apagar' || action === 'delete' || action === 'deletar' || action === 'excluir') {
      const [roleToken] = tokens;
      const role = await resolveRole(ctx, guildID, roleToken);
      if (!role) return;
      const reason = reasonOrDefault(tokens, 1);
      await ctx.resources.roles.delete(guildID, role.id, `${ctx.authorName}: ${reason}`);
      await ctx.reply(`${ctx.emoji.happy} Cargo **${role.name}** apagado!\n-# ╰ Motivo: ${reason} | ID: \`${role.id}\``);
      return;
    }

    await replyUsage(ctx, 'cargo');
  } catch (error) {
    if (!(await replyGuard(ctx, error))) throw error;
  }
}

const CHANNEL_TYPES: Readonly<Record<string, number>> = Object.freeze({
  texto: 0, text: 0, chat: 0,
  voz: 2, voice: 2, call: 2,
  anuncio: 5, anuncios: 5, announcement: 5, aviso: 5, avisos: 5,
  categoria: 4, category: 4,
});

const TEXTUAL_TYPES = new Set([0, 5]);
const EDITABLE_TYPES = new Set([0, 2, 4, 5]);

function channelLabel(channel: ChannelInfo): string {
  return `<#${channel.id}> (**${channel.name}**)`;
}

async function resolveGuildChannel(ctx: AceContext, token: string | undefined, useCurrent: boolean): Promise<ChannelInfo | null> {
  const guildID = ctx.requireGuild();
  const ref = token ? parseChannelRef(token) : undefined;
  const channelID = ref ?? (useCurrent ? ctx.channelID : undefined);
  if (!channelID) {
    await ctx.reply(`${ctx.emoji.unhappy} Me informe o canal por menção ou ID...`);
    return null;
  }
  const channel = await ctx.resources.channels.get(channelID).catch(() => null);
  if (!channel || channel.guildID !== guildID) {
    await ctx.reply(`${ctx.emoji.unhappy} Eu não encontrei nenhum canal deste servidor como ${token ?? channelID}! Use menção ou ID...`);
    return null;
  }
  return channel;
}

function channelTypeName(type: number): string {
  if (type === 0) return 'texto';
  if (type === 2) return 'voz';
  if (type === 4) return 'categoria';
  if (type === 5) return 'anúncio';
  return `tipo ${type}`;
}

export async function runChannelAdmin(ctx: AceContext): Promise<void> {
  const guildID = ctx.requireGuild();
  const [actionRaw, ...tokens] = ctx.tokens;
  const action = normalize(actionRaw);
  const p = await commandPrefix(guildID);

  if (!action || action === 'ajuda' || action === 'help') {
    await replyUsage(ctx, 'canal');
    return;
  }

  try {
    if (action === 'criar' || action === 'create' || action === 'novo') {
      const [typeToken, ...parts] = tokens;
      const type = CHANNEL_TYPES[normalize(typeToken)];
      if (type === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe o tipo: \`texto\`, \`voz\`, \`anuncio\` ou \`categoria\`...\n-# ╰ Ex: \`${p}canal criar texto bate-papo\``);
        return;
      }
      let parentID: string | undefined;
      if (type !== 4 && parts.length > 1) {
        const last = parts.at(-1);
        const ref = last ? parseChannelRef(last) : undefined;
        if (ref) {
          const parent = await resolveGuildChannel(ctx, last, false);
          if (!parent) return;
          if (parent.type !== 4) {
            await ctx.reply(`${ctx.emoji.unhappy} ${channelLabel(parent)} não é uma categoria!`);
            return;
          }
          parentID = parent.id;
          parts.pop();
        }
      }
      const name = parts.join(' ').trim();
      if (!name || name.length > CHANNEL_NAME_MAX) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um nome de canal de 1 a ${CHANNEL_NAME_MAX} caracteres...\n-# ╰ Ex: \`${p}canal criar texto bate-papo\``);
        return;
      }
      const created = await ctx.resources.channels.create(guildID, {
        name,
        type,
        ...(parentID ? { parentID } : {}),
        reason: `${ctx.authorName}: canal criado pelo comando`,
      });
      await ctx.reply(`${ctx.emoji.happy} Canal ${channelLabel(created)} criado como **${channelTypeName(created.type)}**!\n-# ╰ ID: \`${created.id}\``);
      return;
    }

    if (action === 'apagar' || action === 'delete' || action === 'deletar' || action === 'excluir') {
      const [channelToken] = tokens;
      if (!channelToken || !parseChannelRef(channelToken)) {
        await ctx.reply(`${ctx.emoji.unhappy} Para apagar, mencione explicitamente o canal...\n-# ╰ Ex: \`${p}canal apagar #canal motivo\``);
        return;
      }
      const channel = await resolveGuildChannel(ctx, channelToken, false);
      if (!channel) return;
      const reason = reasonOrDefault(tokens, 1);
      await ctx.resources.channels.delete(channel.id, `${ctx.authorName}: ${reason}`);
      await ctx.reply(`${ctx.emoji.happy} Canal **${channel.name}** apagado!\n-# ╰ Motivo: ${reason} | ID: \`${channel.id}\``);
      return;
    }

    const categoryAction = ['categoria', 'category', 'movercategoria'].includes(action);
    const firstIsTarget = tokens[0] !== undefined && parseChannelRef(tokens[0]) !== undefined
      && !(categoryAction && tokens.length === 1);
    const currentFirst = firstIsTarget ? tokens[0] : undefined;
    const channel = await resolveGuildChannel(ctx, currentFirst, true);
    if (!channel) return;
    if (!EDITABLE_TYPES.has(channel.type)) {
      await ctx.reply(`${ctx.emoji.unhappy} Eu não consigo editar este tipo de canal por aqui!`);
      return;
    }
    const args = currentFirst ? tokens.slice(1) : tokens;

    if (action === 'renomear' || action === 'rename' || action === 'nome') {
      const name = args.join(' ').trim();
      if (!name || name.length > CHANNEL_NAME_MAX) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um novo nome de 1 a ${CHANNEL_NAME_MAX} caracteres...\n-# ╰ Ex: \`${p}canal renomear ${currentFirst ?? '#canal'} novo-nome\``);
        return;
      }
      const updated = await ctx.resources.channels.edit(channel.id, { name, reason: `${ctx.authorName}: renomear canal` });
      await ctx.reply(`${ctx.emoji.happy} Canal ${channelLabel(updated)} renomeado!`);
      return;
    }

    if (action === 'topico' || action === 'topic') {
      if (!TEXTUAL_TYPES.has(channel.type)) {
        await ctx.reply(`${ctx.emoji.unhappy} Só consigo mudar tópico em canais de texto ou anúncios!`);
        return;
      }
      const raw = args.join(' ').trim();
      const clear = ['limpar', 'off', 'reset', 'nenhum'].includes(normalize(raw));
      const topic = clear ? '' : raw;
      if (!clear && (!topic || topic.length > 1024)) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um tópico de 1 a 1024 caracteres, ou \`limpar\`...`);
        return;
      }
      const updated = await ctx.resources.channels.edit(channel.id, { topic, reason: `${ctx.authorName}: tópico do canal` });
      await ctx.reply(`${ctx.emoji.happy} Tópico do canal ${channelLabel(updated)} ${clear ? 'limpo' : 'atualizado'}!`);
      return;
    }

    if (action === 'slowmode' || action === 'lento' || action === 'modolento') {
      if (!TEXTUAL_TYPES.has(channel.type)) {
        await ctx.reply(`${ctx.emoji.unhappy} Só consigo mudar modo lento em canais de texto ou anúncios!`);
        return;
      }
      const raw = args[0];
      const seconds = ['off', '0', 'desligar'].includes(normalize(raw)) ? 0 : parseInteger(raw, 1, MAX_SLOWMODE_SEC);
      if (seconds === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe de 1 a ${MAX_SLOWMODE_SEC} segundos, ou \`off\`...\n-# ╰ Ex: \`${p}canal slowmode ${currentFirst ?? ''} 10\``);
        return;
      }
      await ctx.resources.channels.setSlowmode(channel.id, seconds, `${ctx.authorName}: modo lento`);
      await ctx.reply(`${ctx.emoji.happy} Modo lento do canal ${channelLabel(channel)} ${seconds === 0 ? 'desligado' : `definido para **${seconds}s**`}!`);
      return;
    }

    if (action === 'nsfw' || action === 'sensivel') {
      const state = parseBoolean(args[0]);
      if (state === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Use \`on\` ou \`off\`...\n-# ╰ Ex: \`${p}canal nsfw ${currentFirst ?? ''} on\``);
        return;
      }
      const updated = await ctx.resources.channels.edit(channel.id, { nsfw: state, reason: `${ctx.authorName}: nsfw do canal` });
      await ctx.reply(`${ctx.emoji.happy} Canal ${channelLabel(updated)} agora está **${state ? 'sensível/NSFW' : 'sem marcação NSFW'}**!`);
      return;
    }

    if (action === 'categoria' || action === 'category' || action === 'movercategoria') {
      const raw = args[0];
      const none = ['nenhuma', 'nenhum', 'off', 'reset', 'limpar'].includes(normalize(raw));
      let parentID: string | null = null;
      if (!none) {
        const parent = await resolveGuildChannel(ctx, raw, false);
        if (!parent) return;
        if (parent.type !== 4) {
          await ctx.reply(`${ctx.emoji.unhappy} ${channelLabel(parent)} não é uma categoria!`);
          return;
        }
        parentID = parent.id;
      }
      const updated = await ctx.resources.channels.setCategory(channel.id, parentID, `${ctx.authorName}: categoria do canal`);
      await ctx.reply(`${ctx.emoji.happy} Canal ${channelLabel(updated)} ${parentID ? `movido para <#${parentID}>` : 'removido da categoria'}!`);
      return;
    }

    if (action === 'mover' || action === 'move' || action === 'posicao') {
      const position = parseInteger(args[0], 0, 999);
      if (position === undefined) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe uma posição inteira de 0 a 999...\n-# ╰ Ex: \`${p}canal mover ${currentFirst ?? ''} 2\``);
        return;
      }
      await ctx.resources.channels.move(channel.id, position);
      await ctx.reply(`${ctx.emoji.happy} Canal ${channelLabel(channel)} movido para a posição **${position}**!`);
      return;
    }

    await replyUsage(ctx, 'canal');
  } catch (error) {
    if (!(await replyGuard(ctx, error))) throw error;
  }
}

async function resolveTypedChannel(ctx: AceContext, token: string | undefined, types: ReadonlySet<number>, label: string): Promise<ChannelInfo | null> {
  const channel = await resolveGuildChannel(ctx, token, false);
  if (!channel) return null;
  if (!types.has(channel.type)) {
    await ctx.reply(`${ctx.emoji.unhappy} ${channelLabel(channel)} não é ${label}!`);
    return null;
  }
  return channel;
}

export async function runGuildAdmin(ctx: AceContext): Promise<void> {
  const guildID = ctx.requireGuild();
  const [actionRaw, ...tokens] = ctx.tokens;
  const action = normalize(actionRaw);

  if (!action || action === 'ajuda' || action === 'help') {
    await replyUsage(ctx, 'servidor');
    return;
  }

  try {
    if (action === 'nome' || action === 'renomear' || action === 'name') {
      const name = tokens.join(' ').trim();
      if (!name || name.length > GUILD_NAME_MAX) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe um nome de servidor de 1 a ${GUILD_NAME_MAX} caracteres...`);
        return;
      }
      const updated = await ctx.resources.users.editGuild(guildID, {
        name,
      });
      await ctx.reply(`${ctx.emoji.happy} Servidor renomeado para **${updated.name}**!`);
      return;
    }

    if (action === 'sistema' || action === 'canalsistema' || action === 'canal-sistema' || action === 'system') {
      const raw = tokens[0];
      const off = ['off', 'nenhum', 'nenhuma', 'reset', 'limpar'].includes(normalize(raw));
      const channel = off ? null : await resolveTypedChannel(ctx, raw, TEXTUAL_TYPES, 'um canal de texto ou anúncios');
      if (!off && !channel) return;
      await ctx.resources.users.editGuild(guildID, {
        systemChannelID: off ? null : channel!.id,
      });
      await ctx.reply(`${ctx.emoji.happy} Canal de sistema ${off ? 'removido' : `definido para <#${channel!.id}>`}!`);
      return;
    }

    if (action === 'afk') {
      const raw = tokens[0];
      const off = ['off', 'nenhum', 'nenhuma', 'reset', 'limpar'].includes(normalize(raw));
      const channel = off ? null : await resolveTypedChannel(ctx, raw, new Set([2]), 'um canal de voz');
      if (!off && !channel) return;
      let timeout: number | undefined;
      if (!off && tokens[1] !== undefined) {
        timeout = parseInteger(tokens[1], 60, 3600);
        if (timeout === undefined || !AFK_TIMEOUTS.has(timeout)) {
          await ctx.reply(`${ctx.emoji.unhappy} O tempo AFK precisa ser 60, 300, 900, 1800 ou 3600 segundos...`);
          return;
        }
      }
      await ctx.resources.users.editGuild(guildID, {
        afkChannelID: off ? null : channel!.id,
        ...(timeout !== undefined ? { afkTimeout: timeout } : {}),
      });
      await ctx.reply(`${ctx.emoji.happy} Canal AFK ${off ? 'removido' : `definido para <#${channel!.id}>`}${timeout ? ` com tempo de **${timeout}s**` : ''}!`);
      return;
    }

    if (action === 'afktempo' || action === 'afktimeout' || action === 'tempoafk') {
      const timeout = parseInteger(tokens[0], 60, 3600);
      if (timeout === undefined || !AFK_TIMEOUTS.has(timeout)) {
        await ctx.reply(`${ctx.emoji.unhappy} O tempo AFK precisa ser 60, 300, 900, 1800 ou 3600 segundos...`);
        return;
      }
      await ctx.resources.users.editGuild(guildID, { afkTimeout: timeout });
      await ctx.reply(`${ctx.emoji.happy} Tempo AFK do servidor definido para **${timeout}s**!`);
      return;
    }

    await replyUsage(ctx, 'servidor');
  } catch (error) {
    if (!(await replyGuard(ctx, error))) throw error;
  }
}
