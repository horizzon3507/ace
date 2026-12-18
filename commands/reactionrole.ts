import { defineCommand, embed, type Embed } from 'yuzuha';
import { resolveAssignableRoles } from '../src/assignable-roles.js';
import { brand as palette } from '../src/brand.js';
import { parseChannelRef } from '../src/channel-lock.js';
import type { AceContext } from '../src/context.js';
import {
  emptyReactionRoleConfig,
  guildReactionRoles,
  MAX_REACTION_ROLE_ENTRIES,
  MAX_REACTION_ROLE_MESSAGES,
  normalizeReactionRoleConfig,
  REACTION_ROLE_VARIABLE,
  setGuildReactionRolesCache,
  type ReactionRoleConfig,
  type ReactionRoleMessage,
} from '../src/guild-reaction-roles.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix, startPaginator } from '../src/live.js';
import { normalizeArg } from '../src/resolve.js';
import {
  parseReactionEmojiInput,
  reactionEmojiTag,
  sameReactionEmoji,
} from '../src/reaction-emoji.js';
import { betaOnly } from '../src/guild-beta.js';

const ID_RE = /^\d+$/;
const MESSAGE_LINK_RE = /\/channels\/(?:\d+|@me)\/(\d+)\/(\d+)(?:[/?#]|$)/;
const ENTRIES_PER_FIELD = 5;

type AdditionError = { duplicate: boolean; text: string };

type MessageTarget = {
  channelID: string;
  messageID: string;
  rest: string[];
};

function parseMessageTarget(tokens: readonly string[], currentChannelID: string): MessageTarget | undefined {
  const link = MESSAGE_LINK_RE.exec(tokens[0] ?? '');
  if (link) {
    return { channelID: link[1]!, messageID: link[2]!, rest: tokens.slice(1) };
  }
  let index = 0;
  let channelID = currentChannelID;
  const mention = /^<#(\d+)>$/.exec(tokens[0] ?? '')?.[1];
  const explicitChannel = mention ?? (tokens[1] && ID_RE.test(tokens[1]) ? parseChannelRef(tokens[0]) : undefined);
  if (explicitChannel) {
    channelID = explicitChannel;
    index = 1;
  }
  const messageID = tokens[index];
  if (!messageID || !ID_RE.test(messageID)) return undefined;
  return { channelID, messageID, rest: tokens.slice(index + 1) };
}

function mappingCount(config: ReactionRoleConfig | undefined): { panels: number; mappings: number } {
  const panels = Object.values(config?.messages ?? {});
  return {
    panels: panels.length,
    mappings: panels.reduce((total, panel) => total + panel.entries.length, 0),
  };
}

function usageText(ctx: AceContext, p: string): string {
  return [
    `${ctx.emoji.unhappy} Use o reaction role assim:`,
    `-# ╰ \`${p}reactionrole add [#canal] <mensagem> <emoji> <cargo>\``,
    `-# ╰ \`${p}reactionrole remover [#canal] <mensagem> <emoji>\``,
    `-# ╰ \`${p}reactionrole listar [mensagem]\` · \`${p}reactionrole limpar [#canal] <mensagem>\``,
  ].join('\n');
}

async function validateMessageTarget(ctx: AceContext, guildID: string, channelID: string, messageID: string): Promise<boolean> {
  if (channelID !== ctx.channelID) {
    const channel = await ctx.resources.channels.get(channelID).catch(() => null);
    if (!channel || channel.guildID !== guildID) {
      await ctx.reply(`${ctx.emoji.unhappy} Eu não encontrei o canal <#${channelID}> neste servidor! Use uma menção ou ID de canal daqui...`);
      return false;
    }
  }
  const message = await ctx.resources.messages.fetch(channelID, messageID).catch(() => null);
  if (!message || (message.guildID && message.guildID !== guildID)) {
    await ctx.reply(`${ctx.emoji.unhappy} Eu não consegui abrir a mensagem \`${messageID}\` em <#${channelID}>! Confira o ID e as permissões do canal...`);
    return false;
  }
  return true;
}

function panelPage(ctx: AceContext, messageID: string, panel: ReactionRoleMessage, index: number, total: number): Embed {
  const fields = [];
  for (let start = 0; start < panel.entries.length; start += ENTRIES_PER_FIELD) {
    const chunk = panel.entries.slice(start, start + ENTRIES_PER_FIELD);
    fields.push({
      name: start === 0 ? 'Reações configuradas' : 'Reações (continuação)',
      value: chunk.map((entry) => `${reactionEmojiTag(entry.emoji)} → <@&${entry.roleId}>`).join('\n'),
      inline: false,
    });
  }
  return embed({
    color: brand.primary,
    title: `${ctx.emoji.team} Reaction roles`,
    description: [
      `${ctx.emoji.dot} **Canal**: <#${panel.channelId}>`,
      `${ctx.emoji.dot} **Mensagem**: \`${messageID}\``,
      `${ctx.emoji.dot} **Ligações**: **${panel.entries.length}**`,
    ].join('\n'),
    fields,
    footer: { text: `Painel ${index + 1} de ${total}` },
  });
}

async function replyPanelList(ctx: AceContext, config: ReactionRoleConfig | undefined, onlyMessageID?: string): Promise<void> {
  const entries: [string, ReactionRoleMessage][] = onlyMessageID
    ? config?.messages[onlyMessageID] ? [[onlyMessageID, config.messages[onlyMessageID]]] : []
    : Object.entries(config?.messages ?? {});
  if (!entries.length) {
    await ctx.reply(onlyMessageID
      ? `${ctx.emoji.unhappy} A mensagem \`${onlyMessageID}\` não tem nenhum reaction role configurado!`
      : `${ctx.emoji.information} Ainda não existe nenhum reaction role configurado neste servidor.`);
    return;
  }
  const pages = entries.map(([messageID, panel], index) => panelPage(ctx, messageID, panel, index, entries.length));
  await startPaginator(ctx, pages);
}

export default defineCommand({
  name: 'reactionrole',
  description: 'Entrega e remove cargos quando membros reagem em mensagens configuradas.',
  aliases: Object.freeze([
    'reactionroles', 'rr', 'cargoreacao', 'cargoporreacao', 'cargosporreacao', 'reacao', 'reactions',
  ]) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageRoles']) as string[],
  botPermissions: Object.freeze(['ManageRoles', 'AddReactions']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze([
    'reactionrole add 123456789012345678 🔥 @Verificado',
    'reactionrole add #cargos 123456789012345678 <:vip:123456789012345678> @VIP',
    'reactionrole remover 123456789012345678 🔥',
    'reactionrole listar',
    'reactionrole limpar 123456789012345678',
  ]) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const p = (await guildPrefix(guildID)) ?? prefix();
    const [first, ...rest] = ctx.tokens;
    const action = normalizeArg(first);

    const mutateReactionRoles = async <T>(
      mutate: (current: ReactionRoleConfig) => { changed: boolean; result: T },
    ): Promise<T> => {
      let written: ReactionRoleConfig | undefined;
      let changed = false;
      const result = await ctx.data.transaction((data) => {
        const current = normalizeReactionRoleConfig(data.guild.get(REACTION_ROLE_VARIABLE)) ?? emptyReactionRoleConfig();
        const mutation = mutate(current);
        if (!mutation.changed) return mutation.result;
        changed = true;
        if (!Object.keys(current.messages).length) {
          data.guild.delete(REACTION_ROLE_VARIABLE);
          written = undefined;
        } else {
          data.guild.set(REACTION_ROLE_VARIABLE, current);
          written = current;
        }
        return mutation.result;
      });
      if (changed) setGuildReactionRolesCache(guildID, written);
      return result;
    };

    if (!first || action === 'info' || action === 'status' || action === 'painel') {
      const current = await guildReactionRoles(guildID);
      const count = mappingCount(current);
      const configured = count.panels > 0;
      const card = embed({
        color: configured ? brand.primary : palette.unstable,
        title: `${ctx.emoji.team} Reaction Roles`,
        description: [
          `${ctx.emoji.dot} **Status**: ${configured ? 'ativo' : 'não configurado'}`,
          `${ctx.emoji.dot} **Mensagens**: **${count.panels}** de ${MAX_REACTION_ROLE_MESSAGES}`,
          `${ctx.emoji.dot} **Ligações**: **${count.mappings}**`,
        ].join('\n'),
        fields: [
          {
            name: `${ctx.emoji.settings} Como configurar`,
            value: [
              `\`${p}reactionrole add [#canal] <mensagem> <emoji> <cargo>\` — liga uma reação a um cargo e já reage na mensagem`,
              `\`${p}reactionrole remover [#canal] <mensagem> <emoji>\` — desfaz uma ligação`,
              `\`${p}reactionrole listar [mensagem]\` — mostra os painéis configurados`,
              `\`${p}reactionrole limpar [#canal] <mensagem>\` — remove todas as ligações da mensagem`,
            ].join('\n'),
            inline: false,
          },
        ],
        footer: { text: 'Reagir entrega o cargo · tirar a reação remove o cargo' },
      });
      await ctx.reply({ embeds: [card] });
      return;
    }

    if (action === 'listar' || action === 'lista' || action === 'list') {
      const current = await guildReactionRoles(guildID);
      if (!rest.length) {
        await replyPanelList(ctx, current);
        return;
      }
      const target = parseMessageTarget(rest, ctx.channelID);
      if (!target) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe o ID da mensagem para filtrar!\n-# ╰ Ex: \`${p}reactionrole listar 123456789012345678\``);
        return;
      }
      await replyPanelList(ctx, current, target.messageID);
      return;
    }

    if (action === 'add' || action === 'adicionar' || action === 'criar') {
      const target = parseMessageTarget(rest, ctx.channelID);
      const [emojiToken, ...roleParts] = target?.rest ?? [];
      const roleQuery = roleParts.join(' ').trim();
      if (!target || !emojiToken || !roleQuery) {
        await ctx.reply(`${ctx.emoji.unhappy} Faltou informar a mensagem, o emoji ou o cargo!\n-# ╰ Ex: \`${p}reactionrole add 123456789012345678 🔥 @Verificado\``);
        return;
      }
      const emojiKey = parseReactionEmojiInput(emojiToken);
      if (!emojiKey) {
        await ctx.reply(`${ctx.emoji.unhappy} Não reconheci esse emoji! Use um emoji Unicode ou uma tag custom tipo \`<:nome:id>\`...`);
        return;
      }
      const tag = reactionEmojiTag(emojiKey);
      const additionError = (config: ReactionRoleConfig | undefined): AdditionError | undefined => {
        const panel = config?.messages[target.messageID];
        if (panel?.entries.some((entry) => sameReactionEmoji(entry.emoji, emojiKey))) {
          return { duplicate: true, text: `${ctx.emoji.unhappy} A reação ${tag} já está configurada na mensagem \`${target.messageID}\`! Remova ela antes de trocar o cargo...` };
        }
        if (panel && panel.entries.length >= MAX_REACTION_ROLE_ENTRIES) {
          return { duplicate: false, text: `${ctx.emoji.unhappy} Essa mensagem já tem o máximo de ${MAX_REACTION_ROLE_ENTRIES} reaction roles!` };
        }
        if (!panel && config && Object.keys(config.messages).length >= MAX_REACTION_ROLE_MESSAGES) {
          return { duplicate: false, text: `${ctx.emoji.unhappy} Este servidor já tem o máximo de ${MAX_REACTION_ROLE_MESSAGES} mensagens com reaction roles!` };
        }
        return undefined;
      };
      const previewError = additionError(await guildReactionRoles(guildID));
      if (previewError) {
        await ctx.reply(previewError.text);
        return;
      }
      const resolved = await resolveAssignableRoles(ctx, guildID, [roleQuery], true);
      if (!resolved) return;
      const role = resolved[0]!;
      if (!(await validateMessageTarget(ctx, guildID, target.channelID, target.messageID))) return;

      try {
        await ctx.react(tag, target.messageID, target.channelID);
      } catch {
        await ctx.reply(`${ctx.emoji.unhappy} Eu não consegui reagir com ${tag} nessa mensagem! Confira se o emoji está disponível aqui e se eu posso adicionar reações em <#${target.channelID}>...`);
        return;
      }

      const undo = () => ctx.resources.messages.removeReaction(target.channelID, target.messageID, tag).catch(() => undefined);
      let saveError: AdditionError | undefined;
      try {
        saveError = await mutateReactionRoles((current) => {
          const error = additionError(current);
          if (error) return { changed: false, result: error };
          const panel = current.messages[target.messageID] ??= { channelId: target.channelID, entries: [] };
          panel.entries.push({ emoji: emojiKey, roleId: role.id });
          return { changed: true, result: undefined };
        });
      } catch (error) {
        await undo();
        throw error;
      }
      if (saveError) {
        if (!saveError.duplicate) await undo();
        await ctx.reply(saveError.text);
        return;
      }

      await ctx.reply(`${ctx.emoji.happy} ${tag} agora entrega <@&${role.id}> na mensagem \`${target.messageID}\`! Quem tirar a reação perde o cargo.`);
      return;
    }

    if (action === 'remover' || action === 'remove' || action === 'tirar' || action === 'delete') {
      const target = parseMessageTarget(rest, ctx.channelID);
      const [emojiToken] = target?.rest ?? [];
      if (!target || !emojiToken) {
        await ctx.reply(`${ctx.emoji.unhappy} Faltou informar a mensagem ou o emoji!\n-# ╰ Ex: \`${p}reactionrole remover 123456789012345678 🔥\``);
        return;
      }
      const emojiKey = parseReactionEmojiInput(emojiToken);
      if (!emojiKey) {
        await ctx.reply(`${ctx.emoji.unhappy} Não reconheci esse emoji! Use um emoji Unicode ou uma tag custom tipo \`<:nome:id>\`...`);
        return;
      }
      const channelID = await mutateReactionRoles(({ messages }) => {
        const panel = messages[target.messageID];
        const index = panel?.entries.findIndex((entry) => sameReactionEmoji(entry.emoji, emojiKey));
        if (!panel || index === undefined || index < 0) return { changed: false, result: undefined };
        panel.entries.splice(index, 1);
        if (!panel.entries.length) delete messages[target.messageID];
        return { changed: true, result: panel.channelId };
      });
      if (!channelID) {
        await ctx.reply(`${ctx.emoji.unhappy} A reação ${reactionEmojiTag(emojiKey)} não está configurada na mensagem \`${target.messageID}\`!`);
        return;
      }
      await ctx.resources.messages.removeReaction(channelID, target.messageID, reactionEmojiTag(emojiKey)).catch(() => undefined);
      await ctx.reply(`${ctx.emoji.happy} ${reactionEmojiTag(emojiKey)} não entrega mais cargo na mensagem \`${target.messageID}\`!`);
      return;
    }

    if (action === 'limpar' || action === 'clear' || action === 'apagar' || action === 'reset') {
      const target = parseMessageTarget(rest, ctx.channelID);
      if (!target) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe a mensagem que deve ser limpa!\n-# ╰ Ex: \`${p}reactionrole limpar 123456789012345678\``);
        return;
      }
      const panel = await mutateReactionRoles(({ messages }) => {
        const saved = messages[target.messageID];
        delete messages[target.messageID];
        return { changed: Boolean(saved), result: saved };
      });
      if (!panel) {
        await ctx.reply(`${ctx.emoji.unhappy} A mensagem \`${target.messageID}\` não tem nenhum reaction role configurado!`);
        return;
      }
      for (const entry of panel.entries) {
        await ctx.resources.messages.removeReaction(panel.channelId, target.messageID, reactionEmojiTag(entry.emoji)).catch(() => undefined);
      }
      await ctx.reply(`${ctx.emoji.happy} Reaction roles da mensagem \`${target.messageID}\` limpos! Foram removidas **${panel.entries.length}** ligações.`);
      return;
    }

    await ctx.reply(usageText(ctx, p));
  },
});
