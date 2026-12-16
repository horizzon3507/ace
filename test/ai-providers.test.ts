import assert from 'node:assert/strict';
import test from 'node:test';

import { completeChat } from '../src/ai/client.js';
import {
  configSignature,
  credentialConfigError,
  loadAiConfig,
  summarizeAiProviders,
} from '../src/ai/config.js';
import { AiPool } from '../src/ai/pool.js';
import type { AiConfig, ChatCompletionPayload } from '../src/ai/types.js';

type FetchCall = {
  readonly url: string;
  readonly authorization: string;
  readonly body: Record<string, unknown>;
};

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function okContent(text = 'ok'): Record<string, unknown> {
  return { choices: [{ message: { role: 'assistant', content: text } }] };
}

function makePayload(overrides: Partial<ChatCompletionPayload> = {}): ChatCompletionPayload {
  return {
    model: '@cf/zai-org/glm-4.7-flash',
    messages: [{ role: 'user', content: 'oi' }],
    chat_template_kwargs: { enable_thinking: false },
    ...overrides,
  };
}

function captureFetch(handler: (call: FetchCall, index: number) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const call = {
      url: String(input),
      authorization: headers.get('authorization') ?? '',
      body,
    };
    calls.push(call);
    return handler(call, calls.length - 1);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function externalConfig(): AiConfig {
  return loadAiConfig({
    CEREBRAS_API_KEY: 'cb-secret',
    ACE_AI_ENABLED: '1',
  });
}

test('config lê provedores na ordem Cerebras, Groq e NVIDIA com modelos, IDs sintéticos e sem CF/classificador', () => {
  const cfg = loadAiConfig({
    CEREBRAS_API_KEY: 'cb-one, cb-two',
    CEREBRAS_MODEL: 'cerebras-x',
    GROQ_API_KEY: 'gq-one',
    GROQ_MODEL: 'groq-x',
    NVIDIA_API_KEY: 'nv-one',
    NVIDIA_NIM_MODEL: 'nvidia-x',
    CF_ACCOUNT_ID: 'cf-acc',
    CF_API_TOKEN: 'cf-token',
    CF_AI_GATEWAY: 'gateway',
  });

  assert.equal(cfg.enabled, true);
  assert.deepEqual(
    cfg.credentials.map((cred) => [cred.accountId, cred.provider, cred.model]),
    [
      ['cerebras-1', 'cerebras', 'cerebras-x'],
      ['cerebras-2', 'cerebras', 'cerebras-x'],
      ['groq-1', 'groq', 'groq-x'],
      ['nvidia-1', 'nvidia', 'nvidia-x'],
    ],
  );
  assert.equal(cfg.classifierEnabled, false);
  assert.equal(cfg.gateway, undefined);
  assert.equal(cfg.models.agent, 'openai/gpt-oss-20b');
  assert.equal(
    summarizeAiProviders(cfg.credentials),
    '2 credenciais Cerebras + 1 credencial Groq + 1 credencial NVIDIA NIM',
  );
  assert.equal(credentialConfigError({
    CEREBRAS_API_KEY: 'cb-one',
    CF_ACCOUNT_ID: 'cf-acc',
  }), undefined);

  const signature = configSignature(cfg);
  assert.ok(signature.includes('cerebras:cerebras-1'));
  assert.ok(signature.includes('cerebras-x'));
  assert.ok(!signature.includes('cb-one'));
});

test('pool usa endpoints fixos, token da própria credencial, override de modelo e payload portátil', async () => {
  const { calls, fetchImpl } = captureFetch(() => jsonResponse(okContent()));
  const pool = new AiPool([
    { accountId: 'cerebras-1', apiToken: 'cb-secret', provider: 'cerebras', model: 'cerebras-x' },
    { accountId: 'groq-1', apiToken: 'gq-secret', provider: 'groq', model: 'groq-x' },
  ], { fetchImpl, now: () => 1_000 });

  const result = await pool.request(makePayload({
    tools: [{
      type: 'function',
      function: { name: 'calculate', description: 'calc', parameters: { type: 'object' } },
    }],
    tool_choice: 'auto',
    parallel_tool_calls: true,
  }));

  assert.equal(result.model, 'cerebras-x');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, 'https://api.cerebras.ai/v1/chat/completions');
  assert.equal(calls[0]!.authorization, 'Bearer cb-secret');
  assert.equal(calls[0]!.body.model, 'cerebras-x');
  assert.equal(calls[0]!.body.chat_template_kwargs, undefined);
  assert.ok(Array.isArray(calls[0]!.body.tools));
  assert.equal(calls[0]!.body.parallel_tool_calls, true);
});

test('429 esfria chaves, rota dentro da Cerebras e faz failover para Groq sem misturar tokens', async () => {
  let now = 10_000;
  const warnings: string[] = [];
  const { calls, fetchImpl } = captureFetch((call) => {
    if (call.url.includes('cerebras')) {
      return jsonResponse({ error: { message: 'rate limit cb-secret-one' } }, 429, { 'retry-after': '30' });
    }
    return jsonResponse(okContent());
  });
  const pool = new AiPool([
    { accountId: 'cerebras-1', apiToken: 'cb-secret-one', provider: 'cerebras', model: 'cerebras-x' },
    { accountId: 'cerebras-2', apiToken: 'cb-secret-two', provider: 'cerebras', model: 'cerebras-x' },
    { accountId: 'groq-1', apiToken: 'gq-secret', provider: 'groq', model: 'groq-x' },
  ], { fetchImpl, now: () => now, accountCooldownMs: 60_000, onWarn: (msg) => warnings.push(msg) });

  const first = await pool.request(makePayload());
  assert.equal(first.model, 'groq-x');
  assert.deepEqual(calls.map((call) => call.url), [
    'https://api.cerebras.ai/v1/chat/completions',
    'https://api.cerebras.ai/v1/chat/completions',
    'https://api.groq.com/openai/v1/chat/completions',
  ]);
  assert.deepEqual(calls.map((call) => call.authorization), [
    'Bearer cb-secret-one',
    'Bearer cb-secret-two',
    'Bearer gq-secret',
  ]);

  const before = calls.length;
  const second = await pool.request(makePayload());
  assert.equal(second.model, 'groq-x');
  assert.equal(calls.length - before, 1, 'as duas chaves Cerebras devem continuar em cooldown');
  assert.equal(calls.at(-1)!.url, 'https://api.groq.com/openai/v1/chat/completions');

  const warningText = warnings.join('\n');
  assert.ok(!warningText.includes('cb-secret-one'));
  assert.ok(!warningText.includes('cb-secret-two'));
  assert.ok(!warningText.includes('gq-secret'));
  assert.ok(warningText.includes('[redigido]'));
});

test('NVIDIA usa endpoint fixo e adapta tool choice sem perder tools nem streaming', async () => {
  const { calls, fetchImpl } = captureFetch(() => jsonResponse(okContent()));
  const pool = new AiPool([
    { accountId: 'nvidia-1', apiToken: 'nv-secret', provider: 'nvidia', model: 'nvidia-x' },
  ], { fetchImpl, now: () => 1_000 });

  const result = await pool.request(makePayload({
    stream: true,
    stream_options: { include_usage: true },
    tools: [{
      type: 'function',
      function: { name: 'calculate', description: 'calc', parameters: { type: 'object' } },
    }],
    tool_choice: { type: 'function', function: { name: 'calculate' } },
    parallel_tool_calls: true,
  }));

  assert.equal(result.model, 'nvidia-x');
  assert.equal(calls[0]!.url, 'https://integrate.api.nvidia.com/v1/chat/completions');
  assert.equal(calls[0]!.authorization, 'Bearer nv-secret');
  assert.equal(calls[0]!.body.model, 'nvidia-x');
  assert.equal(calls[0]!.body.chat_template_kwargs, undefined);
  assert.equal(calls[0]!.body.parallel_tool_calls, undefined);
  assert.equal(calls[0]!.body.tool_choice, 'required');
  assert.equal(calls[0]!.body.stream, true);
  assert.ok(Array.isArray(calls[0]!.body.tools));
});

test('runNative nunca usa credenciais não-Cloudflare', async () => {
  const { calls, fetchImpl } = captureFetch(() => jsonResponse(okContent()));
  const pool = new AiPool([
    { accountId: 'cerebras-1', apiToken: 'cb-secret', provider: 'cerebras', model: 'cerebras-x' },
  ], { fetchImpl });

  await assert.rejects(
    () => pool.runNative('@cf/cloudflare/clef-flash', { input: 'oi' }),
    /endpoint nativo Cloudflare indisponível/,
  );
  assert.equal(calls.length, 0);
});

test('modo somente Cloudflare permanece inalterado', async () => {
  const { calls, fetchImpl } = captureFetch(() => jsonResponse(okContent()));
  const pool = new AiPool([
    { accountId: 'cf-acc', apiToken: 'cf-secret' },
  ], { fetchImpl, gateway: 'gw', now: () => 1_000 });

  const result = await pool.request(makePayload());
  assert.equal(result.model, '@cf/zai-org/glm-4.7-flash');
  assert.equal(
    calls[0]!.url,
    'https://gateway.ai.cloudflare.com/v1/cf-acc/gw/workers-ai/v1/chat/completions',
  );
  assert.equal(calls[0]!.authorization, 'Bearer cf-secret');
  assert.equal(calls[0]!.body.model, '@cf/zai-org/glm-4.7-flash');
  assert.deepEqual(calls[0]!.body.chat_template_kwargs, { enable_thinking: false });
});

test('completeChat não repete candidatos Cloudflare quando há credenciais OpenAI-compatíveis', async () => {
  const { calls, fetchImpl } = captureFetch(() => jsonResponse({ error: { message: 'down' } }, 500));
  const cfg = externalConfig();
  const pool = new AiPool(cfg, { fetchImpl, now: () => 1_000 });

  await assert.rejects(() => completeChat(pool, cfg, {
    profile: 'agent',
    messages: [{ role: 'user', content: 'oi' }],
  }), /Falha ao completar chat/);
  assert.equal(calls.length, 1);
});
