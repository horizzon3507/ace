import { readFileSync } from 'node:fs';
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

/** Faz o parse do CHANGELOG.md no formato do Ace (`## vX.Y.Z · DD/MM/AAAA`). */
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

/** Lê e interpreta o CHANGELOG.md do repositório. */
export function readChangelog(relativePath = 'CHANGELOG.md'): ChangelogEntry[] {
  const candidates = [join(process.cwd(), relativePath)];
  if (relativePath === 'CHANGELOG.md') {
    candidates.push(fileURLToPath(new URL('../CHANGELOG.md', import.meta.url)));
  }
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      const content = readFileSync(candidates[i]!, 'utf8');
      return parseChangelog(content);
    } catch {
      // Tenta próximo candidato.
    }
  }
  return [];
}

const stripLeadingV = (value: string) => value.startsWith('v') ? value.slice(1) : value;

/** Localiza uma versão no changelog (match exato > prefixo > substring, case-insensitive). */
export function findChangelogIndex(entries: readonly ChangelogEntry[], query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return -1;
  const bareNeedle = stripLeadingV(needle);

  for (let i = 0; i < entries.length; i += 1) {
    const v = entries[i]!.version.toLowerCase();
    if (v === needle || stripLeadingV(v) === bareNeedle) return i;
  }
  for (let i = 0; i < entries.length; i += 1) {
    const v = entries[i]!.version.toLowerCase();
    if (v.startsWith(needle) || stripLeadingV(v).startsWith(bareNeedle)) return i;
  }
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i]!.version.toLowerCase().includes(needle)) return i;
  }
  return -1;
}

/** Formata uma release como embed respeitando o limite de 4096 caracteres da descrição. */
export function formatChangelogEmbed(
  entry: ChangelogEntry,
  index: number,
  total: number,
  icons: Partial<Record<'stickyNote' | 'dot', string>>,
): Embed {
  const dot = icons.dot ?? '•';
  const noteIcon = icons.stickyNote ? `${icons.stickyNote} ` : '';
  const parts: string[] = [];
  if (entry.summary) parts.push(entry.summary);

  let description = parts.join('\n\n');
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

/** Exibe o changelog do Ace em embeds paginados por reação, com filtro por página ou versão. */
export async function replyChangelog(
  ctx: AceContext,
  options?: { entries?: readonly ChangelogEntry[] },
): Promise<void> {
  const p = await guildPrefix(ctx.guildID) ?? prefix();
  const entries = options?.entries ?? readChangelog();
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
