import { defineCommand } from 'yuzuha';
import { runGuildAdmin } from '../src/admin.js';
import { betaOnly } from '../src/guild-beta.js';

export default defineCommand({
  name: 'servidor',
  description: 'Edita configurações estruturais básicas do servidor.',
  aliases: Object.freeze(['guilda', 'adminservidor', 'srv']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageGuild']) as string[],
  botPermissions: Object.freeze(['ManageGuild']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze([
    'servidor nome Comunidade Ace',
    'servidor sistema #avisos',
    'servidor afk #afk 300',
    'servidor afktempo 900',
  ]) as string[],
  run: (ctx) => runGuildAdmin(ctx),
});
