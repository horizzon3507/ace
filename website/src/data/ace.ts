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
  readonly aliases: readonly string[];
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
  version: __ACE_VERSION__,
  mainCommit: __ACE_MAIN_COMMIT__,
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
    aliases: ["expulsar", "k", "exp", "kickar", "kk", "boot", "remover", "eject"],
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
    aliases: ["banir", "b", "banhammer", "martelo", "bn", "permaban", "hammer", "banimento"],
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
    aliases: ["sb", "soft", "softbanir", "banlimpo", "limpaban", "kicklimpo", "fakeban", "banirlimpar"],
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
    aliases: ["desbanir", "desban", "unb", "unbanir", "perdoar", "desbanimento"],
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
    aliases: ["silenciar", "mute", "to", "mutar", "castigo", "time-out", "silencio"],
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
    aliases: ["trancar", "fechar", "cadeado", "lockar", "lck", "trava", "travar", "closechannel"],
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
    aliases: ["destrancar", "abrir", "liberar", "unlockar", "ulck", "destravar", "openchannel"],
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
    aliases: ["limpar", "clean", "apagar", "cls", "limpo", "clearmsg"],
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
    aliases: ["purgar", "nuke", "cleanuser", "limparuser"],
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
    aliases: [
      "help", "commands", "cmds", "ajd", "h", "menu", "ajudar", "commandslist",
      "cmdlist", "listcommands", "comandos", "ajdlist", "assist", "socorro",
      "aj", "helper", "commandhelp", "comandoslista",
    ],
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
    aliases: [
      "latency", "ms", "pong", "latencia", "latência", "pingpong", "pings",
      "lat", "response", "resposta", "speed", "velocidade", "delay", "p",
      "lag", "conexao", "conexão", "latencytest", "roundtrip",
    ],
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
    aliases: [
      "up", "awake", "tempo", "acordado", "online", "upt", "alive", "vivo",
      "tempodevida", "waketime", "ligado",
    ],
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
    aliases: ["cl", "notas", "versoes", "releases", "novidades", "updates", "patchnotes"],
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
    aliases: ["whois", "user", "memberinfo", "uinfo", "infouser", "usermembro", "membroinfo"],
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
    aliases: ["serverinfo", "server", "guild", "infoserver", "infoguild", "si"],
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
    aliases: [
      "prefixo", "setarprefixo", "mudarprefixo", "prefix", "mudaprefixo",
      "trocarprefixo", "novoprefixo", "sp", "prefixset",
    ],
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
    aliases: ["joinrole", "autocargo", "autojoinrole"],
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
    aliases: [
      "av", "pfp", "profilepic", "useravatar", "userpfp", "foto", "fotoperfil",
      "avtr", "dp", "displaypic", "userpic", "memberavatar", "mav", "ui", "ua",
      "upfp", "usericon", "userav", "pic", "avt", "picture", "perfil", "avpic",
      "pfpic",
    ],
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
    aliases: [
      "ub", "userbnr", "ubnr", "banner", "profilebanner", "pbanner", "usercover",
      "cover", "ubg", "bann", "userbanners", "usbanner", "ubanner", "banneruser",
      "ubn", "userbg", "profilebg",
    ],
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
    aliases: [
      "guildavatar", "serveravatar", "servericon", "gav", "guildpfp", "serverpfp",
      "serverimg", "guildimg", "sap", "gicon", "sicon", "serverpic", "guildpic",
      "serveravatarpic", "guildavatarpic", "serverimage", "guildimage", "svav",
      "gvav", "serverpfpic", "guildpfpic", "gi", "ga", "gpfp", "svicon", "gico",
      "serverico", "svic", "iconedoservidor",
    ],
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
    aliases: [
      "serverbanner", "sbanner", "gbanner", "guildbnr", "sbnr", "serverbg",
      "guildbg", "servercover", "guildcover", "serverbannerpic", "gbg", "sbg",
      "svbanner", "gbr", "serverbnr", "bannerdoservidor", "gb",
    ],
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
    aliases: ["emojis", "listaremojis", "elist", "emojislist"],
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
    aliases: ["dumpemojis", "exportaremojis", "emojisdump", "emojizip", "zipemojis"],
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
    aliases: [
      "dumpstickers", "exportarstickers", "stickersdump", "stickerzip",
      "zipstickers", "figurinhadump", "figurinhasdump",
    ],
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
    aliases: ["emojidrop", "dropids", "drop"],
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
