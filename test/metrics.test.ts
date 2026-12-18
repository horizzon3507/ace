import test from 'node:test';
import assert from 'node:assert/strict';
import type { CommandContext } from 'yuzuha';
import { AiPool } from '../src/ai/pool.js';
import { completeChat } from '../src/ai/client.js';
import { loadAiConfig } from '../src/ai/config.js';
import {
  consumeCommandMeasurement,
  createCommandMetricsMiddleware,
  formatAiToolMetrics,
  formatAiTurnMetrics,
  formatInteractionMetrics,
  getMetricsSnapshot,
  logAiTool,
  logAiTurn,
  logInteraction,
  payloadByteSize,
  resetMetricsSnapshot,
  setMetricsSink,
} from '../src/metrics.js';

function sseResponse(events: readonly string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const ev of events) {
        controller.enqueue(enc.encode(`data: ${ev}\n\n`));
      }
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8' },
  });
}

test('AiPool + completeChat leem stream SSE, medem TTFT e velocidades de input/output', async () => {
  let clock = 1_000;
  const pool = new AiPool([{ accountId: 'acc-0', apiToken: 'tok-0' }], {
    now: () => {
      clock += 200;
      return clock;
    },
    fetchImpl: async () =>
      sseResponse([
        JSON.stringify({ choices: [{ delta: { content: 'Olá ' } }] }),
        JSON.stringify({ choices: [{ delta: { content: 2026 } }] }),
        JSON.stringify({ choices: [{ delta: { content: ' mundo!' } }] }),
        JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 } }),
        '[DONE]',
      ]),
  });

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'acc-0', CF_API_TOKEN: 'tok-0' });
  const result = await completeChat(pool, cfg, {
    profile: 'fast',
    messages: [{ role: 'user', content: 'oi' }],
  });

  assert.equal(result.content, 'Olá 2026 mundo!');
  assert.equal(result.streamed, true);
  assert.ok(result.ttftMs !== undefined && result.ttftMs > 0);
  assert.ok(result.inputTokPerSec !== undefined && result.inputTokPerSec > 0);
  assert.ok(result.outputTokPerSec !== undefined && result.outputTokPerSec > 0);
  assert.deepEqual(result.usage, { promptTokens: 100, completionTokens: 40, totalTokens: 140 });
});

test('AiPool acumula tool_calls fragmentados em stream SSE', async () => {
  const pool = new AiPool([{ accountId: 'acc-0', apiToken: 'tok-0' }], {
    fetchImpl: async () =>
      sseResponse([
        JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_w1', function: { name: 'wea', arguments: '{"loc' } }] } }],
        }),
        JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'ther', arguments: 'ation":"SP"}' } }] } }],
        }),
        '[DONE]',
      ]),
  });

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'acc-0', CF_API_TOKEN: 'tok-0' });
  const result = await completeChat(pool, cfg, {
    profile: 'agent',
    messages: [{ role: 'user', content: 'clima em SP' }],
  });

  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0]!.id, 'call_w1');
  assert.equal(result.toolCalls[0]!.function.name, 'weather');
  assert.equal(result.toolCalls[0]!.function.arguments, '{"location":"SP"}');
});

test('formatadores de métricas exibem velocidade de input e output para IA, tools e comandos', () => {
  const aiLine = formatAiTurnMetrics({
    profile: 'fast',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    accountIndex: 0,
    inputTokens: 120,
    outputTokens: 60,
    inputChars: 40,
    outputChars: 200,
    ttftMs: 500,
    genMs: 800,
    totalMs: 1_300,
    tools: [{ name: 'weather', ms: 240, ok: true }],
    author: 'Gabriel',
  });
  assert.match(aiLine, /fast llama-3\.3-70b-fp8 c#0/);
  assert.match(aiLine, /in 120 tok \(240 tok\/s\)/);
  assert.match(aiLine, /out 60 tok \(75\.0 tok\/s\)/);
  assert.match(aiLine, /ttft 500ms/);
  assert.match(aiLine, /tools 240ms \(weather\)/);
  assert.match(aiLine, /total 1\.30s/);
  assert.match(aiLine, /Gabriel/);

  const toolLine = formatAiToolMetrics({
    name: 'weather',
    ok: true,
    ms: 250,
    inputBytes: 24,
    outputBytes: 1_024,
  });
  assert.match(toolLine, /weather\s+ok\s+250ms/);
  assert.match(toolLine, /in 24 B · out 1\.0 KB \(4\.0 KB\/s\)/);

  const cmdLine = formatInteractionMetrics({
    label: 'comando',
    name: 'a.ping',
    status: 'ok',
    ms: 20,
    inputBytes: 6,
    outputBytes: 40,
    author: 'Gabriel',
  });
  assert.match(cmdLine, /a\.ping\s+ok\s+20ms/);
  assert.match(cmdLine, /in 6 B \(300 B\/s\) · out 40 B \(2\.0 KB\/s\)/);
});

test('middleware de métricas mede input/output reais de comandos e setMetricsSink captura logs', async (t) => {
  const captured: Array<{ label: string; detail: string }> = [];
  setMetricsSink((label, detail) => captured.push({ label, detail }));
  t.after(() => setMetricsSink(null));

  const middleware = createCommandMetricsMiddleware();
  const fakeCtx = {
    channelID: 'ch-1',
    message: { id: 'msg-99', content: 'a.ping agora' },
    async reply(payload: unknown) {
      return payload;
    },
    async send(payload: unknown) {
      return payload;
    },
  } as unknown as CommandContext;

  const { reply, send } = fakeCtx;
  await middleware(fakeCtx, async () => {
    await fakeCtx.reply('pong! 14ms');
  });

  assert.equal(fakeCtx.reply, reply);
  assert.equal(fakeCtx.send, send);
  const measured = consumeCommandMeasurement('msg-99');
  assert.equal(measured.inputBytes, Buffer.byteLength('a.ping agora', 'utf8'));
  assert.equal(measured.outputBytes, Buffer.byteLength('pong! 14ms', 'utf8'));
  assert.ok(measured.ms > 0);

  logAiTurn({
    profile: 'ultra_fast',
    model: '@cf/meta/llama-3.1-8b-instruct-fast',
    accountIndex: 0,
    inputTokens: 50,
    outputTokens: 20,
    inputChars: 10,
    outputChars: 40,
    ttftMs: 400,
    genMs: 200,
    totalMs: 600,
  });
  logInteraction({
    label: 'mencao',
    name: '@Ace',
    status: 'ok',
    ms: 15,
    inputBytes: 21,
    outputBytes: 120,
  });

  assert.equal(captured.length, 2);
  assert.equal(captured[0]!.label, 'ia');
  assert.equal(captured[1]!.label, 'mencao');
});

test('sem log, o middleware repassa a resposta sem serializar embeds', async (t) => {
  const previous = process.env.ACE_METRICS_LOG;
  t.after(() => {
    if (previous === undefined) delete process.env.ACE_METRICS_LOG;
    else process.env.ACE_METRICS_LOG = previous;
  });
  process.env.ACE_METRICS_LOG = '0';
  let serialized = false;
  const payload = { embeds: [{ toJSON() { serialized = true; return {}; } }] };
  const ctx = {
    message: { id: 'silent', content: 'a.ping' },
    async reply(value: unknown) { return value; },
    async send() {},
  } as unknown as CommandContext;
  await createCommandMetricsMiddleware()(ctx, async () => {
    assert.equal(await ctx.reply(payload as never), payload);
  });
  assert.equal(serialized, false);
});

test('payloadByteSize acumula bytes de todos os arquivos em payload.files', () => {
  const first = Buffer.from('primeiro-arquivo');
  const second = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const third = Buffer.from('terceiro');
  const content = 'olá';
  const embeds = [{ title: 'Teste' }];

  const result = payloadByteSize({
    content,
    embeds,
    files: [
      { name: 'a.txt', data: first },
      { name: 'skip.txt', data: 'nao-binario' },
      { name: 'b.bin', data: second },
      { name: 'c.txt', data: third },
    ],
  });

  const expectedText = `${content}${JSON.stringify(embeds)}`;
  assert.equal(result.chars, expectedText.length);
  assert.equal(
    result.bytes,
    Buffer.byteLength(expectedText, 'utf8') + first.byteLength + second.byteLength + third.byteLength,
  );
});

test('getMetricsSnapshot acumula contadores, médias, tools e ring-buffer de 50 turnos sem PII', (t) => {
  resetMetricsSnapshot();
  t.after(() => resetMetricsSnapshot());

  const initial = getMetricsSnapshot();
  assert.equal(initial.turnsTotal, 0);
  assert.equal(initial.commandsTotal, 0);
  assert.equal(initial.avgTtftMs, null);
  assert.equal(initial.neuronsTotal, 0);
  assert.deepEqual(initial.recentTurns, []);

  logInteraction({
    label: 'comando',
    name: 'a.ping',
    status: 'ok',
    ms: 10,
    inputBytes: 6,
    outputBytes: 12,
    author: 'Gabriel',
  });
  logInteraction({
    label: 'mencao',
    name: '@Ace',
    status: 'ok',
    ms: 15,
    inputBytes: 8,
    outputBytes: 30,
  });
  logAiTool({ name: 'weather', ok: true, ms: 120, inputBytes: 20, outputBytes: 100 });
  logAiTool({ name: 'web_search', ok: false, ms: 300, inputBytes: 40, outputBytes: 10 });

  const profiles = ['ultra_fast', 'fast', 'agent', 'deep'] as const;
  for (let i = 0; i < 55; i += 1) {
    logAiTurn({
      profile: profiles[i % profiles.length]!,
      model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      accountIndex: i % 2,
      inputTokens: 100,
      outputTokens: 50,
      neurons: 1.5,
      inputChars: 200,
      outputChars: 100,
      ttftMs: 200 + i * 2,
      totalMs: 1_000,
      author: 'UsuarioPrivado',
      streamed: true,
    });
  }

  const snap = getMetricsSnapshot();
  assert.equal(snap.commandsTotal, 1);
  assert.equal(snap.interactionsTotal, 2);
  assert.equal(snap.turnsTotal, 55);
  assert.equal(snap.profiles.ultra_fast, 14);
  assert.equal(snap.profiles.fast, 14);
  assert.equal(snap.profiles.agent, 14);
  assert.equal(snap.profiles.deep, 13);
  assert.equal(snap.profiles.other, 0);
  assert.equal(snap.avgTtftMs, 254);
  assert.equal(snap.avgTurnMs, 1000);
  assert.equal(snap.neuronsTotal, 82.5);
  assert.deepEqual(snap.tools, { total: 2, ok: 1, error: 1 });
  assert.equal(snap.recentTurns.length, 50);
  assert.equal(snap.recentTurns[0]?.ttftMs, 210);
  assert.equal(snap.recentTurns[49]?.ttftMs, 308);
  assert.equal(snap.recentTurns[0]?.model, 'llama-3.3-70b-fp8');
  assert.equal(JSON.stringify(snap).includes('UsuarioPrivado'), false);
});
