import { defineCommand, embed, type Embed } from 'yuzuha';
import type { emoji as catalog } from '../src/emoji.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix, startPaginator } from '../src/live.js';
import { formatVersion, version } from '../src/version.js';

type EmojiKey = keyof typeof catalog;
type Category = { icon: EmojiKey; label: string; commands: readonly string[] };

const categories: readonly Category[] = Object.freeze([
  Object.freeze({ icon: 'ban', label: 'Moderação', commands: Object.freeze(['kick', 'ban', 'softban', 'lock', 'unlock', 'clear', 'purge', 'timeout', 'unban']) }),
  Object.freeze({ icon: 'settings', label: 'Servidor', commands: Object.freeze(['cargo', 'canal', 'servidor', 'private', 'unprivate', 'description']) }),
  Object.freeze({ icon: 'shield', label: 'Configuração', commands: Object.freeze(['setprefix', 'novato', 'beta', 'agente']) }),
  Object.freeze({ icon: 'information', label: 'Informações', commands: Object.freeze(['ping', 'uptime', 'changelog', 'ajuda']) }),
  Object.freeze({ icon: 'globe', label: 'Utilidades', commands: Object.freeze(['avatar', 'userbanner', 'guildicon', 'guildbanner', 'emojilist', 'emojidump', 'stickerdump', 'userinfo', 'guildinfo']) }),
]);

const PAGE_NUMBER_RE = /^\d+$/;

const commandIcons: Readonly<Record<string, EmojiKey>> = Object.freeze({
  ajuda: 'information', ping: 'globe', uptime: 'time', changelog: 'stickyNote', setprefix: 'settings',
  userinfo: 'accountCircle', guildinfo: 'idCard',
  avatar: 'accountBox', userbanner: 'stickyNote', guildicon: 'medal', guildbanner: 'shining',
  emojilist: 'sparkling', emojidump: 'sparkling', stickerdump: 'sparkling',
  kick: 'kick', ban: 'ban', softban: 'ban', lock: 'lock', unlock: 'unlock',
  clear: 'purge', purge: 'purge', timeout: 'time', unban: 'unban', novato: 'userHeart',
  cargo: 'priceTag', canal: 'hashtag', servidor: 'settings', beta: 'sparkling', agente: 'settings',
  private: 'lock', unprivate: 'unlock', description: 'stickyNote',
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

    const commandCount = descriptions.size;
    const pages: { label: string; icon: EmojiKey; fields: { name: string; value: string; inline?: boolean }[] }[] = [];
    for (const { icon, label, commands } of categories) {
      const fields: { name: string; value: string; inline?: boolean }[] = [];
      for (const command of commands) {
        const description = descriptions.get(command);
        if (description === undefined) continue;
        descriptions.delete(command);
        const key = commandIcons[command] ?? icon;
        fields.push({ name: `${ctx.emoji[key]} \`${p}${command}\``, value: description || '​', inline: true });
      }
      if (fields.length) pages.push({ label, icon, fields });
    }

    const rest: { name: string; value: string; inline?: boolean }[] = [];
    for (const [command, description] of descriptions) {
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
      description: 'Heey, eu me chamo Ace! Eu possuo diversas categorias, mas meu diferencial é minhas **capacidades agênticas** de poder mexer no seu servidor com **inteligência artificial** e meu incrível sistema de moderação.',
      fields: [
        { name: 'Prefixo', value: p, inline: true },
        { name: 'Comandos', value: String(commandCount), inline: true },
        { name: 'Versão', value: formatVersion(version), inline: true },
        { name: 'Sistemas', value: 'Métricas, logs, convite do Ace, agente do servidor, cargos por reação, cargos por atividade, tickets e autorole estão disponíveis apenas no [dashboard](https://tryace.site/#/dashboard).' },
      ],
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
    await startPaginator(ctx, embeds, { startPage, showHome: false });
  },
});
