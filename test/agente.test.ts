import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import { handleAiMessage } from '../src/ai/agent.js';
import { bindAiStore, resetAiState } from '../src/ai/state.js';
import { emoji } from '../src/emoji.js';
import { bindGuildAi, clearGuildAiCache, setGuildAiCache } from '../src/guild-ai.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const member = (id: string, permissions: string) => ({
  id,
  username: `u${id}`,
  displayName: `U${id}`,
  bot: false,
  avatarURL: null,
  bannerURL: null,
  createdTimestamp: 0,
  nickname: null,
  joinedTimestamp: 0,
  roles: [],
  permissions,
  timedOutUntil: null,
});

const adminResources: MockResourceOverrides = {
  users: {
    async guild(guildID: string) {
      return {
        id: guildID,
        name: 'Ace Guild',
        ownerID: '2',
        iconURL: null,
        bannerURL: null,
        memberCount: 10,
        createdTimestamp: 0,
      };
    },
    async member(_g: string, userID: string) {
      return member(userID, '32');
    },
  },
};

function makeBot(resources?: MockResourceOverrides) {
  setGuildBetaCache('100', true);
  const fixture = createTestBot({ prefix: 'a.', commands: [], emoji, resources });
  bindGuildAi(fixture.store);
  bindAiStore(fixture.store);
  return fixture;
}

const cleanup = (fixture: { destroy(): Promise<unknown> | unknown }) => () => {
  clearGuildAiCache();
  resetAiState();
  bindGuildAi(undefined);
  return fixture.destroy();
};

test('handleAiMessage respeita enabled=false, lista de canais, estilo e toggles configurados via guild-ai', async (t) => {
  const fixture = makeBot(adminResources);
  t.after(cleanup(fixture));

  let llmCalls = 0;
  let lastSystemPrompt = '';
  let lastToolNames: string[] = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    llmCalls += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      messages?: { role: string; content: string }[];
      tools?: { function: { name: string } }[];
    };
    lastSystemPrompt = body.messages?.[0]?.content ?? '';
    lastToolNames = (body.tools ?? []).map((item) => item.function.name);
    return new Response(
      JSON.stringify({
        choices: [{ message: { role: 'assistant', content: 'tudo certo por aqui' } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };

  const bot = { client: { user: { id: '9999' } }, owners: [] };
  const env = { CF_ACCOUNT_ID: 'acc-1', CF_API_TOKEN: 'tok-1', ACE_AI_CLASSIFIER_ENABLED: '0' };
  const makeMsg = (id: string, channelId: string, content: string) => {
    const replies: unknown[] = [];
    return {
      replies,
      message: {
        id,
        content,
        guildId: '100',
        channelId,
        author: { id: 'user-1', username: 'gabriel', globalName: 'Gabriel', bot: false },
        mentions: [{ id: '9999' }],
        async reply(payload: unknown) {
          replies.push(payload);
          return { id: `bot-${id}` };
        },
      },
    };
  };

  setGuildAiCache('100', { enabled: false });
  const m1 = makeMsg('m-off', 'chan-1', '<@9999> oi ace');
  assert.equal(await handleAiMessage(m1.message, bot, { env, fetchImpl }), false);
  assert.equal(llmCalls, 0);

  setGuildAiCache('100', { channels: ['123456789012345678'], style: 'curto', canvas: false });
  const m2 = makeMsg('m-blocked-chan', '999999999999999999', '<@9999> oi ace');
  assert.equal(await handleAiMessage(m2.message, bot, { env, fetchImpl }), false);
  assert.equal(llmCalls, 0);

  const m3 = makeMsg('m-ok-chan', '123456789012345678', '<@9999> faz um gráfico de barras simples');
  assert.equal(await handleAiMessage(m3.message, bot, { env, fetchImpl }), true);
  assert.equal(llmCalls, 1);
  assert.match(lastSystemPrompt, /ainda mais curto e direto/);
  assert.equal(lastToolNames.includes('render_canvas'), false);
});

test('bots off desliga respostas a outros bots sem afetar humanos', async (t) => {
  const fixture = makeBot(adminResources);
  t.after(cleanup(fixture));

  setGuildAiCache("100", { bots: false });

  let llmCalls = 0;
  const fetchImpl: typeof fetch = async () => {
    llmCalls += 1;
    return new Response(
      JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'oi' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };
  const bot = { client: { user: { id: '9999' } }, owners: [] };
  const env = { CF_ACCOUNT_ID: 'acc-1', CF_API_TOKEN: 'tok-1', ACE_AI_CLASSIFIER_ENABLED: '0' };
  const makeMsg = (id: string, authorBot: boolean, authorId: string) => {
    const replies: unknown[] = [];
    return {
      replies,
      message: {
        id,
        content: '<@9999> oi ace',
        guildId: '100',
        channelId: 'chan-1',
        author: { id: authorId, username: authorId, globalName: authorId, bot: authorBot },
        mentions: [{ id: '9999' }],
        async reply(payload: unknown) {
          replies.push(payload);
          return { id: `bot-${id}` };
        },
      },
    };
  };

  const botMsg = makeMsg('bot-off', true, 'other-bot');
  assert.equal(await handleAiMessage(botMsg.message, bot, { env, fetchImpl }), false);
  assert.equal(botMsg.replies.length, 0);
  assert.equal(llmCalls, 0);

  const humanMsg = makeMsg('human-on', false, 'user-1');
  assert.equal(await handleAiMessage(humanMsg.message, bot, { env, fetchImpl }), true);
  assert.equal(humanMsg.replies.length, 1);
  assert.equal(llmCalls, 1);
});
