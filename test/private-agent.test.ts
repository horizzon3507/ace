import assert from 'node:assert/strict';
import test from 'node:test';
import { createTestBot } from 'yuzuha/testing';
import agente from '../commands/agente.js';
import { handleAiMessage } from '../src/ai/agent.js';
import { privateAgentDisabled, resetAiState } from '../src/ai/state.js';

const env = { CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'test', ACE_AI_CLASSIFIER_ENABLED: '0' };
const dm = { guildID: undefined, channelID: '210' };
const message = {
  id: '201', channelId: dm.channelID, guildId: null, author: { id: '44' },
  content: 'olá', reply: async () => { throw new Error('resposta inesperada'); },
};

test('agente off vale para todos no mesmo grupo, inclusive menções e replies', async t => {
  const fixture = createTestBot({ prefix: 'a.', commands: [agente] });
  t.after(() => fixture.destroy());
  const { store } = fixture;
  await fixture.send('a.agente off', dm);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /desligado/);
  assert.equal(await privateAgentDisabled(store, '210'), true);
  assert.equal(await privateAgentDisabled(store, '211'), false);
  const bot = { client: { user: { id: '999' } }, store };
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response(null, { status: 500 }); };
  for (const input of [message, { ...message, content: '<@999> oi' },
    { ...message, referencedMessage: { author: { id: '999' } } }]) {
    assert.equal(await handleAiMessage(input, bot, { env, fetchImpl }), false);
  }
  assert.equal(calls, 0);
  await fixture.send('a.agente on', dm);
  assert.equal(await privateAgentDisabled(store, '210'), false);
});

test('o comando não altera o agente em servidores nem aceita argumentos extras', async t => {
  const fixture = createTestBot({ prefix: 'a.', commands: [agente] });
  t.after(() => fixture.destroy());
  await fixture.send('a.agente off', { guildID: '100', channelID: '210' });
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /painel/);
  await fixture.send('a.agente off 100', dm);
  assert.equal(await privateAgentDisabled(fixture.store, '210'), false);
});

test('desligar durante a geração descarta a resposta pendente', async t => {
  const fixture = createTestBot({ prefix: 'a.', commands: [agente] });
  t.after(() => { resetAiState(); return fixture.destroy(); });
  const bot = { client: { user: { id: '999' } }, store: fixture.store };
  const replies: unknown[] = [];
  const fetchImpl = async () => {
    await fixture.send('a.agente off', dm);
    return Response.json({ choices: [{ message: { role: 'assistant', content: 'oi' } }] });
  };
  const result = await handleAiMessage({ ...message, id: '555', reply: async payload => replies.push(payload) },
    bot, { env, fetchImpl });
  assert.equal(await privateAgentDisabled(fixture.store, '210'), true);
  assert.equal(result, false);
  assert.equal(replies.length, 0);
});
