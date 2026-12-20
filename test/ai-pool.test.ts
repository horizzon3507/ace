import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AiPool,
  buildChatCompletionsUrl,
  buildOpenAiChatCompletionsUrl,
  buildWorkersAiUrl,
  parseRetryAfter,
  safeRedact,
} from '../src/ai/pool.js';
import type { ChatCompletionPayload } from '../src/ai/types.js';

const MODEL = '@cf/qwen/qwen3-30b-a3b-fp8';

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

function okContent(text = 'ok'): Record<string, unknown> {
  return {
    choices: [{ message: { role: 'assistant', content: text } }],
  };
}

function makePayload(content = 'oi'): ChatCompletionPayload {
  return {
    model: MODEL,
    messages: [{ role: 'user', content }],
  };
}

test('buildWorkersAiUrl monta URL direta e via AI Gateway com encoding', () => {
  assert.equal(
    buildWorkersAiUrl('acc/123'),
    'https://api.cloudflare.com/client/v4/accounts/acc%2F123/ai/v1/chat/completions',
  );
  assert.equal(
    buildWorkersAiUrl('acc-1', '   '),
    'https://api.cloudflare.com/client/v4/accounts/acc-1/ai/v1/chat/completions',
  );
  assert.equal(
    buildWorkersAiUrl('acc-1', 'meu gateway/prod'),
    'https://gateway.ai.cloudflare.com/v1/acc-1/meu%20gateway%2Fprod/workers-ai/v1/chat/completions',
  );
});

test('buildOpenAiChatCompletionsUrl normaliza endpoint OpenAI-compatível', () => {
  assert.equal(
    buildOpenAiChatCompletionsUrl('https://api.groq.com/openai/v1/'),
    'https://api.groq.com/openai/v1/chat/completions',
  );
  assert.equal(
    buildOpenAiChatCompletionsUrl('https://integrate.api.nvidia.com/v1/chat/completions'),
    'https://integrate.api.nvidia.com/v1/chat/completions',
  );
  assert.equal(
    buildChatCompletionsUrl({ accountId: 'groq-1', apiToken: 'key', provider: 'groq' }),
    'https://api.groq.com/openai/v1/chat/completions',
  );
  assert.equal(
    buildChatCompletionsUrl({ accountId: 'nvidia-1', apiToken: 'key', provider: 'nvidia' }),
    'https://integrate.api.nvidia.com/v1/chat/completions',
  );
  assert.equal(
    buildChatCompletionsUrl({ accountId: 'cerebras-1', apiToken: 'key', provider: 'cerebras' }),
    'https://api.cerebras.ai/v1/chat/completions',
  );
});

test('Groq falha cai para NVIDIA NIM e a próxima requisição volta a priorizar Groq', async () => {
  const seen: Array<{
    url: string;
    authorization: string;
    model: string;
    toolChoice: unknown;
    hasParallelToolCalls: boolean;
  }> = [];
  let call = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    call += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      model?: string;
      tool_choice?: unknown;
      parallel_tool_calls?: boolean;
    };
    seen.push({
      url: String(input),
      authorization: new Headers(init?.headers).get('authorization') ?? '',
      model: body.model ?? '',
      toolChoice: body.tool_choice,
      hasParallelToolCalls: body.parallel_tool_calls !== undefined,
    });
    if (call === 1) {
      return jsonResponse({ error: { message: 'groq indisponível' } }, 500);
    }
    return jsonResponse(okContent(`resposta-${call}`), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'groq-1', apiToken: 'groq-secret', provider: 'groq' },
      { accountId: 'nvidia-1', apiToken: 'nvidia-secret', provider: 'nvidia', model: 'moonshotai/kimi-k3.1-pro' },
    ],
    { fetchImpl, now: () => 1_000 },
  );

  const first = await pool.request({
    model: 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'oi' }],
    tools: [{
      type: 'function',
      function: { name: 'weather', description: 'clima', parameters: { type: 'object' } },
    }],
    tool_choice: { type: 'function', function: { name: 'weather' } },
    parallel_tool_calls: true,
  });
  assert.equal(first.accountIndex, 1);
  assert.equal(first.model, 'moonshotai/kimi-k3.1-pro');
  assert.deepEqual(seen.map((item) => item.url), [
    'https://api.groq.com/openai/v1/chat/completions',
    'https://integrate.api.nvidia.com/v1/chat/completions',
  ]);
  assert.deepEqual(seen.map((item) => item.authorization), [
    'Bearer groq-secret',
    'Bearer nvidia-secret',
  ]);
  assert.deepEqual(seen.map((item) => item.model), [
    'openai/gpt-oss-20b',
    'moonshotai/kimi-k3.1-pro',
  ]);
  assert.deepEqual(seen[0]?.toolChoice, { type: 'function', function: { name: 'weather' } });
  assert.equal(seen[0]?.hasParallelToolCalls, true);
  assert.equal(seen[1]?.toolChoice, 'required');
  assert.equal(seen[1]?.hasParallelToolCalls, false);

  const second = await pool.request({
    model: 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'de novo' }],
  });
  assert.equal(second.accountIndex, 0);
  assert.equal(second.model, 'openai/gpt-oss-20b');
  assert.equal(seen[2]?.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(seen[2]?.model, 'openai/gpt-oss-20b');
});

test('erro 404 no provedor primário OpenAI-compatível também cai para o fallback', async () => {
  const urls: string[] = [];
  let call = 0;
  const fetchImpl: typeof fetch = async (input) => {
    call += 1;
    urls.push(String(input));
    if (call === 1) {
      return jsonResponse({ error: { message: 'model not found' } }, 404);
    }
    return jsonResponse(okContent('fallback ok'), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'groq-1', apiToken: 'groq-secret', provider: 'groq' },
      { accountId: 'nvidia-1', apiToken: 'nvidia-secret', provider: 'nvidia' },
    ],
    { fetchImpl, now: () => 1_000 },
  );

  const result = await pool.request({
    model: 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'oi' }],
  });
  assert.equal(result.accountIndex, 1);
  assert.equal(urls.length, 2);
});

test('Cerebras é o primeiro fallback, depois Groq e NVIDIA, e volta a ser priorizado', async () => {
  const seen: Array<{ url: string; model: string }> = [];
  let call = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    call += 1;
    const body = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
    seen.push({ url: String(input), model: body.model ?? '' });
    if (call <= 2) {
      return jsonResponse({ error: { message: 'provedor indisponível' } }, 500);
    }
    return jsonResponse(okContent(), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'groq-1', apiToken: 'groq-key', provider: 'groq' },
      { accountId: 'nvidia-1', apiToken: 'nvidia-key', provider: 'nvidia', model: 'moonshotai/kimi-k3.1-pro' },
      {
        accountId: 'cerebras-1',
        apiToken: 'cerebras-key',
        provider: 'cerebras',
        baseUrl: 'https://api.cerebras.ai/v1',
        model: 'inkling-2-small',
      },
    ],
    { fetchImpl, now: () => 1_000 },
  );

  const first = await pool.request({
    model: 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'oi' }],
  });
  assert.equal(first.accountIndex, 1);
  assert.deepEqual(seen.slice(0, 3), [
    { url: 'https://api.cerebras.ai/v1/chat/completions', model: 'inkling-2-small' },
    { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-20b' },
    { url: 'https://integrate.api.nvidia.com/v1/chat/completions', model: 'moonshotai/kimi-k3.1-pro' },
  ]);

  const second = await pool.request({
    model: 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'de novo' }],
  });
  assert.equal(second.accountIndex, 2);
  assert.deepEqual(seen[3], {
    url: 'https://api.cerebras.ai/v1/chat/completions',
    model: 'inkling-2-small',
  });
});

test('parseRetryAfter interpreta segundos, datas HTTP e aplica limite de 600s', () => {
  const now = Date.parse('Wed, 21 Oct 2026 12:00:00 GMT');

  assert.equal(parseRetryAfter(null, now), undefined);
  assert.equal(parseRetryAfter(undefined, now), undefined);
  assert.equal(parseRetryAfter('   ', now), undefined);
  assert.equal(parseRetryAfter('invalid', now), undefined);
  assert.equal(parseRetryAfter('-10', now), undefined);

  assert.equal(parseRetryAfter('0', now), 0);
  assert.equal(parseRetryAfter('30', now), 30);
  assert.equal(parseRetryAfter('12.5', now), 12.5);
  assert.equal(parseRetryAfter('900', now), 600);

  assert.equal(parseRetryAfter('Wed, 21 Oct 2026 12:00:45 GMT', now), 45);
  assert.equal(parseRetryAfter('Wed, 21 Oct 2026 11:59:00 GMT', now), 0);
  assert.equal(parseRetryAfter('Wed, 21 Oct 2026 12:30:00 GMT', now), 600);
});

test('safeRedact remove segredos crus, JSON-escaped, percent-encoded, URLs, controles e bidi', () => {
  const secrets = ['account-zero', 'secret-zero', 'secret+one/quoted"'];
  const input = [
    'raw=secret+one/quoted"',
    'json=secret+one/quoted\\"',
    'upper=secret%2Bone%2Fquoted%22',
    'lower=secret%2bone%2fquoted%22',
    'first=secret-zero',
    'acc=account-zero',
    'url1=https://api.cloudflare.com/accounts/account-zero?t=secret-zero',
    'url2=http://internal.local/debug',
    'ctrl=\n\r\t\u001b[31m\u0000',
    'bidi=\u2028\u2029\u202a\u202e\u2066\u2069',
  ].join(' ');

  const safe = safeRedact(input, secrets);

  for (const forbidden of [
    'account-zero',
    'secret-zero',
    'secret+one',
    'secret%2Bone',
    'secret%2bone',
    'https://',
    'http://',
    '\u001b',
    '\u0000',
    '\u2028',
    '\u2029',
    '\u202a',
    '\u202e',
    '\u2066',
    '\u2069',
  ]) {
    assert.ok(!safe.includes(forbidden), `não deveria conter ${JSON.stringify(forbidden)}: ${safe}`);
  }

  assert.ok(safe.includes('[redigido]'));
  assert.ok(safe.includes('[url redigida]'));
  assert.ok(safe.includes('\\n'));
  assert.ok(safe.includes('\\r'));
  assert.ok(safe.includes('\\t'));
  assert.ok(safe.includes('\\u001b'));
  assert.ok(safe.includes('\\u202e'));

  const nearBoundary = `${'á'.repeat(508)}secret-zero`;
  const truncated = safeRedact(nearBoundary, ['secret-zero']);
  assert.ok(!truncated.includes('secret'));
  assert.ok(truncated.endsWith('…'));
  assert.equal(Array.from(truncated).length, 513);
});

test('rotação após 429 mantém a conta saudável sticky nas próximas requisições', async () => {
  const seenUrls: string[] = [];
  const seenAuths: string[] = [];
  let call = 0;

  const fetchImpl: typeof fetch = async (input, init) => {
    seenUrls.push(String(input));
    const headers = new Headers(init?.headers);
    seenAuths.push(headers.get('authorization') ?? '');
    call++;
    if (call === 1) {
      return jsonResponse({ errors: [{ code: 1015, message: 'rate limit' }] }, 429);
    }
    return jsonResponse(okContent(`resposta-${call}`), 200);
  };

  const warnings: string[] = [];
  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    {
      fetchImpl,
      now: () => 1_000,
      onWarn: (msg) => warnings.push(msg),
    },
  );

  assert.equal(pool.len(), 2);

  const first = await pool.request(makePayload('primeira'));
  assert.equal(first.accountIndex, 1);
  assert.deepEqual(first.raw, okContent('resposta-2'));
  assert.equal(warnings.length, 1);
  assert.ok(!warnings[0]!.includes('tok-0'));
  assert.ok(!warnings[0]!.includes('acc-0'));

  const second = await pool.request(makePayload('segunda'));
  assert.equal(second.accountIndex, 1);
  assert.deepEqual(second.raw, okContent('resposta-3'));

  assert.deepEqual(seenAuths, ['Bearer tok-0', 'Bearer tok-1', 'Bearer tok-1']);
  assert.equal(seenUrls.length, 3);
  assert.ok(seenUrls[0]!.includes('/accounts/acc-0/'));
  assert.ok(seenUrls[1]!.includes('/accounts/acc-1/'));
  assert.ok(seenUrls[2]!.includes('/accounts/acc-1/'));
});

test('cooldown por conta com Retry-After pula conta quente até expirar', async () => {
  let currentNow = 10_000;
  const called: number[] = [];

  const responses: Array<() => Response> = [
    () => jsonResponse({ errors: [{ code: 429, message: 'too many requests' }] }, 429, { 'retry-after': '30' }),
    () => jsonResponse({ errors: [{ code: 500, message: 'internal error' }] }, 500),
    () => jsonResponse(okContent('via-conta-1'), 200),
    () => jsonResponse({ errors: [{ message: 'bad gateway' }] }, 502),
    () => jsonResponse({ errors: [{ message: 'bad gateway' }] }, 502),
    () => jsonResponse(okContent('via-conta-0'), 200),
  ];

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    const idx = url.includes('acc-0') ? 0 : 1;
    called.push(idx);
    const factory = responses.shift();
    assert.ok(factory, 'resposta inesperada');
    return factory();
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    {
      fetchImpl,
      now: () => currentNow,
      accountCooldownMs: 60_000,
    },
  );

  await assert.rejects(() => pool.request(makePayload('req-1')));
  assert.deepEqual(called, [0, 1]);

  currentNow = 20_000;
  const res2 = await pool.request(makePayload('req-2'));
  assert.equal(res2.accountIndex, 1);
  assert.deepEqual(called, [0, 1, 1]);

  currentNow = 25_000;
  await assert.rejects(() => pool.request(makePayload('req-3')));
  assert.deepEqual(called, [0, 1, 1, 1]);

  currentNow = 45_000;
  const res4 = await pool.request(makePayload('req-4'));
  assert.equal(res4.accountIndex, 0);
  assert.deepEqual(called, [0, 1, 1, 1, 1, 0]);
});

test('tenta contas na ordem de expiração mais cedo quando todas estão em cooldown', async () => {
  let currentNow = 1_000;
  const called: number[] = [];

  const responses: Array<() => Response> = [
    () => jsonResponse({ error: 'rate limit' }, 429, { 'retry-after': '60' }),
    () => jsonResponse({ error: 'rate limit' }, 429, { 'retry-after': '10' }),
    () => jsonResponse({ error: 'rate limit' }, 429, { 'retry-after': '30' }),
    () => jsonResponse({ error: 'still throttled' }, 429, { 'retry-after': '40' }),
    () => jsonResponse(okContent('recuperou-conta-2'), 200),
  ];

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    const idx = url.includes('acc-0') ? 0 : url.includes('acc-1') ? 1 : 2;
    called.push(idx);
    const factory = responses.shift();
    assert.ok(factory);
    return factory();
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
      { accountId: 'acc-2', apiToken: 'tok-2' },
    ],
    {
      fetchImpl,
      now: () => currentNow,
    },
  );

  await assert.rejects(() => pool.request(makePayload('r1')));
  assert.deepEqual(called, [0, 1, 2]);

  currentNow = 2_000;
  const res = await pool.request(makePayload('r2'));
  assert.equal(res.accountIndex, 2);
  assert.deepEqual(called, [0, 1, 2, 1, 2]);
});

test('rejeita erro lógico mesmo em HTTP 200 e rotaciona para conta saudável', async () => {
  const logicalErrors: unknown[] = [
    { success: false, errors: [{ code: 8005, message: 'AiError secret-0' }] },
    {
      error: { code: 'throttle', message: 'too many requests' },
      choices: [{ message: { content: 'falso sucesso' } }],
    },
    {
      success: true,
      result: { success: false, error: 'daily neurons quota exceeded' },
    },
    '{json quebrado secret-0',
  ];

  for (const badBody of logicalErrors) {
    let calls = 0;
    const pool = new AiPool(
      [
        { accountId: 'acc-0', apiToken: 'secret-0' },
        { accountId: 'acc-1', apiToken: 'secret-1' },
      ],
      {
        fetchImpl: async () => {
          calls++;
          if (calls === 1) return jsonResponse(badBody, 200);
          return jsonResponse(okContent('valido'), 200);
        },
        now: () => 5_000,
      },
    );

    const res = await pool.request(makePayload());
    assert.equal(res.accountIndex, 1);
    assert.equal(calls, 2);
  }

  let emptyCalls = 0;
  const emptyPool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'secret-0' },
      { accountId: 'acc-1', apiToken: 'secret-1' },
    ],
    {
      fetchImpl: async () => {
        emptyCalls++;
        return jsonResponse({ choices: [{ message: { content: '   ' } }] }, 200);
      },
      now: () => 5_000,
    },
  );
  await assert.rejects(() => emptyPool.request(makePayload()), /protocolo inválido/);
  assert.equal(emptyCalls, 1);

  const failingPool = new AiPool([{ accountId: 'acc-0', apiToken: 'super-secret-token' }], {
    fetchImpl: async () =>
      jsonResponse(
        {
          success: false,
          errors: [
            {
              code: 9001,
              message: 'falha com super-secret-token em https://api.cloudflare.com/acc-0',
            },
          ],
        },
        200,
      ),
  });

  await assert.rejects(
    () => failingPool.request(makePayload()),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(err.message.includes('erro lógico'));
      assert.ok(!err.message.includes('super-secret-token'));
      assert.ok(!err.message.includes('acc-0'));
      assert.ok(!err.message.includes('https://'));
      return true;
    },
  );
});

test('aceita envelope { result: { choices } } e tool_calls sem content', async () => {
  const cloudflareEnvelope = {
    success: true,
    errors: [],
    result: {
      choices: [{ message: { role: 'assistant', content: 'olá pelo envelope' } }],
    },
  };

  const toolCallEnvelope = {
    choices: [
      {
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'call_1',
              type: 'function',
              function: { name: 'calculate', arguments: '{"expression":"2+2"}' },
            },
          ],
        },
      },
    ],
  };

  let step = 0;
  const pool = new AiPool([{ accountId: 'acc-0', apiToken: 'tok-0' }], {
    fetchImpl: async () => {
      step++;
      return jsonResponse(step === 1 ? cloudflareEnvelope : toolCallEnvelope, 200);
    },
  });

  const first = await pool.request(makePayload('a'));
  assert.deepEqual(first.raw, cloudflareEnvelope);

  const second = await pool.request(makePayload('b'));
  assert.deepEqual(second.raw, toolCallEnvelope);
});

test('duplicateAccountWarnings detecta accountIds repetidos sem vazar o ID', () => {
  const pool = new AiPool([
    { accountId: 'account-alpha', apiToken: 'tok-1' },
    { accountId: 'account-beta', apiToken: 'tok-2' },
    { accountId: 'account-alpha', apiToken: 'tok-3' },
  ]);

  const warnings = pool.duplicateAccountWarnings();
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]!.includes('conta[2]'));
  assert.ok(warnings[0]!.includes('conta[0]'));
  assert.ok(warnings[0]!.includes('10.000 neurons/dia'));
  assert.ok(!warnings[0]!.includes('account-alpha'));

  const uniquePool = new AiPool([
    { accountId: 'account-alpha', apiToken: 'tok-1' },
    { accountId: 'account-beta', apiToken: 'tok-2' },
  ]);
  assert.deepEqual(uniquePool.duplicateAccountWarnings(), []);
});

test('probeAll testa todas as contas, posiciona next na primeira saudável e retorna diagnósticos', async () => {
  const requests: Array<{ url: string; body: unknown }> = [];
  let now = 1_000;

  const responses: Array<() => Response> = [
    () =>
      jsonResponse({ errors: [{ code: 1015, message: 'rate limit' }] }, 429, {
        'retry-after': '15',
        'cf-ray': 'ray-0',
      }),
    () => jsonResponse(okContent('ok'), 200, { 'cf-ray': 'ray-1' }),
    () => jsonResponse({ error: { message: 'unauthorized' } }, 401, { 'cf-ray': 'ray-2' }),
    () => jsonResponse({ error: 'rate limit' }, 429),
    () => jsonResponse({ error: 'unauthorized' }, 401),
    () => jsonResponse(okContent('conta-0-recuperada'), 200),
  ];

  const fetchImpl: typeof fetch = async (input, init) => {
    now += 25;
    requests.push({
      url: String(input),
      body: JSON.parse(String(init?.body ?? '{}')),
    });
    const factory = responses.shift();
    assert.ok(factory);
    return factory();
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
      { accountId: 'acc-2', apiToken: 'tok-2' },
    ],
    {
      fetchImpl,
      now: () => now,
    },
  );

  const diagnostics = await pool.probeAll(MODEL, 5_000);
  assert.equal(diagnostics.length, 3);

  assert.equal(diagnostics[0]!.accountIndex, 0);
  assert.equal(diagnostics[0]!.ok, false);
  assert.equal(diagnostics[0]!.status, 429);
  assert.equal(diagnostics[0]!.retryAfterSec, 15);
  assert.equal(diagnostics[0]!.requestId, 'ray-0');
  assert.equal(diagnostics[0]!.latencyMs, 25);

  assert.equal(diagnostics[1]!.accountIndex, 1);
  assert.equal(diagnostics[1]!.ok, true);
  assert.equal(diagnostics[1]!.status, 200);
  assert.equal(diagnostics[1]!.requestId, 'ray-1');

  assert.equal(diagnostics[2]!.accountIndex, 2);
  assert.equal(diagnostics[2]!.ok, false);
  assert.equal(diagnostics[2]!.status, 401);
  assert.equal(diagnostics[2]!.requestId, 'ray-2');

  for (const probeReq of requests.slice(0, 3)) {
    assert.deepEqual(probeReq.body, {
      model: MODEL,
      messages: [{ role: 'user', content: 'Respond only ok. /no_think' }],
      max_tokens: 8,
      chat_template_kwargs: { enable_thinking: false },
    });
  }

  const result = await pool.request(makePayload('pos-probe'));
  assert.equal(result.accountIndex, 0);
  assert.deepEqual(
    requests.slice(3).map((r) => (r.url.includes('acc-0') ? 0 : r.url.includes('acc-1') ? 1 : 2)),
    [1, 2, 0],
  );
});

test('rotaciona em erro de rede e timeout sem vazar credenciais', async () => {
  let step = 0;
  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-net-0' },
      { accountId: 'acc-1', apiToken: 'tok-net-1' },
    ],
    {
      fetchImpl: async (_input, init) => {
        step++;
        if (step === 1) {
          throw new Error('connect ETIMEDOUT https://api.cloudflare.com/acc-0 tok-net-0');
        }
        if (step === 2) {
          return await new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        return jsonResponse(okContent('ok'), 200);
      },
    },
  );

  await assert.rejects(
    () => pool.request(makePayload('teste-timeout'), { timeoutMs: 20 }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(err.message.includes('erro de rede'));
      assert.ok(err.message.includes('timeout'));
      assert.ok(!err.message.includes('tok-net-0'));
      assert.ok(!err.message.includes('acc-0'));
      assert.ok(!err.message.includes('https://'));
      return true;
    },
  );
});

test('firstByteTimeoutMs aborta conta travada rápido e aplica cooldown curto na conta lenta', async () => {
  let currentNow = 10_000;
  const called: number[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const idx = url.includes('acc-0') ? 0 : 1;
    called.push(idx);
    if (idx === 0) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    return jsonResponse(okContent('ok-fast'), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    {
      fetchImpl,
      now: () => currentNow,
      accountCooldownMs: 30_000,
    },
  );

  const started = Date.now();
  const res1 = await pool.request(makePayload('oi'), {
    timeoutMs: 2_000,
    firstByteTimeoutMs: 30,
  });
  const elapsed = Date.now() - started;

  assert.equal(res1.accountIndex, 1);
  assert.ok(elapsed < 500, `esperava failover rápido via firstByteTimeoutMs, levou ${elapsed}ms`);
  assert.deepEqual(called, [0, 1]);

  currentNow += 5_000;
  const res2 = await pool.request(makePayload('oi 2'), {
    timeoutMs: 2_000,
    firstByteTimeoutMs: 30,
  });
  assert.equal(res2.accountIndex, 1);
  assert.deepEqual(called, [0, 1, 1]);
});

test('espalha requisições concorrentes em contas distintas sem quebrar sticky sequencial', async () => {
  const started: number[] = [];
  let releaseFirst!: () => void;
  let firstEntered!: () => void;
  const firstInFlight = new Promise<void>((resolve) => {
    firstEntered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });

  const fetchImpl: typeof fetch = async (input) => {
    const idx = String(input).includes('acc-0') ? 0 : 1;
    started.push(idx);
    if (idx === 0) {
      firstEntered();
      await gate;
    }
    return jsonResponse(okContent(`ok-${idx}`), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    { fetchImpl, now: () => 1_000 },
  );

  const req1 = pool.request(makePayload('paralelo-1'));
  await firstInFlight;
  const req2 = pool.request(makePayload('paralelo-2'));
  const res2 = await req2;
  releaseFirst();
  const res1 = await req1;

  assert.equal(res1.accountIndex, 0);
  assert.equal(res2.accountIndex, 1);
  assert.deepEqual(started, [0, 1]);
});

test('runNative aplica cooldown em 429 não-JSON e erro lógico de quota em HTTP 200', async () => {
  for (const [body, status] of [
    ['busy', 429],
    [{ success: false, errors: [{ message: 'daily quota exceeded' }] }, 200],
  ] as const) {
    let currentNow = 1_000;
    const called: number[] = [];
    const auths: string[] = [];
    const responses: Array<() => Response> = [
      () => jsonResponse(body, status, { 'retry-after': '30' }),
      () => jsonResponse({ result: { answers: {} } }),
      () => jsonResponse({ result: { answers: {} } }),
      () => jsonResponse({ result: { answers: {} } }),
    ];
    const fetchImpl: typeof fetch = async (input, init) => {
      const idx = String(input).includes('acc-0') ? 0 : 1;
      called.push(idx);
      auths.push(new Headers(init?.headers).get('authorization') ?? '');
      currentNow += 5;
      const factory = responses.shift();
      assert.ok(factory);
      return factory();
    };
    const pool = new AiPool(
      [
        { accountId: 'acc-0', apiToken: 'tok-0' },
        { accountId: 'acc-1', apiToken: 'tok-1' },
      ],
      { fetchImpl, now: () => currentNow },
    );

    const first = await pool.runNative('@cf/test/model', { input: 'oi' });
    assert.equal(first.accountIndex, 1);
    assert.equal(first.latencyMs, 5);
    assert.deepEqual(called, [0, 1]);

    const second = await pool.runNative('@cf/test/model', { input: 'ainda quente' });
    assert.equal(second.accountIndex, 1);
    assert.deepEqual(called, [0, 1, 1]);
    assert.deepEqual(auths, ['Bearer tok-0', 'Bearer tok-1', 'Bearer tok-1']);

    currentNow += 31_000;
    const third = await pool.runNative('@cf/test/model', { input: 'expirou' });
    assert.equal(third.accountIndex, 0);
    assert.deepEqual(called, [0, 1, 1, 0]);
  }
});

test('runNative não expõe corpo inválido e para em HTTP 400 mesmo sem JSON', async () => {
  const called: number[] = [];
  const badRequestPool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    {
      fetchImpl: async (input) => {
        called.push(String(input).includes('acc-0') ? 0 : 1);
        return jsonResponse('plain bad request sentinel', 400);
      },
    },
  );
  await assert.rejects(() => badRequestPool.runNative('@cf/test/model', {}), /HTTP 400/);
  assert.deepEqual(called, [0]);

  const invalidOkPool = new AiPool([{ accountId: 'acc-0', apiToken: 'tok-0' }], {
    fetchImpl: async () => jsonResponse('OK_SENTINEL_NAO_E_JSON', 200),
  });
  await assert.rejects(
    () => invalidOkPool.runNative('@cf/test/model', {}),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /JSON inválido em HTTP 200 \(corpo não exibido\)/);
      assert.equal(err.message.includes('OK_SENTINEL_NAO_E_JSON'), false);
      assert.equal(err.message.includes('Unexpected token'), false);
      return true;
    },
  );
});

test('SSE termina em [DONE] dividido, preserva UTF-8 e cancela sem esperar EOF', { timeout: 2_000 }, async () => {
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const contentEvent = 'data: {"choices":[{"delta":{"content":"olá"}}]}\n\n';
      const contentBytes = encoder.encode(contentEvent);
      const multibyteBoundary = contentBytes.indexOf(0xc3) + 1;
      controller.enqueue(contentBytes.slice(0, multibyteBoundary));
      controller.enqueue(contentBytes.slice(multibyteBoundary));
      controller.enqueue(encoder.encode('data: {"usage":{"prompt_tokens":2,"completion_tokens":3}}\n\n'));
      controller.enqueue(encoder.encode('data: [D'));
      controller.enqueue(encoder.encode('ONE]\n\ndata: junk-after-done\n\n'));
    },
    cancel() {
      cancelled = true;
    },
  });
  const pool = new AiPool([{ accountId: 'acc-0', apiToken: 'tok-0' }], {
    now: () => 1_000,
    fetchImpl: async () => new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    }),
  });

  const result = await pool.request(makePayload('sse'));
  assert.equal(result.streamed, true);
  assert.equal(result.ttftMs, 1);
  assert.equal(cancelled, true);
  const raw = result.raw as {
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  assert.equal(raw.choices?.[0]?.message?.content, 'olá');
  assert.deepEqual(raw.usage, { prompt_tokens: 2, completion_tokens: 3 });
});

test('SSE com erro de provedor após conteúdo parcial rotaciona para conta saudável', async () => {
  const encoder = new TextEncoder();
  const called: number[] = [];
  const failingStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"parcial"}}]}\n\n'));
      controller.enqueue(encoder.encode('data: {"error":{"message":"quota exceeded"}}\n\n'));
      controller.close();
    },
  });
  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    {
      now: () => 1_000,
      fetchImpl: async (input) => {
        const idx = String(input).includes('acc-0') ? 0 : 1;
        called.push(idx);
        if (idx === 0) {
          return new Response(failingStream, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          });
        }
        return jsonResponse(okContent('saudável'), 200);
      },
    },
  );

  const result = await pool.request(makePayload('sse falha'));
  assert.equal(result.accountIndex, 1);
  assert.deepEqual(called, [0, 1]);
  assert.equal(JSON.stringify(result.raw).includes('parcial'), false);
});

test('sucesso concorrente antigo não cancela cooldown mais recente da mesma conta', async () => {
  const started: number[] = [];
  let releaseFirst!: () => void;
  let firstEntered!: () => void;
  const entered = new Promise<void>((resolve) => {
    firstEntered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let firstAcc0 = true;
  let acc1Failures = 0;

  const fetchImpl: typeof fetch = async (input) => {
    const idx = String(input).includes('acc-0') ? 0 : 1;
    started.push(idx);
    if (idx === 0 && firstAcc0) {
      firstAcc0 = false;
      firstEntered();
      await gate;
      return jsonResponse(okContent('primeira'), 200);
    }
    if (idx === 0) {
      return jsonResponse({ error: 'rate limit' }, 429, { 'retry-after': '30' });
    }
    acc1Failures += 1;
    if (acc1Failures === 1) {
      return jsonResponse({ error: 'falha temporária' }, 500);
    }
    return jsonResponse(okContent('conta-1'), 200);
  };

  const pool = new AiPool(
    [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
    ],
    { fetchImpl, now: () => 1_000 },
  );

  const first = pool.request(makePayload('primeira'));
  await entered;
  const second = pool.request(makePayload('segunda'));
  await assert.rejects(second);
  releaseFirst();
  assert.equal((await first).accountIndex, 0);

  const next = await pool.request(makePayload('depois'));
  assert.equal(next.accountIndex, 1);
  assert.deepEqual(started, [0, 1, 0, 1]);
});
