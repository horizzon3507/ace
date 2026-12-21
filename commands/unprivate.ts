import { defineCommand, type CommandCheck } from 'yuzuha';
import { betaOnly } from '../src/guild-beta.js';
import { runChannelPrivacy } from '../src/channel-actions.js';

export default defineCommand({
  name: 'unprivate',
  description: 'Remove a restrição de visualização de @everyone no canal.',
  aliases: Object.freeze(['desprivar', 'revelar', 'expor', 'unhide', 'showchannel', 'mostrar']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageChannels']) as string[],
  botPermissions: Object.freeze(['ManageChannels']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as CommandCheck[],
  examples: Object.freeze(['unprivate', 'unprivate #geral']) as string[],
  run: (ctx) => runChannelPrivacy(ctx, 'unprivate'),
});
