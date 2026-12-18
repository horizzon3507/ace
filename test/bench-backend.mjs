import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MemoryStore } from 'yuzuha';
import { handleAiMessage } from '../src/ai/agent.ts';
import { bindAiStore } from '../src/ai/state.ts';
import { clearGuildMemory } from '../src/ai/memory.ts';
import { fetchGuildResources } from '../src/dashboard/resources.ts';
import { buildZip } from '../src/emoji-dump.ts';
import { createGuildVariableStore } from '../src/guild-store.ts';
import { bindNewbieStore, listGuildNewbieExpirations } from '../src/newbie-role.ts';
import { consumeCommandMeasurement, createCommandMetricsMiddleware } from '../src/metrics.ts';

async function measure(name, prepare) {
  const samples = [];
  for (let i = 0; i < 9; i++) {
    const { run, check } = await prepare(i);
    const start = performance.now();
    const result = await run();
    const elapsed = performance.now() - start;
    await check(result);
    if (i >= 2) samples.push(elapsed);
  }
  samples.sort((a, b) => a - b);
  console.log(name, 'ms', samples.map(n => n.toFixed(2)).join(' '), 'median', samples[3].toFixed(3));
}

await measure('Guild cache: 50k consecutive reads at capacity', () => {
  const cache = createGuildVariableStore({ name: 'prefix', normalize: String });
  for (let i = 0; i < 2000; i++) cache.setCache(String(i), 'a.');
  return {
    async run() {
      let hits = 0;
      for (let i = 0; i < 50000; i++) if (await cache.read('1') === 'a.') hits++;
      return hits;
    },
    check: hits => assert.equal(hits, 50000),
  };
});

process.env.ACE_METRICS_LOG = '0';
await measure('Metrics off: 2k replies with 4k-character embeds', () => {
  const middleware = createCommandMetricsMiddleware();
  const payload = { embeds: [{ description: 'a'.repeat(4000) }] };
  let replies = 0;
  const commands = Array.from({ length: 2000 }, (_, index) => {
    const ctx = {
      message: { id: String(index), content: 'a.ajuda' },
      async reply(value) { if (value === payload) replies++; },
      async send() { assert.fail('unexpected send'); },
    };
    return { ctx, next: () => ctx.reply(payload) };
  });
  return {
    async run() {
      for (const { ctx, next } of commands) {
        await middleware(ctx, next);
        consumeCommandMeasurement(ctx.message.id);
      }
    },
    check: () => assert.equal(replies, 2000),
  };
});

for (const count of [128, 256]) {
  const store = new MemoryStore();
  bindNewbieStore(store);
  const rows = Array.from({ length: 512 }, (_, n) => ({
    guildId: String(n % count + 1), roleId: '4', userId: String(n + 1), expiresAt: 1e12 + 512 - n,
  }));
  await store.update(state => {
    state.variables[JSON.stringify(['global', 'ace', 'newbie_expirations'])] = rows;
  });
  const guilds = Array.from({ length: count }, (_, i) => String(i + 1));
  const expected = guilds.map(id => rows.filter(row => row.guildId === id).reverse());
  await measure(`Newbie queue: ${count} concurrent guilds, 512 entries`, () => ({
    run: () => Promise.all(guilds.map(listGuildNewbieExpirations)),
    check: results => assert.deepEqual(results, expected),
  }));
  bindNewbieStore(undefined);
}

process.env.CF_ACCOUNT_ID = 'bench';
process.env.CF_API_TOKEN = 'test-only';
process.env.ACE_AI_ENABLED = '1';
const bot = { client: { user: { id: '111' } } };
const messages = Array.from({ length: 20_000 }, (_, i) => ({
  guildId: '100', channelId: '123', author: { id: '200' }, mentions: [],
  id: String(i), content: `que horas vai ser o jogo de hoje? ${i}`,
}));
const options = { commandPrefix: 'a.', fetchImpl: () => assert.fail('unexpected fetch') };
await measure('AI: 20k unrelated guild messages', () => ({
  async run() {
    let handled = 0;
    for (const msg of messages) if (await handleAiMessage(msg, bot, options)) handled++;
    return handled;
  },
  check: n => assert.equal(n, 0),
}));

const entries = Array.from({ length: 128 }, (_, i) => ({
  name: `${i}.png`, data: new Uint8Array(65_536).fill(i),
}));
let digest;
await measure('ZIP: 128 x 64 KiB', () => ({
  run: () => buildZip(entries),
  check(zip) {
    const hash = createHash('sha256').update(zip).digest('hex');
    digest ??= hash;
    assert.equal(hash, digest);
  },
}));
console.log('ZIP SHA256', digest);

let calls;
await measure('Dashboard: 128 concurrent cold reads, 250 channels + 250 roles', i => {
  calls = 0;
  const items = Array.from({ length: 250 }, (_, j) => ({
    id: String(j + 1), name: `item-${j}`, position: 250 - j, type: 0, managed: false, color: 0,
  }));
  const list = async () => { calls++; return items; };
  const bridge = { store: new MemoryStore(), listChannels: list, listRoles: list };
  return {
    run: () => Promise.all(Array.from({ length: 128 }, () => fetchGuildResources(bridge, String(9000 + i)))),
    check(results) {
      for (const { channels, roles } of results) {
        assert.equal(channels.length, 250);
        assert.equal(channels[0].id, '250');
        assert.equal(roles.length, 250);
        assert.equal(roles[0].id, '1');
      }
    },
  };
});
console.log('Dashboard bridge calls per batch', calls);

await measure('MemoryStore: clear 1000 of 1200 channel summaries', async () => {
  const store = new MemoryStore();
  bindAiStore(store);
  await store.update(state => {
    for (let i = 0; i < 1200; i++) {
      const key = JSON.stringify(['global', 'ace', `ai_memory/channel/${i}`]);
      state.variables[key] = { summary: `item ${i}`, updatedAt: 1, compactedCount: 1, guildId: i < 1000 ? '1' : '2' };
    }
  });
  return {
    run: () => clearGuildMemory('1'),
    async check() {
      const remaining = await store.read(state => Object.values(state.variables));
      assert.equal(remaining.length, 200);
      assert.ok(remaining.every(item => item.guildId === '2'));
    },
  };
});
