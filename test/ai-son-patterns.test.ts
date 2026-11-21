import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from 'yuzuha';
import { handleAiMessage } from '../src/ai/agent.js';
import { buildChatPayload } from '../src/ai/client.js';
import { DEFAULT_MODELS, loadAiConfig } from '../src/ai/config.js';
import {
  buildConversationMessages,
  parseMemos,
  readGuildMemos,
  readUserMemos,
  recordTurnAndMaybeCompact,
  saveParsedMemos,
} from '../src/ai/memory.js';
import { AiPool } from '../src/ai/pool.js';
import {
  buildSearchFallbackAnswer,
  buildSystemPrompt,
  claimsSearchUnavailable,
} from '../src/ai/prompt.js';
import { bindAiStore, resetAiState } from '../src/ai/state.js';
import { formatAiTurnMetrics } from '../src/metrics.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('DEFAULT_MODELS usa arquitetura multi-modelo sem Llama (Gemma 4, GLM 4.7 Flash, GPT-OSS 120B) + clef-flash', () => {
  assert.equal(DEFAULT_MODELS.ultra_fast, '@cf/google/gemma-4-26b-a4b-it');
  assert.equal(DEFAULT_MODELS.fast, '@cf/zai-org/glm-4.7-flash');
  assert.equal(DEFAULT_MODELS.agent, '@cf/zai-org/glm-4.7-flash');
  assert.equal(DEFAULT_MODELS.deep, '@cf/openai/gpt-oss-120b');
  assert.equal(DEFAULT_MODELS.fallback, '@cf/google/gemma-4-26b-a4b-it');

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' });
  assert.equal(cfg.classifierEnabled, true);
  assert.equal(cfg.classifierModel, '@cf/cloudflare/clef-flash');

  const agentPayload = buildChatPayload({
    model: DEFAULT_MODELS.agent,
    messages: [{ role: 'user', content: 'oi' }],
    tools: [
      {
        type: 'function',
        function: { name: 'calculate', description: 'calc', parameters: { type: 'object' } },
      },
    ],
    disableThinking: true,
  });
  assert.equal(agentPayload.parallel_tool_calls, true);
  assert.deepEqual(agentPayload.chat_template_kwargs, { enable_thinking: false });

  const deepPayload = buildChatPayload({
    model: DEFAULT_MODELS.deep,
    messages: [{ role: 'user', content: 'analise arquitetura' }],
    disableThinking: true,
    reasoningEffort: 'low',
    maxTokens: 1100,
  });
  assert.equal(deepPayload.reasoning_effort, 'low');
  assert.equal(deepPayload.chat_template_kwargs, undefined);
  assert.equal(deepPayload.max_tokens, 1100);

  const deepPrompt = buildSystemPrompt({
    model: DEFAULT_MODELS.deep,
    hasTools: false,
    hasWebTools: false,
  });
  assert.match(deepPrompt, /calibração de voz \(deep\)/);
});

test('parseMemos extrai user e guild, limpa texto e bloqueia escopos inválidos ou segredos', () => {
  const res = parseMemos(
    'anotado mano! [[memo:user|prefere TypeScript]] [[memo:guild|server focado em bots]] [[memo:user|api_key=sk-123]] [[memo:invalido|x]] [[memo:quebrado',
  );
  assert.deepEqual(res.memos, [
    { scope: 'user', fact: 'prefere TypeScript' },
    { scope: 'guild', fact: 'server focado em bots' },
  ]);
  assert.equal(res.cleanText.includes('[[memo:user|'), false);
  assert.equal(res.cleanText.includes('[[memo:guild|'), false);
  assert.ok(res.cleanText.includes('anotado mano!'));
  assert.ok(res.cleanText.includes('[[memo:invalido|x]]'));
});

test('saveParsedMemos persiste por user e guild no MemoryStore, deduplica e injeta no prompt', async (t) => {
  resetAiState();
  const store = new MemoryStore();
  bindAiStore(store);
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  const saved1 = await saveParsedMemos('u-1', 'g-1', [
    { scope: 'user', fact: 'curte café preto' },
    { scope: 'user', fact: 'Curte café preto' },
    { scope: 'guild', fact: 'canal de dev' },
  ]);
  assert.equal(saved1, 2);
  assert.deepEqual(await readUserMemos('u-1'), ['curte café preto']);
  assert.deepEqual(await readGuildMemos('g-1'), ['canal de dev']);

  const prompt = buildSystemPrompt({
    hasTools: false,
    hasWebTools: false,
    userMemos: await readUserMemos('u-1'),
    guildMemos: await readGuildMemos('g-1'),
    authorName: 'Gabriel',
  });
  assert.match(prompt, /O que você lembra sobre quem tá falando \(Gabriel\): curte café preto/);
  assert.match(prompt, /O que você lembra sobre este servidor: canal de dev/);
});

test('histórico de conversa filtra turnos por authorId para não misturar usuários no mesmo canal', async (t) => {
  resetAiState();
  bindAiStore(new MemoryStore());
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't' });
  const pool = new AiPool(cfg.credentials);

  recordTurnAndMaybeCompact({
    channelId: 'ch-shared',
    authorName: 'Alice',
    authorId: 'u-alice',
    userText: 'meu projeto é em Go',
    assistantText: 'massa, Go é rápido!',
    config: cfg,
    pool,
  });
  recordTurnAndMaybeCompact({
    channelId: 'ch-shared',
    authorName: 'Bob',
    authorId: 'u-bob',
    userText: 'eu uso Rust',
    assistantText: 'boa escolha!',
    config: cfg,
    pool,
  });

  const bobConv = await buildConversationMessages({
    channelId: 'ch-shared',
    authorName: 'Bob',
    userId: 'u-bob',
    guildId: 'g-1',
    prompt: 'qual linguagem eu falei?',
    config: cfg,
  });

  const serialized = bobConv.historyMessages.map((m) => m.content ?? '').join('\n');
  assert.ok(serialized.includes('eu uso Rust'));
  assert.equal(serialized.includes('meu projeto é em Go'), false);
});

test('anti-recusa de pesquisa substitui negação falsa pelas fontes coletadas e formata neurons', async (t) => {
  resetAiState();
  const store = new MemoryStore();
  bindAiStore(store);
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  assert.equal(claimsSearchUnavailable('Desculpe, não tenho acesso à internet.'), true);
  assert.equal(claimsSearchUnavailable('Aqui está o resultado da busca.'), false);
  assert.match(
    buildSearchFallbackAnswer([{ title: 'Open-Meteo', url: 'https://open-meteo.com/' }]),
    /\[Open-Meteo\]\(https:\/\/open-meteo\.com\/\)/,
  );

  let step = 0;
  const replies: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('geocoding-api.open-meteo.com')) {
      return jsonResponse({
        results: [{ name: 'Curitiba', country: 'Brasil', latitude: -25.43, longitude: -49.27, timezone: 'America/Sao_Paulo' }],
      });
    }
    if (url.includes('api.open-meteo.com')) {
      return jsonResponse({
        timezone: 'America/Sao_Paulo',
        current: { temperature_2m: 22, apparent_temperature: 22, relative_humidity_2m: 60, precipitation: 0, weather_code: 0, wind_speed_10m: 10 },
        daily: { time: ['2026-11-19'], weather_code: [0], temperature_2m_max: [25], temperature_2m_min: [15], precipitation_probability_max: [10] },
      });
    }
    step += 1;
    if (step === 1) {
      return jsonResponse({
        choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'weather', arguments: '{"location":"Curitiba"}' } }] } }],
        usage: { prompt_tokens: 100, completion_tokens: 20, neurons: 12.5 },
      });
    }
    return jsonResponse({
      choices: [{ message: { role: 'assistant', content: 'Desculpe, não consigo pesquisar nem acessar a internet. [[memo:user|mora em Curitiba]]' } }],
      usage: { prompt_tokens: 200, completion_tokens: 30, neurons: 18.0 },
    });
  };

  await handleAiMessage(
    {
      id: 'msg-fallback-1',
      content: '<@bot-1> como tá o clima em Curitiba?',
      channelId: 'ch-1',
      guildId: 'g-1',
      author: { id: 'u-1', username: 'Gabriel' },
      mentions: [{ id: 'bot-1' }],
      reply: async (p) => {
        replies.push(typeof p === 'string' ? p : p.content ?? '');
        return { id: 'r-1' };
      },
    },
    { client: { user: { id: 'bot-1' } }, owners: ['u-1'] },
    { commandPrefix: 'a.', env: { CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' }, fetchImpl },
  );

  assert.equal(replies.length, 1);
  assert.match(replies[0]!, /Achei estas fontes sobre o assunto/);
  assert.match(replies[0]!, /Open-Meteo/);
  assert.equal(replies[0]!.includes('[[memo:'), false);

  // Memo emitido na resposta foi salvo em background
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(await readUserMemos('u-1'), ['mora em Curitiba']);

  const metricLine = formatAiTurnMetrics({
    profile: 'agent',
    model: '@cf/qwen/qwen3.8-27b',
    accountIndex: 0,
    inputTokens: 300,
    outputTokens: 50,
    neurons: 30.5,
    inputChars: 30,
    outputChars: 80,
    ttftMs: 400,
    genMs: 600,
    totalMs: 1_000,
  });
  assert.match(metricLine, /30\.5n/);
});
