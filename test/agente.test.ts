import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import agente from '../commands/agente.js';
import { handleAiMessage } from '../src/ai/agent.js';
import { readGuildMemos, readUserMemos, saveParsedMemos, writeChannelSummary } from '../src/ai/memory.js';
import { bindAiStore, resetAiState } from '../src/ai/state.js';
import { emoji } from '../src/emoji.js';
import { bindGuildAi, clearGuildAiCache, guildAiConfig, setGuildAiCache } from '../src/guild-ai.js';

const VAR = JSON.stringify(['guild', '100', 'ai_config']);
const AI_ENV_KEYS = ['CF_ACCOUNT_ID', 'CF_API_TOKEN', 'GROQ_API_KEY', 'NVIDIA_NIM_API_KEY', 'NVIDIA_API_KEY', 'NVIDIA_NIM_MODEL', 'NVIDIA_MODEL'] as const;

type TestContext = { after(fn: () => unknown): void };

function isolateAiEnv(t: TestContext, values: Partial<Record<(typeof AI_ENV_KEYS)[number], string>>): void {
  const saved = new Map<string, string | undefined>(AI_ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of AI_ENV_KEYS) delete process.env[key];
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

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
      return member(userID, '32'); // ManageGuild (0x20)
    },
  },
};

const nonAdminResources: MockResourceOverrides = {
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
      return member(userID, '0');
    },
  },
};

function makeBot(resources?: MockResourceOverrides) {
  const fixture = createTestBot({ prefix: 'a.', commands: [agente], emoji, resources });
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

test('a.agente exibe painel completo de informações e modelos sem vazar segredos', async (t) => {
  isolateAiEnv(t, { CF_ACCOUNT_ID: 'secret-acc-12345', CF_API_TOKEN: 'secret-tok-99999' });
  const fixture = makeBot(adminResources);
  t.after(() => cleanup(fixture)());

  assert.equal(await fixture.send('a.agente'), 'success');
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.ok(card, 'esperava embed de informações do agente');
  assert.match(card.title ?? '', /Agente IA — Ace/);
  assert.match(card.description ?? '', /ativo neste servidor/);
  assert.match(card.description ?? '', /todos os canais/);
  assert.match(card.description ?? '', /`padrão`/);
  assert.match(card.description ?? '', /canvas \*\*ligado\*\*/);
  const serialized = JSON.stringify(card);
  assert.match(serialized, /gemma-4-26b-a4b-it/);
  assert.match(serialized, /glm-4\.7-flash/);
  assert.match(serialized, /gpt-oss-120b/);
  assert.equal(serialized.includes('secret-acc-12345'), false);
  assert.equal(serialized.includes('secret-tok-99999'), false);
  assert.deepEqual(fixture.errors, []);
});

test('a.agente modelos mostra Groq primário e NVIDIA NIM fallback', async (t) => {
  isolateAiEnv(t, { GROQ_API_KEY: 'gsk-teste', NVIDIA_NIM_API_KEY: 'nvapi-teste' });
  const fixture = makeBot(adminResources);
  t.after(cleanup(fixture));

  assert.equal(await fixture.send('a.agente modelos'), 'success');
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.ok(card);
  assert.match(card.title ?? '', /Modelos e roteamento/);
  const text = JSON.stringify(card);
  assert.match(text, /ultra_fast/);
  assert.match(text, /deep/);
  assert.match(text, /gpt-oss-20b/);
  assert.match(text, /credencial Groq/);
  assert.match(text, /credencial NVIDIA NIM/);
  assert.match(text, /kimi-k3\.1-pro/);
  assert.match(text, /classificador\*\*: desligado/);
  assert.match(text, /render_canvas/);
});

test('a.agente on/off, canais, cooldown, estilo, toggles e reset persistem no store', async (t) => {
  const fixture = makeBot(adminResources);
  t.after(cleanup(fixture));

  assert.equal(await fixture.send('a.agente off'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /desligado/);
  assert.deepEqual(await guildAiConfig('100'), { enabled: false });

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente on'), 'success');
  assert.equal(await guildAiConfig('100'), undefined);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente canais <#111111111111111111> <#222222222222222222>'), 'success');
  assert.deepEqual((await guildAiConfig('100'))?.channels, ['111111111111111111', '222222222222222222']);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente cooldown 15'), 'success');
  assert.equal((await guildAiConfig('100'))?.cooldownSec, 15);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente estilo curto'), 'success');
  assert.equal((await guildAiConfig('100'))?.style, 'curto');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente canvas off'), 'success');
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente web off'), 'success');
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente memoria off'), 'success');

  const saved = await fixture.store.read((state) => state.variables[VAR]);
  assert.deepEqual(saved, {
    channels: ['111111111111111111', '222222222222222222'],
    cooldownSec: 15,
    style: 'curto',
    canvas: false,
    web: false,
    memory: false,
  });

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente reset'), 'success');
  assert.equal(await guildAiConfig('100'), undefined);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('a.agente valida argumentos inválidos sem corromper o store', async (t) => {
  const fixture = makeBot(adminResources);
  t.after(cleanup(fixture));

  assert.equal(await fixture.send('a.agente cooldown 999'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /entre \*\*1\*\* e \*\*120\*\*/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente estilo formal'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Estilo inválido/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente canais geral'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Não reconheci o canal/);

  assert.equal(await guildAiConfig('100'), undefined);
});

test('membro sem Gerenciar Servidor pode consultar painel e apagar próprias memórias, mas não alterar config da guild', async (t) => {
  const fixture = makeBot(nonAdminResources);
  t.after(cleanup(fixture));

  await saveParsedMemos('1', '100', [
    { scope: 'user', fact: 'gosta de café' },
    { scope: 'guild', fact: 'servidor de devs' },
  ]);
  await writeChannelSummary('200', { summary: '- papo sobre typescript', updatedAt: Date.now(), compactedCount: 2 });

  // Pode consultar painel e memórias
  assert.equal(await fixture.send('a.agente'), 'success');
  assert.ok(fixture.messages.at(-1)?.payload.embeds?.[0]);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente memorias'), 'success');
  const memoEmbed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(JSON.stringify(memoEmbed), /gosta de café/);
  assert.match(JSON.stringify(memoEmbed), /servidor de devs/);

  // Pode apagar as próprias memórias
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente esquecer'), 'success');
  assert.deepEqual(await readUserMemos('1'), []);
  assert.deepEqual(await readGuildMemos('100'), ['servidor de devs']);

  // Não pode alterar config do servidor nem limpar memórias da guild
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente off'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Gerenciar Servidor/);
  assert.equal(await guildAiConfig('100'), undefined);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.agente limpar servidor'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Gerenciar Servidor/);
  assert.deepEqual(await readGuildMemos('100'), ['servidor de devs']);
});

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

  // 1) Desligado no servidor: ignora completamente
  setGuildAiCache('100', { enabled: false });
  const m1 = makeMsg('m-off', 'chan-1', '<@9999> oi ace');
  assert.equal(await handleAiMessage(m1.message, bot, { env, fetchImpl }), false);
  assert.equal(llmCalls, 0);

  // 2) Restrito ao canal chan-ia: ignora chan-outro, responde em chan-ia com estilo curto e sem canvas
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
