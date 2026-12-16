import { defineCommand } from 'yuzuha';
import { resolveAssignableRoles } from '../src/assignable-roles.js';
import { guildAutorole, setGuildAutoroleCache, type AutoroleCategory, type AutoroleConfig } from '../src/guild-autorole.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { autoroleCategory } from '../src/join-role.js';
import { prefix } from '../src/live.js';

const MAX_ROLES = 15;
const RESET = /^(reset|off|limpar|remover|desligar)$/i;
const CATEGORIES: readonly AutoroleCategory[] = Object.freeze(['all', 'user', 'app']);

const categories: Readonly<Record<string, AutoroleCategory>> = Object.freeze({
  all: 'all', todos: 'all', tudo: 'all',
  user: 'user', usuario: 'user', usuarios: 'user', membro: 'user', membros: 'user',
  app: 'app', apps: 'app', bot: 'app', bots: 'app',
});
const labels: Readonly<Record<AutoroleCategory, string>> = Object.freeze({ all: 'Todos', user: 'Usuários', app: 'Apps' });

const mention = (ids: readonly string[]): string =>
  ids.length ? ids.map((id) => `<@&${id}>`).join(' ') : 'desligado';

export default defineCommand({
  name: 'autorole',
  description: 'Cargos automáticos pra quem entra no servidor.',
  aliases: Object.freeze(['joinrole', 'autocargo', 'autojoinrole']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageRoles']) as string[],
  botPermissions: Object.freeze(['ManageRoles']) as string[],
  cooldown: 3_000,
  examples: Object.freeze(['autorole user @Membro @Vip', 'autorole reset all']) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const p = await guildPrefix(ctx.guildID) ?? prefix();
    const [action, ...rest] = ctx.tokens;
    const usage = `${ctx.emoji.unhappy} Me informe a categoria: \`all\` (todos), \`user\` (usuários) ou \`app\` (bots)...\n-# ╰ Ex: \`${p}autorole user @Membros\``;

    // Config lida uma vez: listagem, reset e gravação partem da mesma base.
    const current = (await guildAutorole(guildID)) ?? {};
    const save = async (config: AutoroleConfig): Promise<void> => {
      await ctx.data.guild.set('autorole', config);
      setGuildAutoroleCache(guildID, config);
    };
    const line = (category: AutoroleCategory): string =>
      `${ctx.emoji.dot} **${labels[category]}**: ${mention(autoroleCategory(current, guildID, category))}`;

    if (!action) {
      await ctx.reply([
        `${ctx.emoji.team} O Autorole deste servidor está configurado para...`,
        ...CATEGORIES.map(line),
        `-# ╰ Configure com \`${p}autorole <all|user|app> <cargos>\` | Limpe com \`${p}autorole reset <categoria>\``,
      ].join('\n'));
      return;
    }

    if (RESET.test(action)) {
      const target = categories[(rest[0] ?? '').toLowerCase()];
      if (!target) {
        // `a.autorole off` puro desliga tudo de uma vez — herança da versão de
        // um cargo só, onde 'off' bastava.
        if (!rest.length) {
          await save({ all: 'off', user: 'off', app: 'off' });
          await ctx.reply(`${ctx.emoji.happy} Autorole desligado por completo!`);
          return;
        }
        await ctx.reply(`${ctx.emoji.unhappy} Me informe a categoria a limpar: \`all\`, \`user\` ou \`app\`...\n-# ╰ Ex: \`${p}autorole reset user\``);
        return;
      }
      await save({ ...current, [target]: 'off' });
      await ctx.reply(`${ctx.emoji.happy} Autorole de **${labels[target]}** desligado!`);
      return;
    }

    const category = categories[action.toLowerCase()];
    if (!category) {
      await ctx.reply(usage);
      return;
    }
    if (!rest.length) {
      await ctx.reply(line(category));
      return;
    }
    if (rest.length > MAX_ROLES) {
      await ctx.reply(`${ctx.emoji.unhappy} São até ${MAX_ROLES} cargos por categoria! Você mandou ${rest.length}...`);
      return;
    }

    const resolved = await resolveAssignableRoles(ctx, guildID, rest);
    if (!resolved) return;

    const ids = [...new Set(resolved.map((role) => role.id))];
    await save({ ...current, [category]: ids });
    await ctx.reply(`${ctx.emoji.happy} Autorole de **${labels[category]}** configurado: ${ids.map((id) => `<@&${id}>`).join(' ')}!`);
  },
});
