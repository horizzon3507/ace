import { defineCommand, embed, type Embed } from 'yuzuha';
import type { emoji as catalog } from '../src/emoji.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix, startPaginator } from '../src/live.js';
import { version } from '../src/version.js';
import { formatUptime } from './uptime.js';

type EmojiKey = keyof typeof catalog;
type Category = { icon: EmojiKey; label: string; commands: readonly string[] };

const categories: readonly Category[] = Object.freeze([
  Object.freeze({ icon: 'ban', label: 'Moderação', commands: Object.freeze(['kick', 'ban', 'softban', 'lock', 'unlock', 'clear', 'purge', 'timeout', 'unban']) }),
  Object.freeze({ icon: 'settings', label: 'Administração', commands: Object.freeze(['cargo', 'canal', 'servidor']) }),
  Object.freeze({ icon: 'information', label: 'Informações', commands: Object.freeze(['ajuda', 'ping', 'uptime', 'changelog', 'agente', 'setprefix', 'userinfo', 'guildinfo', 'autorole', 'novato', 'logs']) }),
  Object.freeze({ icon: 'globe', label: 'Utilidades', commands: Object.freeze(['avatar', 'userbanner', 'guildicon', 'guildbanner', 'emojilist', 'emojidump', 'stickerdump']) }),
]);

// Ícone por comando quando um encaixa melhor que o da categoria.
const PAGE_NUMBER_RE = /^\d+$/;

const commandIcons: Readonly<Record<string, EmojiKey>> = Object.freeze({
  ajuda: 'information', ping: 'globe', uptime: 'time', changelog: 'stickyNote', agente: 'sparkling', setprefix: 'settings',
  userinfo: 'accountCircle', guildinfo: 'idCard',
  avatar: 'accountBox', userbanner: 'stickyNote', guildicon: 'medal', guildbanner: 'shining',
  emojilist: 'sparkling', emojidump: 'sparkling', stickerdump: 'sparkling',
  kick: 'kick', ban: 'ban', softban: 'ban', lock: 'lock', unlock: 'unlock',
  clear: 'purge', purge: 'purge', timeout: 'time', unban: 'unban', autorole: 'team', novato: 'userHeart', logs: 'shield',
  cargo: 'priceTag', canal: 'hashtag', servidor: 'settings',
});


export default defineCommand({
  name: 'ajuda',
  description: 'Lista os comandos do Ace.',
  aliases: Object.freeze([
    'help', 'commands', 'cmds', 'ajd', 'h', 'menu', 'ajudar',
    'commandslist', 'cmdlist', 'listcommands', 'comandos', 'ajdlist',
    'assist', 'socorro', 'aj', 'helper', 'commandhelp', 'comandoslista',
  ]) as string[],
  cooldown: 3_000,
  examples: Object.freeze(['ajuda 2']) as string[],
  async run(ctx) {
    const p = await guildPrefix(ctx.guildID) ?? prefix();
    const descriptions = new Map<string, string>();
    const helpLines = ctx.help().split('\n');
    for (let idx = 0; idx < helpLines.length; idx += 1) {
      const line = helpLines[idx]!;
      if (!line) continue;
      const i = line.indexOf(':');
      if (i < 0) descriptions.set(line.trim(), '');
      else descriptions.set(line.slice(0, i).trim(), line.slice(i + 1).trim());
    }

    const listed = new Set<string>();
    const pages: { label: string; icon: EmojiKey; fields: { name: string; value: string; inline?: boolean }[] }[] = [];
    for (const { icon, label, commands } of categories) {
      const fields: { name: string; value: string; inline?: boolean }[] = [];
      for (const command of commands) {
        const description = descriptions.get(command);
        if (description === undefined) continue;
        listed.add(command);
        const key = commandIcons[command] ?? icon;
        fields.push({ name: `${ctx.emoji[key]} \`${p}${command}\``, value: description || '​', inline: true });
      }
      if (fields.length) pages.push({ label, icon, fields });
    }

    const rest: { name: string; value: string; inline?: boolean }[] = [];
    for (const [command, description] of descriptions) {
      if (listed.has(command)) continue;
      const key = commandIcons[command] ?? 'happy';
      rest.push({ name: `${ctx.emoji[key]} \`${p}${command}\``, value: description || '​', inline: true });
    }
    if (rest.length) pages.push({ label: 'Outros', icon: 'happy', fields: rest });

    const total = pages.length + 1;
    const requested = ctx.tokens[0];
    let startPage = 0;
    if (requested !== undefined) {
      const n = PAGE_NUMBER_RE.test(requested) ? Number.parseInt(requested, 10) : 0;
      if (n < 1 || n > total) {
        await ctx.reply(`${ctx.emoji.unhappy} Essa página não existe! O ajuda vai de 1 a ${total}...\n-# ╰ Ex: \`${p}ajuda 2\``);
        return;
      }
      startPage = n - 1;
    }
    const home = embed({
      color: brand.primary,
      title: `${ctx.emoji.home} Ace`,
      description: [
        'Heey! Eu sou o **Ace**! Eu seguro a **moderação** com kicks, bans, timeouts e limpeza de mensagens, te conto tudo sobre **usuários** e este **servidor**, busco artes como **avatares** e **banners** e listo e empacoto os **emojis** e **stickers** daqui...',
        '',
        `${ctx.emoji.dot} Prefixo: \`${p}\``,
        `${ctx.emoji.dot} Comandos: **${descriptions.size}**`,
        `${ctx.emoji.dot} Versão: \`${version}\``,
        `${ctx.emoji.dot} Acordado: há ${formatUptime(process.uptime())}`,
        `${ctx.emoji.dot} Detentor: <@1473035660161241245>`,
      ].join('\n'),
      footer: { text: `Página 1 de ${total} — Sobre mim` },
    });
    const embeds: Embed[] = [
      home,
      ...pages.map((page, i) => embed({
        color: brand.primary,
        title: `${ctx.emoji[page.icon]} ${page.label}`,
        fields: page.fields,
        footer: { text: `Página ${i + 2} de ${total} — Confira meus comandos` },
      })),
    ];
    await startPaginator(ctx, embeds, { startPage });
  },
});
