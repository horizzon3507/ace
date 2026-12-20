import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import test from 'node:test';
import { getRedirectUri, getWebOrigin } from '../src/dashboard/env.js';

const ENV_KEYS = [
  'ACE_DASHBOARD_TRUST_PROXY',
  'ACE_DASHBOARD_WEB_ORIGIN',
  'FLUXER_REDIRECT_URI',
] as const;

function snapshotEnv(): Record<string, string | undefined> {
  const snap: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) snap[key] = process.env[key];
  return snap;
}

function restoreEnv(snap: Record<string, string | undefined>): void {
  for (const key of ENV_KEYS) {
    if (snap[key] === undefined) delete process.env[key];
    else process.env[key] = snap[key];
  }
}

function fakeRequest({ host, forwardedHost }: { host?: string; forwardedHost?: string }): IncomingMessage {
  const headers: Record<string, string> = {};
  if (host) headers.host = host;
  if (forwardedHost) headers['x-forwarded-host'] = forwardedHost;
  return { headers } as IncomingMessage;
}

test('getWebOrigin escolhe a entrada correspondente em lista separada por vírgula', (t) => {
  const snap = snapshotEnv();
  t.after(() => restoreEnv(snap));
  process.env.ACE_DASHBOARD_TRUST_PROXY = '1';
  process.env.ACE_DASHBOARD_WEB_ORIGIN = 'https://tryace.site, https://ace.hory.one/';

  assert.equal(
    getWebOrigin(fakeRequest({ host: 'localhost:3480', forwardedHost: 'tryace.site' })),
    'https://tryace.site',
  );
  assert.equal(
    getWebOrigin(fakeRequest({ host: 'localhost:3480', forwardedHost: 'ace.hory.one' })),
    'https://ace.hory.one',
  );
  assert.equal(
    getWebOrigin(fakeRequest({ host: 'localhost:3480', forwardedHost: 'outro.example' })),
    'https://tryace.site',
  );
});

test('getRedirectUri escolhe o callback correspondente em lista separada por vírgula', (t) => {
  const snap = snapshotEnv();
  t.after(() => restoreEnv(snap));
  process.env.FLUXER_REDIRECT_URI = 'https://tryace.site/api/auth/callback, https://ace.hory.one/api/auth/callback';

  assert.equal(
    getRedirectUri(fakeRequest({ host: 'tryace.site' })),
    'https://tryace.site/api/auth/callback',
  );
  assert.equal(
    getRedirectUri(fakeRequest({ host: 'ace.hory.one' })),
    'https://ace.hory.one/api/auth/callback',
  );
  assert.equal(
    getRedirectUri(fakeRequest({ host: 'localhost:3480' })),
    'https://tryace.site/api/auth/callback',
  );
});

test('getRedirectUri mantém uma URL configurada única exatamente como antes', (t) => {
  const snap = snapshotEnv();
  t.after(() => restoreEnv(snap));
  process.env.FLUXER_REDIRECT_URI = 'https://tryace.site/api/auth/callback';

  assert.equal(
    getRedirectUri(fakeRequest({ host: 'ace.hory.one' })),
    'https://tryace.site/api/auth/callback',
  );
});
