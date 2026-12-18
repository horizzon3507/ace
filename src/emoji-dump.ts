import { crc32 } from 'node:zlib';
import { embed, type Embed } from 'yuzuha';
import { AttachmentBuilder } from '@fluxerjs/core';
import type { AceContext } from './context.js';
import { brand, startPaginator } from './live.js';

const PAGE_SIZE = 15;
const DOWNLOAD_BATCH = 8;
const safe = <T>(fn: () => Promise<T>): Promise<T | null> => Promise.resolve().then(fn).catch(() => null);
const noun = (n: number, singular: string, plural = `${singular}s`) => n === 1 ? singular : plural;

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

export function buildZip(entries: readonly ZipEntry[]): Uint8Array {
  let bodySize = 0;
  let centralSize = 0;
  for (const { name, data } of entries) {
    const length = Buffer.byteLength(name);
    bodySize += 30 + length + data.length;
    centralSize += 46 + length;
  }

  const out = new Uint8Array(bodySize + centralSize + 22);
  const bytes = Buffer.from(out.buffer);
  const view = new DataView(out.buffer);
  let offset = 0;
  let centralCursor = bodySize;
  for (const { name, data } of entries) {
    const length = bytes.write(name, offset + 30);
    const crc = crc32(data);
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true); // @external nomes em UTF-8
    view.setUint16(offset + 8, 0, true); // @external STORE
    view.setUint16(offset + 12, 33, true); // @external 1980-01-01
    view.setUint32(offset + 14, crc, true);
    view.setUint32(offset + 18, data.length, true);
    view.setUint32(offset + 22, data.length, true);
    view.setUint16(offset + 26, length, true);
    out.set(data, offset + 30 + length);

    view.setUint32(centralCursor, 0x02014b50, true);
    view.setUint16(centralCursor + 4, 20, true);
    out.copyWithin(centralCursor + 6, offset + 4, offset + 28);
    view.setUint32(centralCursor + 42, offset, true);
    out.copyWithin(centralCursor + 46, offset + 30, offset + 30 + length);
    centralCursor += 46 + length;
    offset += 30 + length + data.length;
  }

  view.setUint32(centralCursor, 0x06054b50, true);
  view.setUint16(centralCursor + 8, entries.length, true);
  view.setUint16(centralCursor + 10, entries.length, true);
  view.setUint32(centralCursor + 12, centralSize, true);
  view.setUint32(centralCursor + 16, bodySize, true);
  return out;
}

const EXT_RE = /\.(png|gif|webp|apng|jpe?g|json)(?:[?#]|$)/i;
const ANIMATED_PNG_RE = /\/(a_[^/.]+)\.png(\?|$)/;
const SAFE_NAME_RE = /[^\w.-]+/g;
const TRIM_UNDERSCORE_RE = /^_+|_+$/g;
const DIACRITICS_RE = /[\u0300-\u036f]/g;
const NON_ALNUM_RE = /[^a-z0-9]+/g;
const TRIM_DASH_RE = /^-+|-+$/g;

interface DumpableItem {
  id: string;
  name: string;
  animated?: boolean;
  url?: string | null;
}

interface ExpressionDumpSpec {
  command: string;
  fallbackBase: string;
  filePrefix: string;
  singular: string;
  plural: string;
  waitingText: (icon: string) => string;
  emptyText: (icon: string) => string;
  kind: 'emojis' | 'stickers';
}

const tag = (item: DumpableItem) => `<${item.animated ? 'a' : ''}:${item.name}:${item.id}>`;
const extOf = (item: DumpableItem): string =>
  item.url?.match(EXT_RE)?.[1]?.toLowerCase() ?? (item.animated ? 'gif' : 'png');

// @external Mesma regra do fixAnimatedAssetUrl da yuzuha: hash a_* em .png aponta pro .gif.
const fixGif = (url?: string | null) => url?.replace(ANIMATED_PNG_RE, '/$1.gif$2') ?? null;

export const compareSnowflakeDesc = (a: string, b: string): number =>
  a.length !== b.length ? b.length - a.length : b > a ? 1 : b < a ? -1 : 0;

async function fetchGuildMeta(ctx: AceContext, guildID: string) {
  /* @external O getter client lança sem gateway. O port users.guild é o fallback REST. */
  const native = await safe(async () => {
    const client = ctx.client;
    return client?.isReady() ? client.guilds.resolve(guildID) : null;
  });
  if (native) return { name: native.name, iconURL: fixGif(native.iconURL()) };
  return safe(() => ctx.resources.users.guild(guildID));
}

async function fetchExpressions(ctx: AceContext, guildID: string, kind: ExpressionDumpSpec['kind']) {
  const items = await safe<DumpableItem[]>(() => ctx.resources.expressions[kind](guildID));
  return items?.sort((a, b) => compareSnowflakeDesc(a.id, b.id));
}

export async function replyEmojiList(ctx: AceContext): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  const [guild, emojis] = await Promise.all([fetchGuildMeta(ctx, guildID), fetchExpressions(ctx, guildID, 'emojis')]);
  if (!emojis || emojis.length === 0) {
    await ctx.reply(`${emoji.unhappy} Este servidor não tem emojis para eu listar...`);
    return;
  }
  const total = emojis.length;
  const count = Math.ceil(total / PAGE_SIZE);
  const pages: Embed[] = [];
  for (let i = 0; i < count; i += 1) {
    const lines: string[] = [];
    const end = Math.min((i + 1) * PAGE_SIZE, total);
    for (let j = i * PAGE_SIZE; j < end; j++) {
      const text = tag(emojis[j]!);
      lines.push(`${text} \`${text}\``);
    }
    pages.push(embed({
      color: brand.background,
      author: { name: `Emojis de ${guild?.name ?? 'este servidor'}`, iconURL: guild?.iconURL ?? undefined },
      description: lines.join('\n'),
      footer: { text: count > 1 ? `Página ${i + 1} de ${count} — ${total} ${noun(total, 'emoji', 'emojis')} no total` : `${total} ${noun(total, 'emoji', 'emojis')} no total` },
    }));
  }
  await startPaginator(ctx, pages);
}

export async function replyEmojiIdDrop(ctx: AceContext): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  const emojis = await fetchExpressions(ctx, guildID, 'emojis');
  if (!emojis || emojis.length === 0) {
    await ctx.reply(`${emoji.unhappy} Este servidor não tem emojis para eu dropar...`);
    return;
  }
  let line = '';
  for (const item of emojis) {
    const text = tag(item);
    if (line && line.length + 1 + text.length > 1900) {
      await ctx.send(line);
      line = '';
    }
    line = line ? `${line},${text}` : text;
  }
  if (line) await ctx.send(line);
}

async function replyExpressionDump(ctx: AceContext, spec: ExpressionDumpSpec): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  const waiting = await ctx.reply(spec.waitingText(emoji.time));
  const [guild, items] = await Promise.all([fetchGuildMeta(ctx, guildID), fetchExpressions(ctx, guildID, spec.kind)]);
  if (!items || items.length === 0) {
    await ctx.edit(waiting, spec.emptyText(emoji.unhappy));
    return;
  }
  const taken = new Map<string, number>();
  const nameOf = (item: DumpableItem): string => {
    const base = item.name
      .normalize('NFD')
      .replace(DIACRITICS_RE, '')
      .replace(SAFE_NAME_RE, '_')
      .replace(TRIM_UNDERSCORE_RE, '')
      .slice(0, 60) || spec.fallbackBase;
    const key = base.toLowerCase();
    let seen = taken.get(key) ?? 0;
    let unique = base;
    if (seen) {
      do unique = `${base}-${++seen}`; while (taken.has(unique.toLowerCase()));
      taken.set(unique.toLowerCase(), 1);
    }
    taken.set(key, seen || 1);
    return `${unique}.${extOf(item)}`;
  };
  // @external ctx.http lança quando o serviço não veio no contexto — sonda com try.
  const http = (() => { try { return ctx.http; } catch { return undefined; } })();
  const files = new Array<Uint8Array | undefined>(items.length);
  if (http) {
    let next = 0;
    const download = async () => {
      while (next < items.length) {
        const index = next++;
        const url = items[index]!.url;
        if (!url) continue;
        const response = await safe(() => http.requestBytes({ method: 'GET', url }));
        if (response?.ok) files[index] = response.body;
      }
    };
    await Promise.all(Array.from({ length: Math.min(DOWNLOAD_BATCH, items.length) }, download));
  }
  const entries: ZipEntry[] = [];
  for (let i = 0; i < files.length; i++) {
    const data = files[i];
    if (data) entries.push({ name: nameOf(items[i]!), data });
  }
  if (entries.length === 0) {
    await ctx.edit(waiting, `${emoji.unhappy} Eu não consegui baixar os arquivos deste servidor para empacotar...`);
    return;
  }
  const slug = (guild?.name ?? 'servidor')
    .toLowerCase()
    .normalize('NFD')
    .replace(DIACRITICS_RE, '')
    .replace(NON_ALNUM_RE, '-')
    .replace(TRIM_DASH_RE, '') || 'servidor';
  const filename = `${spec.filePrefix}-${slug}.zip`;
  const zip = buildZip(entries);
  const missing = items.length - entries.length;
  const done = `${emoji.happy} Empacotei **${entries.length}** ${noun(entries.length, spec.singular, spec.plural)} em \`${filename}\`!${missing > 0 ? ` ${missing} ficaram de fora por falha no download...` : ''}`;
  /* @external Anexo na própria mensagem: upload presignado + edit via client nativo. Confere o anexo de volta — um PATCH que ignora upload_filename não pode contar como sucesso, senão o zip some sem deixar rastro. */
  const channel = await safe(async () => {
    const client = ctx.client;
    return client?.isReady() ? client.channels.resolve(ctx.channelID) : null;
  });
  if (channel?.isTextBased()) {
    try {
      const uploaded = await channel.uploadAttachmentsForSend([{ id: 0, filename, data: zip, contentType: 'application/zip' }]);
      const message = await channel.messages.resolve(waiting);
      const updated = await message.edit({ content: done, attachments: uploaded.map((item) => ({ id: item.id, uploadFilename: item.upload_filename, filename: item.filename, fileSize: item.file_size, contentType: item.content_type })) });
      if (updated.attachments.size > 0) return;
      throw new Error('edição não anexou o arquivo');
    } catch (error) {
      console.warn(`[${spec.command}] anexo na mensagem falhou, caindo pro envio separado:`, error);
    }
    const file = new AttachmentBuilder(Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength), { name: filename });
    const sent = await safe(async () => {
      await channel.send({ files: [file], replyTo: { channelId: ctx.channelID, messageId: waiting } });
      return true;
    });
    if (sent) {
      await ctx.edit(waiting, done);
      return;
    }
  }
  if (!ctx.sendStream) {
    await ctx.edit(waiting, `${emoji.unhappy} Eu não consegui enviar o arquivo \`${filename}\`...`);
    return;
  }
  await ctx.sendStream(new ReadableStream({ start(controller) { controller.enqueue(zip); controller.close(); } }), { name: filename });
  await ctx.edit(waiting, done);
}

export async function replyEmojiDump(ctx: AceContext): Promise<void> {
  await replyExpressionDump(ctx, {
    command: 'emojidump',
    fallbackBase: 'emoji',
    filePrefix: 'emojis',
    singular: 'emoji',
    plural: 'emojis',
    waitingText: (icon) => `${icon} Me dê um momento! Estou empacotando os emojis deste servidor...`,
    emptyText: (icon) => `${icon} Este servidor não tem emojis para eu empacotar...`,
    kind: 'emojis',
  });
}

export async function replyStickerDump(ctx: AceContext): Promise<void> {
  await replyExpressionDump(ctx, {
    command: 'stickerdump',
    fallbackBase: 'sticker',
    filePrefix: 'stickers',
    singular: 'sticker',
    plural: 'stickers',
    waitingText: (icon) => `${icon} Me dê um momento! Estou empacotando os stickers deste servidor...`,
    emptyText: (icon) => `${icon} Este servidor não tem stickers para eu empacotar...`,
    kind: 'stickers',
  });
}
