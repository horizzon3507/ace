import { refreshActivityRoles } from '../src/activity-roles.js';
import { defineCommand, embed } from 'yuzuha';
import { brand as palette } from '../src/brand.js';
import { BETA_VARIABLE, guildBeta, setGuildBetaCache } from '../src/guild-beta.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { prefix } from '../src/live.js';

const CONFIRM_TIMEOUT_MS = 60_000;
const CONFIRM_EMOJI = '✅';
const CANCEL_EMOJI = '❌';

function stateCard(emoji: string, color: number, description: string, footer?: string) {
  return embed({
    color,
    title: `${emoji} Canal beta`,
    description,
    ...(footer ? { footer: { text: footer } } : {}),
  });
}

export default defineCommand({
  name: 'beta',
  description: 'Entra ou sai do canal beta (acesso antecipado) neste servidor.',
  aliases: Object.freeze(['acessoantecipado', 'acesso-antecipado', 'earlyaccess', 'early-access', 'canalbeta']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageGuild']) as string[],
  cooldown: 3_000,
  examples: Object.freeze(['beta']) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const p = (await guildPrefix(guildID)) ?? prefix();
    const active = (await guildBeta(guildID)) === true;
    const status = active ? 'ativo' : 'desativado';
    const messageID = await ctx.reply({
      embeds: [stateCard(
        ctx.emoji.sparkling,
        active ? palette.unstable : palette.primary,
        active
          ? 'O acesso antecipado está **ativo** neste servidor.\nQuer sair do canal beta e voltar ao canal normal?'
          : 'O acesso antecipado está **desativado** neste servidor.\nQuer entrar no canal beta e receber todos os recursos novos primeiro?\n\n⚠️ **Aviso:** recursos experimentais podem mudar, falhar ou causar perda de dados. Use por sua conta e risco.',
        `Reaja com ${CONFIRM_EMOJI} para confirmar ou ${CANCEL_EMOJI} para cancelar · expira em 60s`,
      )],
    });
    await ctx.react(CONFIRM_EMOJI, messageID).catch(() => undefined);
    await ctx.react(CANCEL_EMOJI, messageID).catch(() => undefined);
    const vote = await ctx.resources.collectors.awaitReaction(
      ctx.channelID,
      messageID,
      [CONFIRM_EMOJI, CANCEL_EMOJI],
      CONFIRM_TIMEOUT_MS,
      ctx.authorID,
    );
    const clear = () => ctx.resources.messages.clearReactions(ctx.channelID, messageID).catch(() => undefined);
    if (!vote || vote.emoji !== CONFIRM_EMOJI) {
      await clear();
      const text = vote
        ? `Ação cancelada. O acesso antecipado continua **${status}**.`
        : `A confirmação expirou. O acesso antecipado continua **${status}**.`;
      await ctx.edit(messageID, { embeds: [stateCard(ctx.emoji.sparkling, palette.unstable, text)] }).catch(() => undefined);
      return;
    }
    const next = !active;
    if (next) {
      await ctx.data.guild.set(BETA_VARIABLE, true);
      setGuildBetaCache(guildID, true);
    } else {
      await ctx.data.guild.delete(BETA_VARIABLE);
      setGuildBetaCache(guildID, undefined);
    }
    refreshActivityRoles(guildID);
    await clear();
    const text = next
      ? `Acesso antecipado **ativado** neste servidor.\nRecursos experimentais do canal beta passam a valer aqui primeiro.\nUse \`${p}beta\` de novo para sair.`
      : `Acesso antecipado **desativado** neste servidor.\nO servidor voltou ao canal normal.\nUse \`${p}beta\` de novo para entrar.`;
    await ctx.edit(messageID, {
      embeds: [stateCard(ctx.emoji.sparkling, next ? palette.primary : palette.unstable, text)],
    }).catch(() => undefined);
  },
});
