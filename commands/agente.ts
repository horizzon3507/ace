import { defineCommand } from 'yuzuha';
import { setPrivateAgent } from '../src/ai/state.js';
import { prefix } from '../src/live.js';

export default defineCommand({
  name: 'agente',
  description: 'Desliga ou religa o agente nesta DM ou grupo privado.',
  examples: ['agente off', 'agente on'],
  async run(ctx) {
    if (ctx.guildID) {
      await ctx.reply('Neste servidor, configure o agente no [painel](https://tryace.site/#/dashboard).');
      return;
    }
    const action = ctx.tokens[0]?.toLowerCase();
    if (ctx.tokens.length !== 1 || (action !== 'off' && action !== 'on')) {
      await ctx.reply(`Use \`${prefix()}agente off\` ou \`${prefix()}agente on\` nesta conversa.`);
      return;
    }
    await setPrivateAgent(ctx.store, ctx.channelID, action === 'on');
    await ctx.reply(action === 'off'
      ? `Agente desligado para todos nesta conversa. Para voltar, use \`${prefix()}agente on\`.`
      : 'Agente liberado nesta conversa.');
  },
});
