import { defineCommand, type CommandCheck } from 'yuzuha';
import { betaOnly } from '../src/guild-beta.js';
import { runChannelDescription } from '../src/channel-actions.js';

export default defineCommand({
  name: 'description',
  description: 'Mostra, define ou limpa a descrição (tópico) do canal.',
  aliases: Object.freeze(['descricao', 'descrição', 'desc', 'topico', 'tópico', 'topic']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageChannels']) as string[],
  botPermissions: Object.freeze(['ManageChannels']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as CommandCheck[],
  examples: Object.freeze([
    'description',
    'description Regras do canal',
    'description #geral Avisos e novidades',
    'description limpar',
  ]) as string[],
  run: (ctx) => runChannelDescription(ctx),
});
