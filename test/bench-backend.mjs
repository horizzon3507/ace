// node --import tsx test/bench-backend.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MemoryStore } from 'yuzuha';
import { handleAiMessage } from '../src/ai/agent.ts';
import { bindAiStore } from '../src/ai/state.ts';
import { clearGuildMemory } from '../src/ai/memory.ts';
import { fetchGuildResources } from '../src/dashboard/resources.ts';
import { buildZip } from '../src/emoji-dump.ts';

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
