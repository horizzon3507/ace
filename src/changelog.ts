import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { embed, type Embed } from 'yuzuha';
import type { AceContext } from './context.js';
import { guildPrefix } from './guild-prefix.js';
import { brand, prefix, startPaginator } from './live.js';

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
  items: readonly string[];
}

const DETAILS_BLOCK_RE = /<details>[\s\S]*?<\/details>/gi;
const HEADING_RE = /^##\s+([^\n·]+?)(?:\s*·\s*(.+?))?\s*$/;
const BULLET_RE = /^[-*]\s+(.+)$/;
const PAGE_NUMBER_RE = /^\d+$/;
const MAX_DESCRIPTION_LENGTH = 4096;

export function parseChangelog(markdown: string): ChangelogEntry[] {
  const cleaned = markdown.replace(DETAILS_BLOCK_RE, '');
  const lines = cleaned.split(/\r?\n/);
  const entries: ChangelogEntry[] = [];
  let current: { version: string; date: string; summaryLines: string[]; items: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    entries.push({
      version: current.version,
      date: current.date,
      summary: current.summaryLines.join(' ').trim(),
      items: current.items,
    });
    current = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    const heading = HEADING_RE.exec(line);
    if (heading) {
      flush();
      current = {
        version: heading[1]!.trim(),
        date: heading[2]?.trim() ?? '',
        summaryLines: [],
        items: [],
      };
      continue;
    }
    if (!current || !line) continue;
    const bullet = BULLET_RE.exec(line);
    if (bullet) {
      current.items.push(bullet[1]!.trim());
    } else if (current.items.length === 0) {
      current.summaryLines.push(line);
    } else {
      const last = current.items.length - 1;
      current.items[last] = `${current.items[last]} ${line}`;
    }
  }

  flush();
  return entries;
}

export async function readChangelog(relativePath = 'CHANGELOG.md'): Promise<ChangelogEntry[]> {
  const candidates = new Set([join(process.cwd(), relativePath)]);
  if (relativePath === 'CHANGELOG.md') {
    candidates.add(fileURLToPath(new URL('../CHANGELOG.md', import.meta.url)));
  }
  for (const path of candidates) {
    const content = await readFile(path, 'utf8').catch(() => undefined);
    if (content !== undefined) return parseChangelog(content);
  }
  return [];
}

const stripLeadingV = (value: string) => value.startsWith('v') ? value.slice(1) : value;

export function findChangelogIndex(entries: readonly ChangelogEntry[], query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return -1;
  const bareNeedle = stripLeadingV(needle);
  let prefixMatch = -1;
  let substringMatch = -1;
  for (const [i, entry] of entries.entries()) {
    const version = entry.version.toLowerCase();
    const bare = stripLeadingV(version);
    if (bare === bareNeedle) return i;
    if (prefixMatch < 0 && (version.startsWith(needle) || bare.startsWith(bareNeedle))) prefixMatch = i;
    if (substringMatch < 0 && version.includes(needle)) substringMatch = i;
  }
  return prefixMatch < 0 ? substringMatch : prefixMatch;
}

export function formatChangelogEmbed(
  entry: ChangelogEntry,
  index: number,
  total: number,
  icons: Partial<Record<'stickyNote' | 'dot', string>>,
): Embed {
  const dot = icons.dot ?? '•';
  const noteIcon = icons.stickyNote ? `${icons.stickyNote} ` : '';
  let description = entry.summary;
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    description = `${description.slice(0, MAX_DESCRIPTION_LENGTH - 3)}...`;
  }

  let omitted = 0;
  for (let i = 0; i < entry.items.length; i += 1) {
    const bullet = `${dot} ${entry.items[i]!}`;
    const separator = description ? (i === 0 && entry.summary ? '\n\n' : '\n') : '';
    const suffixReserve = i < entry.items.length - 1 ? 40 : 0;
    if (description.length + separator.length + bullet.length + suffixReserve > MAX_DESCRIPTION_LENGTH) {
      omitted = entry.items.length - i;
      break;
    }
    description += `${separator}${bullet}`;
  }

  if (omitted > 0) {
    const note = `\n-# … e mais ${omitted} ${omitted === 1 ? 'mudança' : 'mudanças'}.`;
    if (description.length + note.length <= MAX_DESCRIPTION_LENGTH) {
      description += note;
    }
  }

  const title = entry.date
    ? `${noteIcon}${entry.version} · ${entry.date}`
    : `${noteIcon}${entry.version}`;

  return embed({
    color: brand.primary,
    title,
    description: description || 'Sem notas registradas para esta versão.',
    footer: {
      text: total > 1
        ? `Página ${index + 1} de ${total} — Changelog do Ace`
        : 'Changelog do Ace',
    },
  });
}

export async function replyChangelog(
  ctx: AceContext,
  options?: { entries?: readonly ChangelogEntry[] },
): Promise<void> {
  const entries = options?.entries ?? await readChangelog();
  if (entries.length === 0) {
    await ctx.reply(`${ctx.emoji.unhappy} Ainda não há versões registradas no changelog...`);
    return;
  }

  const arg = ctx.tokens.join(' ').trim();
  let startPage = 0;
  if (arg) {
    if (PAGE_NUMBER_RE.test(arg)) {
      const n = Number.parseInt(arg, 10);
      if (n < 1 || n > entries.length) {
        const p = await guildPrefix(ctx.guildID) ?? prefix();
        await ctx.reply(`${ctx.emoji.unhappy} Essa página não existe! O changelog vai de 1 a ${entries.length}...\n-# ╰ Ex: \`${p}changelog 2\``);
        return;
      }
      startPage = n - 1;
    } else {
      const idx = findChangelogIndex(entries, arg);
      if (idx < 0) {
        const versions = entries.slice(0, 6).map((item) => `\`${item.version}\``).join(', ');
        await ctx.reply(`${ctx.emoji.unhappy} Não encontrei a versão \`${arg}\` no changelog...\n-# ╰ Versões: ${versions}`);
        return;
      }
      startPage = idx;
    }
  }

  const pages = entries.map((entry, index) => formatChangelogEmbed(entry, index, entries.length, ctx.emoji));
  await startPaginator(ctx, pages, { startPage });
}
