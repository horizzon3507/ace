import { defineCommand, type CommandCheck } from 'yuzuha';
import { betaOnly } from '../src/guild-beta.js';
import { runChannelPrivacy } from '../src/channel-actions.js';

export default defineCommand({
  name: 'private',
  description: 'Esconde o canal de @everyone, deixando-o privado.',
  aliases: Object.freeze(['privar', 'privado', 'esconder', 'ocultar', 'hide', 'hidechannel']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageChannels']) as string[],
  botPermissions: Object.freeze(['ManageChannels']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as CommandCheck[],
  examples: Object.freeze(['private', 'private #geral reunião interna']) as string[],
  run: (ctx) => runChannelPrivacy(ctx, 'private'),
});
