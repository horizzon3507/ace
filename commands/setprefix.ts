import { defineCommand } from 'yuzuha';
import { MAX_PREFIX_LEN } from '../src/dashboard/types.js';
import { setGuildPrefixCache } from '../src/guild-prefix.js';
import { prefix } from '../src/live.js';

const RESET_PREFIX_RE = /^(reset|padr[aã]o|default)$/i;

export default defineCommand({
  name: 'setprefix',
  description: 'Muda o prefixo do Ace neste servidor.',
  aliases: Object.freeze(['prefixo', 'setarprefixo', 'mudarprefixo', 'prefix', 'mudaprefixo', 'trocarprefixo', 'novoprefixo', 'sp', 'prefixset']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageGuild']) as string[],
  cooldown: 3_000,
  examples: Object.freeze(['setprefix !', 'setprefix reset']) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const next = ctx.tokens[0];
    if (!next) {
      await ctx.reply(`${ctx.emoji.information} Você precisa me fornecer um prefixo novo para eu definir neste ambiente...`);
      return;
    }
    if (ctx.tokens.length > 1 || /\s/.test(next)) {
      await ctx.reply(`${ctx.emoji.unhappy} Me informe um único prefixo, sem espaços...`);
      return;
    }
    if (RESET_PREFIX_RE.test(next)) {
      await ctx.data.guild.delete('prefix');
      setGuildPrefixCache(guildID, undefined);
      await ctx.reply(`${ctx.emoji.happy} O prefixo do servidor voltou para **\`${prefix()}\`**!`);
      return;
    }
    if (next.length > MAX_PREFIX_LEN) {
      await ctx.reply(`${ctx.emoji.unhappy} Este prefixo é muito longo! Use até ${MAX_PREFIX_LEN} caracteres, sem espaços...`);
      return;
    }
    await ctx.data.guild.set('prefix', next);
    setGuildPrefixCache(guildID, next);
    await ctx.reply(`${ctx.emoji.happy} O prefixo do servidor agora é **\`${next}\`**!`);
  },
});
