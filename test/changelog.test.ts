import test from 'node:test';
import assert from 'node:assert/strict';
import { emoji } from '../src/emoji.js';
import { findChangelogIndex, formatChangelogEmbed, parseChangelog, readChangelog } from '../src/changelog.js';

const SAMPLE = `# Changelog

Texto introdutório.

<details>
<summary>Detalhes</summary>

## v0.0.0-ignorado · 01/01/2026

Não deve aparecer.

</details>

## v1.0.0-canary.0 · 19/11/2026

Agente de IA experimental na canary.

- Atualização para Yuzuha 0.8.0.
- Pool multi-conta Workers AI.

## v0.1.3-alpha · 18/11/2026

Otimizações e testes.

- Cache LRU de prefixos.
`;

test('parseChangelog ignora bloco details e extrai versão, data, resumo e itens', () => {
  const entries = parseChangelog(SAMPLE);
  assert.equal(entries.length, 2);
  assert.equal(entries[0]?.version, 'v1.0.0-canary.0');
  assert.equal(entries[0]?.date, '19/11/2026');
  assert.equal(entries[0]?.summary, 'Agente de IA experimental na canary.');
  assert.deepEqual(entries[0]?.items, ['Atualização para Yuzuha 0.8.0.', 'Pool multi-conta Workers AI.']);
  assert.equal(entries[1]?.version, 'v0.1.3-alpha');
  assert.equal(entries[1]?.items.length, 1);
});

test('readChangelog lê o CHANGELOG.md real do repositório', () => {
  const entries = readChangelog();
  assert.ok(entries.length >= 4);
  assert.match(entries[0]!.version, /^v\d+\.\d+\.\d+/);
});

test('findChangelogIndex resolve match exato, sem v, prefixo e substring', () => {
  const entries = parseChangelog(SAMPLE);
  assert.equal(findChangelogIndex(entries, 'v1.0.0-canary.0'), 0);
  assert.equal(findChangelogIndex(entries, '1.0.0-canary.0'), 0);
  assert.equal(findChangelogIndex(entries, '0.1.3'), 1);
  assert.equal(findChangelogIndex(entries, 'CANARY'), 0);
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
