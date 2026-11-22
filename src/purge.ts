import type { AceContext } from './context.js';
import { logModerationAction } from './guild-logs-engine.js';
import { guildPrefix } from './guild-prefix.js';
import { prefix, resolveTarget } from './live.js';

export type PurgeMode = 'channel' | 'user';

const REPLY_TTL_MS = 7_000;
const MENTION = /^<@!?\d+>$/;
const DIGITS_RE = /^\d+$/;

export async function runPurge(ctx: AceContext, mode: PurgeMode): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  const p = await guildPrefix(guildID) ?? prefix();
  let n: number;
  let label: string | undefined;
  let of: string | undefined;

  if (mode === 'user') {
    // A menção vale em qualquer posição (`a.purge 2 @user` ≡ `a.purge @user 2`).
    let mention: string | undefined;
    for (let i = 0; i < ctx.tokens.length; i += 1) {
      const token = ctx.tokens[i]!;
      if (MENTION.test(token)) {
        mention = token;
        break;
      }
    }
    const target = await resolveTarget(ctx, guildID, mention ? [mention] : ctx.tokens);
    if (target.status === 'none') {
      await ctx.reply(`${emoji.unhappy} Por favor, me informe o membro cujas mensagens apagar...\n-# ╰ Ex: \`${p}purge @usuario 10\``);
      return;
    }
    if (target.status === 'missing') {
      await ctx.reply(`${emoji.unhappy} Eu não encontrei ninguém como ${target.query}! Use menção ou ID de usuário...`);
      return;
    }
    if (target.status === 'ambiguous') {
      await ctx.reply(`${emoji.unhappy} Eu encontrei vários membros como ${target.query}! Use menção ou forneça o ID de usuário...`);
      return;
    }
    const targetToken = mention ?? ctx.tokens[0];
    let countRaw: string | undefined;
    for (let i = 0; i < ctx.tokens.length; i += 1) {
      const token = ctx.tokens[i]!;
      if (token !== targetToken) {
        countRaw = token;
        break;
      }
    }
    const parsed = countRaw === undefined ? 10 : parsePurgeAmount(countRaw);
    if (parsed === undefined) {
      await ctx.reply(`${emoji.unhappy} Por favor, me informe quantas mensagens apagar (de 1 a 99)...\n-# ╰ Ex: \`${p}purge @usuario 10\``);
      return;
    }
    n = parsed;
    of = target.id;
    label = target.label ?? target.id;
  } else {
    const parsed = parsePurgeAmount(ctx.tokens[0]);
    if (parsed === undefined) {
      await ctx.reply(`${emoji.unhappy} Por favor, me informe quantas mensagens apagar (de 1 a 99)...\n-# ╰ Ex: \`${p}clear 20\``);
      return;
    }
    n = parsed;
  }

  // ctx.purge apaga a mensagem do comando junto, fora da contagem — e degrada
  // bulk→por-id sozinho quando a rota em lote falha.
  const { deleted: count } = await ctx.purge(n, of ? { of } : undefined);
  if (count === 0) {
    await ctx.send(`${emoji.unhappy} Eu não encontrei mensagens para apagar...`);
    return;
  }
  const scope = mode === 'user' ? `de @${label}` : 'deste canal';
  await ctx.send(`${emoji.purge} Eu apaguei **${count} ${count === 1 ? 'mensagem' : 'mensagens'}** ${scope}!`, undefined, { ttlMs: REPLY_TTL_MS });
  void logModerationAction({
    guildId: guildID,
    action: mode === 'user' ? 'purge' : 'clear',
    moderatorId: ctx.authorID,
    moderatorName: ctx.authorName,
    channelId: ctx.channelID,
    ...(of ? { targetId: of, targetLabel: label } : {}),
    detail: `${count} ${count === 1 ? 'mensagem apagada' : 'mensagens apagadas'}`,
  });
}

/** Inteiro decimal de 1 a 99; ausente, não numérico ou fora da faixa viram undefined. */
export function parsePurgeAmount(raw: string | undefined): number | undefined {
  if (raw === undefined || !DIGITS_RE.test(raw)) return undefined;
  const n = Number.parseInt(raw, 10);
  return n >= 1 && n <= 99 ? n : undefined;
}
