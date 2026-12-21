import { metricsConfig, metricsReport, scheduleMetrics, track } from '../guild-metrics.js';
import { metricsSettings } from '../metrics-model.js';
import { activityConfig, refreshActivityRoles } from '../activity-roles.js';
import { activityRules } from '../activity-rules.js';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { embed, type JsonValue } from 'yuzuha';
import { clearGuildMemory } from '../ai/memory.js';
import { brand } from '../brand.js';
import { isVoiceChannelType } from '../channel-types.js';
import { emoji } from '../emoji.js';
import {
  normalizeGuildAiConfig,
  setGuildAiCache,
} from '../guild-ai.js';
import {
  setGuildAutoroleCache,
  type AutoroleCategory,
  type AutoroleConfig,
} from '../guild-autorole.js';
import { logDashboardConfigChange, logSystemEvent } from '../guild-logs-engine.js';
import {
  LOG_CATEGORIES,
  guildLogsConfig,
  normalizeGuildLogsConfig,
  resolveLogChannel,
  setGuildLogsCache,
  type GuildLogsConfig,
} from '../guild-logs.js';
import {
  normalizeNewbieRoleConfig,
  setGuildNewbieCache,
} from '../guild-newbie.js';
import { setGuildPrefixCache } from '../guild-prefix.js';
import { guildBeta } from '../guild-beta.js';
import { openTicket, closeTicket, configureTickets, readTickets, TicketError } from '../tickets.js';
import {
  guildReactionRoles,
  normalizeReactionRoleConfig,
  setGuildReactionRolesCache,
  type ReactionRoleConfig,
} from '../guild-reaction-roles.js';
import { reactionEmojiTag, sameReactionEmoji } from '../reaction-emoji.js';
import { prefix } from '../prefix.js';
import { getMetricsSnapshot } from '../metrics.js';
import { version as APP_VERSION } from '../version.js';
import { updateVariables } from '../variables.js';
import {
  buildAvatarUrl,
  buildGuildIconUrl,
  getClientId,
  getClientSecret,
  getFluxerApiBase,
  getFluxerWebBase,
  getRedirectUri,
  getWebOrigin,
  isSecureRequest,
  isSameOriginMutation,
} from './env.js';
import {
  checkRateLimit,
  cookieHeader,
  parseCookies,
  readJsonBody,
  sendJson,
  sendRedirect,
  timingSafeStringEqual,
} from './http.js';
import {
  buildAiRuntimeSummary,
  fetchBotInfo,
  fetchGuildResources,
  hasLiveBotPresence,
  readGuildConfigPayload,
  resolveBotPresence,
  sendTestLogMessage,
} from './resources.js';
import {
  createSession,
  deleteSession,
  readSession,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  STATE_COOKIE,
} from './sessions.js';
import { tryServeStatic } from './static.js';
import {
  ID_RE,
  MAX_PREFIX_LEN,
  WHITESPACE_RE,
  type BotBridge,
  type DashboardBotStatus,
  type DashboardGuildSummary,
  type DashboardUser,
} from './types.js';

const MANAGE_GUILD = 0x20n;
const ADMINISTRATOR = 0x8n;

function canManageGuild(
  raw: {
    owner?: boolean;
    owner_id?: string | null;
    permissions?: string | number | null;
    permissions_new?: string | number | null;
  },
  userId?: string,
): boolean {
  if (raw.owner) return true;
  if (userId && raw.owner_id && raw.owner_id === userId) return true;
  const rawPerms = raw.permissions ?? raw.permissions_new;
  if (rawPerms === undefined || rawPerms === null) return false;
  try {
    const bits = BigInt(rawPerms);
    return (bits & ADMINISTRATOR) !== 0n || (bits & MANAGE_GUILD) !== 0n;
  } catch {
    return false;
  }
}

function count(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function normalizeAutoroleInput(raw: unknown): AutoroleConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: AutoroleConfig = {};
  for (const cat of ['all', 'user', 'app'] as const satisfies readonly AutoroleCategory[]) {
    const val = src[cat];
    if (val === 'off') {
      out[cat] = 'off';
    } else if (Array.isArray(val)) {
      const ids = val.filter((item): item is string => typeof item === 'string' && ID_RE.test(item)).slice(0, 15);
      if (ids.length > 0) out[cat] = ids;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

async function syncReactionRoleReactions(
  bridge: BotBridge,
  previous: ReactionRoleConfig | undefined,
  next: ReactionRoleConfig | undefined,
): Promise<void> {
  if (!bridge.react && !bridge.removeReaction) return;
  const previousMessages = previous?.messages ?? {};
  const nextMessages = next?.messages ?? {};
  const pending: Promise<unknown>[] = [];
  const react = (channelId: string, messageId: string, emoji: string) => {
    if (!bridge.react) return;
    pending.push(
      Promise.resolve(bridge.react(channelId, messageId, reactionEmojiTag(emoji))).catch(() => undefined),
    );
  };
  const remove = (channelId: string, messageId: string, emoji: string) => {
    if (!bridge.removeReaction) return;
    pending.push(
      Promise.resolve(bridge.removeReaction(channelId, messageId, reactionEmojiTag(emoji))).catch(() => undefined),
    );
  };
  for (const messageId of new Set([...Object.keys(previousMessages), ...Object.keys(nextMessages)])) {
    const before = previousMessages[messageId];
    const after = nextMessages[messageId];
    if (before && (!after || after.channelId !== before.channelId)) {
      for (const entry of before.entries) remove(before.channelId, messageId, entry.emoji);
    }
    if (!after) continue;
    const kept = before && before.channelId === after.channelId ? before.entries : [];
    for (const entry of after.entries) react(after.channelId, messageId, entry.emoji);
    for (const entry of kept) {
      if (!after.entries.some((item) => sameReactionEmoji(item.emoji, entry.emoji))) {
        remove(after.channelId, messageId, entry.emoji);
      }
    }
  }
  await Promise.all(pending);
}

async function readObjectJsonBody(
  req: IncomingMessage,
  res: ServerResponse,
  allowEmpty: boolean,
): Promise<Record<string, unknown> | undefined> {
  try {
    const parsed = await readJsonBody(req);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      if (allowEmpty && parsed == null) return {};
      sendJson(res, 400, { error: 'Corpo JSON inválido.' });
      return undefined;
    }
    return parsed as Record<string, unknown>;
  } catch {
    sendJson(res, 400, { error: 'JSON inválido.' });
    return undefined;
  }
}

export async function handleDashboardRequest(
  req: IncomingMessage,
  res: ServerResponse,
  bridge: BotBridge,
  staticDir: string | null,
): Promise<void> {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET' && pathname === '/api/status') {
    if (!(await readSession(req, bridge.store))) {
      sendJson(res, 200, { online: true });
      return;
    }
    let status: DashboardBotStatus | undefined;
    try {
      status = bridge.getStatus?.();
    } catch {
    }
    const ping = status?.ping;
    const snap = getMetricsSnapshot();
    sendJson(res, 200, {
      online: true,
      version: APP_VERSION,
      uptimeSec: Math.floor(process.uptime()),
      guilds: count(status?.guilds),
      ping: typeof ping === 'number' && Number.isFinite(ping) && ping >= 0 ? Math.round(ping) : null,
      commandsCount: count(status?.commandsCount),
      ai: buildAiRuntimeSummary(),
      metrics: {
        turnsTotal: snap.turnsTotal,
        commandsTotal: snap.commandsTotal,
        avgTtftMs: snap.avgTtftMs,
        neuronsTotal: snap.neuronsTotal,
      },
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/metrics') {
    const session = await readSession(req, bridge.store);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    sendJson(res, 200, getMetricsSnapshot());
    return;
  }

  if (method === 'GET' && pathname === '/api/me') {
    const configured = Boolean(getClientSecret());
    const session = await readSession(req, bridge.store);
    if (!session) {
      sendJson(res, 200, {
        configured,
        authenticated: false,
        user: null,
        guilds: [],
      });
      return;
    }
    const [bot, guilds] = await Promise.all([fetchBotInfo(bridge), resolveBotPresence(bridge, session.guilds)]);
    sendJson(res, 200, {
      configured,
      authenticated: true,
      clientId: getClientId(),
      redirectUri: getRedirectUri(req),
      bot,
      user: session.user,
      guilds,
    });
    return;
  }

  if (method === 'GET' && (pathname === '/api/auth/login' || pathname === '/api/auth/callback') &&
      !checkRateLimit(req, 'auth')) {
    sendJson(res, 429, { error: 'Muitas tentativas. Tente novamente em instantes.' });
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/login') {
    if (!getClientSecret()) {
      sendRedirect(res, `${getWebOrigin(req)}/#/dashboard?auth_error=missing_secret`);
      return;
    }
    const state = crypto.randomBytes(24).toString('base64url');
    const redirectUri = getRedirectUri(req);
    const authorizeUrl = new URL(`${getFluxerWebBase()}/oauth2/authorize`);
    authorizeUrl.searchParams.set('client_id', getClientId());
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('scope', 'identify guilds');
    authorizeUrl.searchParams.set('state', state);
    sendRedirect(res, authorizeUrl.toString(), [
      cookieHeader(STATE_COOKIE, state, 600, isSecureRequest(req)),
    ]);
    return;
  }

  if (method === 'GET' && pathname === '/api/auth/callback') {
    const secret = getClientSecret();
    const dashboard = `${getWebOrigin(req)}/#/dashboard`;
    const secure = isSecureRequest(req);
    const clearState = cookieHeader(STATE_COOKIE, '', 0, secure);
    function fail(reason: string, detail?: string): void {
      const params = new URLSearchParams({ auth_error: reason });
      if (detail) params.set('auth_detail', detail.slice(0, 180));
      sendRedirect(res, `${dashboard}?${params}`, [clearState]);
    }

    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const savedState = parseCookies(req)[STATE_COOKIE];
    if (!secret || !code || !state || !savedState || !timingSafeStringEqual(savedState, state)) {
      return fail('invalid_state');
    }

    try {
      const fluxerApiBase = getFluxerApiBase();
      const tokenBody = new URLSearchParams({
        client_id: getClientId(),
        client_secret: secret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(req),
      });
      const tokenRes = await fetch(`${fluxerApiBase}/oauth2/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: tokenBody,
        signal: AbortSignal.timeout(10_000),
      });
      if (!tokenRes.ok) {
        let detail = `HTTP ${tokenRes.status}`;
        try {
          const errBody = (await tokenRes.json()) as { error?: string; error_description?: string; code?: string; message?: string };
          detail = String(errBody.error_description || errBody.message || errBody.error || errBody.code || detail);
        } catch {
        }
        console.error('[dashboard-oauth] token_exchange failed:', tokenRes.status, detail);
        return fail('token_exchange', detail);
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      const accessToken = tokenData.access_token;
      if (!accessToken) return fail('no_token');

      const authHeaders = { authorization: `Bearer ${accessToken}` };
      const [userRes, guildsRes] = await Promise.all([
        fetch(`${fluxerApiBase}/users/@me`, { headers: authHeaders, signal: AbortSignal.timeout(10_000) }),
        fetch(`${fluxerApiBase}/users/@me/guilds`, { headers: authHeaders, signal: AbortSignal.timeout(10_000) }),
      ]);
      if (!userRes.ok || !guildsRes.ok) {
        const detail = `user=${userRes.status} guilds=${guildsRes.status}`;
        console.error('[dashboard-oauth] profile_fetch failed:', detail);
        return fail('profile_fetch', detail);
      }

      const rawUser = (await userRes.json()) as {
        id: string;
        username: string;
        discriminator?: string | null;
        global_name?: string | null;
        avatar?: string | null;
      };
      const rawGuilds = (await guildsRes.json()) as {
        id: string;
        name: string;
        icon?: string | null;
        owner?: boolean;
        owner_id?: string | null;
        permissions?: string | number | null;
        permissions_new?: string | number | null;
      }[];

      const user: DashboardUser = {
        id: rawUser.id,
        username: rawUser.username,
        discriminator: rawUser.discriminator ?? null,
        globalName: rawUser.global_name ?? null,
        avatarUrl: buildAvatarUrl(rawUser.id, rawUser.avatar),
      };

      const rawManageable: DashboardGuildSummary[] = (Array.isArray(rawGuilds) ? rawGuilds : [])
        .filter((g) => canManageGuild(g, rawUser.id))
        .map((g) => ({
          id: g.id,
          name: g.name,
          iconUrl: buildGuildIconUrl(g.id, g.icon),
          botPresent: false,
        }));
      const guilds = await resolveBotPresence(bridge, rawManageable);

      const sid = crypto.randomBytes(32).toString('base64url');
      await createSession(bridge.store, sid, user, guilds, Date.now() + SESSION_TTL_MS);

      sendRedirect(res, dashboard, [
        clearState,
        cookieHeader(SESSION_COOKIE, sid, Math.floor(SESSION_TTL_MS / 1000), secure),
      ]);
    } catch {
      fail('oauth_failed');
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { error: 'Origem inválida.' });
      return;
    }
    const session = await readSession(req, bridge.store);
    if (session) {
      await deleteSession(bridge.store, session.id);
    }
    sendJson(
      res,
      200,
      { ok: true },
      { 'set-cookie': cookieHeader(SESSION_COOKIE, '', 0, isSecureRequest(req)) },
    );
    return;
  }

  const guildMatch = /^\/api\/guilds\/(\d+)\/(config|metrics|resources|logs\/test|memos|tickets|tickets\/open|tickets\/close)$/.exec(pathname);
  if (guildMatch) {
    const endpoint = guildMatch[2]!;
    const supported =
      ((endpoint === 'config' || endpoint === 'tickets') && (method === 'GET' || method === 'PUT')) ||
      ((endpoint === 'tickets/close' || endpoint === 'tickets/open') && method === 'POST') ||
      ((endpoint === 'resources' || endpoint === 'metrics') && method === 'GET') ||
      (endpoint === 'logs/test' && method === 'POST') ||
      (endpoint === 'memos' && method === 'DELETE');
    if (!supported) {
      sendJson(res, 404, { error: 'Rota não encontrada.' });
      return;
    }
    const session = await readSession(req, bridge.store);
    if (!session) {
      sendJson(res, 401, { error: 'Não autenticado.' });
      return;
    }
    const guildId = guildMatch[1]!;
    if (!session.guilds.some((g) => g.id === guildId)) {
      sendJson(res, 403, { error: 'Sem permissão para gerenciar este servidor.' });
      return;
    }
    if (!(await guildBeta(guildId))) {
      sendJson(res, 403, {
        error: 'Este servidor está no canal normal. Ative o acesso antecipado com a.beta para usar o painel.',
      });
      return;
    }

    if (method === 'GET' && endpoint === 'metrics') {
      sendJson(res, 200, await metricsReport(bridge.store, guildId));
      return;
    }
    if (method === 'GET' && endpoint === 'tickets') {
      sendJson(res, 200, await readTickets(guildId));
      return;
    }
    if (method === 'GET' && endpoint === 'config') {
      sendJson(res, 200, await readGuildConfigPayload(guildId));
      return;
    }
    if (method === 'GET' && endpoint === 'resources') {
      sendJson(res, 200, await fetchGuildResources(bridge, guildId));
      return;
    }

    if (!(await hasLiveBotPresence(bridge, guildId))) {
      sendJson(res, 403, {
        error: endpoint === 'config'
          ? 'O Ace precisa estar presente neste servidor para alterar a configuração.'
          : 'O Ace precisa estar presente neste servidor para alterar dados dele.',
      });
      return;
    }
    if (!isSameOriginMutation(req)) {
      sendJson(res, 403, { error: 'Origem inválida.' });
      return;
    }
    const rateBucket = endpoint === 'logs/test' ? 'logs_test' : 'config_write';
    if (!checkRateLimit(req, rateBucket)) {
      sendJson(res, 429, {
        error: endpoint === 'logs/test'
          ? 'Muitos testes seguidos. Aguarde alguns segundos.'
          : 'Muitas alterações seguidas. Aguarde alguns segundos.',
      });
      return;
    }

    if (endpoint === 'memos') {
      await clearGuildMemory(guildId);
      sendJson(res, 200, { ok: true });
      return;
    }

    const body = await readObjectJsonBody(req, res, endpoint === 'logs/test');
    if (!body) return;

    const ticketLog = (title: string, detail?: string) =>
      void logSystemEvent(guildId, 'tickets', title, session.user.id, undefined, detail).catch(console.error);
    if (endpoint === 'tickets/open') {
      const create = bridge.createTicketChannel;
      const remove = bridge.deleteTicketChannel;
      if (!create || !remove) {
        sendJson(res, 503, { error: 'Suporte indisponível.' });
        return;
      }
      try {
        let created = false;
        await openTicket(guildId, session.user.id, async roleId => {
          const id = await create(guildId, session.user.id, roleId);
          created = true;
          return id;
        }, async id => { await remove(id); });
        if (created) {
          track(guildId, 'opened');
          ticketLog('Ticket aberto');
        }
        sendJson(res, 200, await readTickets(guildId));
      } catch (error) {
        sendJson(res, error instanceof TicketError ? 400 : 502, {
          error: error instanceof TicketError ? error.message : 'Não consegui abrir o ticket.',
        });
      }
      return;
    }
    if (endpoint === 'tickets') {
      const roleId = body.roleId;
      if (roleId !== null && (typeof roleId !== 'string' || !ID_RE.test(roleId) ||
          !(await fetchGuildResources(bridge, guildId)).roles.some(role => role.id === roleId))) {
        sendJson(res, 400, { error: 'Escolha um cargo de suporte válido deste servidor.' });
        return;
      }
      sendJson(res, 200, await configureTickets(guildId, roleId));
      track(guildId, 'settings');
      ticketLog(roleId ? 'Cargo de suporte alterado' : 'Suporte desativado');
      return;
    }
    if (endpoint === 'tickets/close') {
      const { channelId, confirm } = body;
      if (typeof channelId !== 'string' || !ID_RE.test(channelId) || confirm !== true) {
        sendJson(res, 400, { error: 'Confirme a exclusão do canal do ticket.' });
        return;
      }
      const remove = bridge.deleteTicketChannel;
      if (!remove) {
        sendJson(res, 503, { error: 'O Ace não consegue excluir canais no momento.' });
        return;
      }
      try {
        sendJson(res, 200, await closeTicket(guildId, channelId, async ticket => {
          await remove(ticket.channelId);
          track(guildId, 'closed');
          ticketLog('Canal de ticket excluído');
        }));
      } catch (error) {
        if (error instanceof TicketError) sendJson(res, 404, { error: error.message });
        else sendJson(res, 502, { error: 'Não consegui encerrar o ticket. Verifique as permissões do Ace.' });
      }
      return;
    }

    if (endpoint === 'logs/test') {
      let targetChannel = typeof body.channelId === 'string' ? body.channelId.trim() : undefined;
      if (!targetChannel || !ID_RE.test(targetChannel)) {
        const cfg = await guildLogsConfig(guildId);
        targetChannel =
          resolveLogChannel(cfg, 'moderation') ??
          LOG_CATEGORIES.map(id => resolveLogChannel(cfg, id)).find(Boolean);
      }

      if (!targetChannel) {
        sendJson(res, 400, { error: 'Nenhum canal de logs configurado para testar.' });
        return;
      }
      if (!(await fetchGuildResources(bridge, guildId)).channels.some((channel) => channel.id === targetChannel)) {
        sendJson(res, 400, {
          error: 'O canal informado não pertence a este servidor ou não aceita mensagens de texto.',
        });
        return;
      }

      const actor = session.user.globalName || session.user.username;
      const testCard = embed({
        color: brand.online,
        title: `${emoji.shield} Teste de logs do Ace`,
        description: `Tudo certo por aqui! Teste disparado pelo painel por <@${session.user.id}> (**${actor}**).`,
        timestamp: new Date().toISOString(),
      });

      const sent = await sendTestLogMessage(bridge, targetChannel, { embeds: [testCard] });
      if (!sent) {
        sendJson(res, 502, {
          error: 'Não foi possível enviar o teste no canal de logs. Verifique se o Ace tem permissão para enviar mensagens e embeds lá.',
        });
        return;
      }

      sendJson(res, 200, { ok: true, channelId: targetChannel });
      return;
    }

    const changes: {
      key: string;
      value: JsonValue | undefined;
      label: string;
      publish: () => void;
    }[] = [];
    function stage<T extends JsonValue>(
      name: string,
      label: string,
      value: T | undefined,
      setCache: (id: string, value: T | undefined) => void,
    ): void {
      changes.push({
        key: JSON.stringify(['guild', guildId, name]),
        label,
        value,
        publish: () => setCache(guildId, value),
      });
    }

    if (typeof body.prefix === 'string') {
      const trimmed = body.prefix.trim();
      if (trimmed.length > MAX_PREFIX_LEN) {
        sendJson(res, 400, { error: 'O prefixo pode ter no máximo 10 caracteres.' });
        return;
      }
      if (WHITESPACE_RE.test(trimmed)) {
        sendJson(res, 400, { error: 'O prefixo não pode conter espaços.' });
        return;
      }
      const nextPrefix = !trimmed || trimmed === prefix() ? undefined : trimmed;
      stage('prefix', 'prefixo', nextPrefix, setGuildPrefixCache);
    }

    const nextMetrics = 'metrics' in body ? metricsSettings(body.metrics) : undefined;
    if ('metrics' in body) {
      if (!nextMetrics) {
        sendJson(res, 400, { error: 'Confira a frequência e o canal da retrospectiva.' });
        return;
      }
      stage('metrics', 'métricas', nextMetrics, metricsConfig.setCache);
    }
    const hasAi = 'ai' in body;
    const nextAi = hasAi ? normalizeGuildAiConfig(body.ai) : undefined;
    if ('activityRoles' in body) {
      const rules = activityRules(body.activityRoles);
      if (!rules) {
        sendJson(res, 400, { error: 'Confira os cargos, os requisitos e os limites das regras de atividade.' });
        return;
      }
      if (rules.length) {
        const allowed = await bridge.canAssignActivityRoles?.(guildId, session.user.id, rules.map(rule => rule.roleId))
          .catch(() => undefined);
        if (!allowed) {
          sendJson(res, allowed === false ? 403 : 502, {
            error: allowed === false
              ? 'Confira se você e o Ace podem gerenciar e atribuir todos os cargos de atividade.'
              : 'Não foi possível verificar as permissões dos cargos de atividade.',
          });
          return;
        }
      }
      stage('activity_roles', 'cargos por atividade', rules.length ? rules : undefined, activityConfig.setCache);
    }
    const hasAutorole = 'autorole' in body;
    const nextAutorole = hasAutorole ? normalizeAutoroleInput(body.autorole) : undefined;
    const hasNewbie = 'newbie' in body;
    const nextNewbie = hasNewbie && body.newbie !== null ? normalizeNewbieRoleConfig(body.newbie) : undefined;
    const hasLogs = 'logs' in body;
    const nextLogs: GuildLogsConfig | undefined =
      hasLogs && body.logs !== null ? normalizeGuildLogsConfig(body.logs) : undefined;
    const hasReactionRoles = 'reactionRoles' in body;
    const nextReactionRoles: ReactionRoleConfig | undefined =
      hasReactionRoles && body.reactionRoles !== null
        ? normalizeReactionRoleConfig(body.reactionRoles)
        : undefined;

    const aiChannelIds = nextAi?.channels ?? [];
    const autoroleRoleIds = nextAutorole
      ? Object.values(nextAutorole).flatMap((value) => (Array.isArray(value) ? value : []))
      : [];
    const newbieRoleId = nextNewbie?.roleId;
    const logDestinations = [nextLogs?.channelId, ...Object.values(nextLogs?.channels ?? {})]
      .filter((id): id is string => Boolean(id));
    const reactionPanels = Object.values(nextReactionRoles?.messages ?? {});
    const reactionChannelIds = reactionPanels.map((panel) => panel.channelId);
    const reactionRoleIds = reactionPanels.flatMap((panel) => panel.entries.map((entry) => entry.roleId));

    if (
      nextMetrics?.channelId ||
      aiChannelIds.length > 0 ||
      autoroleRoleIds.length > 0 ||
      Boolean(newbieRoleId) ||
      logDestinations.length > 0 ||
      reactionChannelIds.length > 0 ||
      reactionRoleIds.length > 0
    ) {
      let resources;
      try {
        resources = await fetchGuildResources(bridge, guildId);
      } catch {
        sendJson(res, 502, {
          error: 'Não foi possível verificar os canais e cargos deste servidor agora. Tente novamente.',
        });
        return;
      }
      const channelIds = new Set(resources.channels.map((channel) => channel.id));
      const aiChannelIdsAllowed = new Set(
        resources.channels.filter((channel) => !isVoiceChannelType(channel.type)).map((channel) => channel.id),
      );
      const roleIds = new Set(resources.roles.map((role) => role.id));
      if (nextMetrics?.channelId && !aiChannelIdsAllowed.has(nextMetrics.channelId)) {
        sendJson(res, 400, { error: 'Escolha um canal de texto deste servidor para a retrospectiva.' });
        return;
      }
      if (aiChannelIds.some((channelId) => !aiChannelIdsAllowed.has(channelId))) {
        sendJson(res, 400, {
          error: 'Um ou mais canais do agente não pertencem a este servidor ou não aceitam texto.',
        });
        return;
      }
      if (autoroleRoleIds.some((roleId) => !roleIds.has(roleId))) {
        sendJson(res, 400, {
          error: 'Um ou mais cargos do autorole não pertencem a este servidor ou não podem ser atribuídos.',
        });
        return;
      }
      if (newbieRoleId && !roleIds.has(newbieRoleId)) {
        sendJson(res, 400, {
          error: 'O cargo de novato não pertence a este servidor ou não pode ser atribuído.',
        });
        return;
      }
      if (logDestinations.some((channelId) => !channelIds.has(channelId))) {
        sendJson(res, 400, {
          error: 'O canal informado não pertence a este servidor ou não aceita mensagens de texto.',
        });
        return;
      }
      if (reactionChannelIds.some((channelId) => !channelIds.has(channelId))) {
        sendJson(res, 400, {
          error: 'Um ou mais canais dos reaction roles não pertencem a este servidor ou não aceitam mensagens de texto.',
        });
        return;
      }
      if (reactionRoleIds.some((roleId) => !roleIds.has(roleId))) {
        sendJson(res, 400, {
          error: 'Um ou mais cargos dos reaction roles não pertencem a este servidor ou não podem ser atribuídos.',
        });
        return;
      }
    }

    const previousReactionRoles = hasReactionRoles ? await guildReactionRoles(guildId) : undefined;
    if (hasAi) stage('ai_config', 'agente', nextAi, setGuildAiCache);
    if (hasAutorole) stage('autorole', 'autorole', nextAutorole, setGuildAutoroleCache);
    if (hasNewbie) stage('newbie_role', 'novato', nextNewbie, setGuildNewbieCache);
    if (hasLogs) stage('logs', 'logs', nextLogs, setGuildLogsCache);
    if (hasReactionRoles) stage('reaction_roles', 'reaction roles', nextReactionRoles, setGuildReactionRolesCache);

    if (changes.length) {
      await updateVariables(bridge.store, (vars) => {
        if (nextMetrics) scheduleMetrics(vars, guildId, nextMetrics);
        for (const { key, value } of changes) {
          if (value === undefined) vars.delete(key);
          else vars.set(key, value, null);
        }
      });
      for (const change of changes) change.publish();
      track(guildId, 'settings');
      if ('activityRoles' in body) refreshActivityRoles(guildId);
      if (hasReactionRoles) {
        await syncReactionRoleReactions(bridge, previousReactionRoles, nextReactionRoles);
      }
      void logDashboardConfigChange({
        guildId,
        userId: session.user.id,
        username: session.user.globalName || session.user.username,
        sections: changes.map((change) => change.label),
      }).catch(() => {});
    }

    sendJson(res, 200, {
      ok: true,
      ...(await readGuildConfigPayload(guildId)),
    });
    return;
  }

  if (await tryServeStatic(req, res, method, pathname, staticDir)) {
    return;
  }

  sendJson(res, 404, { error: 'Rota não encontrada.' });
}

