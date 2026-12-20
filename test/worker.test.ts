import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

type WorkerEnv = {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  ACE_API_ORIGIN?: string;
};

function assetsRecorder() {
  const seen: Request[] = [];
  const ASSETS = {
    async fetch(request: Request) {
      seen.push(request);
      return new Response('asset', { status: 200 });
    },
  };
  return { seen, ASSETS };
}

test('worker entrega assets para rotas fora de /api', async () => {
  const assets = assetsRecorder();
  const request = new Request('https://ace.example/docs/marca');
  const response = await worker.fetch(request, assets as WorkerEnv);
  assert.equal(await response.text(), 'asset');
  assert.equal(assets.seen.length, 1);
  assert.equal(assets.seen[0]?.url, request.url);
});

test('worker entrega assets nos subdomínios de docs e dashboard sem redirecionar', async () => {
  for (const input of ['https://docs.tryace.site/', 'https://dash.tryace.site/']) {
    const assets = assetsRecorder();
    const response = await worker.fetch(new Request(input), assets as WorkerEnv);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'asset');
    assert.equal(assets.seen.length, 1);
    assert.equal(assets.seen[0]?.url, input);
  }
});

test('worker redireciona aliases de path para docs e dashboard', async () => {
  const cases = [
    { input: 'https://tryace.site/dashboard', expected: 'https://dash.tryace.site/' },
    { input: 'https://tryace.site/console/?aba=geral', expected: 'https://dash.tryace.site/?aba=geral' },
    { input: 'https://tryace.site/dash', expected: 'https://dash.tryace.site/' },
    { input: 'https://tryace.site/docs?secao=marca', expected: 'https://docs.tryace.site/?secao=marca' },
    { input: 'https://www.tryace.site/dashboard', expected: 'https://dash.tryace.site/' },
    { input: 'https://www.tryace.site/docs', expected: 'https://docs.tryace.site/' },
  ];

  for (const { input, expected } of cases) {
    const assets = assetsRecorder();
    const response = await worker.fetch(new Request(input), assets as WorkerEnv);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), expected);
    assert.equal(assets.seen.length, 0);
  }
});

test('worker redireciona hosts legados para o domínio canônico', async () => {
  const cases = [
    {
      input: 'https://ace.hory.one/api/status?origem=antiga',
      expected: 'https://tryace.site/api/status?origem=antiga',
    },
    {
      input: 'https://www.tryace.site/docs/marca?secao=cores',
      expected: 'https://tryace.site/docs/marca?secao=cores',
    },
    {
      input: 'http://ace.hory.one/login',
      expected: 'https://tryace.site/login',
    },
  ];

  for (const { input, expected } of cases) {
    const assets = assetsRecorder();
    const response = await worker.fetch(new Request(input), assets as WorkerEnv);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), expected);
    assert.equal(assets.seen.length, 0);
  }
});

test('worker recusa /api sem ACE_API_ORIGIN configurado', async () => {
  const assets = assetsRecorder();
  const response = await worker.fetch(new Request('https://ace.example/api/status'), assets as WorkerEnv);
  assert.equal(response.status, 500);
  assert.match((await response.json() as { error?: string }).error ?? '', /ACE_API_ORIGIN/);
});

test('worker encaminha /api para o bot e reescreve Location', async (t) => {
  const assets = assetsRecorder();
  const calls: { url: string; init?: RequestInit }[] = [];
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, ...(init ? { init } : {}) });
    return new Response(JSON.stringify({ ok: true }), {
      status: 302,
      headers: {
        'content-type': 'application/json',
        location: 'https://api.example/auth/callback?code=abc',
      },
    });
  }) as typeof fetch;

  const request = new Request('https://ace.example/api/auth/callback?code=abc', {
    method: 'POST',
    headers: { origin: 'https://ace.example', 'cf-connecting-ip': '203.0.113.7' },
    body: '{}',
  });
  const response = await worker.fetch(request, { ...assets, ACE_API_ORIGIN: 'https://api.example' } as WorkerEnv);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/auth/callback?code=abc');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, 'https://api.example/api/auth/callback?code=abc');
  const headers = new Headers(calls[0]?.init?.headers);
  assert.equal(headers.get('origin'), 'https://ace.example');
  assert.equal(headers.get('x-forwarded-proto'), 'https');
  assert.equal(headers.get('x-forwarded-host'), 'ace.example');
  assert.equal(headers.get('x-forwarded-for'), '203.0.113.7');
  assert.equal(headers.get('host'), null);
  assert.equal(assets.seen.length, 0);
});
