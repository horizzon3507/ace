import { GuardError, type ChannelInfo } from 'yuzuha';
import type { AceContext } from './context.js';
import { parseChannelRef } from './channel-lock.js';
import { guildPrefix } from './guild-prefix.js';
import { prefix } from './live.js';

const PRIVATABLE_TYPES = new Set([0, 2, 5]);
const TEXTUAL_TYPES = new Set([0, 5]);
const MAX_DESCRIPTION_LEN = 1024;
const CLEAR_WORDS: Readonly<Record<string, true>> = {
  limpar: true, off: true, reset: true, nenhum: true, nenhuma: true,
};

type PrivacyAction = 'private' | 'unprivate';

const CHANNEL_METHOD = { private: 'lock', unprivate: 'unlock' } as const;

const privacyCopy = {
  private: {
    state: 'privado',
    wrongType: 'privar',
    done: 'Só quem tem permissão para ver o canal continua com acesso',
  },
  unprivate: {
    state: 'público',
    wrongType: 'reexibir',
    done: 'O canal voltou a ficar visível para @everyone',
  },
} as const;

async function resolveGuildChannel(
  ctx: AceContext,
  guildID: string,
  ref: string | undefined,
  channelID: string,
): Promise<ChannelInfo | null> {
  const channel = await ctx.resources.channels.get(channelID).catch(() => null);
  if (!channel || channel.guildID !== guildID) {
    await ctx.reply(`${ctx.emoji.unhappy} Eu não encontrei nenhum canal como ${ref ?? channelID}! Use menção ou ID do canal...`);
    return null;
  }
  return channel;
}

async function replyGuard(ctx: AceContext, error: unknown): Promise<boolean> {
  if (!(error instanceof GuardError)) return false;
  await ctx.reply(`${ctx.emoji.unhappy} ${error.message}`);
  return true;
}

export async function runChannelPrivacy(ctx: AceContext, action: PrivacyAction): Promise<void> {
  const guildID = ctx.requireGuild();
  const [first, ...rest] = ctx.tokens;
  const ref = parseChannelRef(first);
  const channelID = ref ?? ctx.channelID;
  const tokens = ref ? rest : ctx.tokens;
  const reason = tokens.filter((token) => !token.startsWith('<@')).join(' ').trim() || 'Sem motivo informado.';
  const spec = privacyCopy[action];

  try {
    const channel = await resolveGuildChannel(ctx, guildID, ref, channelID);
    if (!channel) return;
    if (!PRIVATABLE_TYPES.has(channel.type)) {
      await ctx.reply(`${ctx.emoji.unhappy} Eu não consigo ${spec.wrongType} este tipo de canal! Só funciona em canais de texto, voz e anúncios...`);
      return;
    }
    // @external lock/unlock com ViewChannel alteram só o overwrite de @everyone, preservando os demais bits.
    await ctx.resources.channels[CHANNEL_METHOD[action]](channel.id, {
      permission: 'ViewChannel',
      reason: `${ctx.authorName}: ${reason}`,
    });
    const target = ref ? `<#${channel.id}> ` : '';
    await ctx.reply(`${ctx.emoji[action === 'private' ? 'lock' : 'unlock']} Canal ${target}**${spec.state}**! ${spec.done}.\n-# ╰ Motivo: ${reason}`);
  } catch (error) {
    if (!(await replyGuard(ctx, error))) throw error;
  }
}

export async function runChannelDescription(ctx: AceContext): Promise<void> {
  const guildID = ctx.requireGuild();
  const [first, ...rest] = ctx.tokens;
  const ref = parseChannelRef(first);
  const channelID = ref ?? ctx.channelID;
  const args = ref ? rest : ctx.tokens;

  try {
    const channel = await resolveGuildChannel(ctx, guildID, ref, channelID);
    if (!channel) return;
    if (!TEXTUAL_TYPES.has(channel.type)) {
      await ctx.reply(`${ctx.emoji.unhappy} Só consigo ver ou mudar descrição em canais de texto ou anúncios!`);
      return;
    }
    if (args.length === 0) {
      const current = channel.topic?.trim();
      if (!current) {
        const p = await guildPrefix(guildID) ?? prefix();
        await ctx.reply(`${ctx.emoji.stickyNote} Este canal não tem descrição configurada.\n-# ╰ Use \`${p}description <texto>\` para definir.`);
        return;
      }
      await ctx.reply(`${ctx.emoji.stickyNote} **Descrição de <#${channel.id}>:**\n${current}`);
      return;
    }
    const raw = args.join(' ').trim();
    const clear = CLEAR_WORDS[raw.toLowerCase()] === true;
    if (!clear && raw.length > MAX_DESCRIPTION_LEN) {
      await ctx.reply(`${ctx.emoji.unhappy} A descrição pode ter no máximo ${MAX_DESCRIPTION_LEN} caracteres!`);
      return;
    }
    const updated = await ctx.resources.channels.edit(channel.id, {
      topic: clear ? '' : raw,
      reason: `${ctx.authorName}: descrição do canal`,
    });
    await ctx.reply(`${ctx.emoji.happy} Descrição do canal <#${updated.id}> ${clear ? 'limpa' : 'atualizada'}!`);
  } catch (error) {
    if (!(await replyGuard(ctx, error))) throw error;
  }
}
