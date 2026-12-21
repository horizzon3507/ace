import { clearDashboardRateLimits } from '../src/dashboard/http.js';
import { activityConfig } from '../src/activity-roles.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Payload } from 'yuzuha';
import { createTestBot } from 'yuzuha/testing';
import { readGuildMemos, saveParsedMemos } from '../src/ai/memory.js';
import { bindAiStore } from '../src/ai/state.js';
import { metricsConfig } from '../src/guild-metrics.js';
import { bindTickets } from '../src/tickets.js';
import { brand } from '../src/brand.js';
import {
  clearDashboardSessionsCache,
  createDashboardRequestHandler,
  getDashboardStatus,
  startDashboardApi,
  stopDashboardApi,
  type BotBridge,
  type DashboardHandlerOptions,
} from '../src/dashboard-api.js';
import { bindGuildAi, clearGuildAiCache, guildAiConfig } from '../src/guild-ai.js';
import { bindGuildAutoroles, clearGuildAutoroleCache, guildAutorole } from '../src/guild-autorole.js';
import { bindLogTransport, resetGuildLogsRuntime } from '../src/guild-logs-engine.js';
import { bindGuildLogs, clearGuildLogsCache, guildLogsConfig } from '../src/guild-logs.js';
import { bindGuildNewbie, clearGuildNewbieCache, guildNewbieRole } from '../src/guild-newbie.js';
import { bindGuildPrefixes, clearGuildPrefixCache, guildPrefix } from '../src/guild-prefix.js';
import {
  bindGuildReactionRoles,
  clearGuildReactionRolesCache,
  guildReactionRoles,
} from '../src/guild-reaction-roles.js';
import { logAiTurn, logInteraction, resetMetricsSnapshot } from '../src/metrics.js';
import { bindNewbieStore, grantNewbieRole } from '../src/newbie-role.js';
import { fetchGuildResources } from '../src/dashboard/resources.js';
import { createSession } from '../src/dashboard/sessions.js';
import { readPackageVersion } from '../src/version.js';
import { bindGuildBeta, clearGuildBetaCache, setGuildBetaCache } from '../src/guild-beta.js';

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
  'ACE_DASHBOARD_TRUST_PROXY',
  'PREFIX',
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

async function startEphemeralServer(
  bridge: BotBridge,
  options?: DashboardHandlerOptions,
): Promise<{
  baseUrl: string;
  port: number;
  close: () => Promise<void>;
}> {
  const server = http.createServer(createDashboardRequestHandler(bridge, options));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    port: addr.port,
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
  for (const id of params.manageableGuildIds) setGuildBetaCache(id, true);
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
  clearDashboardRateLimits();
  bindGuildPrefixes(fixture.store);
  bindGuildAi(fixture.store);
  metricsConfig.bind(fixture.store);
  activityConfig.bind(fixture.store);
  bindGuildAutoroles(fixture.store);
  bindGuildNewbie(fixture.store);
  bindGuildLogs(fixture.store);
  bindGuildReactionRoles(fixture.store);
  bindGuildBeta(fixture.store);
  bindTickets(fixture.store);
  bindNewbieStore(fixture.store);
  bindAiStore(fixture.store);
  return async () => {
    clearGuildPrefixCache();
    clearGuildAiCache();
    metricsConfig.bind(undefined);
    activityConfig.bind(undefined);
    clearGuildAutoroleCache();
    clearGuildNewbieCache();
    clearGuildLogsCache();
    clearGuildReactionRolesCache();
    clearGuildBetaCache();
    bindGuildAi(undefined);
    bindGuildNewbie(undefined);
    bindGuildLogs(undefined);
    bindGuildReactionRoles(undefined);
    bindGuildBeta(undefined);
    bindTickets(undefined);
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

  const anonRes = await fetch(`${server.baseUrl}/api/status`);
  assert.equal(anonRes.status, 200);
  const anonText = await anonRes.text();
  const anonData = JSON.parse(anonText) as Record<string, unknown>;
  assert.equal(anonData.online, true);
  for (const hidden of ['version', 'uptimeSec', 'guilds', 'ping', 'commandsCount', 'ai', 'metrics']) {
    assert.equal(hidden in anonData, false, `anonymous status must not expose ${hidden}`);
  }
  for (const secret of [
    'acct-secret-1',
    'cf-token-secret-1',
    'tvly-secret-key-999',
    'brapi-secret-key-888',
    'fluxer-bot-secret-token-777',
    'fluxer-oauth-secret-666',
  ]) {
    assert.equal(anonText.includes(secret), false, `anonymous status payload must not leak ${secret}`);
  }

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000009',
    username: 'statuschecker',
    manageableGuildIds: [],
  });

  const res = await fetch(`${server.baseUrl}/api/status`, { headers: { cookie } });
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
      providerLabel: string;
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
  assert.equal(data.ai.providerLabel, 'Cloudflare');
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

  let botPresentInGuild = true;
  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => botPresentInGuild && id === guildAllowed,
    getBotUser: () => ({ id: '900000000000000001', username: 'Ace' }),
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const unauthMe = await fetch(`${server.baseUrl}/api/me`);
  assert.equal(unauthMe.status, 200);
  const unauthBody = (await unauthMe.json()) as Record<string, unknown> & {
    authenticated: boolean;
    user: unknown;
    guilds: unknown[];
  };
  assert.equal(unauthBody.authenticated, false);
  assert.equal(unauthBody.user, null);
  assert.deepEqual(unauthBody.guilds, []);
  for (const hidden of ['bot', 'clientId', 'redirectUri']) {
    assert.equal(hidden in unauthBody, false, `anonymous /api/me must not expose ${hidden}`);
  }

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

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000001',
    username: 'gabriel',
    manageableGuildIds: [guildAllowed],
    unmanageableGuildIds: [guildForbidden],
  });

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

  const rawSessionId = decodeURIComponent(cookie.split('=', 2)[1] ?? '');
  const sessionHash = crypto.createHash('sha256').update(rawSessionId, 'utf8').digest('hex');
  const persistedSessions = await fixture.store.read((state) =>
    JSON.stringify(state.variables[JSON.stringify(['global', 'ace', 'dashboard_sessions'])]),
  );
  assert.equal(persistedSessions.includes(rawSessionId), false);
  assert.equal(persistedSessions.includes(sessionHash), true);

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

  botPresentInGuild = false;
  assert.equal(
    (
      await fetch(`${server.baseUrl}/api/guilds/${guildAllowed}/config`, {
        method: 'PUT',
        headers: { cookie, origin: server.baseUrl, 'content-type': 'application/json' },
        body: JSON.stringify({ prefix: '!' }),
      })
    ).status,
    403,
  );
});

test('X-Forwarded-* só influencia URLs da dashboard quando ACE_DASHBOARD_TRUST_PROXY é opt-in', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  delete process.env.ACE_DASHBOARD_WEB_ORIGIN;
  const server = await startEphemeralServer({ store: fixture.store });

  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000010',
    username: 'proxychecker',
    manageableGuildIds: [],
  });

  const forwardedHeaders = {
    cookie,
    'x-forwarded-proto': 'https',
    'x-forwarded-host': 'painel.example.com',
  };
  process.env.ACE_DASHBOARD_TRUST_PROXY = '0';
  const untrusted = (await (await fetch(`${server.baseUrl}/api/me`, { headers: forwardedHeaders })).json()) as {
    redirectUri: string;
  };
  assert.equal(untrusted.redirectUri.startsWith('https://painel.example.com/'), false);

  process.env.ACE_DASHBOARD_TRUST_PROXY = '1';
  const trusted = (await (await fetch(`${server.baseUrl}/api/me`, { headers: forwardedHeaders })).json()) as {
    redirectUri: string;
  };
  assert.equal(trusted.redirectUri, 'https://painel.example.com/api/auth/callback');

  const anonMe = (await (await fetch(`${server.baseUrl}/api/me`, {
    headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'painel.example.com' },
  })).json()) as Record<string, unknown>;
  assert.equal('redirectUri' in anonMe, false, 'anonymous /api/me must not expose redirectUri');
});

test('GET/PUT /api/guilds/:id/config (prefix, ai, autorole, newbie enabled/disabled/null, logs) e DELETE /memos', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '520000000000000002';

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [
      { id: '111111111111111111', name: 'agente', type: 0, position: 2 },
      { id: '444444444444444444', name: 'logs', type: 0, position: 0 },
      { id: '555555555555555555', name: 'moderação', type: 0, position: 1 },
    ],
    listRoles: async () => [
      { id: '222222222222222222', name: 'Membro', color: 0, position: 1, managed: false },
      { id: '333333333333333333', name: 'Novato', color: 0, position: 2, managed: false },
    ],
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

  await saveParsedMemos('777000000000000002', guildId, [
    { scope: 'guild', fact: 'reunião às sextas 20h' },
    { scope: 'guild', fact: 'canal de dúvidas é o #ajuda' },
  ]);

  const putHeaders = {
    cookie,
    origin: server.baseUrl,
    'content-type': 'application/json',
  };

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

  const clearNewbieRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers: putHeaders,
    body: JSON.stringify({ newbie: null }),
  });
  assert.equal(clearNewbieRes.status, 200);
  assert.equal(await guildNewbieRole(guildId), undefined);

  const delMemosRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/memos`, {
    method: 'DELETE',
    headers: { cookie, origin: server.baseUrl },
  });
  assert.equal(delMemosRes.status, 200);
  assert.deepEqual(await delMemosRes.json(), { ok: true });
  assert.deepEqual(await readGuildMemos(guildId), []);
});

test('PUT config de reactionRoles salva, reage na mensagem e remove reações desfeitas', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '540000000000000001';
  const channelId = '540000000000000010';
  const messageId = '540000000000000020';
  const roleA = '540000000000000030';
  const roleB = '540000000000000031';
  const reacted: string[] = [];
  const removed: string[] = [];

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [{ id: channelId, name: 'cargos', type: 0, position: 0 }],
    listRoles: async () => [
      { id: roleA, name: 'Verificado', color: 0, position: 1, managed: false },
      { id: roleB, name: 'VIP', color: 0, position: 2, managed: false },
    ],
    react: async (channel, message, emoji) => {
      reacted.push(`${channel}:${message}:${emoji}`);
    },
    removeReaction: async (channel, message, emoji) => {
      removed.push(`${channel}:${message}:${emoji}`);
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
    userId: '777000000000000002',
    username: 'admin',
    manageableGuildIds: [guildId],
  });
  const headers = { cookie, origin: server.baseUrl, 'content-type': 'application/json' };

  const createRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      reactionRoles: {
        messages: {
          [messageId]: {
            channelId,
            entries: [
              { emoji: '🔥', roleId: roleA },
              { emoji: '<:vip:123456789012345678>', roleId: roleB },
            ],
          },
        },
      },
    }),
  });
  assert.equal(createRes.status, 200);
  assert.deepEqual(await guildReactionRoles(guildId), {
    messages: {
      [messageId]: {
        channelId,
        entries: [
          { emoji: '🔥', roleId: roleA },
          { emoji: 'vip:123456789012345678', roleId: roleB },
        ],
      },
    },
  });
  assert.deepEqual(reacted, [
    `${channelId}:${messageId}:🔥`,
    `${channelId}:${messageId}:<:vip:123456789012345678>`,
  ]);

  reacted.length = 0;
  const updateRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      reactionRoles: {
        messages: {
          [messageId]: { channelId, entries: [{ emoji: '🔥', roleId: roleA }] },
        },
      },
    }),
  });
  assert.equal(updateRes.status, 200);
  assert.deepEqual(reacted, [`${channelId}:${messageId}:🔥`]);
  assert.deepEqual(removed, [`${channelId}:${messageId}:<:vip:123456789012345678>`]);

  reacted.length = 0;
  removed.length = 0;
  const clearRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ reactionRoles: null }),
  });
  assert.equal(clearRes.status, 200);
  assert.equal(await guildReactionRoles(guildId), undefined);
  assert.deepEqual(reacted, []);
  assert.deepEqual(removed, [`${channelId}:${messageId}:🔥`]);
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
        { id: '100000000000000005', name: 'fórum', type: 15, position: 2 },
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

  const res1 = await fetch(`${server.baseUrl}/api/guilds/${guildLive}/resources`, {
    headers: { cookie },
  });
  assert.equal(res1.status, 200);
  const body1 = (await res1.json()) as {
    channels: { id: string; name: string; type: number; position: number }[];
    unavailableChannels: { id: string; name: string }[];
    roles: { id: string; name: string; position: number; managed: boolean }[];
  };
  assert.deepEqual(
    body1.channels.map((c) => c.name),
    ['voz-geral', 'avisos', 'logs'],
  );
  assert.deepEqual(
    body1.unavailableChannels.map((c) => c.name),
    ['fórum'],
  );
  assert.deepEqual(
    body1.roles.map((r) => r.name),
    ['Admin', 'Membro'],
  );
  assert.equal(channelCalls, 1);
  assert.equal(roleCalls, 1);

  const res2 = await fetch(`${server.baseUrl}/api/guilds/${guildLive}/resources`, {
    headers: { cookie },
  });
  assert.equal(res2.status, 200);
  assert.equal(channelCalls, 1);
  assert.equal(roleCalls, 1);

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

  const emptyRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(emptyRes.status, 400);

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

  const testRes2 = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ channelId: '444444444444444443' }),
  });
  assert.equal(testRes2.status, 200);
  assert.deepEqual(await testRes2.json(), { ok: true, channelId: '444444444444444443' });

  const foreignRes = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ channelId: '999999999999999999' }),
  });
  assert.equal(foreignRes.status, 400);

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

test('sessões OAuth2 persistem no Store após limpar cache em RAM e logout remove do Store', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '550000000000000006';

  const server1 = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
  });
  let server2: Awaited<ReturnType<typeof startEphemeralServer>> | undefined;

  t.after(async () => {
    await server1.close();
    if (server2) await server2.close();
    clearDashboardSessionsCache();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server1.baseUrl,
    userId: '777000000000000006',
    username: 'persisted-user',
    manageableGuildIds: [guildId],
  });

  clearDashboardSessionsCache();
  server2 = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server2.baseUrl;

  const meRes = await fetch(`${server2.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(meRes.status, 200);
  const meBody = (await meRes.json()) as {
    authenticated: boolean;
    user: { id: string; username: string } | null;
    guilds: { id: string }[];
  };
  assert.equal(meBody.authenticated, true);
  assert.equal(meBody.user?.id, '777000000000000006');
  assert.equal(meBody.user?.username, 'persisted-user');
  assert.equal(meBody.guilds[0]?.id, guildId);

  const logoutRes = await fetch(`${server2.baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { cookie, origin: server2.baseUrl },
  });
  assert.equal(logoutRes.status, 200);

  clearDashboardSessionsCache();
  const afterLogout = await fetch(`${server2.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(afterLogout.status, 200);
  const afterBody = (await afterLogout.json()) as { authenticated: boolean };
  assert.equal(afterBody.authenticated, false);
});

test('GET /api/metrics exige autenticação e /api/status expõe resumo compacto sem PII', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  resetMetricsSnapshot();

  const server = await startEphemeralServer({
    store: fixture.store,
    getStatus: () => ({ guilds: 3, ping: 19, commandsCount: 12 }),
  });

  t.after(async () => {
    await server.close();
    resetMetricsSnapshot();
    clearDashboardSessionsCache();
    restoreEnv(envSnap);
    await unbind();
  });

  logInteraction({
    label: 'comando',
    name: 'a.status',
    status: 'ok',
    ms: 12,
    inputBytes: 8,
    outputBytes: 64,
    author: 'SecretAuthorName',
  });
  logAiTurn({
    profile: 'fast',
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    accountIndex: 0,
    inputTokens: 80,
    outputTokens: 40,
    neurons: 2.5,
    inputChars: 120,
    outputChars: 180,
    ttftMs: 320,
    totalMs: 900,
    author: 'SecretAuthorName',
    streamed: true,
  });

  assert.equal((await fetch(`${server.baseUrl}/api/metrics`)).status, 401);

  const anonStatusRes = await fetch(`${server.baseUrl}/api/status`);
  assert.equal(anonStatusRes.status, 200);
  const anonStatusRaw = await anonStatusRes.text();
  assert.equal(anonStatusRaw.includes('SecretAuthorName'), false);
  const anonStatusJson = JSON.parse(anonStatusRaw) as Record<string, unknown>;
  assert.equal(anonStatusJson.online, true);
  assert.equal('metrics' in anonStatusJson, false);

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000007',
    username: 'metrics-viewer',
    manageableGuildIds: ['560000000000000007'],
  });

  const statusRes = await fetch(`${server.baseUrl}/api/status`, { headers: { cookie } });
  assert.equal(statusRes.status, 200);
  const statusRaw = await statusRes.text();
  assert.equal(statusRaw.includes('SecretAuthorName'), false);
  const statusJson = JSON.parse(statusRaw) as {
    metrics: { turnsTotal: number; commandsTotal: number; avgTtftMs: number | null; neuronsTotal: number };
  };
  assert.deepEqual(statusJson.metrics, {
    turnsTotal: 1,
    commandsTotal: 1,
    avgTtftMs: 320,
    neuronsTotal: 2.5,
  });

  const metricsRes = await fetch(`${server.baseUrl}/api/metrics`, { headers: { cookie } });
  assert.equal(metricsRes.status, 200);
  const metricsJson = (await metricsRes.json()) as {
    turnsTotal: number;
    commandsTotal: number;
    avgTtftMs: number | null;
    neuronsTotal: number;
    profiles: Record<string, number>;
    recentTurns: { profile: string; ttftMs: number | null }[];
  };
  assert.equal(metricsJson.turnsTotal, 1);
  assert.equal(metricsJson.commandsTotal, 1);
  assert.equal(metricsJson.avgTtftMs, 320);
  assert.equal(metricsJson.neuronsTotal, 2.5);
  assert.equal(metricsJson.profiles.fast, 1);
  assert.equal(metricsJson.recentTurns.length, 1);
  assert.equal(metricsJson.recentTurns[0]?.profile, 'fast');
});

test('PUT /api/guilds/:id/config dispara audit log no canal de moderação com seções atualizadas', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '570000000000000008';
  const dispatched: { channelId: string; payload: Payload }[] = [];

  bindLogTransport({
    async send(channelID, payload) {
      dispatched.push({ channelId: channelID, payload });
      return 'audit-msg-1';
    },
  });

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [
      { id: '444444444444444499', name: 'auditoria', type: 0, position: 0 },
    ],
    listRoles: async () => [],
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;

  t.after(async () => {
    await server.close();
    resetGuildLogsRuntime();
    clearDashboardSessionsCache();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000008',
    username: 'auditor',
    manageableGuildIds: [guildId],
  });

  const res = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers: {
      cookie,
      origin: server.baseUrl,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      prefix: '?',
      ai: { enabled: true, style: 'direto' },
      logs: {
        enabled: true,
        channels: { moderation: '444444444444444499' },
      },
    }),
  });
  assert.equal(res.status, 200);

  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0]?.channelId, '444444444444444499');
  const card = dispatched[0]?.payload.embeds?.[0];
  assert.ok(card);
  assert.equal(card.color, brand.primary);
  assert.match(card.title ?? '', /Configuração atualizada pelo painel/);
  assert.match(card.description ?? '', /777000000000000008/);
  assert.match(card.description ?? '', /`prefixo`/);
  assert.match(card.description ?? '', /`agente`/);
  assert.match(card.description ?? '', /`logs`/);
});

test('fetchGuildResources coalescing is per bridge and partial failures retry without being cached', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  delete process.env.FLUXER_BOT_TOKEN;
  t.after(async () => {
    restoreEnv(envSnap);
    await fixture.destroy();
  });

  const guildId = '580000000000000001';
  let bridge1Channels = 0;
  let bridge1Roles = 0;
  const bridge1: BotBridge = {
    store: fixture.store,
    listChannels: async () => {
      bridge1Channels += 1;
      return [{ id: '580000000000000101', name: 'geral', type: 0, position: 0 }];
    },
    listRoles: async () => {
      bridge1Roles += 1;
      return [{ id: '580000000000000201', name: 'Membro', color: 0, position: 1, managed: false }];
    },
  };

  const results = await Promise.all(
    Array.from({ length: 128 }, () => fetchGuildResources(bridge1, guildId)),
  );
  assert.equal(bridge1Channels, 1);
  assert.equal(bridge1Roles, 1);
  assert.equal(results.length, 128);
  assert.equal(results.every((result) => result.channels.length === 1 && result.roles.length === 1), true);

  let bridge2Channels = 0;
  let bridge2Roles = 0;
  const bridge2: BotBridge = {
    store: fixture.store,
    listChannels: async () => {
      bridge2Channels += 1;
      return [{ id: '580000000000000102', name: 'outro', type: 0, position: 0 }];
    },
    listRoles: async () => {
      bridge2Roles += 1;
      return [];
    },
  };
  const isolated = await fetchGuildResources(bridge2, guildId);
  assert.equal(bridge1Channels, 1);
  assert.equal(bridge2Channels, 1);
  assert.equal(bridge2Roles, 1);
  assert.equal(isolated.channels[0]?.name, 'outro');

  let failRoles = true;
  let partialChannels = 0;
  let partialRoles = 0;
  const partialBridge: BotBridge = {
    store: fixture.store,
    listChannels: async () => {
      partialChannels += 1;
      return [{ id: '580000000000000103', name: 'parcial', type: 0, position: 0 }];
    },
    listRoles: async () => {
      partialRoles += 1;
      if (failRoles) throw new Error('roles unavailable');
      return [{ id: '580000000000000202', name: 'Recuperado', color: 0, position: 1, managed: false }];
    },
  };

  const partial = await fetchGuildResources(partialBridge, guildId);
  assert.equal(partial.channels.length, 1);
  assert.deepEqual(partial.roles, []);
  failRoles = false;
  const retried = await fetchGuildResources(partialBridge, guildId);
  assert.equal(retried.roles[0]?.name, 'Recuperado');
  assert.equal(partialChannels, 2);
  assert.equal(partialRoles, 2);
});

test('PUT config grava seções em uma única transação e não publica nada em rejeição ou canal inválido', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '580000000000000002';

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [
      { id: '580000000000000111', name: 'logs', type: 0, position: 0 },
    ],
    listRoles: async () => [
      { id: '580000000000000211', name: 'Membro', color: 0, position: 1, managed: false },
      { id: '580000000000000212', name: 'Novato', color: 0, position: 2, managed: false },
    ],
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;
  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000009',
    username: 'atomic-admin',
    manageableGuildIds: [guildId],
  });
  const headers = {
    cookie,
    origin: server.baseUrl,
    'content-type': 'application/json',
  };

  const previousEnvPrefix = process.env.PREFIX;
  process.env.PREFIX = 'z.';
  try {
    const defaultGet = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, { headers: { cookie } });
    assert.equal(defaultGet.status, 200);
    assert.equal((await defaultGet.json() as { prefix: string }).prefix, 'z.');
  } finally {
    if (previousEnvPrefix === undefined) delete process.env.PREFIX;
    else process.env.PREFIX = previousEnvPrefix;
  }

  const updateMock = t.mock.method(fixture.store, 'update');
  const fullPut = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      prefix: '!',
      ai: { enabled: true, style: 'tecnico' },
      autorole: { user: ['580000000000000211'] },
      newbie: { enabled: false, roleId: '580000000000000212', durationMs: 60_000, target: 'user' },
      logs: { enabled: true, channelId: '580000000000000111' },
    }),
  });
  assert.equal(fullPut.status, 200);
  assert.equal(updateMock.mock.callCount(), 1);
  updateMock.mock.restore();
  assert.equal(await guildPrefix(guildId), '!');

  const invalidDestination = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      prefix: '?',
      logs: { enabled: true, channelId: '999999999999999999' },
    }),
  });
  assert.equal(invalidDestination.status, 400);
  assert.equal(await guildPrefix(guildId), '!');

  const originalUpdate = fixture.store.update.bind(fixture.store);
  fixture.store.update = (async () => {
    throw new Error('writer unavailable');
  }) as typeof fixture.store.update;
  const rejected = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      prefix: '?',
      ai: { enabled: true, style: 'direto' },
    }),
  });
  fixture.store.update = originalUpdate;
  assert.equal(rejected.status, 500);
  assert.equal(await guildPrefix(guildId), '!');
  assert.equal((await guildAiConfig(guildId))?.style, 'tecnico');
  assert.equal(
    await fixture.store.read((state) => state.variables[JSON.stringify(['guild', guildId, 'prefix'])]),
    '!',
  );
});

test('PUT config valida prefixo e IDs de ai/autorole/newbie contra os recursos da guild', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '590000000000000001';
  const validAiChannel = '590000000000000102';
  const validRole = '590000000000000201';
  const validNewbieRole = '590000000000000202';
  const managedRole = '590000000000000203';
  const foreignId = '999999999999999999';

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    canAssignActivityRoles: async (serverId, userId, roles) =>
      serverId === guildId && userId === '777000000000000012' && roles.every(id => id === validRole),
    listChannels: async () => [
      { id: '590000000000000101', name: 'logs', type: 0, position: 0 },
      { id: validAiChannel, name: 'agente', type: 5, position: 1 },
      { id: '590000000000000103', name: 'voz', type: 2, position: 2 },
    ],
    listRoles: async () => [
      { id: guildId, name: '@everyone', color: 0, position: 0, managed: false },
      { id: validRole, name: 'Membro', color: 0, position: 1, managed: false },
      { id: validNewbieRole, name: 'Novato', color: 0, position: 2, managed: false },
      { id: managedRole, name: 'Ace Bot', color: 0, position: 3, managed: true },
    ],
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;
  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000012',
    username: 'validator-admin',
    manageableGuildIds: [guildId],
  });
  const put = (payload: unknown) =>
    fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, {
      method: 'PUT',
      headers: { cookie, origin: server.baseUrl, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

  const longPrefix = await put({ prefix: 'abcdefghijk' });
  assert.equal(longPrefix.status, 400);
  assert.deepEqual(await longPrefix.json(), { error: 'O prefixo pode ter no máximo 10 caracteres.' });
  assert.equal(await guildPrefix(guildId), undefined);
  assert.equal(
    await fixture.store.read((state) => state.variables[JSON.stringify(['guild', guildId, 'prefix'])]),
    undefined,
  );

  const spacedPrefix = await put({ prefix: 'a b' });
  assert.equal(spacedPrefix.status, 400);
  assert.deepEqual(await spacedPrefix.json(), { error: 'O prefixo não pode conter espaços.' });
  assert.equal(await guildPrefix(guildId), undefined);

  const validPrefix = await put({ prefix: 'abcdefghij' });
  assert.equal(validPrefix.status, 200);
  assert.equal(await guildPrefix(guildId), 'abcdefghij');

  const invalidAi = await put({ ai: { enabled: true, channels: [foreignId] } });
  assert.equal(invalidAi.status, 400);
  assert.deepEqual(await invalidAi.json(), {
    error: 'Um ou mais canais do agente não pertencem a este servidor ou não aceitam texto.',
  });
  assert.equal(await guildAiConfig(guildId), undefined);
  const voiceAi = await put({ ai: { enabled: true, channels: ['590000000000000103'] } });
  assert.equal(voiceAi.status, 400);
  assert.equal(await guildAiConfig(guildId), undefined);

  const validAi = await put({ ai: { enabled: true, channels: [validAiChannel] } });
  assert.equal(validAi.status, 200);
  assert.deepEqual((await guildAiConfig(guildId))?.channels, [validAiChannel]);

  const invalidAutorole = await put({ autorole: { user: [foreignId] } });
  assert.equal(invalidAutorole.status, 400);
  assert.deepEqual(await invalidAutorole.json(), {
    error: 'Um ou mais cargos do autorole não pertencem a este servidor ou não podem ser atribuídos.',
  });
  assert.equal(await guildAutorole(guildId), undefined);
  const managedAutorole = await put({ autorole: { all: [managedRole] } });
  assert.equal(managedAutorole.status, 400);
  assert.equal(await guildAutorole(guildId), undefined);

  const metrics = { enabled: true, frequency: 'monthly', channelId: validAiChannel };
  assert.equal((await put({ metrics: { ...metrics, frequency: 'daily' } })).status, 400);
  for (const channelId of ['', foreignId, '590000000000000103']) {
    assert.equal((await put({ metrics: { ...metrics, channelId } })).status, 400);
  }
  const saved = await put({ metrics });
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json() as { metrics: unknown }).metrics, metrics);
  const url = `${server.baseUrl}/api/guilds/${guildId}/metrics`;
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(`${server.baseUrl}/api/guilds/${foreignId}/metrics`, { headers: { cookie } })).status, 403);
  const report = await fetch(url, { headers: { cookie } });
  assert.equal(report.status, 200);
  assert.ok((await report.json() as { next: number }).next > Date.now());
  const rule = { roleId: validRole, metric: 'daily', threshold: 10 };
  const activity = await put({ activityRoles: [rule] });
  assert.equal(activity.status, 200);
  assert.deepEqual((await activity.json() as { activityRoles: unknown }).activityRoles, [rule]);
  assert.equal((await put({ activityRoles: [rule, rule] })).status, 400);
  assert.equal((await put({ activityRoles: [{ ...rule, threshold: 0 }] })).status, 400);
  assert.equal((await put({ activityRoles: [{ ...rule, roleId: foreignId }] })).status, 403);
  activityConfig.clearCache();
  assert.deepEqual(await activityConfig.read(guildId), [rule]);
  assert.equal((await put({ activityRoles: [] })).status, 200);
  assert.equal(await activityConfig.read(guildId), undefined);

  const validAutorole = await put({ autorole: { user: [validRole] } });
  assert.equal(validAutorole.status, 200);
  assert.deepEqual(await guildAutorole(guildId), { user: [validRole] });

  const invalidNewbie = await put({
    newbie: { enabled: true, roleId: foreignId, durationMs: 60_000, target: 'user' },
  });
  assert.equal(invalidNewbie.status, 400);
  assert.deepEqual(await invalidNewbie.json(), {
    error: 'O cargo de novato não pertence a este servidor ou não pode ser atribuído.',
  });
  assert.equal(await guildNewbieRole(guildId), undefined);

  const validNewbie = await put({
    newbie: { enabled: true, roleId: validNewbieRole, durationMs: 60_000, target: 'user' },
  });
  assert.equal(validNewbie.status, 200);
  assert.deepEqual(await guildNewbieRole(guildId), {
    enabled: true,
    roleId: validNewbieRole,
    durationMs: 60_000,
    target: 'user',
  });

  const mixed = await put({
    prefix: 'x',
    autorole: { user: [validRole] },
    ai: { enabled: true, channels: [foreignId] },
  });
  assert.equal(mixed.status, 400);
  assert.equal(await guildPrefix(guildId), 'abcdefghij');
  assert.deepEqual(await guildAutorole(guildId), { user: [validRole] });
  assert.deepEqual((await guildAiConfig(guildId))?.channels, [validAiChannel]);
});

test('POST logs/test com lista de canais vazia rejeita sem enviar mensagem', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '580000000000000003';
  let sends = 0;

  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [],
    listRoles: async () => [],
    sendMessage: async () => {
      sends += 1;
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
    userId: '777000000000000010',
    username: 'empty-channels',
    manageableGuildIds: [guildId],
  });
  const res = await fetch(`${server.baseUrl}/api/guilds/${guildId}/logs/test`, {
    method: 'POST',
    headers: { cookie, origin: server.baseUrl, 'content-type': 'application/json' },
    body: JSON.stringify({ channelId: '580000000000000111' }),
  });
  assert.equal(res.status, 400);
  assert.equal(sends, 0);
});

test('um login concorrente não persiste a sessão de outro login cuja gravação falhou', async (t) => {
  const fixture = createTestBot({ prefix: 'a.' });
  const server = await startEphemeralServer({ store: fixture.store, getBotUser: () => ({ id: '1', username: 'Ace' }) });
  t.after(async () => {
    await server.close();
    await fixture.destroy();
  });

  t.mock.method(fixture.store, 'update', async () => { throw new Error('writer unavailable'); }, { times: 1 });
  const login = (id: string) => createSession(fixture.store, id, {
    id, username: id, discriminator: null, globalName: null, avatarUrl: null,
  }, [], Date.now() + 60_000);
  await Promise.all([assert.rejects(login('first'), /writer unavailable/), login('second')]);

  clearDashboardSessionsCache();
  const authenticated = async (id: string) => {
    const res = await fetch(`${server.baseUrl}/api/me`, { headers: { cookie: `ace_session=${id}` } });
    return (await res.json() as { authenticated: boolean }).authenticated;
  };
  assert.equal(await authenticated('first'), false);
  assert.equal(await authenticated('second'), true);
});

test('sessões são isoladas por Store, leituras iniciais concorrentes coalesce e falha de hidratação pode ser repetida', async (t) => {
  const envSnap = snapshotEnv();
  const fixture1 = createTestBot({ prefix: 'a.' });
  const fixture2 = createTestBot({ prefix: 'a.' });
  const guildId = '580000000000000004';

  const server1 = await startEphemeralServer({
    store: fixture1.store,
    hasGuild: (id) => id === guildId,
  });
  const server2 = await startEphemeralServer({
    store: fixture2.store,
    hasGuild: (id) => id === guildId,
  });
  t.after(async () => {
    await server1.close();
    await server2.close();
    clearDashboardSessionsCache();
    restoreEnv(envSnap);
    await fixture1.destroy();
    await fixture2.destroy();
  });

  const cookie = await createAuthenticatedCookie({
    baseUrl: server1.baseUrl,
    userId: '777000000000000011',
    username: 'scoped-session',
    manageableGuildIds: [guildId],
  });

  const foreignStore = await fetch(`${server2.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal((await foreignStore.json() as { authenticated: boolean }).authenticated, false);

  assert.ok(fixture1.store.readVariable);
  const originalReadVariable = fixture1.store.readVariable.bind(fixture1.store);
  let reads = 0;
  let failNextRead = false;
  fixture1.store.readVariable = (async (key: string, now: () => number) => {
    reads += 1;
    if (failNextRead) {
      failNextRead = false;
      throw new Error('temporary session read failure');
    }
    return originalReadVariable(key, now);
  }) as NonNullable<typeof fixture1.store.readVariable>;

  clearDashboardSessionsCache();
  reads = 0;
  const parallel = await Promise.all(
    Array.from({ length: 8 }, () => fetch(`${server1.baseUrl}/api/me`, { headers: { cookie } })),
  );
  assert.equal(parallel.every((res) => res.status === 200), true);
  const parallelBodies = await Promise.all(parallel.map((res) => res.json() as Promise<{ authenticated: boolean; user: { id: string } | null }>));
  assert.equal(parallelBodies.every((body) => body.authenticated && body.user?.id === '777000000000000011'), true);
  assert.equal(reads, 1);

  clearDashboardSessionsCache();
  reads = 0;
  failNextRead = true;
  const failed = await fetch(`${server1.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(failed.status, 500);
  const retried = await fetch(`${server1.baseUrl}/api/me`, { headers: { cookie } });
  assert.equal(retried.status, 200);
  assert.equal((await retried.json() as { authenticated: boolean }).authenticated, true);
  assert.equal(reads, 2);
  fixture1.store.readVariable = originalReadVariable;
});

test('serviço estático serve index.html, assets com cache immutable, SPA fallback e bloqueia path traversal', async (t) => {
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ace-dashboard-static-'));
  await fs.mkdir(path.join(tmpDir, 'assets'), { recursive: true });
  await fs.writeFile(path.join(tmpDir, 'index.html'), '<!doctype html><html><body>Ace Panel</body></html>');
  await fs.writeFile(path.join(tmpDir, 'assets', 'app.js'), 'console.log("ace");');

  const server = await startEphemeralServer({ store: fixture.store }, { staticDir: tmpDir });

  t.after(async () => {
    await server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
    await unbind();
  });

  const indexRes = await fetch(`${server.baseUrl}/`);
  assert.equal(indexRes.status, 200);
  assert.equal(indexRes.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(indexRes.headers.get('cache-control'), 'no-cache');
  assert.match(await indexRes.text(), /Ace Panel/);

  const headRes = await fetch(`${server.baseUrl}/`, { method: 'HEAD' });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await headRes.text(), '');

  const assetRes = await fetch(`${server.baseUrl}/assets/app.js`);
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(await assetRes.text(), 'console.log("ace");');

  const spaRes = await fetch(`${server.baseUrl}/dashboard/servers/123`);
  assert.equal(spaRes.status, 200);
  assert.equal(spaRes.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.match(await spaRes.text(), /Ace Panel/);

  const missingAssetRes = await fetch(`${server.baseUrl}/assets/missing.js`);
  assert.equal(missingAssetRes.status, 404);

  const rawGet = (rawPath: string) =>
    new Promise<number>((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port: server.port, path: rawPath, method: 'GET' },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });

  assert.equal(await rawGet('/../package.json'), 403);
  assert.equal(await rawGet('/%2e%2e/package.json'), 403);
  assert.equal(await rawGet('/assets/../../package.json'), 403);
});

test('fetchGuildResources mantém categorias e separa opções incompatíveis', async () => {
  const fixture = createTestBot({ prefix: 'a.' });
  const result = await fetchGuildResources({
    store: fixture.store,
    listChannels: async () => [
      { id: '11', name: 'Avisos', type: 5, parentID: '10', position: 0 },
      { id: '12', name: 'Voz', type: 2, parentID: '10', position: 1 },
      { id: '10', name: 'Equipe', type: 4, position: 3 },
      { id: '13', name: 'Geral', type: 0, position: 8 },
      { id: '14', name: 'Sala 10', type: 0, parentID: '10', position: 1 },
      { id: '15', name: 'Sala 2', type: 0, parentID: '10', position: 1 },
      { id: '15', name: 'Duplicado', type: 2, parentID: '10', position: 2 },
    ],
    listRoles: async () => [
      { id: '20', name: 'Bot', managed: true, color: 0, position: 3 },
      { id: '21', name: 'Mod', hoist: true, managed: false, color: 0, position: 2 },
      { id: '22', name: 'Membro', category: 'Entrada', managed: false, color: 0, position: 1 },
    ],
  }, '99');
  assert.deepEqual(result.channels.map((item) => item.id), ['13', '11', '15', '14', '12']);
  assert.deepEqual(result.unavailableChannels.map((item) => item.id), []);
  assert.equal(result.channels[1]?.category, 'Equipe');
  assert.equal(result.channels[4]?.category, 'Equipe');
  assert.equal(result.unavailableRoles[0]?.name, 'Bot');
  assert.equal(result.roles[0]?.hoist, true);
  assert.equal(result.roles[1]?.category, 'Entrada');
});

test('tickets exigem beta, cargo local e confirmação para excluir apenas um canal registrado', async (t) => {
  const env = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '510000000000000005';
  const roleId = '220000000000000005';
  const channelId = '330000000000000005';
  const removed: string[] = [];
  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: id => id === guildId,
    listChannels: async () => [],
    listRoles: async () => [{ id: roleId, name: 'Suporte', managed: false, color: 0, position: 1 }],
    createTicketChannel: async (guild, author, role) => {
      assert.deepEqual([guild, author, role], [guildId, '777000000000000005', roleId]);
      return channelId;
    },
    deleteTicketChannel: async id => removed.push(id),
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;
  t.after(async () => {
    await server.close();
    restoreEnv(env);
    await unbind();
  });
  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl, userId: '777000000000000005', username: 'admin', manageableGuildIds: [guildId],
  });
  const url = `${server.baseUrl}/api/guilds/${guildId}/tickets`;
  const headers = { cookie, origin: server.baseUrl, 'content-type': 'application/json' };
  const put = (id: string | null) => fetch(url, { headers, method: 'PUT', body: JSON.stringify({ roleId: id }) });
  const close = (id: string, confirm: boolean) => fetch(`${url}/close`, {
    headers, method: 'POST', body: JSON.stringify({ channelId: id, confirm }),
  });
  setGuildBetaCache(guildId, false);
  assert.equal((await fetch(url, { headers })).status, 403);
  assert.equal((await put(roleId)).status, 403);
  assert.equal((await close(channelId, true)).status, 403);
  setGuildBetaCache(guildId, true);
  assert.equal((await put(guildId)).status, 400);
  assert.equal((await put('123')).status, 400);
  assert.deepEqual(await (await put(roleId)).json(), { roleId, open: [] });
  const open = () => fetch(url + '/open', { headers, method: 'POST', body: '{}' });
  const { open: [ticket] } = await (await open()).json();
  assert.equal(ticket.channelId, channelId);
  assert.deepEqual((await (await open()).json()).open, [ticket]);
  assert.deepEqual(await (await fetch(url, { headers })).json(), { roleId, open: [ticket] });
  assert.deepEqual(await (await put(null)).json(), { roleId: null, open: [ticket] });
  assert.equal((await close(channelId, false)).status, 400);
  assert.equal((await close('123', true)).status, 404);
  assert.deepEqual(removed, []);
  assert.deepEqual(await (await close(channelId, true)).json(), { roleId: null, open: [] });
  assert.equal((await close(channelId, true)).status, 404);
  assert.deepEqual(removed, [channelId]);
});

test('dashboard recusa servidor fora do canal beta', async (t) => {
  const envSnap = snapshotEnv();
  const fixture = createTestBot({ prefix: 'a.' });
  const unbind = bindAllStores(fixture);
  const guildId = '600000000000000001';
  const server = await startEphemeralServer({
    store: fixture.store,
    hasGuild: (id) => id === guildId,
    listChannels: async () => [],
    listRoles: async () => [],
  });
  process.env.ACE_DASHBOARD_WEB_ORIGIN = server.baseUrl;
  t.after(async () => {
    await server.close();
    restoreEnv(envSnap);
    await unbind();
  });
  const cookie = await createAuthenticatedCookie({
    baseUrl: server.baseUrl,
    userId: '777000000000000021',
    username: 'beta-gate',
    manageableGuildIds: [guildId],
  });
  setGuildBetaCache(guildId, undefined);
  const res = await fetch(`${server.baseUrl}/api/guilds/${guildId}/config`, { headers: { cookie } });
  assert.equal(res.status, 403);
  assert.match((await res.json() as { error?: string }).error ?? '', /canal normal.*a\.beta/);
});
