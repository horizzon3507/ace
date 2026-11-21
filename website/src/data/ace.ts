export type CommandCategory = "Moderação" | "Informações" | "Utilidades";
export type ModelTierTone = "accent" | "neutral" | "outline" | "success";

export type AceCommand = {
  readonly id: string;
  readonly name: string;
  readonly category: CommandCategory;
  readonly usage: string;
  readonly example: string;
  readonly description: string;
  readonly scope: "Servidor" | "Servidor e DM";
  readonly permission: string | null;
  readonly aliasesCount: number;
};

export type AiModelProfile = {
  readonly id: string;
  readonly profile: string;
  readonly model: string;
  readonly tone: ModelTierTone;
  readonly tierLabel: string;
  readonly role: string;
};

export type AiToolEntry = {
  readonly id: string;
  readonly name: string;
  readonly tone: ModelTierTone;
  readonly source: string;
  readonly summary: string;
};

export const ACE_META = {
  name: "Ace",
  version: "1.0.0-canary.0",
  defaultPrefix: "a.",
  inviteUrl:
    "https://web.fluxer.app/oauth2/authorize?client_id=1565400101596172288&scope=bot&permissions=18014398509829120",
  repoUrl: "https://github.com/horizzon3507/ace",
  licenseUrl: "https://github.com/horizzon3507/ace/blob/main/LICENSE",
  licenseName: "AGPL-3.0",
  framework: "Yuzuha 0.8",
  runtime: "Node 22.21+",
  maxConcurrentAuthors: 3,
} as const;

export const COMMAND_CATEGORIES: readonly CommandCategory[] = [
  "Moderação",
  "Informações",
  "Utilidades",
];

export const ACE_COMMANDS: readonly AceCommand[] = [
  {
    id: "kick",
    name: "a.kick",
    category: "Moderação",
    usage: "a.kick <usuário> [motivo]",
    example: "a.kick @usuario spam",
    description: "Expulsa um membro do servidor.",
    scope: "Servidor",
    permission: "Expulsar membros",
    aliasesCount: 8,
  },
  {
    id: "ban",
    name: "a.ban",
    category: "Moderação",
    usage: "a.ban <usuário> [motivo]",
    example: "a.ban @usuario spam",
    description: "Bane um membro do servidor.",
    scope: "Servidor",
    permission: "Banir membros",
    aliasesCount: 8,
  },
  {
    id: "softban",
    name: "a.softban",
    category: "Moderação",
    usage: "a.softban <usuário> [motivo]",
    example: "a.softban @usuario spam",
    description: "Expulsa um membro e limpa as mensagens recentes dele.",
    scope: "Servidor",
    permission: "Banir membros",
    aliasesCount: 8,
  },
  {
    id: "unban",
    name: "a.unban",
    category: "Moderação",
    usage: "a.unban <usuário> [motivo]",
    example: "a.unban 1234567890123",
    description: "Remove o banimento de um usuário.",
    scope: "Servidor",
    permission: "Banir membros",
    aliasesCount: 6,
  },
  {
    id: "timeout",
    name: "a.timeout",
    category: "Moderação",
    usage: "a.timeout <usuário> <duração> [motivo]",
    example: "a.timeout @usuario 10m flood",
    description: "Silencia um membro temporariamente, até 28 dias.",
    scope: "Servidor",
    permission: "Moderar membros",
    aliasesCount: 7,
  },
  {
    id: "lock",
    name: "a.lock",
    category: "Moderação",
    usage: "a.lock [canal] [motivo]",
    example: "a.lock #geral flood",
    description: "Tranca o canal para novas mensagens.",
    scope: "Servidor",
    permission: "Gerenciar cargos",
    aliasesCount: 8,
  },
  {
    id: "unlock",
    name: "a.unlock",
    category: "Moderação",
    usage: "a.unlock [canal] [motivo]",
    example: "a.unlock #geral",
    description: "Destranca o canal novamente.",
    scope: "Servidor",
    permission: "Gerenciar cargos",
    aliasesCount: 7,
  },
  {
    id: "clear",
    name: "a.clear",
    category: "Moderação",
    usage: "a.clear <n>",
    example: "a.clear 20",
    description: "Apaga as últimas mensagens do canal.",
    scope: "Servidor",
    permission: "Gerenciar mensagens",
    aliasesCount: 6,
  },
  {
    id: "purge",
    name: "a.purge",
    category: "Moderação",
    usage: "a.purge <usuário> [n]",
    example: "a.purge @usuario 25",
    description: "Apaga mensagens recentes de um membro no canal.",
    scope: "Servidor",
    permission: "Gerenciar mensagens",
    aliasesCount: 4,
  },
  {
    id: "ajuda",
    name: "a.ajuda",
    category: "Informações",
    usage: "a.ajuda [página]",
    example: "a.ajuda 2",
    description: "Lista os comandos do Ace com navegação por página.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 19,
  },
  {
    id: "ping",
    name: "a.ping",
    category: "Informações",
    usage: "a.ping",
    example: "a.ping",
    description: "Mostra a latência atual do Ace.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 20,
  },
  {
    id: "uptime",
    name: "a.uptime",
    category: "Informações",
    usage: "a.uptime",
    example: "a.uptime",
    description: "Mostra há quanto tempo o Ace está online.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 11,
  },
  {
    id: "changelog",
    name: "a.changelog",
    category: "Informações",
    usage: "a.changelog [página|versão]",
    example: "a.changelog v1.0.0-canary.0",
    description: "Mostra as notas de versão do Ace paginadas por reação.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 7,
  },
  {
    id: "userinfo",
    name: "a.userinfo",
    category: "Informações",
    usage: "a.userinfo [usuário]",
    example: "a.userinfo @usuario",
    description: "Mostra informações detalhadas de um usuário.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 7,
  },
  {
    id: "guildinfo",
    name: "a.guildinfo",
    category: "Informações",
    usage: "a.guildinfo",
    example: "a.guildinfo",
    description: "Mostra informações e contagens do servidor atual.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 6,
  },
  {
    id: "setprefix",
    name: "a.setprefix",
    category: "Informações",
    usage: "a.setprefix <prefixo|reset>",
    example: "a.setprefix !",
    description: "Troca o prefixo do Ace neste servidor.",
    scope: "Servidor",
    permission: "Gerenciar servidor",
    aliasesCount: 9,
  },
  {
    id: "autorole",
    name: "a.autorole",
    category: "Informações",
    usage: "a.autorole <all|user|app> [cargos]",
    example: "a.autorole user @Membro",
    description: "Define cargos automáticos para quem entra por tipo de conta.",
    scope: "Servidor",
    permission: "Gerenciar cargos",
    aliasesCount: 3,
  },
  {
    id: "avatar",
    name: "a.avatar",
    category: "Utilidades",
    usage: "a.avatar [usuário]",
    example: "a.avatar @usuario",
    description: "Exibe o avatar de um usuário em alta resolução.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 25,
  },
  {
    id: "userbanner",
    name: "a.userbanner",
    category: "Utilidades",
    usage: "a.userbanner [usuário]",
    example: "a.userbanner @usuario",
    description: "Exibe o banner de perfil de um usuário.",
    scope: "Servidor e DM",
    permission: null,
    aliasesCount: 18,
  },
  {
    id: "guildicon",
    name: "a.guildicon",
    category: "Utilidades",
    usage: "a.guildicon",
    example: "a.guildicon",
    description: "Exibe o ícone do servidor atual.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 30,
  },
  {
    id: "guildbanner",
    name: "a.guildbanner",
    category: "Utilidades",
    usage: "a.guildbanner",
    example: "a.guildbanner",
    description: "Exibe o banner do servidor atual.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 18,
  },
  {
    id: "emojilist",
    name: "a.emojilist",
    category: "Utilidades",
    usage: "a.emojilist",
    example: "a.emojilist",
    description: "Lista os emojis do servidor, 15 por página.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 4,
  },
  {
    id: "emojidump",
    name: "a.emojidump",
    category: "Utilidades",
    usage: "a.emojidump",
    example: "a.emojidump",
    description: "Empacota todos os emojis do servidor em um arquivo zip.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 5,
  },
  {
    id: "stickerdump",
    name: "a.stickerdump",
    category: "Utilidades",
    usage: "a.stickerdump",
    example: "a.stickerdump",
    description: "Empacota todos os stickers do servidor em um arquivo zip.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 7,
  },
  {
    id: "iddrop",
    name: "a.iddrop",
    category: "Utilidades",
    usage: "a.iddrop",
    example: "a.iddrop",
    description: "Lista todos os emojis do servidor em linha, separados por vírgula.",
    scope: "Servidor",
    permission: null,
    aliasesCount: 3,
  },
];

export const AI_MODELS: readonly AiModelProfile[] = [
  {
    id: "classifier",
    profile: "Classificador",
    model: "@cf/cloudflare/clef-flash",
    tone: "outline",
    tierLabel: "Roteador",
    role: "Classifica complexidade e intenção de ferramenta antes do turno.",
  },
  {
    id: "ultra_fast",
    profile: "Ultra rápido",
    model: "@cf/google/gemma-4-26b-a4b-it",
    tone: "neutral",
    tierLabel: "26B A4B",
    role: "Saudações, respostas curtas, compactação de memória e failover.",
  },
  {
    id: "agent",
    profile: "Rápido e agente",
    model: "@cf/zai-org/glm-4.7-flash",
    tone: "accent",
    tierLabel: "Ferramentas",
    role: "Conversas médias e chamadas paralelas de ferramentas.",
  },
  {
    id: "deep",
    profile: "Profundo",
    model: "@cf/openai/gpt-oss-120b",
    tone: "success",
    tierLabel: "120B",
    role: "Análise técnica detalhada, arquitetura e resolução de código.",
  },
];

export const AI_TOOLS: readonly AiToolEntry[] = [
  {
    id: "render_canvas",
    name: "render_canvas",
    tone: "accent",
    source: "Yuzuha Canvas",
    summary: "Gera gráficos, diagramas, funções matemáticas e ilustrações em PNG.",
  },
  {
    id: "web_search",
    name: "web_search",
    tone: "neutral",
    source: "Tavily, DuckDuckGo e Wikipedia",
    summary: "Pesquisa na web com citações de fontes e failover entre provedores.",
  },
  {
    id: "fetch_page",
    name: "fetch_page",
    tone: "outline",
    source: "HTTP com bloqueio anti-SSRF",
    summary: "Lê páginas públicas para extrair trechos e verificar links.",
  },
  {
    id: "weather",
    name: "weather",
    tone: "neutral",
    source: "Open-Meteo",
    summary: "Consulta clima atual e previsão por cidade sem precisar de chave.",
  },
  {
    id: "market_quote",
    name: "market_quote",
    tone: "neutral",
    source: "Yahoo Finance, AwesomeAPI e Brapi",
    summary: "Cotações de ações, índices, câmbio e criptomoedas em tempo real.",
  },
  {
    id: "sports",
    name: "sports",
    tone: "neutral",
    source: "ESPN",
    summary: "Placares ao vivo, agenda de partidas e classificações.",
  },
  {
    id: "calculate",
    name: "calculate",
    tone: "success",
    source: "Avaliador local seguro",
    summary: "Cálculos matemáticos e conversões de unidade sem chamada externa.",
  },
  {
    id: "create_embed",
    name: "create_embed",
    tone: "outline",
    source: "Tokens de marca do Ace",
    summary: "Monta embeds estruturados prontos para envio no canal.",
  },
];

export const BOT_INSTALL_COMMANDS: readonly string[] = [
  "git clone https://github.com/horizzon3507/ace.git",
  "cd ace && npm install",
  "cp .env.example .env",
  "npm run dev",
];

export const WEBSITE_DEV_COMMANDS: readonly string[] = [
  "cd website",
  "bun install",
  "bun run dev",
];
