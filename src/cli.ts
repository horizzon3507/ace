import { stopGuildMetrics, track } from './guild-metrics.js';
import { stopActivityRoles } from './activity-roles.js';
import { topOf } from './assignable-roles.js';
import { createTicketChannel } from './ticket-channels.js';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCommands, SDK, Yuzuha, YuzuhaError, type YuzuhaConfig } from 'yuzuha';
import { aiProviderNames, credentialConfigError, loadAiConfig } from './ai/config.js';
import { colorEnabled, emit, explain, gatewayDetail, usage } from './cli-util.js';
import { startDashboardApi, stopDashboardApi, type BotBridge } from './dashboard-api.js';
import { watchDeploys } from './deploy-watch.js';
import { applyChanges, watchProject } from './dev-reload.js';
import { emoji } from './emoji.js';
import { fillMissingEnv } from './env-file.js';
import { flushGuildLogsAudit } from './guild-logs-audit.js';
import { acquireInstanceLock, type InstanceLockHandle } from './instance-lock.js';
import { prefix } from './live.js';
import { consumeCommandMeasurement, createCommandMetricsMiddleware, logInteraction, shortModelName } from './metrics.js';
import { stopNewbieRoleSweeper } from './newbie-role.js';
import {
  formatBanner,
  formatCommandCatalog,
  formatConnecting,
  formatStatusReport,
  groupCommandsByCategory,
  type Panel,
  type PanelAi,
  type PanelCommand,
  type PanelDashboard,
  type StatusReport,
} from './term.js';
import { readPackageVersion } from './version.js';

type Mode = 'dev' | 'start';

const DEFAULT_DASHBOARD_PORT = 3480;

const closeGloss: Record<number, string> = {
  1000: 'fechamento normal',
  1001: 'servidor saindo',
  1006: 'conexão perdida',
  4004: 'token recusado',
};

type LoadedConfig = {
  config: YuzuhaConfig;
  configFile: string;
  commandsDir: string;
  commandsPath: string;
};

async function loadDotEnv(root: string, file = '.env'): Promise<{ loaded: boolean; error?: unknown }> {
  try {
    fillMissingEnv(await readFile(join(root, file), 'utf8'), process.env);
    return { loaded: true };
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? error.code : undefined;
    if (code === 'ENOENT') return { loaded: false };
    return { loaded: false, error };
  }
}

async function readConfig(root: string): Promise<LoadedConfig> {
  const file = ['yuzuha.config.ts', 'yuzuha.config.js', 'yuzuha.config.mjs'].find((name) => existsSync(join(root, name)));
  if (!file) throw new YuzuhaError('CONFIG_MISSING', 'arquivo de configuração não encontrado. Crie yuzuha.config.ts na raiz.');
  const imported = await import(pathToFileURL(join(root, file)).href) as { default?: unknown };
  const config = imported.default;
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new YuzuhaError('CONFIG_INVALID', 'o config precisa exportar um objeto default.');
  }
  const ace = config as YuzuhaConfig;
  if (ace.commands !== undefined && typeof ace.commands !== 'string') {
    throw new YuzuhaError('CONFIG_INVALID', 'o caminho de comandos precisa ser texto.');
  }
  if (ace.setup !== undefined && typeof ace.setup !== 'function') {
    throw new YuzuhaError('CONFIG_INVALID', 'setup precisa ser uma função.');
  }
  const commandsDir = ace.commands ?? 'commands';
  return { config: ace, configFile: file, commandsDir, commandsPath: resolve(root, commandsDir) };
}


function createDashboardBridge(bot: Yuzuha): BotBridge {
  return {
    store: bot.store,
    hasGuild: (guildID) => Boolean(bot.client.guilds?.has(guildID) || bot.client.guilds?.cache?.has(guildID)),
    getBotUser: () => (bot.client.user ? { id: bot.client.user.id, username: bot.client.user.username } : null),
    listChannels: async (guildID) => {
      const list = await bot.resources.channels.list(guildID);
      return list.map((channel) => ({
        id: channel.id,
        name: channel.name,
        type: channel.type,
        position: channel.position,
        parentID: channel.parentID,
      }));
    },
    canAssignActivityRoles: async (guildID, authorID, ids) => {
      const botID = bot.transport.botID;
      const [guild, author, me, roles] = await Promise.all([
        bot.resources.users.guild(guildID),
        bot.resources.users.member(guildID, authorID),
        bot.resources.users.member(guildID, botID),
        bot.resources.roles.list(guildID),
      ]);
      const canDelegate = (user: typeof author, id: string) => {
        const top = topOf(roles, user, guild.ownerID, id);
        const bits = BigInt(user.permissions);
        const admin = guild.ownerID === id || Boolean(bits & SDK.PermissionFlags.Administrator);
        if (!admin && !(bits & SDK.PermissionFlags.ManageRoles)) return false;
        return ids.every(roleID => {
          const role = roles.find(item => item.id === roleID);
          if (!role || role.managed || role.position >= top || role.id === guildID) return false;
          const required = BigInt(role.permissions);
          return admin || (bits & required) === required;
        });
      };
      return canDelegate(author, authorID) && canDelegate(me, botID);
    },
    listRoles: async (guildID) => {
      const list = await bot.resources.roles.list(guildID);
      return list.map((role) => ({
        id: role.id,
        name: role.name,
        color: role.color,
        position: role.position,
        managed: role.managed,
        hoist: role.hoist,
      }));
    },
    createTicketChannel: (guildID, authorID, roleId) => createTicketChannel({
      guildID, authorID, resources: bot.resources, client: bot.client, transport: bot.transport,
    }, roleId),
    deleteTicketChannel: channelID => bot.resources.channels.delete(channelID, 'Ticket encerrado pelo painel'),
    sendMessage: (channelID, payload) => bot.transport.send(channelID, payload),
    react: (channelID, messageID, emoji) => bot.transport.react(channelID, messageID, emoji),
    removeReaction: (channelID, messageID, emoji) =>
      bot.resources.messages.removeReaction(channelID, messageID, emoji),
    getStatus: () => {
      const ping = bot.transport.ping;
      return {
        guilds: bot.client.guilds?.size ?? 0,
        ping: Number.isFinite(ping) && ping >= 0 ? Math.round(ping) : null,
        commandsCount: bot.listCommands().filter((command) => !command.hidden).length,
      };
    },
  };
}

function runtimeVersion(): string {
  const bun = (process.versions as Record<string, string | undefined>).bun;
  return bun ? `bun ${bun}` : `node ${process.version}`;
}

function readAiSummary(): PanelAi & {
  gatewayConfigured: boolean;
  brapiConfigured: boolean;
  classifierEnabled: boolean;
} {
  const cfg = loadAiConfig(process.env);
  const error = credentialConfigError(process.env);
  return {
    enabled: cfg.enabled && !error,
    accounts: cfg.credentials.length,
    providerLabel: aiProviderNames(cfg.credentials),
    models: {
      ultraFast: shortModelName(cfg.models.ultra_fast),
      fast: shortModelName(cfg.models.fast),
      deep: shortModelName(cfg.models.deep),
      ...(cfg.classifierEnabled ? { classifier: shortModelName(cfg.classifierModel) } : {}),
    },
    tavilyKeys: cfg.tavilyApiKeys.length,
    providers: aiProviderNames(cfg.credentials),
    ...(error ? { error } : {}),
    gatewayConfigured: Boolean(cfg.gateway),
    brapiConfigured: Boolean(cfg.brapiToken),
    classifierEnabled: cfg.classifierEnabled,
  };
}

function readDashboardSummary(): PanelDashboard {
  const enabled = process.env.ACE_DASHBOARD_ENABLED !== '0';
  const port = Number.parseInt(process.env.ACE_DASHBOARD_PORT || String(DEFAULT_DASHBOARD_PORT), 10) || DEFAULT_DASHBOARD_PORT;
  const oauthConfigured = Boolean(process.env.FLUXER_CLIENT_SECRET?.trim());
  return { enabled, port, oauthConfigured };
}

function banner(bot: Yuzuha, mode: Mode, cwd: string): string {
  const user = bot.client.user;
  const display = user?.globalName || user?.username || 'Ace';
  const username = user?.username ?? 'ace';
  const discriminator = user?.discriminator && user.discriminator !== '0' ? `#${user.discriminator}` : '';
  const ping = bot.transport.ping;
  const ai = readAiSummary();
  const panel: Panel = {
    mode,
    displayName: `${display}${discriminator}`,
    username,
    id: user?.id ?? '',
    prefix: prefix(),
    guilds: bot.client.guilds.size,
    ping: Number.isFinite(ping) ? ping : null,
    commands: bot.listCommands().filter((command) => !command.hidden).map((command) => ({
      name: command.name,
      description: command.description,
      aliases: command.aliases,
    })),
    version: readPackageVersion('package.json', 'unknown'),
    yuzuha: readPackageVersion('node_modules/yuzuha/package.json', 'unknown'),
    node: runtimeVersion(),
    cwd,
    ai: {
      enabled: ai.enabled,
      accounts: ai.accounts,
      providerLabel: ai.providerLabel,
      models: ai.models,
      tavilyKeys: ai.tavilyKeys,
      ...(ai.error ? { error: ai.error } : {}),
    },
    dashboard: readDashboardSummary(),
    compactCommands: true,
  };
  return formatBanner(panel, colorEnabled());
}

async function runStatus(root: string): Promise<void> {
  const envResult = await loadDotEnv(root);
  if (envResult.error) {
    emit('erro', `não deu para ler o .env: ${explain(envResult.error)}`);
    process.exitCode = 1;
    return;
  }

  let configFile: string | null = null;
  let configError: string | undefined;
  let commandsDir = './commands';
  let commandsPath = resolve(root, 'commands');

  try {
    const loaded = await readConfig(root);
    configFile = loaded.configFile;
    commandsDir = loaded.commandsDir;
    commandsPath = loaded.commandsPath;
  } catch (error) {
    configError = explain(error);
    process.exitCode = 1;
  }

  let visibleCount = 0;
  let hiddenCount = 0;
  let byCategory: { label: string; count: number }[] | undefined;
  let commandsError: string | undefined;

  try {
    const commands = await loadCommands(commandsPath);
    const visible = commands.filter((command) => !command.hidden);
    visibleCount = visible.length;
    hiddenCount = commands.length - visibleCount;
    byCategory = groupCommandsByCategory(visible.map((command) => ({ name: command.name }))).map((group) => ({
      label: group.label,
      count: group.commands.length,
    }));
  } catch (error) {
    commandsError = explain(error);
    process.exitCode = 1;
  }

  const report: StatusReport = {
    version: readPackageVersion('package.json', 'unknown'),
    yuzuha: readPackageVersion('node_modules/yuzuha/package.json', 'unknown'),
    node: runtimeVersion(),
    cwd: root,
    envFile: envResult.loaded,
    configFile,
    ...(configError ? { configError } : {}),
    prefix: prefix(),
    botTokenConfigured: Boolean(process.env.FLUXER_BOT_TOKEN?.trim()),
    commands: {
      path: commandsDir,
      total: visibleCount,
      hidden: hiddenCount,
      ...(byCategory ? { byCategory } : {}),
      ...(commandsError ? { error: commandsError } : {}),
    },
    ai: readAiSummary(),
    dashboard: readDashboardSummary(),
  };

  console.log(formatStatusReport(report, colorEnabled()));
}

async function runCommands(root: string): Promise<void> {
  const envResult = await loadDotEnv(root);
  if (envResult.error) {
    emit('erro', `não deu para ler o .env: ${explain(envResult.error)}`);
    process.exitCode = 1;
    return;
  }

  const { commandsPath } = await readConfig(root);
  const loaded = await loadCommands(commandsPath);
  const catalog: PanelCommand[] = loaded
    .filter((command) => !command.hidden)
    .map((command) => ({
      name: command.name,
      ...(command.description ? { description: command.description } : {}),
      ...(command.aliases && command.aliases.length > 0 ? { aliases: [...command.aliases] } : {}),
    }));

  console.log(formatCommandCatalog(catalog, prefix(), colorEnabled()));
}

async function main(): Promise<void> {
  process.on('unhandledRejection', (error: unknown) => emit('erro', explain(error)));
  let shutdown: () => Promise<void> = () => Promise.resolve();
  process.on('uncaughtException', (error: unknown) => {
    emit('erro', explain(error));
    void shutdown().finally(() => process.exit(1));
  });
  process.stdout.on('error', () => undefined);

  const args = process.argv.slice(2);
  const mode = args[0];
  if (args.length === 1 && (mode === '--help' || mode === '-h')) {
    console.log(usage());
    return;
  }
  if (args.length === 1 && (mode === '--version' || mode === '-v')) {
    console.log(`ace ${readPackageVersion('package.json', 'unknown')}`);
    return;
  }
  const root = process.cwd();
  if (args.length === 1 && (mode === 'status' || mode === 'info')) {
    await runStatus(root);
    return;
  }
  if (args.length === 1 && (mode === 'commands' || mode === 'comandos')) {
    await runCommands(root);
    return;
  }
  if (args.length !== 1 || (mode !== 'dev' && mode !== 'start')) {
    const flag = args.find((arg) => arg.startsWith('-'));
    if (flag) emit('erro', `flag desconhecida: ${flag}`);
    else if (args.length) emit('erro', `comando desconhecido: ${args.join(' ')}`);
    console.error(usage());
    process.exitCode = 1;
    return;
  }
  const shellEnv = new Set(Object.keys(process.env));
  const file = mode === 'dev' ? '.env.canary' : '.env';
  const envResult = await loadDotEnv(root, file);
  if (envResult.error) {
    emit('erro', `não deu para ler o ${file}: ${explain(envResult.error)}`);
    process.exitCode = 1;
    return;
  }
  const { config, commandsPath } = await readConfig(root);
  let instanceLock: InstanceLockHandle | undefined;
  try {
    instanceLock = await acquireInstanceLock();
  } catch (error) {
    emit('erro', explain(error));
    process.exitCode = 1;
    return;
  }
  let shown = false;
  let closing = false;
  const logger = SDK.createLogger({
    level: 'warn',
    sink(level, message, fields) {
      if (message === 'gateway error') return;
      let extra = '';
      if (fields) {
        for (const key in fields) {
          if (!Object.hasOwn(fields, key)) continue;
          const value = fields[key];
          extra += `${extra ? ' ' : '  '}${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`;
        }
      }
      emit(level === 'error' ? 'erro' : 'sdk', `${message}${extra}`);
    },
  });
  let reported: unknown;
  let reportedDetail = '';
  const bot = new Yuzuha({
    ...config,
    emoji,
    clientOptions: { ...config.clientOptions, logger },
    onError(error, ctx, info) {
      if (closing) return config.onError?.(error, ctx, info);
      const gateway = gatewayDetail(error);
      const detail = gateway ?? `${ctx?.command?.name ? `${prefix()}${ctx.command.name}  ` : ''}${explain(error)}`;
      reported = error;
      reportedDetail = detail;
      emit(gateway ? 'gateway' : 'erro', detail);
      return config.onError?.(error, ctx, info);
    },
    onCommand(ctx, outcome) {
      if (outcome === 'success') track(ctx.guildID, 'commands');
      if (outcome === 'success' || outcome === 'guarded') {
        const state = outcome === 'success' ? 'ok' : 'bloqueado';
        const measured = consumeCommandMeasurement(ctx.message.id, ctx.message.content ?? '');
        logInteraction({
          label: 'comando',
          name: `${prefix()}${ctx.command.name}`,
          status: state,
          ms: measured.ms,
          inputBytes: measured.inputBytes,
          outputBytes: measured.outputBytes,
          ...(ctx.authorName ? { author: ctx.authorName } : {}),
        });
      }
      return config.onCommand?.(ctx, outcome);
    },
  });
  bot.use(createCommandMetricsMiddleware());
  const show = () => {
    if (shown || closing) return;
    const text = banner(bot, mode, root);
    console.log(text);
    shown = true;
  };
  const onDisconnect = (shardId: number, code: number) => {
    if (closing || code === 1000) return;
    const gloss = closeGloss[code];
    emit('gateway', `shard ${shardId} caiu (${code}${gloss ? `, ${gloss}` : ''}).`);
  };
  const onResume = (shardId: number) => {
    if (!closing) emit('gateway', `shard ${shardId} retomou.`);
  };
  bot.on(SDK.Events.Ready, show);
  bot.on(SDK.Events.ShardDisconnect, onDisconnect);
  bot.on(SDK.Events.ShardResumed, onResume);

  let watcher: { close(): Promise<void> } | undefined;
  let stop: Promise<void> | undefined;
  const onSignal = () => {
    void shutdown().catch((error: unknown) => {
      emit('erro', explain(error));
      process.exitCode = 1;
    });
  };
  shutdown = () => {
    stop ??= (async () => {
      closing = true;
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
      bot.off(SDK.Events.Ready, show);
      bot.off(SDK.Events.ShardDisconnect, onDisconnect);
      bot.off(SDK.Events.ShardResumed, onResume);
      emit('saindo', 'encerrando');
      stopNewbieRoleSweeper();
      await stopActivityRoles();
      await stopGuildMetrics();
      await flushGuildLogsAudit().catch(() => {});
      await stopDashboardApi();
      await watcher?.close();
      try {
        await bot.destroy({ timeoutMs: 5_000 });
      } finally {
        try {
          await bot.options.store?.close?.();
        } finally {
          /* @external Em SIGKILL isto não roda; na próxima subida o PID morto é detectado e o lock obsoleto é substituído pelo acquireInstanceLock. */
          await instanceLock?.release();
        }
      }
    })();
    return stop;
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    await config.setup?.(bot);
    if (stop) {
      await stop;
      return;
    }
    await bot.load(commandsPath, false);
    if (stop) {
      await stop;
      return;
    }
    console.log(formatConnecting(mode, colorEnabled()));
    await bot.login();
    if (stop) {
      await stop;
      return;
    }
    startDashboardApi(createDashboardBridge(bot));
    show();
    if (mode === 'dev') watcher = watchProject(root, commandsPath, (files) => applyChanges(root, bot, commandsPath, shellEnv, files));
    if (mode === 'start' && process.env.AUTO_UPDATE === '1') {
      watchDeploys(() => {
        emit('deploy', 'commit novo no main. Reiniciando pra puxar.');
        void shutdown().finally(() => process.exit(1));
      });
    }
  } catch (error) {
    if (stop) {
      await stop;
      return;
    }
    stopNewbieRoleSweeper();
    await stopActivityRoles();
    await stopGuildMetrics();
    await stopDashboardApi();
    await bot.destroy().catch(() => undefined);
    await instanceLock?.release().catch(() => undefined);
    const detail = explain(error);
    // @external O await bot.destroy() drena os reports do gateway — é o que faz a identidade bater.
    if (error === reported || detail === reportedDetail || gatewayDetail(error) === reportedDetail) {
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

main().catch((error: unknown) => {
  emit('erro', explain(error));
  process.exitCode = 1;
});
