import { defineCommand } from 'yuzuha';
import { replyChangelog } from '../src/live.js';
import { betaOnly } from '../src/guild-beta.js';

export default defineCommand({
  name: 'changelog',
  description: 'Mostra as notas de versão do Ace.',
  aliases: Object.freeze(['cl', 'notas', 'versoes', 'releases', 'novidades', 'updates', 'patchnotes']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze(['changelog', 'changelog 2', 'changelog v1.0.0-canary.0']) as string[],
  run: (ctx) => replyChangelog(ctx),
});
