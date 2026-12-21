import { brand } from './brand.js';

export type PanelCommand = { name: string; description?: string; aliases?: string[] };

export type PanelAi = {
  enabled: boolean;
  accounts: number;
  providerLabel?: string;
  models: {
    ultraFast: string;
    fast: string;
    deep: string;
    classifier?: string;
  };
  tavilyKeys: number;
  providers?: string;
  error?: string;
};

export type PanelDashboard = {
  enabled: boolean;
  port: number;
  oauthConfigured: boolean;
};

export type Panel = {
  mode: 'dev' | 'start';
  displayName: string;
  username: string;
  id: string;
  prefix: string;
  guilds: number;
  ping: number | null;
  commands: PanelCommand[];
  version: string;
  yuzuha: string;
  node: string;
  cwd: string;
  ai?: PanelAi;
  dashboard?: PanelDashboard;
  compactCommands?: boolean;
};

export type StatusReport = {
  version: string;
  yuzuha: string;
  node: string;
  cwd: string;
  envFile: boolean;
  configFile: string | null;
  configError?: string;
  prefix: string;
  botTokenConfigured: boolean;
  commands: {
    path: string;
    total: number;
    hidden: number;
    byCategory?: readonly { readonly label: string; readonly count: number }[];
    error?: string;
  };
  ai: PanelAi & {
    gatewayConfigured?: boolean;
    brapiConfigured?: boolean;
    classifierEnabled?: boolean;
  };
  dashboard: PanelDashboard;
};

export type CommandCategoryGroup = {
  readonly label: string;
  readonly commands: readonly PanelCommand[];
};

const COMMAND_CATEGORIES: readonly { readonly label: string; readonly names: readonly string[] }[] = [
  { label: 'Moderação', names: ['kick', 'ban', 'softban', 'lock', 'unlock', 'clear', 'purge', 'timeout', 'unban'] },
  { label: 'Servidor', names: ['cargo', 'canal', 'servidor', 'private', 'unprivate', 'description'] },
  { label: 'Configuração', names: ['setprefix', 'novato', 'beta'] },
  { label: 'Informações', names: ['ping', 'uptime', 'changelog', 'ajuda'] },
  { label: 'Utilidades', names: ['avatar', 'userbanner', 'guildicon', 'guildbanner', 'emojilist', 'emojidump', 'stickerdump', 'userinfo', 'guildinfo'] },
];

const ROW_LABEL_WIDTH = 15;
const MAX_CATALOG_ALIASES = 5;

function channel(hex: number): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return `${r};${g};${b}`;
}

const CHIP_OPEN = `\x1b[48;2;${channel(brand.primary)}m\x1b[38;2;${channel(brand.background)}m\x1b[1m `;
const CHIP_CLOSE = ' \x1b[0m';

function paint(enabled: boolean, open: string, text: string): string {
  if (!enabled) return text;
  return `\x1b[${open}m${text}\x1b[0m`;
}

function dim(enabled: boolean, text: string): string {
  return paint(enabled, '2', text);
}

function chip(enabled: boolean, text: string): string {
  if (!enabled) return `[${text}]`;
  return `${CHIP_OPEN}${text}${CHIP_CLOSE}`;
}

function bold(enabled: boolean, text: string): string {
  return paint(enabled, '1', text);
}

function dot(enabled: boolean, state: 'ok' | 'off' | 'error'): string {
  if (state === 'ok') return paint(enabled, '32', '●');
  if (state === 'error') return paint(enabled, '31', '●');
  return dim(enabled, '○');
}

function row(enabled: boolean, label: string, value: string): string {
  return `${dim(enabled, label.padEnd(ROW_LABEL_WIDTH))}${value}`;
}

function rule(enabled: boolean): string {
  const columns = process.stdout.columns;
  const width = columns !== undefined && columns > 0 ? Math.min(56, columns) : 56;
  return dim(enabled, '─'.repeat(width));
}

function clampCwd(cwd: string): string {
  const columns = process.stdout.columns;
  return columns !== undefined && columns > 0 && cwd.length > columns ? `${cwd.slice(0, columns - 1)}…` : cwd;
}

export function groupCommandsByCategory(commands: readonly PanelCommand[]): CommandCategoryGroup[] {
  const valid = commands.filter((command) => Boolean(command.name));
  const byName = new Map<string, PanelCommand>();
  for (let i = 0; i < valid.length; i += 1) {
    const command = valid[i]!;
    if (!byName.has(command.name)) byName.set(command.name, command);
  }

  const assigned = new Set<string>();
  const groups: CommandCategoryGroup[] = [];

  for (let i = 0; i < COMMAND_CATEGORIES.length; i += 1) {
    const category = COMMAND_CATEGORIES[i]!;
    const matched: PanelCommand[] = [];
    for (let j = 0; j < category.names.length; j += 1) {
      const command = byName.get(category.names[j]!);
      if (!command) continue;
      assigned.add(command.name);
      matched.push(command);
    }
    if (matched.length > 0) {
      matched.sort((a, b) => a.name.localeCompare(b.name));
      groups.push({ label: category.label, commands: matched });
    }
  }

  const others: PanelCommand[] = [];
  for (const [name, command] of byName) {
    if (!assigned.has(name)) others.push(command);
  }
  if (others.length > 0) {
    others.sort((a, b) => a.name.localeCompare(b.name));
    groups.push({ label: 'Outros', commands: others });
  }

  return groups;
}

function wrapList(
  items: readonly string[],
  firstPrefix: string,
  firstPrefixWidth: number,
  continuationIndent: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = '';
  let isFirst = true;

  for (let i = 0; i < items.length; i += 1) {
    const token = i < items.length - 1 ? `${items[i]!},` : items[i]!;
    const leadWidth = isFirst ? firstPrefixWidth : continuationIndent.length;
    if (!current) {
      current = token;
    } else if (leadWidth + current.length + 1 + token.length <= maxWidth) {
      current = `${current} ${token}`;
    } else {
      lines.push(`${isFirst ? firstPrefix : continuationIndent}${current}`);
      isFirst = false;
      current = token;
    }
  }
  if (current) {
    lines.push(`${isFirst ? firstPrefix : continuationIndent}${current}`);
  }
  return lines;
}

function compactCommandBlock(panel: Panel, color: boolean): string[] {
  const groups = groupCommandsByCategory(panel.commands);
  if (groups.length === 0) return [dim(color, '  nenhum')];

  const labels = groups.map((group) => `${group.label} (${group.commands.length})`);
  let width = 16;
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i]!.length > width) width = labels[i]!.length;
  }

  const columns = process.stdout.columns;
  const maxWidth = columns !== undefined && columns > 0 ? Math.max(40, Math.min(88, columns)) : 80;
  const leadWidth = 2 + width + 2;
  const continuationIndent = ' '.repeat(leadWidth);
  const lines: string[] = [];

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i]!;
    const firstPrefix = `  ${dim(color, labels[i]!.padEnd(width))}  `;
    const items = group.commands.map((command) => `${panel.prefix}${command.name}`);
    lines.push(...wrapList(items, firstPrefix, leadWidth, continuationIndent, maxWidth));
  }
  return lines;
}

function commandBlock(panel: Panel, color: boolean): string[] {
  const commands = panel.commands.filter((command) => command.name).sort((a, b) => a.name.localeCompare(b.name));
  if (commands.length === 0) return [dim(color, '  nenhum')];
  let width = 0;
  for (let i = 0; i < commands.length; i += 1) {
    const len = panel.prefix.length + commands[i]!.name.length;
    if (len > width) width = len;
  }
  const aliasIndent = ' '.repeat(width + 4);
  const lines: string[] = [];
  for (let i = 0; i < commands.length; i += 1) {
    const command = commands[i]!;
    const label = `${panel.prefix}${command.name}`.padEnd(width);
    const description = command.description ?? '';
    lines.push(`  ${label}  ${description}`.trimEnd());
    const aliases = command.aliases?.filter(Boolean);
    if (aliases && aliases.length > 0) {
      lines.push(dim(color, `${aliasIndent}${aliases.join(', ')}`));
    }
  }
  return lines;
}

function aiSection(
  ai: PanelAi,
  color: boolean,
  extra?: { gatewayConfigured?: boolean; brapiConfigured?: boolean; classifierEnabled?: boolean },
): string[] {
  const lines: string[] = [bold(color, 'Agente IA')];
  if (ai.error) {
    lines.push(row(color, 'status', `${dot(color, 'error')} erro de credenciais`));
    lines.push(row(color, 'detalhe', paint(color, '31', ai.error)));
    return lines;
  }
  if (!ai.enabled) {
    const reason = ai.accounts === 0 ? 'sem credenciais de IA' : 'ACE_AI_ENABLED=0';
    lines.push(row(color, 'status', `${dot(color, 'off')} desligado (${reason})`));
    return lines;
  }
  const providerLabel = ai.providerLabel ?? 'Cloudflare';
  const acctLabel = `${ai.accounts} ${ai.accounts === 1 ? 'credencial' : 'credenciais'} ${providerLabel}`;
  lines.push(row(color, 'status', `${dot(color, 'ok')} ativo · ${acctLabel}`));
  const profileModels = [...new Set([ai.models.ultraFast, ai.models.fast, ai.models.deep])];
  const modelLabel = profileModels.length === 1 ? `${profileModels[0]} em todos os perfis` : profileModels.join(' · ');
  lines.push(row(color, 'modelos', modelLabel));
  if (extra?.classifierEnabled === false) {
    lines.push(row(color, 'classificador', `${dot(color, 'off')} desligado`));
  } else if (ai.models.classifier) {
    lines.push(row(color, 'classificador', `${dot(color, 'ok')} ${ai.models.classifier}`));
  }
  const webSearch = ai.tavilyKeys > 0
    ? `${dot(color, 'ok')} Tavily (${ai.tavilyKeys} ${ai.tavilyKeys === 1 ? 'chave' : 'chaves'})`
    : `${dot(color, 'off')} desligada (sem TAVILY_API_KEY)`;
  lines.push(row(color, 'busca web', webSearch));
  if (extra) {
    const extras: string[] = [];
    if (extra.gatewayConfigured) extras.push('AI Gateway');
    if (extra.brapiConfigured) extras.push('BRAPI_TOKEN');
    if (extras.length > 0) {
      lines.push(row(color, 'extras', `${dot(color, 'ok')} ${extras.join(' · ')}`));
    }
  }
  return lines;
}

function dashboardSection(dashboard: PanelDashboard, color: boolean): string[] {
  const lines: string[] = [bold(color, 'Painel Web')];
  if (!dashboard.enabled) {
    lines.push(row(color, 'status', `${dot(color, 'off')} desligado (ACE_DASHBOARD_ENABLED=0)`));
    return lines;
  }
  lines.push(row(color, 'status', `${dot(color, 'ok')} ativo · http://127.0.0.1:${dashboard.port}`));
  const oauth = dashboard.oauthConfigured
    ? `${dot(color, 'ok')} OAuth2 pronto`
    : `${dot(color, 'off')} sem FLUXER_CLIENT_SECRET`;
  lines.push(row(color, 'autenticação', oauth));
  return lines;
}

export function formatConnecting(mode: 'dev' | 'start', color: boolean): string {
  return `${chip(color, 'ACE')}  ${dim(color, mode.toUpperCase())}  conectando ao Fluxer`;
}

export function formatBanner(panel: Panel, color: boolean): string {
  const who = panel.displayName === panel.username ? panel.displayName : `${panel.displayName}  ${dim(color, `@${panel.username}`)}`;
  const count = panel.commands.filter((command) => command.name).length;
  const cwd = clampCwd(panel.cwd);
  const watch = panel.mode === 'dev'
    ? (panel.compactCommands
      ? 'comandos, IA, moderação, utilidades, marca e PREFIX'
      : 'comandos, menção, prefixo, marca, cargo, kick/ban e PREFIX')
    : 'desligado (npm run dev)';

  const sections: string[] = [
    `${chip(color, 'ACE')}  ${dim(color, panel.mode.toUpperCase())}`,
    rule(color),
    '',
    bold(color, 'Conta'),
    row(color, 'conta', who),
    row(color, 'id', panel.id || 'ainda sem id'),
    row(color, 'prefixo', panel.prefix),
    row(color, 'servidores', String(panel.guilds)),
    row(color, 'latência', panel.ping !== null && panel.ping > 0 ? `${Math.round(panel.ping)} ms` : 'sem amostra'),
    row(color, 'menção', `só no @${panel.username} direto`),
  ];

  if (panel.ai) {
    sections.push('', ...aiSection(panel.ai, color));
  }
  if (panel.dashboard) {
    sections.push('', ...dashboardSection(panel.dashboard, color));
  }

  sections.push(
    '',
    bold(color, `Comandos (${count})`),
    ...(panel.compactCommands ? compactCommandBlock(panel, color) : commandBlock(panel, color)),
    '',
    bold(color, 'Recarga'),
    row(color, 'ao vivo', watch),
    row(color, 'reinicia', 'yuzuha.config.ts, a cli e o token'),
    '',
    rule(color),
    dim(color, `ace ${panel.version}   yuzuha ${panel.yuzuha}   runtime ${panel.node}`),
    dim(color, cwd),
  );

  return sections.join('\n');
}

export function formatStatusReport(report: StatusReport, color: boolean): string {
  const cwd = clampCwd(report.cwd);
  const envRow = report.envFile
    ? `${dot(color, 'ok')} .env carregado`
    : `${dot(color, 'off')} .env não encontrado`;
  const configRow = report.configError
    ? `${dot(color, 'error')} ${paint(color, '31', report.configError)}`
    : report.configFile
      ? `${dot(color, 'ok')} ${report.configFile}`
      : `${dot(color, 'error')} arquivo de configuração ausente`;
  const tokenRow = report.botTokenConfigured
    ? `${dot(color, 'ok')} FLUXER_BOT_TOKEN configurado`
    : `${dot(color, 'error')} FLUXER_BOT_TOKEN ausente`;

  const commandLines: string[] = [
    bold(color, 'Comandos'),
    row(color, 'pasta', report.commands.path),
  ];
  if (report.commands.error) {
    commandLines.push(row(color, 'status', `${dot(color, 'error')} ${paint(color, '31', report.commands.error)}`));
  } else {
    const visibleText = `${report.commands.total} ${report.commands.total === 1 ? 'visível' : 'visíveis'}`;
    const hiddenText = report.commands.hidden > 0
      ? ` · ${report.commands.hidden} ${report.commands.hidden === 1 ? 'oculto' : 'ocultos'}`
      : '';
    const dotState = report.commands.total > 0 ? 'ok' : 'off';
    commandLines.push(row(color, 'total', `${dot(color, dotState)} ${visibleText}${hiddenText}`));
    if (report.commands.byCategory && report.commands.byCategory.length > 0) {
      const summary = report.commands.byCategory.map((category) => `${category.label} (${category.count})`).join(' · ');
      commandLines.push(row(color, 'categorias', summary));
    }
  }

  return [
    `${chip(color, 'ACE')}  ${dim(color, 'STATUS')}`,
    rule(color),
    '',
    bold(color, 'Ambiente'),
    row(color, 'env', envRow),
    row(color, 'config', configRow),
    row(color, 'prefixo', report.prefix),
    row(color, 'token bot', tokenRow),
    '',
    ...commandLines,
    '',
    ...aiSection(report.ai, color, {
      ...(report.ai.gatewayConfigured !== undefined ? { gatewayConfigured: report.ai.gatewayConfigured } : {}),
      ...(report.ai.brapiConfigured !== undefined ? { brapiConfigured: report.ai.brapiConfigured } : {}),
      ...(report.ai.classifierEnabled !== undefined ? { classifierEnabled: report.ai.classifierEnabled } : {}),
    }),
    '',
    ...dashboardSection(report.dashboard, color),
    '',
    rule(color),
    dim(color, `ace ${report.version}   yuzuha ${report.yuzuha}   runtime ${report.node}`),
    dim(color, cwd),
  ].join('\n');
}

export function formatCommandCatalog(
  commands: readonly PanelCommand[],
  commandPrefix: string,
  color: boolean,
): string {
  const groups = groupCommandsByCategory(commands);
  const total = groups.reduce((sum, group) => sum + group.commands.length, 0);
  const lines: string[] = [
    `${chip(color, 'ACE')}  ${dim(color, 'COMANDOS')}  ${total} ${total === 1 ? 'comando' : 'comandos'} · prefixo ${bold(color, commandPrefix)}`,
    rule(color),
  ];

  if (total === 0) {
    lines.push('', dim(color, '  nenhum comando encontrado'));
    return lines.join('\n');
  }

  let width = 0;
  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i]!;
    for (let j = 0; j < group.commands.length; j += 1) {
      const len = commandPrefix.length + group.commands[j]!.name.length;
      if (len > width) width = len;
    }
  }
  const aliasIndent = ' '.repeat(width + 4);

  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i]!;
    lines.push('', bold(color, `${group.label} (${group.commands.length})`));
    for (let j = 0; j < group.commands.length; j += 1) {
      const command = group.commands[j]!;
      const label = `${commandPrefix}${command.name}`.padEnd(width);
      const description = command.description ?? '';
      lines.push(`  ${paint(color, '36', label)}  ${description}`.trimEnd());
      const aliases = command.aliases?.filter(Boolean) ?? [];
      if (aliases.length > 0) {
        const shown = aliases.slice(0, MAX_CATALOG_ALIASES).join(', ');
        const overflow = aliases.length > MAX_CATALOG_ALIASES ? ` (+${aliases.length - MAX_CATALOG_ALIASES})` : '';
        lines.push(dim(color, `${aliasIndent}aliases: ${shown}${overflow}`));
      }
    }
  }

  return lines.join('\n');
}

const LABEL_WIDTH = 10;
const DEFAULT_TIME_PAD = ' '.repeat(8 + 2 + LABEL_WIDTH);
const LABEL_SGR: Record<string, string> = {
  erro: '31',
  gateway: '33',
  saindo: '33',
  'ia:warn': '33',
  ia: '36',
  'ia:tool': '34',
  comando: '36',
  mencao: '32',
  autorole: '32',
  reacao: '32',
  novato: '32',
  logs: '35',
  painel: '36',
  reload: '32',
  deploy: '33',
  env: '34',
  sdk: '33',
};

export function formatLine(time: string, label: string, detail: string, color: boolean): string {
  const pad = time.length === 8 ? DEFAULT_TIME_PAD : ' '.repeat(time.length + 2 + LABEL_WIDTH);
  const body = detail.split('\n').map((line, index) => (index === 0 ? line : `${pad}${line}`)).join('\n');
  const tag = label.slice(0, LABEL_WIDTH).padEnd(LABEL_WIDTH);
  const sgr = LABEL_SGR[label];
  return `${dim(color, time)}  ${sgr ? paint(color, sgr, tag) : tag}${body}`;
}

export function useColor(stream: { isTTY?: boolean }, env: NodeJS.ProcessEnv): boolean {
  if (env.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== '0' && env.FORCE_COLOR !== 'false';
  if (env.NO_COLOR !== undefined) return false;
  return Boolean(stream.isTTY);
}
