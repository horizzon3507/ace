import { defineCommand } from 'yuzuha';
import { replyStickerDump } from '../src/live.js';
import { betaOnly } from '../src/guild-beta.js';

export default defineCommand({
  name: 'stickerdump',
  description: 'Empacota todos os stickers do servidor em um zip.',
  aliases: Object.freeze(['dumpstickers', 'exportarstickers', 'stickersdump', 'stickerzip', 'zipstickers', 'figurinhadump', 'figurinhasdump']) as string[],
  guildOnly: true,
  cooldown: 10_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze(['stickerdump']) as string[],
  run: (ctx) => replyStickerDump(ctx),
});
