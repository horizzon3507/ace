import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import { emoji } from '../src/emoji.js';
import { buildZip, compareSnowflakeDesc, replyEmojiDump, replyStickerDump } from '../src/emoji-dump.js';
import type { AceContext } from '../src/context.js';
import emojilist from '../commands/emojilist.js';
import emojidump from '../commands/emojidump.js';
import iddrop from '../commands/iddrop.js';
import stickerdump from '../commands/stickerdump.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const makeEmojis = (count: number) => Array.from({ length: count }, (_, i) => ({
  id: `${1000 + i}`,
  name: `emoji_${i}`,
  animated: i % 5 === 0,
  url: null,
}));

const makeStickers = (count: number) => Array.from({ length: count }, (_, i) => ({
  id: `${2000 + i}`,
  name: `sticker_${i}`,
  animated: i % 3 === 0,
  description: null,
  tags: null,
}));

const guild = { id: '7', name: 'Ace', ownerID: '1', iconURL: null, bannerURL: null, memberCount: 3, createdTimestamp: 0 };

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function voteQueue(initial: string[] = []) {
  const queue = [...initial];
  const waiters: (() => void)[] = [];
  return {
    push(emoji: string) { queue.push(emoji); waiters.shift()?.(); },
    collectors: {
      awaitReaction: async () => {
        while (queue.length === 0) await new Promise<void>((resolve) => waiters.push(resolve));
        return { userID: 'u1', emoji: queue.shift()!, messageID: '1' };
      },
    },
  };
}

function bot(count: number, votes: string[] = [], stickerCount = count) {
  const resources: MockResourceOverrides = {
    expressions: {
      emojis: async () => makeEmojis(count),
      stickers: async () => makeStickers(stickerCount),
    },
    users: { guild: async () => guild },
    collectors: voteQueue(votes).collectors,
    messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
  };
  setGuildBetaCache('100', true);
  return createTestBot({ prefix: 'a.', commands: [emojilist, emojidump, iddrop, stickerdump], emoji, authorization: 'off', resources });
}

function nativeDumpFixture(editHasAttachment: boolean) {
  const editPayloads: { content?: string; attachments?: Record<string, unknown>[] }[] = [];
  const edits: { id: string; text: string }[] = [];
  const sends: unknown[] = [];
  const streams: string[] = [];
  const uploads: { id: number; filename: string; data: Uint8Array; contentType: string }[] = [];
  const message = {
    edit: async (payload: { content?: string; attachments?: Record<string, unknown>[] }) => {
      editPayloads.push(payload);
      const attachments = new Map<string, object>();
      if (editHasAttachment) attachments.set('a1', {});
      return { attachments };
    },
  };
  const channel = {
    isTextBased: () => true,
    uploadAttachmentsForSend: async (files: { id: number; filename: string; data: Uint8Array; contentType: string }[]) => {
      uploads.push(...files);
      return files.map((file) => ({
        id: file.id,
        filename: file.filename,
        upload_filename: `upload-${file.id}`,
        file_size: file.data.byteLength,
        content_type: file.contentType,
      }));
    },
    messages: { resolve: async () => message },
    send: async (payload: unknown) => { sends.push(payload); },
  };
  const client = {
    isReady: () => true,
    guilds: { resolve: async () => ({ name: 'Ace', iconURL: () => null }) },
    channels: { resolve: async () => channel },
  };
  const ctx = {
    emoji,
    client,
    channelID: 'c1',
    requireGuild: () => '7',
    reply: async () => 'm1',
    edit: async (id: string, text: string) => { edits.push({ id, text }); },
    resources: {
      users: { guild: async () => guild },
      expressions: {
        emojis: async () => [{ id: '1001', name: 'emoji_1', animated: false, url: 'https://fluxerusercontent.com/emojis/1001.png' }],
      },
    },
    http: {
      requestBytes: async ({ url }: { url: string }) => ({ ok: true, status: 200, body: new TextEncoder().encode(`data:${url}`) }),
    },
    sendStream: async (_stream: ReadableStream<Uint8Array>, opts: { name: string }) => { streams.push(opts.name); },
  } as unknown as AceContext;
  return { ctx, editPayloads, edits, sends, streams, uploads };
}

test('emojilist mostra 15 por página com nome e menção', async (t) => {
  const fixture = bot(32);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  const message = fixture.messages.at(-1)?.payload;
  const lines = (message?.embeds?.[0]?.description ?? '').split('\n');
  assert.equal(lines.length, 15);
  assert.equal(lines[0], '<:emoji_31:1031> `<:emoji_31:1031>`');
  assert.equal(lines[1], '<a:emoji_30:1030> `<a:emoji_30:1030>`');
  assert.equal(message?.embeds?.[0]?.footer?.text, 'Página 1 de 3 — 32 emojis no total');
});

test('emojilist reage com a seta de próxima página', async (t) => {
  const fixture = bot(32);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  const reacted = fixture.transport.reactions.map((r) => r.emoji);
  assert.deepEqual(reacted, ['<:arrowrightfill:1566639126151700482>', '<:home4fill:1570905409848344576>']);
});

test('emojilist avança uma página a cada voto na seta', async (t) => {
  const fixture = bot(32, ['arrowrightfill', 'arrowrightfill']);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  await flush();
  const payload = fixture.messages.at(-1)?.payload;
  const lines = (payload?.embeds?.[0]?.description ?? '').split('\n');
  assert.match(lines[0], /^<:emoji_1:1001> `<:emoji_1:1001>`/);
  assert.match(payload?.embeds?.[0]?.footer?.text ?? '', /Página 3 de 3/);
  const reacted = fixture.transport.reactions.map((r) => r.emoji);
  assert.deepEqual(reacted.slice(-2), ['<:arrowleftfill:1566639260100997120>', '<:home4fill:1570905409848344576>']);
});

test('emojilist não refaz a barra quando ela não muda', async (t) => {
  const fixture = bot(46, ['arrowrightfill', 'arrowrightfill']);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  await flush();
  const payload = fixture.messages.at(-1)?.payload;
  assert.match(payload?.embeds?.[0]?.footer?.text ?? '', /Página 3 de 4/);
  const reacted = fixture.transport.reactions.map((r) => r.emoji);
  assert.deepEqual(reacted.slice(-3), [
    '<:arrowleftfill:1566639260100997120>',
    '<:arrowrightfill:1566639126151700482>',
    '<:home4fill:1570905409848344576>',
  ]);
});

test('emojilist volta à primeira página pelo botão home', async (t) => {
  const fixture = bot(32, ['arrowrightfill', 'arrowrightfill', 'home4fill']);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  await flush();
  const payload = fixture.messages.at(-1)?.payload;
  assert.match(payload?.embeds?.[0]?.footer?.text ?? '', /Página 1 de 3/);
});

test('emojilist volta uma página com a seta esquerda', async (t) => {
  const fixture = bot(32, ['arrowrightfill', 'arrowleftfill']);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  await flush();
  const payload = fixture.messages.at(-1)?.payload;
  assert.match(payload?.embeds?.[0]?.footer?.text ?? '', /Página 1 de 3/);
});

test('emojilist servidor sem emojis avisa', async (t) => {
  const fixture = bot(0);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojilist'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não tem emojis para eu listar/);
});

test('emojidump sem arquivos baixáveis edita o espere', async (t) => {
  const fixture = bot(10);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojidump'), 'success');
  assert.equal(fixture.messages.length, 1);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não consegui baixar os arquivos/);
});

test('emojidump servidor sem emojis avisa', async (t) => {
  const fixture = bot(0);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.emojidump'), 'success');
  assert.equal(fixture.messages.length, 1);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não tem emojis para eu empacotar/);
});

test('stickerdump sem arquivos baixáveis edita o espere', async (t) => {
  const fixture = bot(0, [], 5);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.stickerdump'), 'success');
  assert.equal(fixture.messages.length, 1);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não consegui baixar os arquivos/);
});

test('stickerdump servidor sem stickers avisa e aceita alias', async (t) => {
  const fixture = bot(0, [], 0);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.dumpstickers'), 'success');
  assert.equal(fixture.messages.length, 1);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não tem stickers para eu empacotar/);
});

test('emojidump envia metadados completos do upload ao editar a mensagem', async () => {
  const fixture = nativeDumpFixture(true);

  await replyEmojiDump(fixture.ctx);

  assert.equal(fixture.editPayloads.length, 1);
  assert.match(fixture.editPayloads[0]!.content ?? '', /Empacotei \*\*1\*\* emoji em `emojis-ace\.zip`!/);
  assert.deepEqual(fixture.editPayloads[0]!.attachments, [{
    id: 0,
    uploadFilename: 'upload-0',
    filename: 'emojis-ace.zip',
    fileSize: fixture.uploads[0]!.data.byteLength,
    contentType: 'application/zip',
  }]);
  assert.ok(fixture.uploads[0]!.data.byteLength > 0);
  assert.equal(fixture.sends.length, 0);
  assert.equal(fixture.streams.length, 0);
  assert.equal(fixture.edits.length, 0);
});

test('emojidump nomeia pela ordem dos IDs mesmo com downloads invertidos e sufixos em uso', async () => {
  const fixture = nativeDumpFixture(true);
  const items = ['foo-2', 'foo', 'FOO'].map((name, i) => ({
    id: String(i + 1), name, url: `https://example.com/${i + 1}.png`, animated: false,
  }));
  const ctx = {
    ...fixture.ctx,
    resources: { expressions: { emojis: async () => items } },
    http: {
      async requestBytes({ url }: { url: string }) {
        if (url.endsWith('3.png')) await setImmediate();
        return { ok: true, body: new TextEncoder().encode(url) };
      },
    },
  } as unknown as AceContext;
  await replyEmojiDump(ctx);
  const zip = new TextDecoder().decode(fixture.uploads[0]!.data);
  assert.ok(zip.includes('FOO.pnghttps://example.com/3.png'));
  assert.ok(zip.includes('foo-2.pnghttps://example.com/2.png'));
  assert.ok(zip.includes('foo-2-2.pnghttps://example.com/1.png'));
});

test('emojidump não duplica o zip quando o envio separado é necessário', async () => {
  const fixture = nativeDumpFixture(false);

  await replyEmojiDump(fixture.ctx);

  assert.equal(fixture.editPayloads.length, 1);
  assert.equal(fixture.edits.length, 1);
  assert.equal(fixture.sends.length, 1);
  assert.equal(fixture.streams.length, 0);
});

test('stickerdump empacota stickers válidos em zip com nomes sanitizados e deduplicados', async () => {
  const edits: { id: string; text: string }[] = [];
  const streams: { name: string; bytes: Uint8Array }[] = [];
  const stickers = [
    { id: '2001', name: 'Gato Bravo!', animated: false, description: null, tags: null, url: 'https://fluxerusercontent.com/stickers/2001.png' },
    { id: '2002', name: 'gato bravo', animated: true, description: null, tags: null, url: 'https://fluxerusercontent.com/stickers/2002.gif' },
    { id: '2003', name: '🔥🔥🔥', animated: false, description: null, tags: null, url: 'https://fluxerusercontent.com/stickers/2003.webp' },
    { id: '2004', name: 'falhou', animated: false, description: null, tags: null, url: 'https://fluxerusercontent.com/stickers/2004.png' },
  ];
  const ctx = {
    emoji,
    channelID: 'c1',
    requireGuild: () => '7',
    reply: async () => 'm1',
    edit: async (id: string, text: string) => { edits.push({ id, text }); },
    resources: {
      users: { guild: async () => ({ ...guild, name: 'Café & Ace' }) },
      expressions: { stickers: async () => stickers },
    },
    http: {
      requestBytes: async ({ url }: { url: string }) => {
        if (url.includes('2004')) return { ok: false, status: 404, body: new Uint8Array() };
        return { ok: true, status: 200, body: new TextEncoder().encode(`data:${url}`) };
      },
    },
    sendStream: async (stream: ReadableStream<Uint8Array>, opts: { name: string }) => {
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      const total = chunks.reduce((sum, c) => sum + c.length, 0);
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) { bytes.set(c, offset); offset += c.length; }
      streams.push({ name: opts.name, bytes });
    },
  } as unknown as AceContext;

  await replyStickerDump(ctx);

  assert.equal(edits.length, 1);
  assert.match(edits[0]!.text, /Empacotei \*\*3\*\* stickers em `stickers-cafe-ace\.zip`! 1 ficaram de fora por falha no download/);
  assert.equal(streams.length, 1);
  assert.equal(streams[0]!.name, 'stickers-cafe-ace.zip');
  const zip = streams[0]!.bytes;
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  const decoded = new TextDecoder().decode(zip);
  assert.ok(decoded.includes('sticker.webp'), 'fallback para nome só de emoji');
  assert.ok(decoded.includes('gato_bravo.gif'), 'sticker mais recente mantém nome base');
  assert.ok(decoded.includes('Gato_Bravo-2.png'), 'duplicata case-insensitive recebe sufixo -2');
});

test('iddrop junta todos os emojis em linha separada por vírgula', async (t) => {
  const fixture = bot(4);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.iddrop', { authorID: '1473035660161241245' }), 'success');
  assert.equal(
    fixture.messages.at(-1)?.payload.content,
    '<:emoji_3:1003>,<:emoji_2:1002>,<:emoji_1:1001>,<a:emoji_0:1000>',
  );
});

test('iddrop é só para o detentor e some do help', async (t) => {
  const fixture = bot(4);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.iddrop'), 'guarded');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /só para o meu detentor/);
  assert.equal(fixture.bot.help('a.').includes('iddrop'), false);
});

test('buildZip monta arquivo PK válido com entradas', () => {
  const zip = buildZip([
    { name: 'a.png', data: new Uint8Array([1, 2, 3]) },
    { name: 'b.gif', data: new Uint8Array([4, 5]) },
  ]);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);
  const tail = new DataView(zip.buffer, zip.byteOffset + zip.length - 22, 22);
  assert.equal(tail.getUint32(0, true), 0x06054b50);
  assert.equal(tail.getUint16(8, true), 2);
  assert.equal(tail.getUint16(10, true), 2);
  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes('a.png') && text.includes('b.gif'));
});


test('compareSnowflakeDesc ordena snowflakes de tamanhos diferentes sem BigInt', () => {
  const ids = ['999', '1000000000000000000', '1000', '200000000000000000', '1000000000000000000'];
  ids.sort(compareSnowflakeDesc);
  assert.deepEqual(ids, ['1000000000000000000', '1000000000000000000', '200000000000000000', '1000', '999']);
});

test('buildZip usa o tamanho UTF-8 do nome nos dois cabeçalhos', () => {
  const name = 'ação.png';
  const zip = buildZip([{ name, data: new Uint8Array([1, 2]) }]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const length = Buffer.byteLength(name);
  const central = 30 + length + 2;
  assert.equal(view.getUint16(26, true), length);
  assert.equal(view.getUint16(central + 28, true), length);
  assert.equal(new TextDecoder().decode(zip.subarray(30, 30 + length)), name);
  assert.equal(new TextDecoder().decode(zip.subarray(central + 46, central + 46 + length)), name);
});

test('buildZip grava CRC32 conhecido nos cabeçalhos local e central', () => {
  const zip = buildZip([{ name: 'number.txt', data: new TextEncoder().encode('123456789') }]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(view.getUint32(14, true), 0xcbf43926);

  const dataLength = '123456789'.length;
  const centralOffset = 30 + 'number.txt'.length + dataLength;
  assert.equal(view.getUint32(centralOffset, true), 0x02014b50);
  assert.equal(view.getUint32(centralOffset + 16, true), 0xcbf43926);
});
