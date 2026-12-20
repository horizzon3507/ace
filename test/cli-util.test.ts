import test from 'node:test';
import assert from 'node:assert/strict';
import { ConfigError, StoreError, TransportError, YuzuhaError } from 'yuzuha';
import { clock, explain, gatewayDetail, redact, usage } from '../src/cli-util.js';
import { relativeChange } from '../src/dev-reload.js';

test('redact mascara o token em qualquer tamanho', (t) => {
  const previous = process.env.FLUXER_BOT_TOKEN;
  t.after(() => { previous === undefined ? delete process.env.FLUXER_BOT_TOKEN : process.env.FLUXER_BOT_TOKEN = previous; });
  process.env.FLUXER_BOT_TOKEN = 'segredo123';
  assert.equal(redact('falhou com segredo123 no header'), 'falhou com [token] no header');
  assert.equal(redact('segredo123 segredo123'), '[token] [token]');
  process.env.FLUXER_BOT_TOKEN = 'ab';
  assert.equal(redact('token ab vazou'), 'token [token] vazou');
  delete process.env.FLUXER_BOT_TOKEN;
  assert.equal(redact('ab ab'), 'ab ab');
});

test('gatewayDetail traduz os erros do gateway', () => {
  assert.equal(gatewayDetail(new Error('authentication failed (4004)')), 'token recusado (4004). Confira FLUXER_BOT_TOKEN e reinicie.');
  assert.equal(gatewayDetail(new Error('WebSocket error')), 'conexão perdida. O Fluxer tenta de novo.');
  assert.equal(gatewayDetail(new Error('outra coisa')), null);
  assert.equal(gatewayDetail('4004'), null);
});

test('usage lidera com os scripts npm', () => {
  const text = usage();
  assert.match(text, /npm run dev/);
  assert.match(text, /npm start/);
  assert.match(text, /npm run check/);
  assert.match(text, /npm test/);
});

test('clock formata HH:MM:SS sem depender de ICU', () => {
  assert.match(clock(), /^\d{2}:\d{2}:\d{2}$/);
});

test('explain prefere o código do YuzuhaError e cobre o resto', () => {
  assert.equal(explain(new YuzuhaError('CONFIG_MISSING', 'arquivo não encontrado.')), 'CONFIG_MISSING  arquivo não encontrado.');
  assert.equal(explain(new Error('invalid or expired authorization token')), 'token recusado. Confira FLUXER_BOT_TOKEN.');
  assert.equal(explain(new Error('boom')), 'boom');
  assert.equal(explain('texto solto'), 'texto solto');
});

test('relativeChange recusa caminhos fora da raiz', () => {
  const root = '/root/ace';
  assert.equal(relativeChange(root, 'src/ping.ts'), 'src/ping.ts');
  assert.equal(relativeChange(root, '/root/ace/src/ping.ts'), 'src/ping.ts');
  assert.equal(relativeChange(root, '../fora.ts'), undefined);
  assert.equal(relativeChange(root, '/outro/lugar.ts'), undefined);
});


test('explain formata ConfigError, StoreError e TransportError da yuzuha 0.7.0 e redact curto-circuita vazio', () => {
  assert.equal(explain(new ConfigError('PREFIX', 'prefixo invalido')), 'PREFIX  prefixo invalido');
  assert.equal(explain(new StoreError('STORE_CLOSED', 'store fechado')), 'STORE_CLOSED  store fechado');
  assert.equal(explain(new TransportError('DISCONNECTED', 'sem gateway')), 'DISCONNECTED  sem gateway');
  assert.equal(redact(''), '');
});

test('usage inclui subcomandos status, commands e typecheck', () => {
  const text = usage();
  assert.match(text, /npm run status/);
  assert.match(text, /npm run commands/);
  assert.match(text, /npm run typecheck/);
});

test('redact mascara segredos extras (OAuth, provedores de IA, Tavily, Brapi) e ignora strings de 1 char', (t) => {
  const keys = [
    'FLUXER_BOT_TOKEN',
    'FLUXER_CLIENT_SECRET',
    'CF_API_TOKEN',
    'CLOUDFLARE_API_TOKEN',
    'TAVILY_API_KEY',
    'BRAPI_TOKEN',
    'CEREBRAS_API_KEY',
    'GROQ_API_KEY',
    'NVIDIA_NIM_API_KEY',
    'NVIDIA_API_KEY',
  ] as const;
  const saved = new Map<string, string | undefined>(keys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  process.env.FLUXER_BOT_TOKEN = 'bot-secret-999';
  process.env.FLUXER_CLIENT_SECRET = 'oauth-secret-xyz';
  process.env.CF_API_TOKEN = 'cf-tok-1, cf-tok-2 , x';
  process.env.CLOUDFLARE_API_TOKEN = 'cf-alt-token';
  process.env.TAVILY_API_KEY = 'tvly-a1,tvly-b2';
  process.env.BRAPI_TOKEN = 'brapi-live-key';
  process.env.CEREBRAS_API_KEY = 'csk-a1,csk-b2';
  process.env.GROQ_API_KEY = 'gsk-a1,gsk-b2';
  process.env.NVIDIA_NIM_API_KEY = 'nvapi-a1,nvapi-b2';
  process.env.NVIDIA_API_KEY = 'nvidia-alt-key';

  const input = [
    'bot=bot-secret-999',
    'oauth=oauth-secret-xyz',
    'cf1=cf-tok-1',
    'cf2=cf-tok-2',
    'cf3=cf-alt-token',
    'tv1=tvly-a1',
    'tv2=tvly-b2',
    'brapi=brapi-live-key',
    'cerebras1=csk-a1',
    'cerebras2=csk-b2',
    'groq1=gsk-a1',
    'groq2=gsk-b2',
    'nim1=nvapi-a1',
    'nim2=nvapi-b2',
    'nim3=nvidia-alt-key',
    'keep=x',
  ].join(' ');

  assert.equal(
    redact(input),
    'bot=[token] oauth=[redacted] cf1=[redacted] cf2=[redacted] cf3=[redacted] tv1=[redacted] tv2=[redacted] brapi=[redacted] cerebras1=[redacted] cerebras2=[redacted] groq1=[redacted] groq2=[redacted] nim1=[redacted] nim2=[redacted] nim3=[redacted] keep=x',
  );
});
