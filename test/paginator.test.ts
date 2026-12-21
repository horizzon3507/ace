import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { embed } from 'yuzuha';
import { createTestBot } from 'yuzuha/testing';
import { defineCommand } from 'yuzuha';
import { emoji } from '../src/emoji.js';
import { startPaginator } from '../src/paginator.js';

const cmd = defineCommand({
  name: 'pag',
  run: async (ctx) => {
    const count = Number(ctx.tokens[0] ?? '0');
    const startPage = Number(ctx.tokens[1] ?? '0');
    const pages = Array.from({ length: count }, (_, i) => embed({ title: `P${i + 1}` }));
    await startPaginator(ctx, pages, { startPage });
  },
});

test('startPaginator trata lista vazia, pagina unica e clamp de startPage', async (t) => {
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [cmd],
    emoji,
    resources: {
      collectors: { awaitReaction: async () => null },
      messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.pag 0 0'), 'success');
  assert.equal(fixture.messages.length, 0);

  assert.equal(await fixture.send('a.pag 1 0'), 'success');
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.title, 'P1');
  assert.equal(fixture.transport.reactions.length, 0);

  assert.equal(await fixture.send('a.pag 3 99'), 'success');
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.title, 'P3');
});

test('startPaginator mantém o coletor ativo por cinco minutos', async (t) => {
  let remaining = 0;
  const called = new EventEmitter();
  const signal = once(called, 'called');
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [cmd],
    emoji,
    resources: {
      collectors: {
        awaitReaction: async (_channelID, _messageID, _emojis, timeMs) => {
          remaining = timeMs;
          called.emit('called');
          return null;
        },
      },
      messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.pag 2 0'), 'success');
  await signal;
  assert.ok(remaining > 4 * 60_000, `timeout curto: ${remaining}ms`);
});

test('votos rápidos após falha repetem a página e só removem o voto quando a página não muda', async (t) => {
  const attempts: string[] = [];
  const removals: { tag: string; user?: string }[] = [];
  const authors: unknown[] = [];
  let clears = 0;
  const done = new EventEmitter();
  const finished = once(done, 'end', { signal: AbortSignal.timeout(2000) });
  const votes = ['arrowrightfill', 'arrowrightfill', 'arrowrightfill', 'arrowrightfill', 'home4fill'];
  const command = defineCommand({
    name: 'retry',
    run: async (ctx) => {
      const edit = ctx.edit.bind(ctx);
      ctx.edit = async (id, payload) => {
        if (typeof payload !== 'string') attempts.push(payload.embeds?.[0]?.title ?? '');
        if (attempts.length === 1) throw new Error('falha simulada');
        await edit(id, payload);
      };
      await startPaginator(ctx, ['A', 'B', 'C'].map(title => embed({ title })));
    },
  });
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [command],
    emoji,
    resources: {
      collectors: {
        awaitReaction: async (_channel, _id, _names, _time, author) => {
          authors.push(author);
          const name = votes.shift();
          return name ? { emoji: name, userID: String(author), messageID: '1' } : null;
        },
      },
      messages: {
        removeReaction: async (_channel, _id, tag, user) => {
          removals.push({ tag, ...(user === undefined ? {} : { user }) });
        },
        clearReactions: async () => {
          clears += 1;
          if (clears === 4) done.emit('end');
        },
      },
    },
  });
  t.after(() => fixture.destroy());
  assert.equal(await fixture.send('a.retry', { authorID: '123' }), 'success');
  await finished;
  assert.deepEqual(authors, Array(6).fill('123'));
  assert.deepEqual(attempts, ['B', 'B', 'C', 'A']);
  assert.deepEqual(removals, [
    { tag: emoji.arrowRight, user: '123' },
    { tag: emoji.arrowRight, user: '123' },
  ]);
  assert.equal(clears, 4);
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.title, 'A');
});

test('barra refeita mantém a seta de voltar antes da de avançar', async (t) => {
  const votes = ['arrowrightfill'];
  let clears = 0;
  const done = new EventEmitter();
  const finished = once(done, 'end', { signal: AbortSignal.timeout(2000) });
  const command = defineCommand({
    name: 'order',
    run: async (ctx) => {
      await startPaginator(ctx, ['A', 'B', 'C'].map(title => embed({ title })), { showHome: false });
    },
  });
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [command],
    emoji,
    resources: {
      collectors: {
        awaitReaction: async (_channel, _id, _names, _time, author) => {
          const name = votes.shift();
          return name ? { emoji: name, userID: String(author), messageID: '1' } : null;
        },
      },
      messages: {
        removeReaction: async () => undefined,
        clearReactions: async () => {
          clears += 1;
          if (clears === 2) done.emit('end');
        },
      },
    },
  });
  t.after(() => fixture.destroy());
  assert.equal(await fixture.send('a.order', { authorID: '123' }), 'success');
  await finished;
  assert.deepEqual(fixture.transport.reactions.map((reaction) => reaction.emoji), [
    emoji.arrowRight,
    emoji.arrowLeft,
    emoji.arrowRight,
  ]);
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.title, 'B');
});

test('página do miolo troca só o embed e remove o voto do usuário', async (t) => {
  const votes = ['arrowrightfill'];
  const removals: { tag: string; user?: string }[] = [];
  let clears = 0;
  const done = new EventEmitter();
  const finished = once(done, 'end', { signal: AbortSignal.timeout(2000) });
  const command = defineCommand({
    name: 'middle',
    run: async (ctx) => {
      await startPaginator(ctx, ['A', 'B', 'C', 'D'].map(title => embed({ title })), { startPage: 1, showHome: false });
    },
  });
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [command],
    emoji,
    resources: {
      collectors: {
        awaitReaction: async (_channel, _id, _names, _time, author) => {
          const name = votes.shift();
          return name ? { emoji: name, userID: String(author), messageID: '1' } : null;
        },
      },
      messages: {
        removeReaction: async (_channel, _id, tag, user) => {
          removals.push({ tag, ...(user === undefined ? {} : { user }) });
        },
        clearReactions: async () => {
          clears += 1;
          done.emit('end');
        },
      },
    },
  });
  t.after(() => fixture.destroy());
  assert.equal(await fixture.send('a.middle', { authorID: '123' }), 'success');
  await finished;
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.title, 'C');
  assert.deepEqual(removals, [{ tag: emoji.arrowRight, user: '123' }]);
  assert.equal(clears, 1);
});
