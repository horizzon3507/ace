import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import { brand } from '../src/brand.js';
import { emoji } from '../src/emoji.js';
import { findChangelogIndex, formatChangelogEmbed, parseChangelog, readChangelog } from '../src/changelog.js';
import changelog from '../commands/changelog.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function voteQueue(initial: string[] = []) {
  const queue = [...initial];
  const waiters: (() => void)[] = [];
  return {
    push(name: string) { queue.push(name); waiters.shift()?.(); },
    collectors: {
      awaitReaction: async () => {
        while (queue.length === 0) await new Promise<void>((resolve) => waiters.push(resolve));
        return { userID: 'u1', emoji: queue.shift()!, messageID: '1' };
      },
    },
  };
}

function bot(votes?: ReturnType<typeof voteQueue>) {
  const resources: MockResourceOverrides = {
    collectors: votes ? votes.collectors : { awaitReaction: async () => null },
    messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
  };
  setGuildBetaCache('100', true);
  return createTestBot({ prefix: 'a.', commands: [changelog], emoji, authorization: 'off', resources });
}

const SAMPLE = `# Changelog

Texto introdutório.

<details>
<summary>Detalhes</summary>

## v0.0.0-ignorado · 01/01/2026

Não deve aparecer.

</details>

## 1.0-alpha · 19/12/2026

Primeira prévia da 1.0.

- Atualização para Yuzuha 0.8.0.
- Pool multi-conta Workers AI.

## v0.1.3-alpha · 18/11/2026

Otimizações e testes.

- Cache LRU de prefixos.
`;

test('parseChangelog ignora bloco details e extrai versão, data, resumo e itens', () => {
  const entries = parseChangelog(SAMPLE);
  assert.equal(entries.length, 2);
  assert.equal(entries[0]?.version, '1.0-alpha');
  assert.equal(entries[0]?.date, '19/12/2026');
  assert.equal(entries[0]?.summary, 'Primeira prévia da 1.0.');
  assert.deepEqual(entries[0]?.items, ['Atualização para Yuzuha 0.8.0.', 'Pool multi-conta Workers AI.']);
  assert.equal(entries[1]?.version, 'v0.1.3-alpha');
  assert.equal(entries[1]?.items.length, 1);
});

test('readChangelog lê o CHANGELOG.md real do repositório', async () => {
  const entries = await readChangelog();
  assert.ok(entries.length >= 4);
  assert.match(entries[0]!.version, /^\d+\.\d+(?:-(?:alpha|beta))?$/);
});

test('findChangelogIndex resolve match exato, com ou sem v, prefixo e substring', () => {
  const entries = parseChangelog(SAMPLE);
  assert.equal(findChangelogIndex(entries, '1.0-alpha'), 0);
  assert.equal(findChangelogIndex(entries, 'v1.0-alpha'), 0);
  assert.equal(findChangelogIndex(entries, '1.0'), 0);
  assert.equal(findChangelogIndex(entries, '0.1.3'), 1);
  assert.equal(findChangelogIndex(entries, 'v0.1.3-alpha'), 1);
  assert.equal(findChangelogIndex(entries, 'ALPHA'), 0);
  assert.equal(findChangelogIndex(entries, 'v9.9.9'), -1);
});

test('formatChangelogEmbed respeita o limite de 4096 caracteres quando uma release é enorme', () => {
  const big = {
    version: 'v2.0.0',
    date: '20/11/2026',
    summary: 'Resumo curto.',
    items: Array.from({ length: 80 }, (_, i) => `Mudança número ${i + 1}: ${'x'.repeat(80)}`),
  };
  const page = formatChangelogEmbed(big, 0, 2, emoji);
  assert.ok((page.description?.length ?? 0) <= 4096);
  assert.match(page.description ?? '', /e mais \d+ mudanças\./);
  assert.equal(page.footer?.text, 'Página 1 de 2 — Changelog do Ace');
});

test('a.changelog abre na versão mais recente e navega por reação', async (t) => {
  const entries = await readChangelog();
  const votes = voteQueue();
  const fixture = bot(votes);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.changelog'), 'success');
  const first = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(first?.color, brand.primary);
  assert.match(first?.title ?? '', new RegExp(entries[0]!.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(first?.footer?.text, `Página 1 de ${entries.length} — Changelog do Ace`);

  votes.push('arrowrightfill');
  await flush();
  const second = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(second?.title ?? '', new RegExp(entries[1]!.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(second?.footer?.text, `Página 2 de ${entries.length} — Changelog do Ace`);

  votes.push('home4fill');
  await flush();
  const back = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(back?.footer?.text, `Página 1 de ${entries.length} — Changelog do Ace`);
  assert.deepEqual(fixture.errors, []);
});

test('a.changelog abre direto na página ou versão pedida e funciona em DM', async (t) => {
  const entries = await readChangelog();
  const fixture = bot();
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.changelog 2', { guildID: '' }), 'success');
  const page2 = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page2?.footer?.text, `Página 2 de ${entries.length} — Changelog do Ace`);

  fixture.clock.advance(3_000);
  assert.equal(await fixture.send('a.cl 0.1.2'), 'success');
  const byVersion = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(byVersion?.title ?? '', /v0\.1\.2-alpha/);
});

test('a.changelog avisa para página fora do intervalo ou versão inexistente', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.changelog 999'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Essa página não existe! O changelog vai de 1 a/);

  fixture.clock.advance(3_000);
  assert.equal(await fixture.send('a.changelog v99.99.99'), 'success');
  const missing = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(missing, /Não encontrei a versão `v99\.99\.99` no changelog/);
  assert.match(missing, /Versões:/);
});
