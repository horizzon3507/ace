import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { Payload } from 'yuzuha';
import { createTestBot } from 'yuzuha/testing';
import { readGuildMemos, saveParsedMemos } from '../src/ai/memory.js';
import { bindAiStore } from '../src/ai/state.js';
import {
  createDashboardRequestHandler,
  getDashboardStatus,
  startDashboardApi,
  stopDashboardApi,
  type BotBridge,
} from '../src/dashboard-api.js';
import { bindGuildAi, clearGuildAiCache, guildAiConfig } from '../src/guild-ai.js';
import { bindGuildAutoroles, clearGuildAutoroleCache, guildAutorole } from '../src/guild-autorole.js';
import { bindGuildLogs, clearGuildLogsCache, guildLogsConfig } from '../src/guild-logs.js';
import { bindGuildNewbie, clearGuildNewbieCache, guildNewbieRole } from '../src/guild-newbie.js';
import { bindGuildPrefixes, clearGuildPrefixCache, guildPrefix } from '../src/guild-prefix.js';
import { bindNewbieStore, grantNewbieRole } from '../src/newbie-role.js';
import { readPackageVersion } from '../src/version.js';

const ENV_KEYS = [
  'CF_ACCOUNT_ID',
  'CF_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'TAVILY_API_KEY',
  'BRAPI_TOKEN',
  'FLUXER_BOT_TOKEN',
  'FLUXER_CLIENT_SECRET',
  'ACE_DASHBOARD_WEB_ORIGIN',
  'ACE_DASHBOARD_ENABLED',
  'ACE_DASHBOARD_PORT',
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

async function startEphemeralServer(bridge: BotBridge): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(createDashboardRequestHandler(bridge));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function parseSetCookies(res: Response): Record<string, string> {
  const raw = res.headers.getSetCookie?.() ?? [];
  const out: Record<string, string> = {};
  for (const header of raw) {
    const first = header.split(';')[0] ?? '';
    const idx = first.indexOf('=');
    if (idx <= 0) continue;
    out[first.slice(0, idx).trim()] = decodeURIComponent(first.slice(idx + 1).trim());
  }
  return out;
}

async function createAuthenticatedCookie(params: {
  baseUrl: string;
  userId: string;
  username: string;
  manageableGuildIds: readonly string[];
  unmanageableGuildIds?: readonly string[];
}): Promise<string> {
  const prevSecret = process.env.FLUXER_CLIENT_SECRET;
  const prevFetch = globalThis.fetch;
  process.env.FLUXER_CLIENT_SECRET = 'test-oauth-client-secret-value';

  try {
    const loginRes = await prevFetch(`${params.baseUrl}/api/auth/login`, { redirect: 'manual' });
    assert.equal(loginRes.status, 302);
    const location = loginRes.headers.get('location') ?? '';
    const state = new URL(location).searchParams.get('state');
    assert.ok(state, 'login redirect must include state');
    const loginCookies = parseSetCookies(loginRes);
    assert.equal(loginCookies.ace_oauth_state, state);

    const guildsPayload = [
      ...params.manageableGuildIds.map((id) => ({
        id,
        name: `Guild ${id}`,
        owner: true,
        permissions: '32',
      })),
      ...(params.unmanageableGuildIds ?? []).map((id) => ({
        id,
        name: `Forbidden ${id}`,
        owner: false,
        permissions: '0',
      })),
    ];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('/oauth2/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.endsWith('/users/@me')) {
        return new Response(
          JSON.stringify({
            id: params.userId,
            username: params.username,
            global_name: params.username,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.endsWith('/users/@me/guilds')) {
        return new Response(JSON.stringify(guildsPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return prevFetch(input, init);
    }) as typeof fetch;

    const cbRes = await prevFetch(
      `${params.baseUrl}/api/auth/callback?code=auth-code-123&state=${encodeURIComponent(state)}`,
      {
        redirect: 'manual',
        headers: { cookie: `ace_oauth_state=${encodeURIComponent(state)}` },
      },
    );
    assert.equal(cbRes.status, 302);
    const cbCookies = parseSetCookies(cbRes);
    assert.ok(cbCookies.ace_session, 'callback must set ace_session cookie');
    return `ace_session=${encodeURIComponent(cbCookies.ace_session)}`;
  } finally {
    globalThis.fetch = prevFetch;
    if (prevSecret === undefined) delete process.env.FLUXER_CLIENT_SECRET;
    else process.env.FLUXER_CLIENT_SECRET = prevSecret;
  }
}

function bindAllStores(fixture: ReturnType<typeof createTestBot>): () => Promise<void> {
  bindGuildPrefixes(fixture.store);
  bindGuildAi(fixture.store);
  bindGuildAutoroles(fixture.store);
  bindGuildNewbie(fixture.store);
  bindGuildLogs(fixture.store);
  bindNewbieStore(fixture.store);
  bindAiStore(fixture.store);
  return async () => {
    clearGuildPrefixCache();
    clearGuildAiCache();
    clearGuildAutoroleCache();
    clearGuildNewbieCache();
    clearGuildLogsCache();
    bindGuildAi(undefined);
    bindGuildNewbie(undefined);
    bindGuildLogs(undefined);
    bindNewbieStore(undefined);
    bindAiStore(undefined);
    await fixture.destroy();
  };
}

test('GET /api/status retorna métricas públicas e nunca vaza segredos', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);

  process.env.CF_ACCOUNT_ID = 'acct-secret-1,acct-secret-2';
  process.env.CF_API_TOKEN = 'cf-token-secret-1,cf-token-secret-2';
  process.env.TAVILY_API_KEY = 'tvly-secret-key-999';
  process.env.BRAPI_TOKEN = 'brapi-secret-key-888';
  process.env.FLUXER_BOT_TOKEN = 'fluxer-bot-secret-token-777';
  process.env.FLUXER_CLIENT_SECRET = 'fluxer-oauth-secret-666';

  const server = await startEphemeralServer({
    store: fixture.store,
    getStatus: () => ({ guilds: 7, ping: 42.4, commandsCount: 25 }),
  });

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const res = await fetch(`${server.baseUrl}/api/status`);
  assert.equal(res.status, 200);
  const rawText = await res.text();
  const data = JSON.parse(rawText) as {
    online: boolean;
    version: string;
    uptimeSec: number;
    guilds: number;
    ping: number | null;
    commandsCount: number;
    ai: {
      enabled: boolean;
      accountsCount: number;
      classifierEnabled: boolean;
      models: Record<string, string>;
    };
  };

  assert.equal(data.online, true);
  assert.equal(data.version, readPackageVersion('package.json', '0.0.0'));
  assert.equal(typeof data.uptimeSec, 'number');
  assert.ok(data.uptimeSec >= 0);
  assert.equal(data.guilds, 7);
  assert.equal(data.ping, 42);
  assert.equal(data.commandsCount, 25);
  assert.equal(data.ai.enabled, true);
  assert.equal(data.ai.accountsCount, 2);
  assert.equal(typeof data.ai.classifierEnabled, 'boolean');
  assert.ok(data.ai.models.fast && !data.ai.models.fast.includes('/'));
  assert.ok(data.ai.models.deep && !data.ai.models.deep.includes('/'));
  assert.ok(data.ai.models.classifier && !data.ai.models.classifier.includes('/'));

  for (const secret of [
    'acct-secret-1',
    'cf-token-secret-1',
    'tvly-secret-key-999',
    'brapi-secret-key-888',
    'fluxer-bot-secret-token-777',
    'fluxer-oauth-secret-666',
  ]) {
    assert.equal(rawText.includes(secret), false, `status payload must not leak ${secret}`);
  }
});

test('GET /api/me e checagens de autenticação 401/403 (incluindo CSRF Origin)', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildAllowed = '510000000000000001';
  const guildForbidden = '510000000000000099';

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildAllowed,
    getBotUser: () => ({ id: '900000000000000001', username: 'Ace' }),
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  // Unauthenticated /api/me
  const unauthMe = await fetch(`${server.baseUrl}/api/me`);
  assert.equal(unauthMe.status, 200);
  const unauthBody = (await unauthMe.json()) as {
    authenticated: boolean;
    user: unknown;
    guilds: unknown[];
    bot: { id: string; username: string } | null;
  };
  assert.equal(unauthBody.authenticated, false);
  assert.equal(unauthBody.user, null);
  assert.deepEqual(unauthBody.guilds, []);
  assert.deepEqual(unauthBody.bot, { id: '900000000000000001', username: 'Ace' });

  // Unauthenticated protected endpoints -> 401
  assert.equal((await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/config`)).status, 401);
  assert.equal((await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/resources`)).status, 401);
  assert.equal(
    (await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/logs/test`, { method: 'POST' })).status,
    401,
  );
  assert.equal(
    (await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/memos`, { method: 'DELETE' })).status,
    401,
  );

  // Authenticate via real OAuth2 login + callback flow
  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000001',
    username: 'gabriel',
    manageableGuildIds: [guildAllowed],
    unmanageableGuildIds: [guildForbidden],
  });

  // Authenticated /api/me
  const authMe = await fetch(`${server.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(authMe.status, 200);
  const authBody = (await authMe.json()) as {
    authenticated: boolean;
    user: { id: string; username: string };
    guilds: { id: string; botPresent: boolean }[];
  };
  assert.equal(authBody.authenticated, true);
  assert.equal(authBody.user.username, 'gabriel');
  assert.equal(authBody.guilds.length, 1);
  assert.equal(authBody.guilds[0]?.id, guildAllowed);
  assert.equal(authBody.guilds[0]?.botPresent, true);

  // Forbidden guild -> 403
  assert.equal(
    (await fetch(`${server.baseUrl}/api/guilds/${guildForbidden}/config`, { headers: { cookie } })).status,
    403,
  );
  assert.equal(
    (await fetch(`${server.baseUrl}/api/guilds/${guildForbidden}/resources`, { headers: { cookie } })).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildForbidden}/logs/test`, {
        method: 'POST',
        headers: { cookie, origin: server.baseUrl },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildForbidden}/memos`, {
        method: 'DELETE',
        headers: { cookie, origin: server.baseUrl },
      })
    ).status,
    403,
  );

  // Missing Origin on mutations -> 403
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/config`, {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ prefix: '!' }),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/logs/test`, {
        method: 'POST',
        headers: { cookie },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/memos`, {
        method: 'DELETE',
        headers: { cookie },
      })
    ).status,
    403,
  );
});

test('GET/PUT /api/guilds/:id/config (prefix, ai, autorole, newbie enabled/disabled/null, logs) e DELETE /memos', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '520000000000000002';

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000002',
    username: 'admin',
    manageableGuildIds: [guildId],
  });

  // Seed memos before GET
  await saveParsedMemos('777000000000000002', guildId, [
    { scope: 'guild', fact: 'reunião às sextas 20h' },
    { scope: 'guild', fact: 'canal de dúvidas é o #ajuda' },
  ]);

  const putHeaders = {
    cookie,
    origin: server.baseUrl,
    'content-type': 'application/json',
  };

  // Full config PUT
  const putRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers: putHeaders,
    body: JSON.stringify({
      prefix: '!',
      ai: {
        enabled: true,
        style: 'tecnico',
        cooldownSec: 12,
        canvas: true,
        web: false,
        memory: true,
        channels: ['111111111111111111'],
      },
      autorole: {
        user: ['222222222222222222'],
        app: 'off',
      },
      newbie: {
        enabled: true,
        roleId: '333333333333333333',
        durationMs: 3_600_000,
        target: 'user',
      },
      logs: {
        enabled: true,
        channelId: '444444444444444444',
        channels: { moderation: '555555555555555555' },
        disabled: ['voice'],
        ignoredChannels: ['666666666666666666'],
        ignoreBots: false,
      },
    }),
  });
  assert.equal(putRes.status, 200);
  const saved = (await putRes.json()) as Record<string, unknown>;
  assert.equal(saved.ok, true);
  assert.equal(saved.prefix, '!');
  assert.deepEqual(saved.logs, {
    enabled: true,
    channelId: '444444444444444444',
    channels: { moderation: '555555555555555555' },
    disabled: ['voice'],
    ignoredChannels: ['666666666666666666'],
    ignoreBots: false,
  });

  // Verify live bot caches match immediately
  assert.equal(await guildPrefix(guildId), '!');
  assert.equal((await guildAiConfig(guildId))?.style, 'tecnico');
  assert.deepEqual(await guildAutorole(guildId), { user: ['222222222222222222'], app: 'off' });
  assert.deepEqual(await guildNewbieRole(guildId), {
    enabled: true,
    roleId: '333333333333333333',
    durationMs: 3_600_000,
    target: 'user',
  });
  assert.deepEqual(await guildLogsConfig(guildId), saved.logs);

  // Grant newbie role to create a live pending expiration
  const granted = await grantNewbieRole(
    {
      id: '888000000000000001',
      guild: { id: guildId },
      user: { id: '888000000000000001', bot: false },
      roles: { has: () => false, add: async () => {} },
    },
    Date.now(),
  );
  assert.equal(granted.granted, true);

  // GET returns full config + pendingNewbies + guildMemos + aiRuntime
  const getRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    headers: { cookie },
  });
  assert.equal(getRes.status, 200);
  const fetched = (await getRes.json()) as {
    pendingNewbies: { count: number; entries: { userId: string; roleId: string; expiresAt: number }[] };
    guildMemos: string[];
    aiRuntime: { enabled: boolean; accountsCount: number; models: Record<string, string> };
  };
  assert.equal(fetched.pendingNewbies.count, 1);
  assert.equal(fetched.pendingNewbies.entries[0]?.userId, '888000000000000001');
  assert.equal(fetched.pendingNewbies.entries[0]?.roleId, '333333333333333333');
  assert.equal(fetched.guildMemos.length, 2);
  assert.ok(fetched.aiRuntime.models.fast);

  // Newbie disabled preserves roleId/durationMs/target (does NOT erase)
  const disableNewbieRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers: putHeaders,
    body: JSON.stringify({
      newbie: {
        enabled: false,
        roleId: '333333333333333333',
        durationMs: 3_600_000,
        target: 'user',
      },
    }),
  });
  assert.equal(disableNewbieRes.status, 200);
  assert.deepEqual(await guildNewbieRole(guildId), {
    enabled: false,
    roleId: '333333333333333333',
    durationMs: 3_600_000,
    target: 'user',
  });

  // Newbie null clears it
  const clearNewbieRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers: putHeaders,
    body: JSON.stringify({ newbie: null }),
  });
  assert.equal(clearNewbieRes.status, 200);
  assert.equal(await guildNewbieRole(guildId), undefined);

  // DELETE /memos clears guild memos
  const delMemosRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/memos`, {
    method: 'DELETE',
    headers: { cookie, origin: server.baseUrl },
  });
  assert.equal(delMemosRes.status, 200);
  assert.deepEqual(await delMemosRes.json(), { ok: true });
  assert.deepEqual(await readGuildMemos(guildId), []);
});

test('GET /api/guilds/:id/resources filtra, ordena, faz cache e usa fallback REST', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildLive = '530000000000000003';
  const guildFallback = '530000000000000004';

  let channelCalls = 0;
  let roleCalls = 0;

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: () => true,
    listChannels: async (id) => {
      if (id === guildFallback) throw new Error('gateway unavailable');
      channelCalls += 1;
      return [
        { id: '100000000000000003', name: 'voz-geral', type: 2, position: 0 },
        { id: '100000000000000002', name: 'logs', type: 0, position: 5 },
        { id: '100000000000000001', name: 'avisos', type: 5, position: 1 },
        { id: '100000000000000004', name: 'categoria', type: 4, position: 0 },
      ];
    },
    listRoles: async (id) => {
      if (id === guildFallback) throw new Error('gateway unavailable');
      roleCalls += 1;
      return [
        { id: guildLive, name: '@everyone', color: 0, position: 0, managed: false },
        { id: '200000000000000001', name: 'Membro', color: 0x648de5, position: 2, managed: false },
        { id: '200000000000000002', name: 'Admin', color: 0xe53e3e, position: 10, managed: false },
        { id: '200000000000000003', name: 'Ace Bot', color: 0, position: 9, managed: true },
      ];
    },
  });

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000003',
    username: 'mod',
    manageableGuildIds: [guildLive, guildFallback],
  });

  // First call hits bridge and filters/sorts cleanly
  const res1 = await fetch(`${server.baseUrl}/api/guilds/${guildLive}/resources`, {
    headers: { cookie },
  });
  assert.equal(res1.status, 200);
  const body1 = (await res1.json()) as {
    channels: { id: string; name: string; type: number; position: number }[];
    roles: { id: string; name: string; position: number; managed: boolean }[];
  };
  assert.deepEqual(
    body1.channels.map((c) => c.name),
    ['avisos', 'logs'],
  );
  assert.deepEqual(
    body1.roles.map((r) => r.name),
    ['Admin', 'Membro'],
  );
  assert.equal(channelCalls, 1);
  assert.equal(roleCalls, 1);

  // Second call hits 45s cache
  const res2 = await fetch(`${server.baseUrl}/api/guilds/${guildLive}/resources`, {
    headers: { cookie },
  });
  assert.equal(res2.status, 200);
  assert.equal(channelCalls, 1);
  assert.equal(roleCalls, 1);

  // Fallback to Fluxer REST when bridge throws
  process.env.FLUXER_BOT_TOKEN = 'test-bot-token-for-rest-fallback';
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith(`/guilds/${guildFallback}/channels`)) {
      return new Response(
        JSON.stringify([{ id: '100000000000000099', name: 'rest-canal', type: 0, position: 1 }]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.endsWith(`/guilds/${guildFallback}/roles`)) {
      return new Response(
        JSON.stringify([
          { id: guildFallback, name: '@everyone', color: 0, position: 0, managed: false },
          { id: '200000000000000099', name: 'RestRole', color: 0, position: 3, managed: false },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return prevFetch(input, init);
  }) as typeof fetch;

  try {
    const resFb = await prevFetch(`${server.baseUrl}/api/guilds/${guildFallback}/resources`, {
      headers: { cookie },
    });
    assert.equal(resFb.status, 200);
    const bodyFb = (await resFb.json()) as {
      channels: { name: string }[];
      roles: { name: string }[];
    };
    assert.deepEqual(bodyFb.channels.map((c) => c.name), ['rest-canal']);
    assert.deepEqual(bodyFb.roles.map((r) => r.name), ['RestRole']);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('POST /api/guilds/:id/logs/test resolve canal, valida canal externo e trata erro de envio', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '540000000000000005';
  const sentMessages: { channelId: string; payload: Payload }[] = [];
  let shouldFailSend = false;

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: () => true,
    listChannels: async () => [
      { id: '444444444444444441', name: 'logs', type: 0, position: 0 },
      { id: '444444444444444442', name: 'log-mod', type: 0, position: 1 },
      { id: '444444444444444443', name: 'teste', type: 0, position: 2 },
    ],
    listRoles: async () => [],
    sendMessage: async (channelId, payload) => {
      if (shouldFailSend) throw new Error('Missing Permissions');
      sentMessages.push({ channelId, payload });
      return 'msg-1';
    },
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000005',
    username: 'tester',
    manageableGuildIds: [guildId],
  });
  const headers = {
    cookie,
    origin: server.baseUrl,
    'content-type': 'application/json',
  };

  // Without configured channel -> 400
  const emptyRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(emptyRes.status, 400);

  // Configure logs via PUT
  await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      logs: {
        enabled: true,
        channelId: '444444444444444441',
        channels: { moderation: '444444444444444442' },
      },
    }),
  });

  // Resolves moderation log channel automatically
  const testRes1 = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(testRes1.status, 200);
  assert.deepEqual(await testRes1.json(), { ok: true, channelId: '444444444444444442' });
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0]?.channelId, '444444444444444442');
  assert.equal(sentMessages[0]?.payload.embeds?.length, 1);

  // Explicit valid channelId from the same guild works
  const testRes2 = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ channelId: '444444444444444443' }),
  });
  assert.equal(testRes2.status, 200);
  assert.deepEqual(await testRes2.json(), { ok: true, channelId: '444444444444444443' });

  // Foreign channelId not belonging to this guild -> 400
  const foreignRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ channelId: '999999999999999999' }),
  });
  assert.equal(foreignRes.status, 400);

  // Transport error -> 502
  shouldFailSend = true;
  const failRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(failRes.status, 502);
});

test('startDashboardApi, getDashboardStatus e stopDashboardApi refletem estado real', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  process.env.ACE_DASHBOARD_ENABLED = '1';
  process.env.FLUXER_CLIENT_SECRET = 'configured-secret';

  t.after(async () => {
    stopDashboardApi();
    restoreEnv(envSnap);
    await unbind();
  });

  const server = startDashboardApi({ store: fixture.store }, { port: 0 });
  assert.ok(server);
  await new Promise<void>((resolve) => {
    if (server.listening) resolve();
    else server.once('listening', () => resolve());
  });

  const liveStatus = getDashboardStatus();
  assert.equal(liveStatus.enabled, true);
  assert.equal(liveStatus.running, true);
  assert.ok(liveStatus.port > 0);
  assert.equal(liveStatus.oauthConfigured, true);

  stopDashboardApi();
  assert.equal(getDashboardStatus().running, false);
});
