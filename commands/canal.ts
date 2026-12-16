import { defineCommand } from 'yuzuha';
import { runChannelAdmin } from '../src/admin.js';

export default defineCommand({
  name: 'canal',
  description: 'Cria, edita, move e apaga canais do servidor.',
  aliases: Object.freeze(['channel', 'canais', 'channels', 'admincanal']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageChannels']) as string[],
  botPermissions: Object.freeze(['ManageChannels']) as string[],
  cooldown: 3_000,
  examples: Object.freeze([
    'canal criar texto bate-papo',
    'canal criar voz conversa #categoria',
    'canal slowmode #geral 10',
    'canal topico #geral regras e avisos',
    'canal apagar #canal-antigo',
  ]) as string[],
  run: (ctx) => runChannelAdmin(ctx),
});
