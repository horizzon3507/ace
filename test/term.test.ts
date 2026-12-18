import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBanner,
  formatCommandCatalog,
  formatConnecting,
  formatLine,
  formatStatusReport,
  useColor,
  type Panel,
  type StatusReport,
} from '../src/term.js';

const panel: Panel = {
  mode: 'dev',
  displayName: 'Ace',
  username: 'Ace',
  id: '1565400101596172288',
  prefix: 'a.',
  guilds: 2,
  ping: 0,
  commands: [
    { name: 'ping', description: 'Latência do Ace.' },
    { name: 'hello', description: 'Cumprimenta alguém.', aliases: ['oi'] },
  ],
  version: '0.1.0',
  yuzuha: '0.1.7',
  node: 'v22.13.0',
  cwd: '/tmp/ace',
};

test('o painel lista conta, comandos e o que recarrega', () => {
  const text = formatBanner(panel, false);
  assert.match(text, /\[ACE\] {2}DEV/);
  assert.match(text, /1565400101596172288/);
  assert.match(text, /prefixo\s+a\./);
  assert.match(text, /servidores\s+2/);
  assert.match(text, /sem amostra/);
  assert.match(text, /Comandos \(2\)/);
  assert.match(text, /a\.hello {2}Cumprimenta alguém\.\n {11}oi/);
  assert.match(text, /a\.ping\s+Latência do Ace\./);
  assert.match(text, /comandos, menção, prefixo, marca, cargo, kick\/ban e PREFIX/);
  assert.match(text, /yuzuha.config.ts, a cli e o token/);
  assert.match(text, /ace 0\.1\.0 {3}yuzuha 0\.1\.7 {3}runtime v22\.13\.0/);
  assert.equal(text.indexOf('a.hello'), text.lastIndexOf('a.hello'));
  assert.ok(text.indexOf('a.hello') < text.indexOf('a.ping'));
  assert.equal(text.includes('\x1b['), false);
  assert.match(formatBanner({ ...panel, mode: 'start' }, false), /desligado \(bun run dev\)/);
  assert.match(formatConnecting('dev', false), /\[ACE\] {2}DEV {2}conectando ao Fluxer/);
});

test('a marca usa o cornflower com texto escuro, e NO_COLOR desliga a cor', () => {
  const marked = formatConnecting('dev', true);
  assert.match(marked, /\x1b\[48;2;100;141;229m/);
  assert.match(marked, /\x1b\[38;2;23;23;23m/);
  assert.equal(formatConnecting('dev', false).includes('\x1b['), false);
  assert.equal(useColor({ isTTY: true }, {}), true);
  assert.equal(useColor({ isTTY: true }, { NO_COLOR: '' }), false);
  assert.equal(useColor({ isTTY: false }, {}), false);
  const line = formatLine('10:00:00', 'erro', 'primeira\nsegunda', false);
  assert.match(line, /^10:00:00 {2}erro {6}primeira\n {20}segunda$/);
});

test('FORCE_COLOR vence o TTY e 0/false desliga', () => {
  assert.equal(useColor({ isTTY: false }, { FORCE_COLOR: '1' }), true);
  assert.equal(useColor({ isTTY: true }, { FORCE_COLOR: '0' }), false);
  assert.equal(useColor({ isTTY: true }, { FORCE_COLOR: 'false' }), false);
  assert.equal(useColor({ isTTY: true }, { FORCE_COLOR: '1', NO_COLOR: '1' }), true);
});

test('labels de erro e gateway ganham cor própria', () => {
  assert.match(formatLine('10:00:00', 'erro', 'falhou', true), /\x1b\[31merro {6}/);
  assert.match(formatLine('10:00:00', 'gateway', 'caiu', true), /\x1b\[33mgateway {3}/);
  assert.match(formatLine('10:00:00', 'saindo', 'tchau', true), /\x1b\[33msaindo {4}/);
  assert.doesNotMatch(formatLine('10:00:00', 'env', 'ok', true), /\x1b\[3[13]menv/);
});

test('label maior que a coluna é truncada sem desalinhar', () => {
  const line = formatLine('10:00:00', 'rotulomuitolongo', 'detalhe', false);
  assert.match(line, /^10:00:00 {2}rotulomuitdetalhe$/);
});

test('latência aparece arredondada no painel', () => {
  assert.match(formatBanner({ ...panel, ping: 42.7 }, false), /latência\s+43 ms/);
});


test('painel sem comandos exibe nenhum e trunca cwd longo quando terminal e estreito', (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(process.stdout, 'columns');
  Object.defineProperty(process.stdout, 'columns', { value: 10, configurable: true });
  t.after(() => {
    if (descriptor) Object.defineProperty(process.stdout, 'columns', descriptor);
    else delete (process.stdout as { columns?: number }).columns;
  });

  const text = formatBanner({ ...panel, commands: [], cwd: '/caminho/muito/comprido/para/caber' }, false);
  assert.match(text, /Comandos \(0\)\n  nenhum/);
  assert.match(text, /\/caminho\/…$/);
});

test('painel compacto agrupa comandos por categoria e mostra Agente IA e Painel Web', () => {
  const richPanel: Panel = {
    ...panel,
    compactCommands: true,
    commands: [
      { name: 'ban', description: 'Bane.' },
      { name: 'kick', description: 'Expulsa.' },
      { name: 'ping', description: 'Latência.' },
      { name: 'avatar', description: 'Avatar.' },
      { name: 'customcmd', description: 'Custom.' },
    ],
    ai: {
      enabled: true,
      accounts: 2,
      providerLabel: 'Groq + NVIDIA NIM',
      models: {
        ultraFast: 'gemma-4-26b-a4b-it',
        fast: 'glm-4.7-flash',
        deep: 'gpt-oss-120b',
        classifier: 'clef-flash',
      },
      tavilyKeys: 2,
    },
    dashboard: {
      enabled: true,
      port: 3480,
      oauthConfigured: true,
    },
  };

  const plain = formatBanner(richPanel, false);
  assert.equal(plain.includes('\x1b['), false);
  assert.match(plain, /Agente IA/);
  assert.match(plain, /● ativo · 2 credenciais Groq \+ NVIDIA NIM/);
  assert.match(plain, /gemma-4-26b-a4b-it · glm-4\.7-flash · gpt-oss-120b/);
  assert.match(plain, /classificador\s+● clef-flash/);
  assert.match(plain, /● Tavily \(2 chaves\)/);
  assert.match(plain, /Painel Web/);
  assert.match(plain, /● ativo · http:\/\/127\.0\.0\.1:3480/);
  assert.match(plain, /● OAuth2 pronto/);
  assert.match(plain, /Moderação \(2\)\s+a\.ban, a\.kick/);
  assert.match(plain, /Informações \(1\)\s+a\.ping/);
  assert.match(plain, /Utilidades \(1\)\s+a\.avatar/);
  assert.match(plain, /Outros \(1\)\s+a\.customcmd/);
  assert.match(plain, /comandos, IA, moderação, utilidades, marca e PREFIX/);

  const colored = formatBanner(richPanel, true);
  assert.match(colored, /\x1b\[32m●\x1b\[0m/);

  const errored = formatBanner({
    ...richPanel,
    ai: { ...richPanel.ai!, enabled: false, error: 'CF_ACCOUNT_ID (2) e CF_API_TOKEN (1) não batem.' },
    dashboard: { enabled: true, port: 4000, oauthConfigured: false },
  }, true);
  assert.match(errored, /\x1b\[31m●\x1b\[0m erro de credenciais/);
  assert.match(errored, /CF_ACCOUNT_ID \(2\) e CF_API_TOKEN \(1\)/);
  assert.match(errored, /http:\/\/127\.0\.0\.1:4000/);
  assert.match(errored, /\x1b\[2m○\x1b\[0m sem FLUXER_CLIENT_SECRET/);

  const disabled = formatBanner({
    ...richPanel,
    ai: { ...richPanel.ai!, enabled: false, accounts: 0 },
    dashboard: { enabled: false, port: 3480, oauthConfigured: false },
  }, false);
  assert.match(disabled, /○ desligado \(sem credenciais de IA\)/);
  assert.match(disabled, /○ desligado \(ACE_DASHBOARD_ENABLED=0\)/);
});

test('novos canais de log ganham cores dedicadas', () => {
  assert.match(formatLine('10:00:00', 'novato', 'ok', true), /\x1b\[32mnovato {4}/);
  assert.match(formatLine('10:00:00', 'logs', 'ok', true), /\x1b\[35mlogs {6}/);
  assert.match(formatLine('10:00:00', 'painel', 'ok', true), /\x1b\[36mpainel {4}/);
  assert.match(formatLine('10:00:00', 'reload', 'ok', true), /\x1b\[32mreload {4}/);
  assert.match(formatLine('10:00:00', 'deploy', 'ok', true), /\x1b\[33mdeploy {4}/);
  assert.match(formatLine('10:00:00', 'env', 'ok', true), /\x1b\[34menv {7}/);
  assert.match(formatLine('10:00:00', 'sdk', 'ok', true), /\x1b\[33msdk {7}/);
});

test('formatStatusReport resume ambiente, comandos, IA e painel sem vazar segredos', () => {
  const report: StatusReport = {
    version: '1.0.0-canary.0',
    yuzuha: '0.8.0',
    node: 'v22.21.0',
    cwd: '/tmp/ace',
    envFile: true,
    configFile: 'yuzuha.config.ts',
    prefix: 'a.',
    botTokenConfigured: true,
    commands: {
      path: './commands',
      total: 27,
      hidden: 1,
      byCategory: [
        { label: 'Moderação', count: 9 },
        { label: 'Informações', count: 11 },
        { label: 'Utilidades', count: 7 },
      ],
    },
    ai: {
      enabled: true,
      accounts: 1,
      providerLabel: 'Cloudflare',
      models: {
        ultraFast: 'gemma-4-26b-a4b-it',
        fast: 'glm-4.7-flash',
        deep: 'gpt-oss-120b',
        classifier: 'clef-flash',
      },
      tavilyKeys: 0,
      gatewayConfigured: true,
      brapiConfigured: true,
      classifierEnabled: true,
    },
    dashboard: {
      enabled: true,
      port: 3480,
      oauthConfigured: false,
    },
  };

  const text = formatStatusReport(report, false);
  assert.equal(text.includes('\x1b['), false);
  assert.match(text, /\[ACE\] {2}STATUS/);
  assert.match(text, /● \.env carregado/);
  assert.match(text, /● yuzuha\.config\.ts/);
  assert.match(text, /● FLUXER_BOT_TOKEN configurado/);
  assert.match(text, /● 27 visíveis · 1 oculto/);
  assert.match(text, /Moderação \(9\) · Informações \(11\) · Utilidades \(7\)/);
  assert.match(text, /● ativo · 1 credencial Cloudflare/);
  assert.match(text, /○ desligada \(sem TAVILY_API_KEY\)/);
  assert.match(text, /● AI Gateway · BRAPI_TOKEN/);
  assert.match(text, /● ativo · http:\/\/127\.0\.0\.1:3480/);
  assert.match(text, /○ sem FLUXER_CLIENT_SECRET/);

  const broken = formatStatusReport({
    ...report,
    envFile: false,
    configFile: null,
    configError: 'CONFIG_MISSING  arquivo ausente',
    botTokenConfigured: false,
    commands: { path: './commands', total: 0, hidden: 0, error: 'diretório inexistente' },
  }, true);
  assert.match(broken, /\x1b\[2m○\x1b\[0m \.env não encontrado/);
  assert.match(broken, /\x1b\[31m●\x1b\[0m \x1b\[31mCONFIG_MISSING/);
  assert.match(broken, /\x1b\[31m●\x1b\[0m FLUXER_BOT_TOKEN ausente/);
  assert.match(broken, /\x1b\[31mdiretório inexistente/);
});

test('formatCommandCatalog agrupa por categoria e limita lista longa de aliases', () => {
  const catalog = formatCommandCatalog([
    { name: 'ban', description: 'Bane alguém.', aliases: ['banir', 'b'] },
    {
      name: 'ajuda',
      description: 'Lista comandos.',
      aliases: ['help', 'commands', 'cmds', 'ajd', 'h', 'menu', 'socorro'],
    },
    { name: 'avatar', description: 'Mostra avatar.' },
    { name: 'extra', description: 'Outro comando.' },
  ], 'a.', false);

  assert.equal(catalog.includes('\x1b['), false);
  assert.match(catalog, /\[ACE\] {2}COMANDOS {2}4 comandos · prefixo a\./);
  assert.match(catalog, /Moderação \(1\)/);
  assert.match(catalog, /a\.ban\s+Bane alguém\./);
  assert.match(catalog, /aliases: banir, b/);
  assert.match(catalog, /Administração \(1\)/);
  assert.match(catalog, /aliases: help, commands, cmds, ajd, h \(\+2\)/);
  assert.match(catalog, /Utilidades \(1\)/);
  assert.match(catalog, /Outros \(1\)/);

  const empty = formatCommandCatalog([], 'a.', false);
  assert.match(empty, /0 comandos · prefixo a\./);
  assert.match(empty, /nenhum comando encontrado/);
});
