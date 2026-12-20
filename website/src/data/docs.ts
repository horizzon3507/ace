type DocTable = {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
};

type DocChatMessage = {
  readonly from: "user" | "ace";
  readonly author?: string;
  readonly text: string;
  readonly meta?: string;
};

type DocPanelRow = {
  readonly label: string;
  readonly detail?: string;
  readonly state?: "on" | "off" | "pending";
  readonly tag?: string;
};

export type DocVisual =
  | {
      readonly type: "chat";
      readonly title?: string;
      readonly channel?: string;
      readonly messages: readonly DocChatMessage[];
    }
  | {
      readonly type: "command";
      readonly title?: string;
      readonly command: string;
      readonly output?: string;
      readonly note?: string;
    }
  | {
      readonly type: "panel";
      readonly title?: string;
      readonly subtitle?: string;
      readonly stats?: readonly {
        readonly label: string;
        readonly value: string;
      }[];
      readonly rows: readonly DocPanelRow[];
    }
  | {
      readonly type: "flow";
      readonly steps: readonly {
        readonly label: string;
        readonly detail?: string;
      }[];
    };

export type DocSection = {
  readonly id: string;
  readonly heading: string;
  readonly note?: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  readonly visual?: DocVisual;
  readonly code?: {
    readonly title: string;
    readonly copyLabel: string;
    readonly content: string;
  };
  readonly table?: DocTable;
};

export const DOC_GROUPS = [
  {
    label: "Primeiros passos",
    description: "Como começar, configurar o bot e operar moderação, prefixo, autorole e novato.",
  },
  {
    label: "Dashboard",
    description: "Login OAuth2, hospedagem e módulos do painel do servidor.",
  },
  {
    label: "Agente",
    description: "O que é o agente de IA e como configurar tudo nele.",
  },
  {
    label: "Projeto",
    description: "Licença, manual de marca, Estúdio, uitests, segurança e como contribuir.",
  },
] as const;

type DocGroup = (typeof DOC_GROUPS)[number]["label"];

export const COMMANDS_GROUP = {
  label: "Comandos",
  description: "Referência de cada comando a.* e seus aliases.",
} as const;

export type DocGroupId = DocGroup | typeof COMMANDS_GROUP.label;

export type DocPage = {
  readonly slug: string;
  readonly title: string;
  readonly group: DocGroup;
  readonly summary: string;
  readonly sections: readonly DocSection[];
  readonly related?: readonly string[];
};

export const DOCS_PAGES: readonly DocPage[] = [
  {
    slug: "inicio",
    title: "Início rápido",
    group: "Primeiros passos",
    summary:
      "Comece a usar o Ace no Fluxer sem programar: convide o bot, escolha o prefixo e configure os primeiros módulos.",
    related: ["glossario", "prefixo", "autorole", "dashboard", "agente-ia"],
    sections: [
      {
        id: "adicionar-servidor",
        heading: "Adicionar o Ace no Fluxer",
        note:
          "Se você nunca programou: você não precisa instalar nada para usar o Ace. O bot já está hospedado; basta convidá-lo para o seu servidor do Fluxer.",
        paragraphs: [
          "Abra o link de convite oficial do Fluxer e escolha um servidor onde você tenha permissão de gerenciamento ou seja o dono.",
          "Depois que o Ace entrar, o prefixo padrão é a. e você já pode configurar tudo pelo chat ou pelo painel do servidor.",
          "O Ace só responde nos canais em que ele tem permissão para ler e enviar mensagens.",
        ],
        code: {
          title: "primeiros comandos",
          copyLabel: "Copiar primeiros comandos",
          content: [
            "a.ajuda",
            "a.ping",
            "a.setprefix !",
            "a.autorole user @Membro",
            "a.logs #logs",
            "@Ace como está o clima em Curitiba agora?",
          ].join("\n"),
        },
        bullets: [
          "Digite a.ajuda para ver a lista de comandos dentro do Fluxer.",
          "Use a.ping para confirmar que o Ace está online.",
          "Mencione @Ace com uma pergunta para conversar com o agente de IA.",
        ],
      },
      {
        id: "primeiros-passos",
        heading: "Primeiros passos em 5 minutos",
        paragraphs: [
          "Se você acabou de adicionar o Ace, esta é a ordem mais simples para deixar o servidor pronto. Não precisa fazer tudo de uma vez.",
        ],
        visual: {
          type: "flow",
          steps: [
            { label: "Testar o bot", detail: "Digite a.ajuda no canal" },
            { label: "Escolher o prefixo", detail: "a.setprefix ou painel" },
            { label: "Configurar cargos", detail: "Autorole para pessoas e bots" },
            { label: "Ligar os logs", detail: "a.logs #logs ou módulo Logs" },
            { label: "Testar o agente", detail: "Mencione @Ace no canal" },
          ],
        },
      },
      {
        id: "onde-configurar",
        heading: "Onde configurar cada coisa",
        paragraphs: [
          "Quase tudo pode ser configurado pelo chat ou pelo painel. Use o caminho que for mais confortável para você.",
        ],
        table: {
          caption: "Tarefas comuns e onde encontrar",
          headers: ["O que você quer fazer", "Pelo chat", "Pelo painel", "Guia"],
          rows: [
            ["Trocar o prefixo dos comandos", "a.setprefix !", "#/dashboard", "Prefixo"],
            ["Dar cargos automáticos a quem entra", "a.autorole", "#/dashboard", "Autorole"],
            ["Criar cargo temporário de novato", "a.novato", "#/dashboard", "Cargo de novato"],
            ["Ligar logs de mensagens e moderação", "a.logs #logs", "#/dashboard", "Logs no painel"],
            ["Ligar ou configurar o agente de IA", "a.agente", "#/dashboard", "Agente no painel"],
          ],
        },
      },
      {
        id: "problemas-comuns",
        heading: "Se algo não responder",
        paragraphs: [
          "Na maioria dos casos o problema está em permissão ou no prefixo. Verifique nesta ordem:",
        ],
        bullets: [
          "O Ace está no servidor? Confira na lista de membros.",
          "O prefixo usado é o mesmo do servidor? Teste com a.ajuda.",
          "Você tem a permissão necessária no Fluxer para aquele comando?",
          "O canal permite que o bot leia e envie mensagens?",
          "Para o agente de IA: o módulo está ligado no servidor e o bot tem credenciais configuradas?",
        ],
      },
      {
        id: "hospedar",
        heading: "Se você quer hospedar o bot",
        paragraphs: [
          "As instruções de terminal, Node, .env e OAuth2 ficam na página Hospedar e desenvolver. Você só precisa delas se for rodar o bot ou o site no seu próprio computador ou servidor.",
        ],
      },
    ],
  },
  {
    slug: "glossario",
    title: "Glossário",
    group: "Primeiros passos",
    summary:
      "Os termos que aparecem nas docs explicados em linguagem simples, sem precisar entender de programação.",
    related: ["inicio", "configuracao"],
    sections: [
      {
        id: "termos-fluxer",
        heading: "Fluxer e servidor",
        note:
          "Use esta página como referência quando aparecer um termo que você não conhece.",
        table: {
          caption: "Termos do Fluxer",
          headers: ["Termo", "O que é"],
          rows: [
            ["Servidor", "O espaço da comunidade no Fluxer, com canais e membros."],
            ["Canal", "Um lugar dentro do servidor para conversar ou receber avisos."],
            ["Cargo", "Uma etiqueta que dá permissões ou organiza membros."],
            ["Membro", "Uma pessoa que entrou no servidor."],
            ["Bot", "Uma conta automatizada, como o Ace."],
            ["Permissão", "O que uma pessoa ou bot pode fazer no servidor."],
            ["DM", "Mensagem direta, uma conversa privada com o bot."],
          ],
        },
      },
      {
        id: "comandos-prefixo",
        heading: "Comandos e prefixo",
        table: {
          caption: "Termos de comandos",
          headers: ["Termo", "O que é"],
          rows: [
            ["Prefixo", "O texto antes do comando. O padrão do Ace é a."],
            ["Comando", "O que você digita para o Ace fazer algo, como a.ajuda."],
            ["Alias", "Outro nome que funciona para o mesmo comando."],
            ["<obrigatório>", "Você precisa substituir pelo seu dado, como @usuario."],
            ["[opcional]", "Você pode informar ou deixar de fora."],
            ["Escopo", "Onde o comando funciona: no servidor ou também na DM."],
          ],
        },
      },
      {
        id: "painel-rotas",
        heading: "Painel e rotas",
        table: {
          caption: "Termos do painel",
          headers: ["Termo", "O que é"],
          rows: [
            ["Painel", "A página web para configurar o Ace sem usar comandos."],
            ["Rota", "O endereço de uma tela do painel, como https://dash.tryace.site/#/dashboard."],
            ["https://dash.tryace.site/#/dashboard/<id>", "Uma rota do painel para um servidor específico; o <id> é o número do servidor."],
            ["Prévia local", "Um modo de teste do painel que salva as mudanças só no navegador."],
            ["OAuth2", "O sistema de login com a sua conta do Fluxer."],
          ],
        },
      },
      {
        id: "termos-tecnicos",
        heading: "Termos técnicos",
        paragraphs: [
          "Você não precisa entender estes termos para usar o Ace no Fluxer. Eles aparecem apenas nas páginas de hospedagem e configuração avançada.",
        ],
        table: {
          caption: "Termos de hospedagem e desenvolvimento",
          headers: ["Termo", "O que é"],
          rows: [
            [".env", "Arquivo de texto com configurações privadas do bot, como o token."],
            ["Token", "Uma senha longa que autoriza o bot a funcionar."],
            ["API", "Um jeito de um programa conversar com outro pela internet."],
            ["localStorage", "Um espaço do navegador para guardar dados simples, usado na prévia."],
            ["Terminal", "A janela preta onde se digitam comandos de programação."],
            ["Node", "O programa necessário para rodar o bot no seu computador."],
            ["Node", "O programa necessário para rodar o bot e o site no seu computador."],
            ["Proxy reverso", "Um intermediário que recebe acessos ao site antes de entregar ao bot."],
          ],
        },
      },
    ],
  },
  {
    slug: "configuracao",
    title: "Configuração básica",
    group: "Primeiros passos",
    summary:
      "O que é o arquivo .env, o que é obrigatório e como deixar o bot rodando com o mínimo, sem precisar entender de programação.",
    related: ["inicio", "desenvolver", "glossario", "configuracao-avancada"],
    sections: [
      {
        id: "o-que-e-env",
        heading: "O que é o arquivo .env",
        note:
          "Você só precisa mexer no .env se for hospedar o bot no seu computador ou servidor. Se você só usa o Ace no Fluxer, pule para o Início rápido.",
        paragraphs: [
          "O .env é um arquivo de texto com as configurações privadas do bot. Ele fica na pasta do projeto e nunca deve ser enviado para o GitHub.",
          "Cada linha tem o formato NOME=valor. O único valor obrigatório para começar é o token do bot.",
        ],
        bullets: [
          "O arquivo de exemplo se chama .env.example.",
          "Você copia o exemplo, renomeia para .env e preenche os valores.",
          "Nunca compartilhe o .env nem o token com outras pessoas.",
        ],
      },
      {
        id: "obrigatorias",
        heading: "O que é obrigatório",
        table: {
          caption: "Configuração mínima do bot",
          headers: ["Variável", "Padrão", "Para que serve"],
          rows: [
            ["FLUXER_BOT_TOKEN", "Obrigatório", "Token do bot no Fluxer; é como o Ace se autentica."],
            ["PREFIX", "a.", "Prefixo padrão dos comandos antes de cada servidor escolher o seu."],
          ],
        },
      },
      {
        id: "exemplo-minimo",
        heading: "Exemplo mínimo",
        paragraphs: [
          "Se você ainda não tem o token, pegue no painel de aplicativos do Fluxer, na página do seu bot.",
        ],
        code: {
          title: ".env, mínimo",
          copyLabel: "Copiar .env mínimo",
          content: ["FLUXER_BOT_TOKEN=seu-token-aqui", "PREFIX=a."].join("\n"),
        },
      },
      {
        id: "como-editar",
        heading: "Como editar com segurança",
        paragraphs: [
          "Faça uma cópia do .env.example chamada .env e abra o arquivo em qualquer editor de texto. Depois de salvar, reinicie o bot para ele ler as novas configurações.",
        ],
        bullets: [
          "Não altere o nome das variáveis; copie exatamente como está no exemplo.",
          "Não coloque espaços antes ou depois do sinal de igual.",
          "Se você usa Git, confira que o .env está no .gitignore.",
          "Para trocar o token, pare o bot, edite o .env e inicie de novo.",
        ],
      },
      {
        id: "proximos-passos",
        heading: "Próximos passos",
        bullets: [
          "Para instalar e rodar o bot, veja Hospedar e desenvolver.",
          "Para ligar o agente de IA e o login do painel, veja Configuração avançada.",
          "Para entender os termos técnicos, consulte o Glossário.",
        ],
      },
    ],
  },
  {
    slug: "configuracao-avancada",
    title: "Configuração avançada",
    group: "Primeiros passos",
    summary:
      "Chaves de IA, modelos, limites, memória e variáveis do painel para quem quer personalizar ou hospedar o Ace.",
    related: ["configuracao", "agente-configuracao", "dashboard-acesso"],
    sections: [
      {
        id: "multi-conta",
        heading: "Ativar o agente de IA",
        note:
          "Esta página é opcional. Você não precisa dela para usar o bot no Fluxer.",
        paragraphs: [
          "Para o agente de IA responder, o bot precisa de uma chave: Groq é o provedor principal e NVIDIA NIM o fallback. Sem chaves Groq/NVIDIA, CF_ACCOUNT_ID e CF_API_TOKEN continuam ativando o modo legado Cloudflare Workers AI.",
          "Na main, os recursos novos (incluindo o agente de IA, logs, novato, cargos por reação, administração e painel) ficam atrás do a.beta. Quem tem Gerenciar Servidor pode ativar o acesso antecipado com a.beta, que pede confirmação por reação e avisa sobre risco de perda de dados.",
          "Você pode configurar uma ou várias chaves separadas por vírgula. Se todas as chaves Groq falharem, o Ace cai para a NVIDIA NIM e volta a priorizar a Groq nas próximas mensagens.",
          "Sem nenhuma chave, o agente fica desligado sem afetar os outros comandos do bot.",
        ],
        code: {
          title: ".env, agente de IA",
          copyLabel: "Copiar configuração do agente IA",
          content: [
            "GROQ_API_KEY=gq-chave-1,gq-chave-2",
            "NVIDIA_NIM_API_KEY=nv-chave-1",
            "NVIDIA_NIM_MODEL=moonshotai/kimi-k3.1-pro",
            "# CF_ACCOUNT_ID=account-1,account-2  # legado sem chaves acima",
            "# CF_API_TOKEN=token-1,token-2",
            "TAVILY_API_KEY=tvly-chave-1,tvly-chave-2",
            "ACE_AI_MAX_CONCURRENT_AUTHORS=3",
          ].join("\n"),
        },
        bullets: [
          "Listas separadas por vírgula são aceitas em todas as chaves de provedor.",
          "CF_ACCOUNT_ID e CF_API_TOKEN precisam estar na mesma posição para formar cada par de conta.",
          "TAVILY_API_KEY aceita até 5 chaves; sem ela, a pesquisa web usa fallback DuckDuckGo e Wikipedia.",
          "NVIDIA_API_KEY também é aceito como alias de NVIDIA_NIM_API_KEY.",
        ],
      },
      {
        id: "overrides-modelo",
        heading: "Trocar modelos (opcional)",
        paragraphs: [
          "Se quiser usar modelos específicos, troque pelos nomes indicados abaixo. Com Groq/NVIDIA, use os overrides de cada provedor; no modo Cloudflare, use os perfis ACE_AI_MODEL_*.",
        ],
        table: {
          caption: "Variáveis de seleção de modelos",
          headers: ["Variável", "Modelo padrão"],
          rows: [
            ["GROQ_BASE_URL", "https://api.groq.com/openai/v1"],
            ["NVIDIA_NIM_BASE_URL", "https://integrate.api.nvidia.com/v1"],
            ["NVIDIA_NIM_MODEL", "moonshotai/kimi-k3.1-pro"],
            ["ACE_AI_CLASSIFIER_MODEL", "@cf/cloudflare/clef-flash"],
            ["ACE_AI_MODEL_ULTRA_FAST", "@cf/zai-org/glm-4.7-flash"],
            ["ACE_AI_MODEL_FAST", "@cf/google/gemma-4-26b-a4b-it"],
            ["ACE_AI_MODEL_AGENT", "@cf/qwen/qwen3.8-27b"],
            ["ACE_AI_MODEL_DEEP", "@cf/openai/gpt-oss-120b"],
            ["ACE_AI_MODEL_FALLBACK", "@cf/google/gemma-4-26b-a4b-it"],
          ],
        },
        code: {
          title: ".env, modelos",
          copyLabel: "Copiar overrides de modelos",
          content: [
            "NVIDIA_NIM_MODEL=moonshotai/kimi-k3.1-pro",
            "GROQ_BASE_URL=https://api.groq.com/openai/v1",
            "NVIDIA_NIM_BASE_URL=https://integrate.api.nvidia.com/v1",
            "ACE_AI_REASONING_EFFORT=low",
          ].join("\n"),
        },
      },
      {
        id: "limites-memoria",
        heading: "Limites, memória e desempenho",
        paragraphs: [
          "Estas variáveis controlam o comportamento global do agente. Ajustes por servidor ficam no painel ou no comando a.agente.",
        ],
        table: {
          caption: "Variáveis de limites do agente",
          headers: ["Variável", "Padrão", "Função"],
          rows: [
            ["ACE_AI_ENABLED", "1", "Liga ou desliga o agente globalmente."],
            ["ACE_AI_ALLOW_DMS", "1", "Permite conversar com o agente por DM."],
            ["ACE_AI_OWNERS_ONLY", "0", "Restringe o agente aos donos configurados."],
            ["ACE_AI_USER_COOLDOWN_MS", "5000", "Intervalo entre respostas para o mesmo usuário."],
            ["ACE_AI_USER_MAX_PER_MINUTE", "8", "Limite de mensagens por usuário por minuto."],
            ["ACE_AI_GUILD_MAX_PER_MINUTE", "24", "Limite de mensagens por servidor por minuto."],
            ["ACE_AI_MAX_CONCURRENT_AUTHORS", "3", "Pessoas falando com a IA em paralelo."],
            ["ACE_AI_FIRST_BYTE_TIMEOUT_MS", "5500", "Tempo para o primeiro byte antes do failover."],
            ["ACE_AI_REQUEST_TIMEOUT_MS", "15000", "Timeout total de cada requisição."],
            ["ACE_AI_MAX_TOOL_STEPS", "4", "Máximo de rodadas de ferramentas por resposta."],
            ["ACE_AI_MAX_COMPLETION_TOKENS", "900", "Teto de tokens por resposta."],
            ["ACE_AI_MAX_MEMORY_TURNS", "12", "Turnos recentes guardados em RAM."],
            ["ACE_AI_MEMORY_TTL_MS", "1800000", "TTL dos turnos em RAM (30 minutos)."],
            ["ACE_AI_MEMORY_SUMMARY_TTL_MS", "604800000", "TTL dos resumos persistidos (7 dias)."],
            ["ACE_AI_MEMORY_MEMO_TTL_MS", "7776000000", "TTL dos memos de usuário e servidor (90 dias)."],
          ],
        },
      },
      {
        id: "dashboard",
        heading: "Login do painel (opcional)",
        paragraphs: [
          "Para usar o login do painel, configure um aplicativo OAuth2 no Fluxer. FLUXER_CLIENT_SECRET é obrigatório apenas para o login; a prévia local só existe em desenvolvimento.",
        ],
        table: {
          caption: "Resumo das variáveis do painel",
          headers: ["Variável", "Padrão", "Função"],
          rows: [
            ["FLUXER_CLIENT_ID", "1565400101596172288", "ID do aplicativo OAuth2."],
            ["FLUXER_CLIENT_SECRET", "Vazio", "Segredo do aplicativo; sem ele o login fica indisponível."],
            ["FLUXER_REDIRECT_URI", "<origem>/api/auth/callback", "URL de retorno do OAuth2."],
            ["ACE_DASHBOARD_ENABLED", "1", "Com 0, a API do painel não sobe."],
            ["ACE_DASHBOARD_PORT", "3480", "Porta local da API."],
            ["ACE_DASHBOARD_WEB_ORIGIN", "http://localhost:5173", "Origem pública do site. Aceita lista separada por vírgula."],
            ["ACE_DASHBOARD_TRUST_PROXY", "0", "Ativa X-Forwarded-* atrás de proxy confiável."],
          ],
        },
        bullets: [
          "O passo a passo do OAuth2 e do proxy reverso está em Login e hospedagem.",
        ],
      },
    ],
  },
  {
    slug: "desenvolver",
    title: "Hospedar e desenvolver",
    group: "Primeiros passos",
    summary:
      "Como rodar o bot e o website no seu computador ou servidor, com comandos de terminal, .env e validação.",
    related: ["configuracao", "dashboard-acesso", "inicio"],
    sections: [
      {
        id: "pre-requisitos",
        heading: "Antes de começar",
        note:
          "Esta página é para quem tem experiência com terminal ou quer hospedar o Ace por conta própria. Para só usar o bot no Fluxer, veja Início rápido.",
        paragraphs: [
          "Para desenvolvimento local você precisa de Bun 1.4.2 ou mais novo, Git e o token do bot no .env; em produção, o bot roda com Node 22.21+ via npm start.",
        ],
        bullets: [
          "O bot usa o framework Yuzuha 0.8 com recarga ao vivo em desenvolvimento.",
          "O website fica isolado em website/ e usa React, TypeScript, Vite e Ace UI (dev local com Bun).",
          "O .env e o diretório data/ nunca devem entrar no Git.",
        ],
      },
      {
        id: "rodar-bot",
        heading: "Rodar o bot localmente",
        code: {
          title: "terminal, bot",
          copyLabel: "Copiar comandos do bot",
          content: [
            "git clone https://github.com/horizzon3507/ace.git",
            "cd ace",
            "bun install",
            "cp .env.example .env",
            "bun run dev",
          ].join("\n"),
        },
        bullets: [
          "bun run dev recarrega commands/ e módulos quentes de src/ ao salvar.",
          "Em produção, npm install e npm start sobem a CLI via Node/tsx sem recarga ao vivo.",
          "bun run check valida os 33 comandos sem abrir conexão nem ler o .env.",
          "bun run doctor faz um diagnóstico offline de ambiente e caches.",
          "bun run typecheck, bun run lint e bun run test validam tipos, comentários e a suíte automatizada.",
        ],
      },
      {
        id: "rodar-website",
        heading: "Rodar o website localmente",
        paragraphs: [
          "O mesmo build serve a landing, o catálogo de comandos e o painel do servidor. O painel precisa da API do bot para o login OAuth2; em produção, sem login ele mostra a tela de entrada. A prévia local só existe em desenvolvimento.",
        ],
        code: {
          title: "terminal, website",
          copyLabel: "Copiar comandos do website",
          content: [
            "cd website",
            "npm install",
            "npm run dev",
            "npm run build",
            "npm run typecheck",
          ].join("\n"),
        },
      },
      {
        id: "validacao",
        heading: "Validar antes de subir",
        paragraphs: [
          "Antes de iniciar o bot em produção, rode os checks locais e confira se o .env não foi versionado.",
        ],
        code: {
          title: "terminal, validação",
          copyLabel: "Copiar comandos de validação",
          content: [
            "npm run check",
            "npm run typecheck",
            "npm run lint",
            "npm test",
            "git status --short",
          ].join("\n"),
        },
        bullets: [
          "npm run check mostra 33 comandos válidos e não lê o .env.",
          "npm run doctor ajuda a diagnosticar o ambiente, dependências e caches.",
          "O .env e o diretório data/ nunca devem entrar no Git.",
        ],
      },
    ],
  },
  {
    slug: "prefixo",
    title: "Prefixo",
    group: "Primeiros passos",
    summary:
      "Como funciona o prefixo padrão a., como trocar por servidor com a.setprefix ou pelo painel e como voltar ao padrão.",
    related: ["cmd-setprefix", "dashboard", "inicio"],
    sections: [
      {
        id: "como-funciona",
        heading: "Como o prefixo é resolvido",
        paragraphs: [
          "O Ace usa a. como prefixo global, definido por PREFIX no .env. Cada servidor pode salvar um prefixo próprio; quando existe um valor do servidor, ele vence o global.",
          "O prefixo do servidor é guardado no diretório de dados do Yuzuha com cache LRU em memória. O cache evita leitura no banco a cada mensagem.",
        ],
        bullets: [
          "Mensagens sem o prefixo do servidor são ignoradas rapidamente.",
          "O prefixo vale para todos os comandos a.*, inclusive aliases e o menu a.ajuda.",
          "O limite é de 10 caracteres, sem espaços.",
        ],
      },
      {
        id: "comando-setprefix",
        heading: "Trocar pelo chat com a.setprefix",
        visual: {
          type: "command",
          title: "No Fluxer",
          command: "a.setprefix !",
          output: "O prefixo do servidor agora é !",
          note: "O próximo comando já pode ser digitado com !.",
        },
        paragraphs: [
          "Use a.setprefix com a permissão Gerenciar servidor para trocar o prefixo apenas no servidor atual. O comando aceita reset, padrão ou default para apagar o override e voltar ao PREFIX do .env.",
        ],
        code: {
          title: "exemplos de setprefix",
          copyLabel: "Copiar exemplos de setprefix",
          content: [
            "a.setprefix !",
            "a.setprefix ace.",
            "a.setprefix reset",
            "!ajuda",
            "ace.ping",
          ].join("\n"),
        },
        table: {
          caption: "Respostas e regras do a.setprefix",
          headers: ["Situação", "O que acontece"],
          rows: [
            ["Sem argumento", "O Ace pede um prefixo novo."],
            ["Prefixo com mais de 10 caracteres", "Recusado sem gravar."],
            ["reset, padrão ou default", "Remove o override e volta ao prefixo global."],
            ["Sem Gerenciar servidor", "O comando é barrado pela permissão."],
          ],
        },
      },
      {
        id: "painel-prefixo",
        heading: "Trocar pelo painel",
        paragraphs: [
          "No painel, abra o servidor e entre em Prefixo (#/dashboard/<id>/general). O campo aceita de 1 a 10 caracteres e remove espaços enquanto você digita.",
          "Na prévia local a alteração fica só no navegador. No modo real, Salvar alterações grava no bot e o próximo comando já usa o novo prefixo.",
        ],
        bullets: [
          "O campo fica na seção Visão geral como atalho Prefixo de comandos.",
          "A validação do painel mostra o erro como link para a seção Prefixo se o valor estiver vazio ou longo demais.",
          "Alterar no painel e com a.setprefix mexe no mesmo dado do servidor.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos de uso",
        paragraphs: [
          "Com o prefixo trocado para !, todos os comandos passam a responder com !. O texto das mensagens de erro e ajuda acompanha o prefixo configurado.",
        ],
        code: {
          title: "antes e depois",
          copyLabel: "Copiar exemplos de prefixo",
          content: [
            "a.ajuda 2",
            "a.setprefix !",
            "!ajuda 2",
            "!ping",
            "!setprefix reset",
          ].join("\n"),
        },
      },
      {
        id: "problemas-comuns",
        heading: "Problemas comuns",
        bullets: [
          "O bot não responde: confira se o prefixo atual é o mesmo que você digitou.",
          "O prefixo não muda: você precisa da permissão Gerenciar servidor no servidor.",
          "Prefixo recusado: use no máximo 10 caracteres e nenhum espaço.",
          "Voltou errado: rode a.setprefix reset para restaurar o prefixo global.",
        ],
      },
    ],
  },
  {
    slug: "autorole",
    title: "Autorole",
    group: "Primeiros passos",
    summary:
      "Cargos automáticos na entrada de pessoas e bots: como o all se combina com user e app, limites, exemplos e configuração pelo painel.",
    related: ["cmd-autorole", "dashboard-autorole", "novato"],
    sections: [
      {
        id: "como-funciona",
        heading: "Como o autorole decide os cargos",
        paragraphs: [
          "O autorole tem três categorias independentes: all (todos), user (pessoas) e app (bots). Ao entrar um membro humano, o Ace aplica os cargos de all e de user; ao entrar um bot, aplica os cargos de all e de app.",
          "Quando all e a categoria específica têm cargos, os dois conjuntos são combinados sem duplicar. Um grupo desligado fica como off e não entrega nada.",
        ],
        bullets: [
          "O Ace só entrega cargos que ele mesmo consegue atribuir e que estão abaixo dele na hierarquia.",
          "Cargos gerenciados, @everyone e cargos acima do bot ou do autor são bloqueados.",
          "O limite é de 15 cargos por categoria.",
        ],
      },
      {
        id: "comando-autorole",
        heading: "Configurar pelo chat com a.autorole",
        visual: {
          type: "chat",
          title: "Configurando pelo chat",
          channel: "geral",
          messages: [
            { from: "user", author: "Você", meta: "comando", text: "a.autorole user @Membro @Verificado" },
            { from: "ace", text: "Autorole de Usuários configurado: @Membro @Verificado!" },
          ],
        },
        paragraphs: [
          "O comando aceita menção, ID ou nome exato dos cargos. Use reset <categoria> para limpar uma categoria ou off para desligar o autorole inteiro.",
        ],
        code: {
          title: "exemplos de autorole",
          copyLabel: "Copiar exemplos de autorole",
          content: [
            "a.autorole user @Membro @Verificado",
            "a.autorole app @Bots",
            "a.autorole all @Comunidade",
            "a.autorole reset user",
            "a.autorole off",
            "a.autorole",
          ].join("\n"),
        },
        table: {
          caption: "Subcomandos do a.autorole",
          headers: ["Comando", "Efeito"],
          rows: [
            ["a.autorole user|app|all @cargo ...", "Substitui os cargos daquela categoria."],
            ["a.autorole reset <categoria>", "Limpa os cargos de uma categoria."],
            ["a.autorole off", "Desliga todas as categorias."],
            ["a.autorole", "Mostra o painel atual com as três categorias."],
          ],
        },
      },
      {
        id: "painel-autorole",
        heading: "Configurar pelo painel",
        paragraphs: [
          "No painel, o módulo Autorole tem três cartões: Pessoas, Bots e Todos. Cada cartão tem um switch próprio, lista de cargos do servidor e campo para adicionar cargo por ID numérico.",
          "Um grupo ligado precisa de pelo menos um cargo para salvar. O ponto verde no menu indica que existe pelo menos uma categoria ativa.",
        ],
        bullets: [
          "Use Pessoas para membros humanos, Bots para aplicações e Todos para o que vale para os dois.",
          "O painel recusa cargo gerenciado, @everyone e cargo acima da hierarquia do bot.",
          "Na prévia local, os cargos vêm de um servidor de exemplo; no modo real, vêm do Fluxer.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos práticos",
        paragraphs: [
          "Um servidor comum entrega @Membro para pessoas, @Bots para aplicações e @Comunidade para todo mundo que entra. Se você quiser que só pessoas recebam algo, desligue app ou deixe sem cargos.",
        ],
        code: {
          title: "fluxo completo pelo chat",
          copyLabel: "Copiar fluxo de autorole",
          content: [
            "a.autorole all @Comunidade",
            "a.autorole user @Membro @Verificado",
            "a.autorole app @Bots",
            "a.autorole",
            "a.autorole reset app",
          ].join("\n"),
        },
      },
      {
        id: "limites-e-erros",
        heading: "Limites e erros comuns",
        bullets: [
          "Cargo acima do bot: o Ace não consegue atribuir; mova o cargo do Ace para cima ou escolha outro cargo.",
          "Cargo gerenciado ou @everyone: recusado na validação.",
          "Mais de 15 cargos em uma categoria: os excedentes são ignorados ou recusados.",
          "Ninguém recebeu cargo: confira se o módulo está ligado e se o cargo está abaixo do Ace na hierarquia.",
        ],
      },
    ],
  },
  {
    slug: "novato",
    title: "Cargo de novato",
    group: "Primeiros passos",
    summary:
      "Cargo temporário entregue na entrada e removido automaticamente depois de 1 minuto a 30 dias, com fila de remoção e configuração pelo chat ou painel.",
    related: ["cmd-novato", "dashboard-novato", "autorole"],
    sections: [
      {
        id: "como-funciona",
        heading: "Como funciona o cargo temporário",
        paragraphs: [
          "O módulo Novato entrega um cargo ao entrar no servidor e agenda a remoção automática para depois do tempo definido. O cargo sai sozinho, mesmo que o membro fique offline.",
          "A duração aceita de 1 minuto (1m) a 30 dias (30d). O alvo pode ser user (pessoas), all (todos) ou app (bots).",
        ],
        bullets: [
          "A fila de remoções fica persistida no store do bot.",
          "O Ace precisa de Gerenciar cargos e de posição acima do cargo de novato.",
          "Cargos gerenciados, @everyone e cargos acima do bot são recusados.",
        ],
      },
      {
        id: "comando-novato",
        heading: "Configurar pelo chat com a.novato",
        visual: {
          type: "command",
          title: "No Fluxer",
          command: "a.novato @Novato 24h",
          output: "Cargo de membro novo configurado: @Novato por 24h (Usuários)!",
        },
        paragraphs: [
          "O comando aceita a configuração completa em uma linha ou subcomandos separados para cargo, tempo e alvo. Use off para desligar mantendo a configuração e limpar para remover tudo e cancelar remoções pendentes.",
        ],
        code: {
          title: "exemplos de novato",
          copyLabel: "Copiar exemplos de novato",
          content: [
            "a.novato @Novato 24h",
            "a.novato @Novato 7d user",
            "a.novato cargo @Novato",
            "a.novato tempo 3d",
            "a.novato alvo all",
            "a.novato pendentes",
            "a.novato off",
            "a.novato limpar",
          ].join("\n"),
        },
        table: {
          caption: "Subcomandos do a.novato",
          headers: ["Comando", "Efeito"],
          rows: [
            ["a.novato @cargo <tempo> [user|all|app]", "Configura cargo, duração e alvo de uma vez."],
            ["a.novato cargo @cargo", "Troca só o cargo."],
            ["a.novato tempo <duração>", "Troca só a duração (1m a 30d)."],
            ["a.novato alvo <user|all|app>", "Troca só quem recebe o cargo."],
            ["a.novato on / off", "Liga ou desliga mantendo a configuração."],
            ["a.novato pendentes", "Lista quem está com o cargo temporário e quando sai."],
            ["a.novato limpar", "Remove a configuração e cancela remoções pendentes."],
          ],
        },
      },
      {
        id: "painel-novato",
        heading: "Configurar pelo painel",
        paragraphs: [
          "No painel, o módulo Novato tem o cargo, a duração com atalhos de 10m, 1h, 24h, 3d, 7d e 30d, o público alvo em Pessoas, Todos ou Bots e a fila de remoção automática.",
          "Ao ligar o cargo sem escolher um cargo, o painel leva você direto para a seção Novato.",
        ],
        bullets: [
          "O cartão Fila de remoção automática mostra o total de pendentes e o tempo restante de cada um.",
          "O atalho Remoção de cargos na Visão geral abre #/dashboard/<id>/newbie/fila.",
          "Na prévia local a fila usa dois membros de exemplo; no modo real vem do bot.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos práticos",
        paragraphs: [
          "Para dar boas-vindas com um cargo de 24 horas para pessoas, configure cargo e duração juntos. Para um evento de 7 dias que vale para todos, use all no final.",
        ],
        code: {
          title: "fluxo completo pelo chat",
          copyLabel: "Copiar fluxo de novato",
          content: [
            "a.novato @Novato 24h user",
            "a.novato",
            "a.novato pendentes",
            "a.novato tempo 7d",
            "a.novato off",
          ].join("\n"),
        },
      },
      {
        id: "limites-e-erros",
        heading: "Limites e erros comuns",
        bullets: [
          "Duração fora de 1m a 30d: recusada com aviso.",
          "Cargo acima do bot ou gerenciado: recusado na validação.",
          "Membro não recebeu: verifique a permissão Gerenciar cargos do Ace e a hierarquia.",
          "Cargo não sai: rode a.novato pendentes e confira se o bot está online para o sweeper remover.",
        ],
      },
    ],
  },
  {
    slug: "moderacao",
    title: "Moderação: punições",
    group: "Primeiros passos",
    summary:
      "Kick, ban, softban, unban e timeout: resolução de alvos, hierarquia, permissões e exemplos de cada punição.",
    related: ["cmd-kick", "cmd-ban", "cmd-softban", "cmd-unban", "cmd-timeout", "moderacao-canais"],
    sections: [
      {
        id: "hierarquia",
        heading: "Hierarquia e resolução de alvos",
        paragraphs: [
          "Todos os comandos de moderação aceitam menção, ID numérico ou nome pesquisado no servidor. No a.unban, a busca por nome consulta diretamente a lista de banimentos.",
          "Antes de executar qualquer ação, o Ace valida se tanto o autor quanto o próprio bot têm a permissão exigida e posição superior na hierarquia de cargos.",
        ],
        bullets: [
          "Você não pode moderar a si mesmo nem o próprio Ace.",
          "Alvo com cargo igual ou acima do seu é bloqueado.",
          "Se o autor não tem a permissão exigida, o comando é barrado antes de chamar a API.",
        ],
      },
      {
        id: "permissoes",
        heading: "Mapa de permissões por comando",
        paragraphs: [
          "Cada comando exige apenas a permissão correspondente no servidor, evitando pedidos desnecessários de Administrador.",
        ],
        table: {
          caption: "Permissões exigidas pelos comandos de punição",
          headers: ["Comandos", "Permissão exigida", "Detalhe"],
          rows: [
            ["a.kick", "Expulsar membros", "Motivo opcional gravado no audit log."],
            ["a.ban", "Banir membros", "Motivo opcional e registra caso de moderação."],
            ["a.softban", "Banir membros", "Bane e desbane em sequência para limpar mensagens recentes."],
            ["a.unban", "Banir membros", "Remove banimento por menção, ID ou nome na lista de bans."],
            ["a.timeout", "Moderar membros", "Aceita 10m, 2h, 1d até o limite de 28 dias."],
          ],
        },
      },
      {
        id: "punicoes",
        heading: "O que cada punição faz",
        paragraphs: [
          "As punições são independentes e podem ser combinadas com os logs de moderação para gerar trilha de auditoria.",
        ],
        bullets: [
          "a.kick expulsa o membro e registra o motivo no audit log.",
          "a.ban bane o membro; o motivo opcional é registrado.",
          "a.softban bane e desbane em sequência, limpando as mensagens recentes do membro.",
          "a.unban remove o banimento; o alvo pode ser um ID fora do servidor.",
          "a.timeout silencia o membro temporariamente, até 28 dias.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos de uso",
        visual: {
          type: "chat",
          title: "Punições no canal",
          channel: "geral",
          messages: [
            { from: "user", author: "Você", meta: "comando", text: "a.timeout @usuario 10m flood" },
            { from: "ace", text: "Feito! @usuario ficou silenciado por 10 minutos." },
            { from: "user", author: "Você", meta: "comando", text: "a.kick @usuario spam" },
            { from: "ace", text: "Feito! @usuario foi expulso do servidor." },
          ],
        },
        paragraphs: [
          "Use motivo curto e claro para facilitar a auditoria. O Ace aceita menção, ID ou nome; em nomes ambíguos, prefira menção ou ID.",
        ],
        code: {
          title: "exemplos de punições",
          copyLabel: "Copiar exemplos de punições",
          content: [
            "a.kick @usuario spam",
            "a.ban @usuario fraude no servidor",
            "a.softban @usuario raid",
            "a.timeout @usuario 10m flood",
            "a.unban 1234567890123",
            "a.unban @usuario recurso aceito",
          ].join("\n"),
        },
      },
      {
        id: "boas-praticas",
        heading: "Boas práticas",
        bullets: [
          "Confirme a hierarquia antes de aplicar punições em massa.",
          "Use timeout para interromper um incidente antes de expulsar ou banir.",
          "Configure a categoria Moderação nos logs para registrar quem puniu quem.",
          "Prefira motivo específico a mensagens genéricas.",
        ],
      },
    ],
  },
  {
    slug: "moderacao-canais",
    title: "Moderação: canais e mensagens",
    group: "Primeiros passos",
    summary:
      "Lock, unlock, clear e purge: como trancar canais, limpar mensagens e apagar conversas de um membro com segurança.",
    related: ["cmd-lock", "cmd-unlock", "cmd-clear", "cmd-purge", "moderacao"],
    sections: [
      {
        id: "lock-unlock",
        heading: "Trancar e destrancar canais",
        paragraphs: [
          "a.lock tranca o canal para novas mensagens ajustando a permissão SendMessages nos canais de texto, voz e anúncios. a.unlock desfaz a tranca.",
          "Sem canal informado, os dois usam o canal atual. Com menção ou ID, agem no canal indicado.",
        ],
        code: {
          title: "exemplos de lock e unlock",
          copyLabel: "Copiar exemplos de lock e unlock",
          content: [
            "a.lock",
            "a.lock #geral flood",
            "a.unlock",
            "a.unlock #geral",
          ].join("\n"),
        },
        bullets: [
          "Os dois comandos exigem a permissão Gerenciar cargos.",
          "O motivo opcional é registrado no audit log.",
          "A tranca altera a permissão do canal; confira os overrides antes de usar em canais com permissões personalizadas.",
        ],
      },
      {
        id: "clear-purge",
        heading: "Limpar mensagens",
        paragraphs: [
          "a.clear apaga as últimas mensagens do canal, de 1 a 99. a.purge apaga mensagens recentes de um membro específico no canal.",
          "Os dois pedem a permissão Gerenciar mensagens. O aviso de confirmação se apaga sozinho em 7 segundos.",
        ],
        code: {
          title: "exemplos de clear e purge",
          copyLabel: "Copiar exemplos de clear e purge",
          content: [
            "a.clear 20",
            "a.clear 99",
            "a.purge @usuario 25",
            "a.purge @usuario",
          ].join("\n"),
        },
        table: {
          caption: "Limites de clear e purge",
          headers: ["Comando", "Quantidade", "Observação"],
          rows: [
            ["a.clear", "1 a 99", "Apaga as últimas mensagens do canal."],
            ["a.purge", "Até 10 sem quantidade", "Com quantidade, apaga mensagens recentes do membro."],
            ["a.clear e a.purge", "Permissão Gerenciar mensagens", "A resposta de sucesso se apaga em 7s."],
          ],
        },
      },
      {
        id: "exemplos",
        heading: "Fluxo de incidente",
        paragraphs: [
          "Em um flood, trancar o canal e depois limpar as mensagens evita que o problema continue enquanto você investiga.",
        ],
        code: {
          title: "terminal, fluxo de incidente",
          copyLabel: "Copiar fluxo de incidente",
          content: [
            "a.lock #geral flood em andamento",
            "a.clear 50",
            "a.purge @usuario 25",
            "a.unlock #geral",
          ].join("\n"),
        },
      },
      {
        id: "notas",
        heading: "Notas e limites",
        bullets: [
          "a.clear e a.purge não apagam mensagens antigas além do limite aceito pela API.",
          "a.purge exige um membro alvo; use menção, ID ou nome.",
          "Se o canal não tiver permissão para o Ace, o comando informa a falha.",
          "Ative os logs de Moderação e Mensagens para manter o registro do que foi removido.",
        ],
      },
    ],
  },
  {
    slug: "marca",
    title: "Manual de marca",
    group: "Projeto",
    summary:
      "Resumo oficial de BRAND.md: geometria da esfera, Ace Blue, novo Canary Electric e legado laranja deprecated, tipografia, voz e assets.",
    related: ["inicio", "agente-ia"],
    sections: [
      {
        id: "simbolo",
        heading: "Regras do símbolo",
        paragraphs: [
          "O Ace é uma esfera chapada com dois olhos e sem boca. Toda a expressividade vem dos olhos, que permanecem sempre em Ace Eye (#F1F1F1).",
          "O novo Ace Canary troca apenas a família azul por Electric (#165DF5), mantendo olhos, neutros e estados idênticos. Canary Orange (#F5841F) é deprecated e permanece no kit histórico.",
        ],
        bullets: [
          "Esfera inteira, sem boca, sem contorno, sem sombra e sem degradê na marca.",
          "A cor da esfera indica o estado: azul é o Ace padrão; verde, vermelho e cinza são online, erro e instável.",
          "Electric (#165DF5) é o acento da interface e a cor da esfera do novo Ace Canary; Ace Blue (#648DE5) permanece a cor do Ace padrão.",
          "Canary só aparece no seu canal, perfil e peças; Online, Error e Unstable só no próprio estado. O tema da interface não muda a cor da esfera.",
          "No código do bot, importe tokens de src/brand.ts em vez de escrever hex manualmente.",
        ],
      },
      {
        id: "cores",
        heading: "Paleta oficial",
        paragraphs: [
          "Este website utiliza o sistema de design próprio Ace UI: Electric (#165DF5) é a cor de ação da interface (site, docs, dashboard e componentes), Ace Blue (#648DE5) é a cor do personagem/bot e da arte, e o branco de complemento é a base de superfície. Contraste mínimo WCAG AA em tema claro e tema escuro.",
        ],
        table: {
          caption: "Cores oficiais do manual de marca do Ace",
          headers: ["Uso", "Nome", "Hex"],
          rows: [
            ["Ace padrão", "Ace Blue", "#648DE5"],
            ["Ace Canary", "Canary Electric", "#165DF5"],
            ["Canary legado (deprecated)", "Canary Orange", "#F5841F"],
            ["Olhos", "Ace Eye", "#F1F1F1"],
            ["Fundo escuro e texto", "Ink", "#171717"],
            ["Online", "Online", "#34B878"],
            ["Erro e offline", "Error", "#E53E3E"],
            ["Instável", "Unstable", "#8C919A"],
          ],
        },
      },
      {
        id: "tipografia",
        heading: "Tipografia e voz",
        paragraphs: [
          "Geist (400–700) é a fonte principal; Geist Mono é usada em comandos, IDs e código. Peças de status prontas usam Liberation Sans Bold e Lora SemiBold.",
          "Nas respostas de comandos, o tom é curto e direto em pt-BR (pong!, trancado., feito.). O nome aparece como ace nas respostas e Ace no início de frase.",
        ],
        bullets: [
          "Evite gírias e textos longos em respostas de comando.",
          "Use os mesmos emojis e vocabulário do bot para manter consistência.",
          "Texto de manual e documento é formal, sem gírias.",
        ],
      },
      {
        id: "estudio",
        heading: "Estúdio",
        paragraphs: [
          "O Estúdio do Ace é o gerador completo da marca: personalize expressão, estado, cor da esfera, fundo, pose, gesto, olhar, velocidade, tamanho e formato; monte uma timeline com keyframes de expressão e olhar; e exporte SVG, PNG, WebP, GIF, APNG, vídeo, folha de expressões ou JSON da configuração.",
          "O artefato standalone também pode ser aberto direto do disco (ace-estudio.html), sem depender do site.",
        ],
      },
      {
        id: "assets",
        heading: "Assets e manual completo",
        paragraphs: [
          "O resumo fica em BRAND.md. O manual padrão está em brand/kit/01-guia/ace-manual-de-marca.pdf e o novo Canary em brand/kit/canary-electric/01-guia/ace-canary-manual-de-marca.pdf. O PDF de brand/kit/canary/ é laranja legado, deprecated.",
        ],
        bullets: [
          "brand/kit/02-logo/: logo em SVG e PNG.",
          "brand/kit/03-cores/: paleta e tokens em CSS, JSON, TXT e PNG.",
          "brand/kit/04-expressoes/: as 11 expressões.",
          "brand/kit/08-emojis/: emojis 512×512 para o Fluxer.",
          "brand/kit/canary-electric/: novo Ace Canary, avatar 512×512 e banners Discord 1500×600.",
          "brand/kit/canary/: Canary Orange deprecated; arquivos históricos preservados.",
        ],
      },
    ],
  },
  {
    slug: "seguranca",
    title: "Segurança",
    group: "Projeto",
    summary:
      "Como reportar vulnerabilidades em particular, versões suportadas e o que já está aplicado no bot.",
    related: ["marca", "moderacao", "agente-ia"],
    sections: [
      {
        id: "reportar",
        heading: "Reportar uma vulnerabilidade",
        paragraphs: [
          "O Ace modera servidores e conversa por menção ou DM. Falhas que afetam permissões (lock e unlock, kick e ban) ou expõem canais e dados são tratadas como vulnerabilidade, com correção prioritária.",
          "Não abra issue pública. Use um dos canais abaixo; o relato fica restrito entre você e o autor até a correção ser publicada.",
        ],
        bullets: [
          "GitHub → aba Security → Report a vulnerability (recomendado; privado por padrão): https://github.com/horizzon3507/ace/security/advisories/new",
          "GitHub → aba Security, para avisos publicados e o formulário de reporte: https://github.com/horizzon3507/ace/security",
          "DM para o autor no Fluxer (horizzon3507), se preferir.",
        ],
      },
      {
        id: "o-que-incluir",
        heading: "O que incluir no reporte",
        bullets: [
          "Comando ou fluxo afetado: cite o caminho exato, como a.lock, a.ban, uma menção ao Ace ou uma mensagem direta.",
          "O que aconteceu: descreva o comportamento observado e o que deveria acontecer no lugar.",
          "Passos para reproduzir: inclua o servidor, os cargos e as permissões envolvidas, de forma que outra pessoa consiga repetir.",
          "Logs relevantes: anexe apenas o trecho necessário. Nunca envie tokens, chaves ou dados pessoais.",
        ],
      },
      {
        id: "versoes",
        heading: "Versões e tempo de resposta",
        paragraphs: [
          "O projeto está em desenvolvimento ativo. Só a versão mais recente na branch main recebe correções de segurança.",
        ],
        table: {
          caption: "Versões que recebem correções de segurança",
          headers: ["Versão", "Suporte"],
          rows: [["main", "Sim · versão mais recente"]],
        },
        bullets: [
          "Prioridade sobre features: correções de vulnerabilidade passam na frente de qualquer trabalho novo.",
          "Resposta o quanto antes, com o que já se sabe e o próximo passo.",
          "Correção antes da menção pública: a correção sai na main antes de qualquer nota no changelog ou aviso aberto.",
          "Versões anteriores não recebem correções retroativas.",
        ],
      },
      {
        id: "dia-a-dia",
        heading: "O que já está aplicado no bot",
        bullets: [
          "Menor privilégio: antes de qualquer ação de moderação, o Ace valida a hierarquia de cargos do autor e do próprio bot; kick, ban, lock e unlock não passam por cima de quem está acima.",
          "Anti-SSRF no fetch_page: a ferramenta que lê páginas bloqueia IPs privados e redes locais, para que o agente não seja usado como ponte para a rede interna.",
          "Logs com redaction: chaves de IA, tokens Tavily e FLUXER_BOT_TOKEN passam por redaction automática e nunca aparecem nos logs.",
          "Limites operacionais do agente: até 3 autores conversando em paralelo, cooldown de 5 s por usuário, 8 requisições por minuto por usuário e 24 por minuto por servidor.",
          "Moderação é superfície sensível: falhas que afetam permissões ou expõem canais e dados são tratadas como vulnerabilidade, não como bug comum de interface.",
        ],
      },
      {
        id: "arquivo",
        heading: "Política no repositório",
        paragraphs: [
          "A política completa também fica em SECURITY.md no repositório: https://github.com/horizzon3507/ace/blob/main/SECURITY.md",
        ],
      },
    ],
  },
  {
    slug: "contribuir",
    title: "Contribuir",
    group: "Projeto",
    summary:
      "Ambiente, verificações, commits, branches e o passo a passo para criar um comando novo.",
    related: ["inicio", "seguranca"],
    sections: [
      {
        id: "ambiente",
        heading: "Ambiente",
        paragraphs: [
          "Desenvolvimento local usa Bun 1.4.2 ou mais novo: rode bun install, copie .env.example para .env e preencha FLUXER_BOT_TOKEN. Em produção, use Node 22.21+ com npm install e npm start.",
        ],
        code: {
          title: "ambiente",
          copyLabel: "Copiar comandos de ambiente",
          content: "bun install\ncp .env.example .env",
        },
      },
      {
        id: "antes-de-commitar",
        heading: "Antes de commitar",
        paragraphs: [
          "Os quatro precisam passar: npm run typecheck, npm run lint, npm test e npm run check. Os testes rodam com tsx --test sobre test/ (incluindo test/performance.test.ts).",
          "Metadados estáticos de comandos (aliases, permissions, botPermissions, examples, checks) devem usar arrays congelados (Object.freeze) e cooldown numérico em ms sempre que possível.",
        ],
        code: {
          title: "verificação",
          copyLabel: "Copiar verificações",
          content: "bun run typecheck\nbun run lint\nbun run test\nbun run check",
        },
      },
      {
        id: "commits",
        heading: "Commits",
        bullets: [
          "Um commit por mudança lógica, no estilo breakable-commits.",
          "Prefixos: feat:, fix:, refactor:, test:, docs:, chore:, build:.",
          "Cada commit precisa ser pequeno, revisável e deixar o projeto funcionando.",
          "Mensagens em pt-BR no infinitivo, como o histórico — feat: comando uptime, fix: rejeita prefixo com espaco.",
          "Nada de wip, commit vazio ou dois assuntos no mesmo commit.",
          ".env, data/ e qualquer segredo nunca entram.",
        ],
      },
      {
        id: "branches",
        heading: "Branches",
        paragraphs: [
          "Desenvolva no canary, tudo local: commits e validação (npm run typecheck + npm test) ficam na máquina. Nada é pushado até o dono do repo pedir; aí vão as duas:",
          "git push origin canary canary:main",
          "As duas branches seguem o mesmo histórico — o clone de produção observa main e o de homologação observa canary, e o deploy-watch de cada instância se atualiza quando a sua branch muda no GitHub.",
        ],
      },
      {
        id: "novo-comando",
        heading: "Novo comando",
        bullets: [
          "commands/nome.ts com defineCommand — name, description, aliases, cooldown, e guildOnly/permissions/botPermissions quando couber.",
          "Textos em pt-BR, emojis via emoji de src/emoji.ts — resolva dentro do run() para o hot-reload pegar; emoji novo entra como chave nova nesse arquivo.",
          "Asset, embed ou moderação? Reuse os runners de src/ (replyUserAsset, replyGuildAsset, replyAsset, runModeration) em vez de duplicar fetch/reply.",
          "Registre o nome no categories de commands/ajuda.ts, senão o comando cai em Outros.",
          "Teste em test/ no padrão dos existentes (createTestBot de yuzuha/testing).",
          "Bullet na versão em desenvolvimento do CHANGELOG.md — adições entram; edições e fixes de adições, não.",
          "Linha na tabela de comandos do README.md.",
        ],
      },
      {
        id: "hot-reload",
        heading: "Hot-reload",
        paragraphs: [
          "Com bun run dev, salvar recarrega commands/ e os arquivos de runtime de src/ (menção, prefixo, marca, emojis, cargo de entrada, kick/ban). yuzuha.config.ts, a CLI e o resto de src/ pedem reinício. Estado global que se reconstrói a cada reload não se sustenta — cache de prefixo vive na store do Yuzuha por isso.",
        ],
      },
    ],
  },
  {
    slug: "licenca",
    title: "Licença",
    group: "Projeto",
    summary:
      "O Ace é distribuído sob a GNU Affero General Public License v3.0 (AGPL-3.0-only): o que você pode fazer, o que precisa manter e o que muda ao oferecer o bot como serviço em rede.",
    related: ["marca", "contribuir"],
    sections: [
      {
        id: "resumo",
        heading: "Resumo em português",
        paragraphs: [
          "O código do bot, o website e a documentação estão no mesmo repositório e são distribuídos sob a GNU Affero General Public License v3.0 (AGPL-3.0-only). O texto oficial, em inglês, está no arquivo LICENSE e prevalece em caso de dúvida: https://github.com/horizzon3507/ace/blob/main/LICENSE",
          "Esta página é uma explicação em português dos pontos principais, não uma tradução jurídica oficial.",
        ],
      },
      {
        id: "liberdades",
        heading: "O que você pode fazer",
        bullets: [
          "Usar o Ace para qualquer finalidade, inclusive comercial.",
          "Estudar o código e adaptá-lo às suas necessidades.",
          "Modificar o projeto e distribuir cópias das versões originais ou modificadas.",
          "Cobrar pela distribuição ou pelo suporte, desde que mantenha os direitos e as obrigações da licença.",
        ],
      },
      {
        id: "obrigacoes",
        heading: "O que a licença exige",
        bullets: [
          "Manter o aviso de copyright e a licença junto das cópias distribuídas.",
          "Disponibilizar o código-fonte correspondente, sob a mesma AGPL-3.0, a quem receber uma cópia do software.",
          "Indicar claramente as alterações feitas no código.",
          "Não remover avisos de licença nem impor restrições adicionais ao que a AGPL garante.",
          "Se você oferecer o software como serviço em rede, disponibilizar o código-fonte correspondente aos usuários desse serviço (artigo 13 da AGPL).",
        ],
      },
      {
        id: "rede",
        heading: "Serviço em rede",
        paragraphs: [
          "A AGPL foi criada para proteger a liberdade também quando o software roda em servidores. Quem altera e distribui o projeto, ou o oferece como serviço em rede, mantém o código aberto sob a mesma licença.",
          "No Ace, isso vale para o bot rodando em um servidor do Fluxer e para qualquer versão modificada do website ou da API.",
        ],
      },
      {
        id: "garantias",
        heading: "Sem garantia",
        bullets: [
          "O software é distribuído no estado em que se encontra, sem garantia expressa ou implícita.",
          "Os autores e contribuidores não se responsabilizam por danos decorrentes do uso do software.",
          "A licença concede direitos de uso, estudo, modificação e distribuição; não há garantia de adequação a um uso específico.",
        ],
      },
      {
        id: "texto-oficial",
        heading: "Texto oficial",
        paragraphs: [
          "Leia a licença completa em LICENSE no repositório: https://github.com/horizzon3507/ace/blob/main/LICENSE",
          "Copyright (C) 2026 horyworks / horizzon3507. O projeto está em desenvolvimento ativo; a versão mais recente na branch main recebe correções.",
        ],
      },
    ],
  },
  {
    slug: "termos",
    title: "Termos e condições",
    group: "Projeto",
    summary:
      "Regras de uso do bot Ace no Fluxer, do painel e do website, incluindo moderação, agente de IA experimental, disponibilidade e licença.",
    related: ["privacidade", "licenca", "seguranca"],
    sections: [
      {
        id: "uso",
        heading: "Uso do Ace",
        paragraphs: [
          "O Ace é um bot para o Fluxer disponibilizado por horizzon3507. Ao convidar o bot para um servidor, usar o painel ou acessar o website, você concorda com estes termos e com os termos e políticas do próprio Fluxer, que continuam valendo para a sua conta e o seu servidor.",
          "O bot é fornecido como está, sem garantia de disponibilidade contínua, ausência de erros ou adequação a um objetivo específico. O uso é por sua conta e risco.",
        ],
      },
      {
        id: "moderacao",
        heading: "Moderação e permissões",
        bullets: [
          "O Ace executa ações de moderação (como kick, ban, timeout, lock, unlock, clear e purge) somente dentro das permissões que você e o Fluxer concederam ao bot.",
          "Quem configura e usa comandos de moderação é responsável pelas ações tomadas no servidor, incluindo a hierarquia de cargos e as permissões dos autores.",
          "O Ace não substitui as regras do Fluxer nem a moderação humana; falhas de configuração são de responsabilidade de quem administra o servidor.",
        ],
      },
      {
        id: "agente",
        heading: "Agente de IA (experimental)",
        paragraphs: [
          "O agente de IA responde a menções, replies e mensagens diretas quando configurado com provedores compatíveis. É um recurso experimental: respostas podem estar incorretas, incompletas ou desatualizadas e não devem ser tratadas como aconselhamento profissional.",
          "O agente possui limites de concorrência, cooldown e requisições por usuário e por servidor. O uso abusivo, tentativas de burlar limites ou de usar as ferramentas para acessar redes internas são proibidos.",
        ],
      },
      {
        id: "uso-aceitavel",
        heading: "Uso aceitável",
        bullets: [
          "Não use o Ace para spam, assédio, conteúdo ilegal, coleta de dados de terceiros sem autorização ou qualquer atividade que viole as regras do Fluxer ou a legislação aplicável.",
          "Não tente explorar falhas de permissão, injeção de prompts ou ferramentas do agente para obter acesso indevido. Reporte vulnerabilidades em particular pela página de Segurança.",
          "O uso do bot e do painel pode ser limitado ou suspenso em caso de abuso, risco à segurança ou descumprimento destes termos.",
        ],
      },
      {
        id: "disponibilidade",
        heading: "Disponibilidade e mudanças",
        paragraphs: [
          "O projeto está em desenvolvimento ativo (1.0 em alpha) e pode mudar, ganhar ou perder recursos, comandos e integrações sem aviso prévio. Correções de segurança e atualizações saem primeiro na branch main.",
          "Estes termos podem ser atualizados para refletir mudanças no bot, no painel ou na legislação. A versão vigente fica sempre nesta página.",
        ],
      },
      {
        id: "licenca",
        heading: "Licença e propriedade",
        paragraphs: [
          "O código do bot, do website e da documentação é distribuído sob a GNU Affero General Public License v3.0 (AGPL-3.0-only). Os termos de uso não substituem nem restringem os direitos concedidos pela licença; veja a página de Licença para o resumo em português.",
          "A marca Ace, o personagem e os assets visuais seguem o Manual de marca e podem ser usados conforme as regras de identidade descritas nele.",
        ],
      },
      {
        id: "contato",
        heading: "Contato",
        paragraphs: [
          "Dúvidas sobre estes termos podem ser enviadas ao autor pelo GitHub: https://github.com/horizzon3507/ace",
          "Vulnerabilidades de segurança devem ser reportadas em particular, conforme a página de Segurança.",
        ],
      },
    ],
  },
  {
    slug: "privacidade",
    title: "Privacidade",
    group: "Projeto",
    summary:
      "Quais dados o Ace processa no bot, no agente de IA e no painel, por quanto tempo ficam guardados e como solicitar remoção.",
    related: ["termos", "seguranca", "agente-ia"],
    sections: [
      {
        id: "dados-bot",
        heading: "Dados processados pelo bot",
        bullets: [
          "Conteúdo de mensagens necessário para executar comandos, menções, replies e mensagens diretas ao agente de IA.",
          "Configurações do servidor: prefixo, autorole, cargos por reação, cargo de novato, canais de logs, configurações do agente e cargos/canais criados ou editados por comandos.",
          "Identificadores do Fluxer (servidor, canal, usuário, cargo e mensagem) usados para executar ações, registrar auditoria e responder.",
        ],
      },
      {
        id: "armazenamento",
        heading: "Onde fica guardado",
        paragraphs: [
          "As configurações do bot ficam no armazenamento local do Yuzuha, no diretório de dados da instância (pasta data/), sob o nome ace. O token do bot e as chaves de IA ficam em variáveis de ambiente (.env) e não são versionados.",
          "O Ace não vende dados, não cria perfis publicitários e não compartilha dados com terceiros além do necessário para operar o bot e as integrações configuradas.",
        ],
      },
      {
        id: "agente-memoria",
        heading: "Agente de IA e memória",
        bullets: [
          "Turnos recentes de conversa ficam em memória RAM e expiram por ACE_AI_MEMORY_TTL_MS.",
          "Resumos persistidos expiram em 7 dias por padrão (ACE_AI_MEMORY_SUMMARY_TTL_MS) e memos em 90 dias (ACE_AI_MEMORY_MEMO_TTL_MS).",
          "a.agente limpar eu remove memos pessoais, turnos atribuídos ao autor e resumos participativos; a.agente limpar canal ou a.agente limpar servidor exigem permissão de Gerenciar Servidor.",
          "Quando o agente usa ferramentas externas (clima, bolsa, esportes, pesquisa web, leitura de páginas), os dados necessários à consulta podem ser enviados ao provedor correspondente. O agente fica desativado se nenhuma chave de provedor estiver configurada.",
        ],
      },
      {
        id: "logs",
        heading: "Logs e auditoria",
        paragraphs: [
          "Servidores podem configurar canais de logs para mensagens, membros, moderação, servidor e voz. Esses registros ficam no próprio Fluxer, no canal escolhido pelo servidor.",
          "Tokens, chaves de IA e FLUXER_BOT_TOKEN passam por redaction automática e não aparecem nos logs do bot.",
        ],
      },
      {
        id: "painel",
        heading: "Painel e website",
        bullets: [
          "O painel usa login OAuth2 do Fluxer para identificar sua conta e os servidores em que você pode administrar o bot; a sessão fica no seu navegador.",
          "O website é estático e guarda apenas preferências locais do navegador, como o tema claro/escuro e o tema do Estúdio.",
          "A API do painel é iniciada pelo CLI da instância e usa as configurações do servidor para exibir e salvar os módulos.",
        ],
      },
      {
        id: "retencao",
        heading: "Retenção e exclusão",
        paragraphs: [
          "Configurações do servidor permanecem enquanto o bot estiver no servidor ou até serem alteradas/removidas por um administrador. Memórias do agente seguem os prazos acima ou podem ser apagadas pelos comandos de limpeza.",
          "Para pedir a remoção de dados de uma instância ou esclarecer dúvidas, fale com o autor pelo GitHub: https://github.com/horizzon3507/ace",
        ],
      },
      {
        id: "seguranca",
        heading: "Segurança",
        paragraphs: [
          "O Ace aplica menor privilégio, valida hierarquia de cargos, bloqueia IPs privados na leitura de páginas (anti-SSRF) e limita o uso do agente. Falhas que afetam permissões ou expõem dados devem ser reportadas em particular pela página de Segurança.",
        ],
      },
    ],
  },
  {
    slug: "dashboard",
    title: "Painel do servidor",
    group: "Dashboard",
    summary:
      "Como abrir o painel, alternar entre servidores e seções, usar a prévia local em desenvolvimento, entender as rotas e salvar configurações com segurança.",
    related: ["dashboard-acesso", "dashboard-autorole", "dashboard-novato", "dashboard-logs", "dashboard-agente"],
    sections: [
      {
        id: "abrir-painel",
        heading: "Abrir e navegar",
        note:
          "Você não precisa programar para usar o painel. Se você não vai hospedar o bot, ignore a página Login e hospedagem.",
        paragraphs: [
          "O painel fica em https://dash.tryace.site/#/dashboard (o alias #/painel também funciona). A barra superior mostra a marca, o botão de menu no celular e as ações (Documentação, tema e conta).",
          "O menu lateral reúne o seletor de servidores, Visão geral, Prefixo e os módulos Agente, Autorole, Novato, Logs e Cargos por Reação.",
          "Na tela Meus servidores (#/dashboard/servidores), a busca filtra pelo nome. Você só vê servidores em que tem a permissão Gerenciar servidor; servidores onde o Ace ainda não está aparecem em Adicionar Ace com o convite já apontando para o servidor.",
        ],
        bullets: [
          "Rotas diretas: #/dashboard/<id>/overview, general, ai, autorole, newbie, logs e reactionrole.",
          "A fila de novatos também abre direto em #/dashboard/<id>/newbie/fila.",
          "O título da aba segue o padrão Seção · Servidor · Ace.",
          "O botão de tema alterna entre claro e escuro e é salvo no navegador.",
        ],
      },
      {
        id: "previa-local",
        heading: "Prévia local (somente em desenvolvimento)",
        paragraphs: [
          "Quando a API do painel não está disponível ou você não entrou com o Fluxer, o painel abre em modo de prévia com dois servidores de exemplo: Comunidade Fluxer e Servidor de Testes.",
          "A prévia usa dados fictícios de canais, cargos, memórias, runtime de IA e fila de novatos. As alterações ficam só no localStorage do navegador, na chave ace-dashboard-guilds-v1, e nunca chegam ao bot.",
        ],
        bullets: [
          "Use a prévia para conhecer os módulos e testar a interface antes de configurar o login OAuth2.",
          "O botão Entrar com Fluxer na tela https://dash.tryace.site/#/dashboard/entrar inicia o login real.",
          "Ao sair da conta, o painel volta para a tela de login (ou para a prévia local em desenvolvimento).",
        ],
      },
      {
        id: "visao-geral",
        heading: "Visão geral do servidor",
        visual: {
          type: "panel",
          title: "Comunidade Fluxer",
          subtitle: "Visão geral do servidor",
          stats: [
            { label: "Módulos ativos", value: "5 / 5" },
            { label: "Canais de texto", value: "7" },
            { label: "Cargos disponíveis", value: "5" },
            { label: "Novatos na fila", value: "2" },
          ],
          rows: [
            { label: "Agente", detail: "Padrão · 5s · 2 canais", state: "on" },
            { label: "Autorole", detail: "Cargos para pessoas e bots", state: "on" },
            { label: "Novato", detail: "@Novato por 24h", state: "on" },
            { label: "Logs", detail: "#logs · 4 categorias", state: "on" },
            { label: "Cargos por Reação", detail: "1 painel · 2 ligações", state: "on" },
          ],
        },
        paragraphs: [
          "A Visão geral resume o servidor em quatro contadores: módulos ativos, canais de texto, cargos disponíveis e novatos na fila. Abaixo ficam os módulos com resumo do estado e um switch para ligar ou desligar os que têm ação direta.",
          "Os atalhos levam ao Prefixo e à fila de remoção de cargos de novato, com a contagem de membros e o tempo até a próxima remoção.",
        ],
      },
      {
        id: "rotas",
        heading: "Rotas do painel",
        paragraphs: [
          "As rotas usam hash e podem ser abertas diretamente no navegador. Trocar de servidor mantém a seção atual quando possível.",
        ],
        table: {
          caption: "Rotas principais do painel",
          headers: ["Rota", "Tela"],
          rows: [
            ["#/dashboard", "Visão geral do primeiro servidor selecionável."],
            ["#/dashboard/entrar", "Tela de login OAuth2 do Fluxer."],
            ["#/dashboard/servidores", "Lista e busca de servidores gerenciáveis."],
            ["#/dashboard/<id>/overview", "Visão geral do servidor."],
            ["#/dashboard/<id>/general", "Prefixo dos comandos."],
            ["#/dashboard/<id>/ai", "Módulo do agente de IA."],
            ["#/dashboard/<id>/autorole", "Cargos automáticos de entrada."],
            ["#/dashboard/<id>/newbie", "Cargo temporário de novato."],
            ["#/dashboard/<id>/newbie/fila", "Fila de remoção do cargo de novato."],
            ["#/dashboard/<id>/logs", "Logs de auditoria."],
            ["#/dashboard/<id>/reactionrole", "Cargos por Reação por mensagem."],
          ],
        },
      },
      {
        id: "reaction-role",
        heading: "Cargos por Reação",
        paragraphs: [
          "O módulo Cargos por Reação liga emojis de mensagens a cargos. Quem reagir recebe o cargo; ao tirar a reação, perde o cargo. O mesmo sistema está disponível pelo comando a.reactionrole.",
          "Cada painel é uma mensagem identificada pelo ID, com o canal escolhido no seletor e uma lista de ligações de emoji para cargo. O canal pode ser de texto, anúncio ou de voz, inclusive o chat de canais de voz. O cargo sai do seletor de cargos; o campo ID manual do cargo atende casos fora da lista. O painel mostra o nome quando o cargo está disponível.",
          "Ao salvar, o Ace reage na mensagem com cada emoji configurado e retira a reação quando uma ligação é removida. O mesmo acontece pelo comando a.reactionrole.",
        ],
        bullets: [
          "Até 25 mensagens com cargos por reação por servidor e até 20 ligações por mensagem.",
          "Use um emoji único por ligação na mesma mensagem.",
          "O bot precisa de Gerenciar Cargos e Adicionar Reações para aplicar as reações.",
          "Reagir entrega o cargo e tirar a reação remove; se a mesma pessoa ainda tiver outra reação ligada ao mesmo cargo, o cargo fica.",
        ],
      },
      {
        id: "salvar",
        heading: "Salvar, descartar e validar",
        paragraphs: [
          "Editar qualquer campo marca o servidor como Alterações não salvas e mostra a barra de ação no rodapé. Salvar alterações envia apenas as seções que mudaram; Descartar devolve o formulário ao último estado salvo.",
          "Antes de salvar, o painel valida os limites de cada módulo e mostra o problema como um link que leva direto à seção correspondente.",
          "Em modo real, o botão Atualizar recarrega configuração, canais, cargos, memórias e runtime do servidor. Com alterações pendentes ou durante um salvamento, a troca de servidor pede confirmação.",
        ],
        bullets: [
          "No modo real o toast confirma Alterações salvas no bot; na prévia ele avisa que as configurações foram salvas neste navegador.",
          "Erros de API aparecem em toast e mantêm o formulário como estava.",
          "Salvar pelo painel tem o mesmo efeito de configurar pelo chat, nos módulos que têm comando equivalente.",
        ],
      },
    ],
  },
  {
    slug: "dashboard-acesso",
    title: "Login e hospedagem",
    group: "Dashboard",
    summary:
      "OAuth2 do Fluxer, variáveis de ambiente, porta da API, build estático, proxy reverso, segurança e rotas da API do painel.",
    related: ["dashboard", "configuracao-avancada"],
    sections: [
      {
        id: "fluxo-login",
        heading: "Fluxo de login OAuth2",
        visual: {
          type: "flow",
          steps: [
            { label: "Entrar com Fluxer", detail: "Abrir https://dash.tryace.site/#/dashboard/entrar" },
            { label: "Autorizar a conta", detail: "Ace pede identify e guilds" },
            { label: "Escolher servidor", detail: "Só aparecem onde você gerencia" },
            { label: "Configurar", detail: "Salvar alterações no painel" },
          ],
        },
        note:
          "Esta página é para quem vai hospedar o bot e o site. Se você só quer usar o painel, veja Painel do servidor.",
        paragraphs: [
          "O login usa OAuth2 do Fluxer com os escopos identify e guilds. Ao entrar, o painel pede permissão Gerenciar servidor e lista apenas os servidores em que você pode configurar o Ace.",
          "A sessão fica em um cookie HttpOnly, SameSite=Lax por 24 horas. O login e o callback têm limite de 40 tentativas por minuto por IP; gravações e testes de logs têm limites próprios.",
          "Ao sair, o cookie de sessão é apagado e o painel volta à tela de login (ou à prévia local em desenvolvimento).",
        ],
        bullets: [
          "Rotas do fluxo: /api/auth/login, /api/auth/callback e /api/auth/logout.",
          "Erros comuns voltam para https://dash.tryace.site/#/dashboard com auth_error=missing_secret, invalid_state, token_exchange, profile_fetch ou oauth_failed.",
          "O login real só aparece quando FLUXER_CLIENT_SECRET está definido e a API responde.",
        ],
      },
      {
        id: "env",
        heading: "Variáveis de ambiente",
        paragraphs: [
          "Defina as variáveis no .env do bot. Sem FLUXER_CLIENT_SECRET o login fica indisponível; a prévia local continua funcionando em desenvolvimento.",
        ],
        table: {
          caption: "Configuração do painel e do login",
          headers: ["Variável", "Padrão", "Função"],
          rows: [
            ["FLUXER_CLIENT_ID", "1565400101596172288", "ID do aplicativo OAuth2 no Fluxer."],
            ["FLUXER_CLIENT_SECRET", "Obrigatório para login", "Segredo do aplicativo; sem ele a tela de login mostra o aviso de configuração."],
            ["FLUXER_REDIRECT_URI", "https://dash.tryace.site/api/auth/callback", "URL de retorno registrada no Fluxer; use a mesma nos dois lados. Com vários domínios, liste uma por origem, separadas por vírgula."],
            ["ACE_DASHBOARD_ENABLED", "1", "Com 0, a API e o login não sobem."],
            ["ACE_DASHBOARD_PORT", "3480", "Porta local da API do painel."],
            ["ACE_DASHBOARD_WEB_ORIGIN", "https://dash.tryace.site", "Origem do painel para redirects e checagem de mesma origem. Aceita lista separada por vírgula; a primeira é a principal."],
            ["ACE_DASHBOARD_TRUST_PROXY", "0", "Com 1, aceita X-Forwarded-Proto, X-Forwarded-Host e X-Forwarded-For de um proxy confiável."],
          ],
        },
        code: {
          title: ".env, painel e OAuth2",
          copyLabel: "Copiar configuração do painel",
          content: [
            "FLUXER_CLIENT_ID=1565400101596172288",
            "FLUXER_CLIENT_SECRET=seu-segredo",
            "FLUXER_REDIRECT_URI=http://localhost:5173/api/auth/callback",
            "ACE_DASHBOARD_ENABLED=1",
            "ACE_DASHBOARD_PORT=3480",
            "ACE_DASHBOARD_WEB_ORIGIN=http://localhost:5173",
            "# ACE_DASHBOARD_TRUST_PROXY=1  # apenas atrás de proxy reverso confiável",
          ].join("\n"),
        },
      },
      {
        id: "rodar-painel",
        heading: "Rodar o painel localmente",
        paragraphs: [
          "A API do painel só sobe pelo CLI do bot, em bun run dev ou npm start; importar yuzuha.config.ts sozinho não inicia servidor. Por padrão ela escuta em 127.0.0.1:3480.",
          "Em desenvolvimento, rode o site com bun run dev em website/ e use ACE_DASHBOARD_WEB_ORIGIN=http://localhost:5173. Em produção, rode npm run build em website/ e deixe a API servir website/dist na mesma origem.",
        ],
        code: {
          title: "terminal, painel",
          copyLabel: "Copiar comandos do painel",
          content: [
            "cd website",
            "npm install",
            "npm run build",
            "cd ..",
            "npm run dev",
          ].join("\n"),
        },
        bullets: [
          "O build estático fica em website/dist; a API entrega index.html para rotas do site e mantém /api/* para o painel.",
          "Sem build, a API responde apenas as rotas /api.",
        ],
      },
      {
        id: "proxy",
        heading: "Proxy reverso e segurança",
        paragraphs: [
          "Atrás de Nginx, Caddy ou Cloudflare, defina ACE_DASHBOARD_WEB_ORIGIN com a URL pública e ACE_DASHBOARD_TRUST_PROXY=1. Sem essa variável, o painel ignora cabeçalhos X-Forwarded-* e usa o host da requisição.",
          "Mutações (PUT, POST e DELETE) exigem Origin ou Referer da mesma origem configurada. Cookies ganham Secure automaticamente quando a origem é https.",
        ],
        bullets: [
          "A API não confia em X-Forwarded-* por padrão; não ative em servidor exposto diretamente.",
          "O limite de corpo JSON é de 64 KB e respostas da API não são armazenadas em cache.",
          "As respostas incluem X-Content-Type-Options, X-Frame-Options, Referrer-Policy e Cross-Origin-Resource-Policy.",
          "O cookie de sessão é HttpOnly, SameSite=Lax, com duração de 24 horas.",
        ],
      },
      {
        id: "api",
        heading: "Rotas da API",
        paragraphs: [
          "O painel usa apenas estas rotas. Todas as rotas de servidor exigem sessão e conferem se o servidor está na lista de servidores gerenciáveis do usuário.",
        ],
        table: {
          caption: "Endpoints usados pelo painel",
          headers: ["Rota", "Método", "Uso"],
          rows: [
            ["/api/status", "GET", "Online do bot; métricas e versão só com sessão."],
            ["/api/me", "GET", "Sessão atual, bot, servidores e redirect URI."],
            ["/api/auth/login", "GET", "Inicia o OAuth2 do Fluxer."],
            ["/api/auth/callback", "GET", "Troca o código, cria a sessão e volta ao painel."],
            ["/api/auth/logout", "POST", "Encerra a sessão atual."],
            ["/api/guilds/:id/config", "GET, PUT", "Lê e salva prefixo, agente, autorole, novato e logs."],
            ["/api/guilds/:id/resources", "GET", "Lista canais e cargos disponíveis."],
            ["/api/guilds/:id/logs/test", "POST", "Envia um embed de teste em um canal de logs."],
            ["/api/guilds/:id/memos", "DELETE", "Apaga as memórias do agente no servidor."],
          ],
        },
      },
      {
        id: "erros",
        heading: "Erros de login",
        paragraphs: [
          "Quando o OAuth2 falha, o painel volta para https://dash.tryace.site/#/dashboard com um código em auth_error. Use a tabela para saber onde olhar.",
        ],
        table: {
          caption: "Códigos de auth_error",
          headers: ["Código", "Causa provável", "O que fazer"],
          rows: [
            ["missing_secret", "FLUXER_CLIENT_SECRET ausente.", "Defina o segredo no .env do bot."],
            ["invalid_state", "Cookie de estado expirado ou URL de retorno diferente.", "Tente entrar novamente e confira FLUXER_REDIRECT_URI."],
            ["token_exchange", "Fluxer recusou a troca do código.", "Confira client ID, secret e redirect URI."],
            ["profile_fetch", "Falha ao buscar usuário ou servidores.", "Tente de novo; verifique a API do Fluxer."],
            ["oauth_failed", "Erro inesperado no callback.", "Confira os logs do bot e as variáveis."],
          ],
        },
      },
    ],
  },
  {
    slug: "dashboard-autorole",
    title: "Autorole no painel",
    group: "Dashboard",
    summary:
      "Como configurar os três grupos de cargos automáticos no painel, selecionar cargos, validar hierarquia e usar o equivalente por comando.",
    related: ["autorole", "cmd-autorole", "dashboard-novato"],
    sections: [
      {
        id: "grupos",
        heading: "Os três grupos",
        visual: {
          type: "panel",
          title: "Autorole",
          subtitle: "Comunidade Fluxer",
          rows: [
            { label: "Pessoas", detail: "@Membro, @Verificado", state: "on", tag: "2 cargos" },
            { label: "Bots", detail: "@Bots", state: "on", tag: "1 cargo" },
            { label: "Todos", detail: "@Comunidade", state: "on", tag: "1 cargo" },
          ],
        },
        paragraphs: [
          "O módulo Autorole tem três cartões: Pessoas (user), Bots (app) e Todos (all). Cada cartão tem um switch próprio e mostra a descrição do que aquele grupo faz.",
          "Um grupo desligado fica como off. Um grupo ligado precisa de pelo menos um cargo para salvar.",
        ],
        bullets: [
          "Pessoas: cargos entregues para novos membros humanos.",
          "Bots: cargos entregues quando um bot entra no servidor.",
          "Todos: cargos aplicados tanto para pessoas quanto para bots.",
        ],
      },
      {
        id: "selecionar-cargos",
        heading: "Selecionar cargos",
        paragraphs: [
          "Escolha cargos na lista do servidor ou adicione um cargo por ID numérico. Cada categoria aceita até 15 cargos.",
          "O contador e os chips mostram o que está selecionado. Remover todos os cargos de um grupo ligado faz a validação pedir pelo menos um cargo.",
        ],
        bullets: [
          "No modo real, o servidor recusa IDs que não pertencem ao servidor ou que não podem ser atribuídos.",
          "Na prévia local, os cargos vêm de um servidor de exemplo.",
          "Cargos gerenciados, @everyone e cargos acima do bot ou do autor são bloqueados.",
        ],
      },
      {
        id: "validacao",
        heading: "Validação e hierarquia",
        paragraphs: [
          "Antes de salvar, o painel valida cada grupo e mostra o erro como link para a seção Autorole. O bot também confere a hierarquia no momento de salvar.",
        ],
        bullets: [
          "Cargo acima do bot: o Ace não consegue atribuir; ajuste a posição dos cargos.",
          "Cargo gerenciado ou @everyone: recusado.",
          "Grupo ligado sem cargo: erro de validação no painel.",
          "Mais de 15 cargos: o limite é aplicado na seleção.",
        ],
      },
      {
        id: "exemplo-pratico",
        heading: "Exemplo passo a passo",
        paragraphs: [
          "Para configurar um servidor comum: ligue Todos com @Comunidade, ligue Pessoas com @Membro e @Verificado e ligue Bots com @Bots.",
        ],
        bullets: [
          "Abra #/dashboard/<id>/autorole.",
          "Ligue o cartão Todos e selecione @Comunidade.",
          "Ligue o cartão Pessoas e selecione @Membro e @Verificado.",
          "Ligue o cartão Bots e selecione @Bots.",
          "Clique em Salvar alterações e confira o ponto verde no menu.",
        ],
      },
      {
        id: "equivalencia-comando",
        heading: "Equivalente pelo chat",
        paragraphs: [
          "O comando a.autorole mexe nos mesmos dados do painel. Use o que for mais confortável; os dois caminhos podem ser combinados.",
        ],
        code: {
          title: "equivalente no chat",
          copyLabel: "Copiar equivalentes de autorole",
          content: [
            "a.autorole all @Comunidade",
            "a.autorole user @Membro @Verificado",
            "a.autorole app @Bots",
            "a.autorole reset app",
            "a.autorole off",
          ].join("\n"),
        },
      },
    ],
  },
  {
    slug: "dashboard-novato",
    title: "Novato no painel",
    group: "Dashboard",
    summary:
      "Cargo temporário de novato no painel: escolha do cargo, duração, público alvo, fila de remoção e equivalente por comando.",
    related: ["novato", "cmd-novato", "dashboard-autorole"],
    sections: [
      {
        id: "cargo-duracao",
        heading: "Cargo e duração",
        visual: {
          type: "panel",
          title: "Novato",
          subtitle: "Comunidade Fluxer",
          rows: [
            { label: "Cargo", detail: "@Novato", state: "on" },
            { label: "Duração", detail: "24h", state: "on", tag: "1m a 30d" },
            { label: "Público", detail: "Pessoas", state: "on" },
            { label: "Fila de remoção", detail: "2 membros aguardando", state: "pending", tag: "2 pendentes" },
          ],
        },
        paragraphs: [
          "O módulo Novato entrega um cargo ao entrar no servidor e o remove automaticamente depois do tempo definido. A duração aceita de 1 minuto (1m) a 30 dias (30d), com atalhos de 10m, 1h, 24h, 3d, 7d e 30d.",
          "Escolha o cargo na lista de cargos do servidor ou informe o ID numérico no campo manual.",
        ],
        bullets: [
          "O switch principal liga ou desliga o cargo temporário sem apagar a configuração.",
          "Ao ligar sem escolher cargo, o painel leva você direto para a seção Novato.",
          "O cargo precisa estar abaixo do Ace na hierarquia e não pode ser gerenciado.",
        ],
      },
      {
        id: "publico",
        heading: "Público alvo",
        paragraphs: [
          "Escolha quem recebe o cargo em Pessoas (user), Todos (all) ou Bots (app). O mesmo alvo existe no comando a.novato alvo.",
        ],
        bullets: [
          "Pessoas: só membros humanos recebem o cargo temporário.",
          "Todos: humanos e bots recebem.",
          "Bots: só aplicações recebem.",
        ],
      },
      {
        id: "fila",
        heading: "Fila de remoção automática",
        paragraphs: [
          "O cartão Fila de remoção automática mostra quantos membros estão aguardando a remoção do cargo e o tempo restante de cada um. A lista exibe os primeiros itens e o total de pendentes.",
          "O atalho Remoção de cargos na Visão geral abre esta seção direto em #/dashboard/<id>/newbie/fila.",
        ],
        bullets: [
          "No modo real, a fila vem do bot e atualiza ao recarregar o painel.",
          "Na prévia local, a fila usa dois membros de exemplo para ilustrar a contagem regressiva.",
        ],
      },
      {
        id: "exemplo-pratico",
        heading: "Exemplo passo a passo",
        paragraphs: [
          "Para dar boas-vindas com um cargo de 24 horas só para pessoas: abra #/dashboard/<id>/newbie, ligue o módulo, escolha @Novato, use o atalho 24h e deixe o público em Pessoas.",
        ],
        bullets: [
          "Clique em Salvar alterações.",
          "Confira o cartão Fila de remoção automática.",
          "Se quiser testar pelo chat, rode a.novato pendentes.",
        ],
      },
      {
        id: "equivalencia-comando",
        heading: "Equivalente pelo chat",
        paragraphs: [
          "O comando a.novato usa a mesma configuração do painel. Use off para desligar mantendo os dados e limpar para remover tudo.",
        ],
        code: {
          title: "equivalente no chat",
          copyLabel: "Copiar equivalentes de novato",
          content: [
            "a.novato @Novato 24h user",
            "a.novato tempo 7d",
            "a.novato alvo all",
            "a.novato pendentes",
            "a.novato off",
            "a.novato limpar",
          ].join("\n"),
        },
      },
    ],
  },
  {
    slug: "dashboard-logs",
    title: "Logs no painel",
    group: "Dashboard",
    summary:
      "Canais, categorias, canais dedicados, filtros, teste de envio e os mesmos ajustes pelo comando a.logs.",
    related: ["cmd-logs", "dashboard", "dashboard-acesso"],
    sections: [
      {
        id: "canais-categorias",
        heading: "Canal padrão e categorias",
        visual: {
          type: "panel",
          title: "Logs do servidor",
          subtitle: "Canais e categorias",
          rows: [
            { label: "Mensagens", detail: "#log-mensagens", state: "on" },
            { label: "Membros", detail: "Canal padrão #logs", state: "on" },
            { label: "Moderação", detail: "#log-moderacao", state: "on" },
            { label: "Servidor", detail: "Canal padrão #logs", state: "on" },
            { label: "Voz", detail: "Desligada", state: "off" },
          ],
        },
        paragraphs: [
          "O módulo Logs registra eventos do servidor em canais de texto, anúncios ou de voz (usando o chat do canal de voz). O canal padrão atende todas as categorias ativas que não tenham um canal dedicado.",
          "As categorias monitoradas são Mensagens (edições e exclusões), Membros (entradas, saídas, apelidos e cargos), Moderação (banimentos, expulsões e punições), Servidor (canais e cargos criados ou editados) e Voz (entradas, saídas e trocas de call).",
        ],
        bullets: [
          "Mensagens dos próprios canais de log são ignoradas automaticamente.",
          "Ligar o módulo exige pelo menos uma categoria ativa com um canal padrão ou dedicado.",
          "O switch principal liga ou desliga os logs sem apagar os canais configurados.",
        ],
      },
      {
        id: "dedicados",
        heading: "Canais dedicados por categoria",
        paragraphs: [
          "No painel Canais dedicados por categoria, cada categoria pode apontar para um canal diferente. Sem canal dedicado, a categoria usa o canal padrão; o botão Usar padrão limpa o desvio.",
        ],
        bullets: [
          "O contador no cabeçalho mostra quantas categorias têm canal dedicado.",
          "Na prévia local, os canais vêm de um servidor de exemplo; no modo real, a lista vem do Fluxer.",
          "Canais precisam ser de texto, anúncio ou de voz e pertencer ao servidor.",
        ],
      },
      {
        id: "filtros",
        heading: "Canais ignorados e bots",
        paragraphs: [
          "Canais ignorados (mensagens) excluem edições e exclusões daqueles canais, até 30 canais. Ignorar mensagens de bots evita ruído de outros bots no log de mensagens.",
        ],
        bullets: [
          "Esses filtros valem para o log de mensagens; ações de moderação continuam sendo registradas.",
          "Use canais ignorados para canais de bot, comandos ou spam.",
          "O limite é de 30 canais ignorados por servidor.",
        ],
      },
      {
        id: "teste",
        heading: "Testar envio",
        paragraphs: [
          "O botão Enviar teste dispara um embed de teste no primeiro canal disponível: canal dedicado de moderação, mensagens, membros, servidor, voz ou canal padrão, nessa ordem.",
          "No modo real, o teste confirma se o Ace tem permissão para enviar mensagens e embeds no canal. Na prévia local, o envio é apenas simulado.",
        ],
        bullets: [
          "O botão fica desabilitado enquanto não houver um canal de logs resolvido.",
          "Testes seguidos têm limite de taxa por IP.",
        ],
      },
      {
        id: "comando-logs",
        heading: "Configurar pelo chat com a.logs",
        paragraphs: [
          "O comando a.logs cobre todas as opções do painel. A forma mais rápida é passar um canal direto para ativar o canal padrão; depois use categorias para dedicar canais.",
        ],
        code: {
          title: "exemplos de logs",
          copyLabel: "Copiar exemplos de logs",
          content: [
            "a.logs #logs",
            "a.logs mensagens #log-mensagens",
            "a.logs moderacao #log-moderacao",
            "a.logs voz off",
            "a.logs voz padrao",
            "a.logs ignorar #staff",
            "a.logs bots off",
            "a.logs testar",
            "a.logs off",
            "a.logs reset",
          ].join("\n"),
        },
        table: {
          caption: "Subcomandos do a.logs",
          headers: ["Comando", "Efeito"],
          rows: [
            ["a.logs #canal", "Define o canal padrão e ativa os logs."],
            ["a.logs <categoria> #canal", "Define um canal dedicado para a categoria."],
            ["a.logs <categoria> on|off|padrao", "Liga, desliga ou volta ao canal padrão."],
            ["a.logs ignorar #canal", "Alterna o canal na lista de ignorados."],
            ["a.logs ignorar limpar", "Limpa a lista de ignorados."],
            ["a.logs bots on|off", "Define se mensagens de bots entram nos logs."],
            ["a.logs on|off|reset|testar", "Liga, desliga, limpa ou testa os logs."],
          ],
        },
      },
      {
        id: "limites-e-erros",
        heading: "Limites e erros comuns",
        bullets: [
          "Sem canal padrão ou dedicado ativo, a validação recusa ligar os logs.",
          "Canal informado precisa ser de texto, anúncio ou de voz do mesmo servidor.",
          "O Ace precisa de permissão para enviar mensagens e embeds no canal de logs.",
          "Logs desligados preservam a configuração; use a.logs reset ou Desligar para limpar.",
        ],
      },
    ],
  },
  {
    slug: "agente-ia",
    title: "O que é o agente",
    group: "Agente",
    summary:
      "O agente conversacional do Ace: como acionar, provedores e roteamento, ferramentas, memória, limites, segurança e exemplos de uso.",
    related: ["agente-configuracao", "dashboard-agente", "configuracao-avancada", "cmd-agente"],
    sections: [
      {
        id: "usar-em-um-minuto",
        heading: "Usar em 1 minuto",
        visual: {
          type: "chat",
          title: "Conversa com o agente",
          channel: "papo-ia",
          messages: [
            { from: "user", author: "Você", text: "@Ace como está o clima em Curitiba agora?" },
            { from: "ace", text: "em Curitiba agora faz 19 graus com céu parcialmente nublado, vento fraco e máxima prevista de 23 graus para a tarde." },
          ],
        },
        note:
          "Você não precisa entender de modelos ou programação para usar o agente. Basta mencionar @Ace no canal.",
        paragraphs: [
          "Para conversar, mencione @Ace com uma pergunta em um canal permitido, responda a uma mensagem do Ace ou mande DM.",
          "Você fala em português normal, sem comando e sem prefixo. O agente decide sozinho quando precisa pesquisar, calcular ou gerar uma imagem.",
        ],
        bullets: [
          "Se o agente não responder, um administrador pode ligar com a.agente on ou no painel.",
          "Para mudar o jeito de responder, use a.agente estilo curto ou o módulo Agente no painel.",
          "Para limitar onde ele responde, use a.agente canais #canal ou o painel em #/dashboard.",
        ],
      },
      {
        id: "o-que-e",
        heading: "O que é o agente",
        paragraphs: [
          "O agente é um assistente conversacional com ferramentas que vive dentro do Fluxer. Ele não usa comando com prefixo: responde quando você menciona @Ace com texto, quando responde (reply) a uma mensagem do Ace ou quando manda DM, se ACE_AI_ALLOW_DMS estiver ligado.",
          "Uma menção seca (@Ace sem texto) continua exibindo a apresentação curta do bot e o link de convite, sem chamar o modelo.",
        ],
        bullets: [
          "Funciona por servidor com configuração própria de canais, estilo, cooldown e recursos.",
          "Pode ser desligado no servidor com a.agente off sem perder as configurações.",
          "Sem credenciais de provedor no .env, o agente fica silenciosamente desativado.",
        ],
      },
      {
        id: "como-acionar",
        heading: "Como acionar",
        paragraphs: [
          "Use uma destas três formas. Em todas elas, o Ace verifica cooldown, limites, canais permitidos e se o agente está ligado no servidor antes de chamar o modelo.",
        ],
        table: {
          caption: "Gatilhos do agente",
          headers: ["Forma", "Exemplo", "Observação"],
          rows: [
            ["Menção com texto", "@Ace qual a cotação do dólar hoje?", "Funciona em canais permitidos."],
            ["Reply em mensagem do Ace", "Responder a uma resposta do Ace", "Mantém o contexto da conversa."],
            ["DM", "Enviar mensagem direta para o Ace", "Depende de ACE_AI_ALLOW_DMS."],
          ],
        },
      },
      {
        id: "roteamento",
        heading: "Provedores, modelos e roteamento",
        paragraphs: [
          "Com Groq ou NVIDIA, o roteador local escolhe perfil e ferramentas sem chamar o classificador. O pool usa a Groq primeiro e cai para a NVIDIA NIM quando todas as chaves Groq falham.",
          "No modo Cloudflare, @cf/cloudflare/clef-flash analisa a mensagem em paralelo com a leitura de memória e escolhe entre ultra_fast, fast/agent e deep. O perfil fallback cobre falhas do modelo principal.",
          "Quando a intenção é visual, o agente força tool_choice para render_canvas e bloqueia respostas falsas caso nenhum PNG tenha sido realmente gerado.",
        ],
        bullets: [
          "ultra_fast: papo curto e compactação de memória.",
          "fast / agent: dúvidas médias, opiniões e chamadas de ferramentas.",
          "deep: análises profundas, arquitetura e código.",
          "fallback: reserva automática quando o principal falha.",
        ],
      },
      {
        id: "ferramentas",
        heading: "Ferramentas integradas",
        paragraphs: [
          "O agente pode chamar até 8 ferramentas em paralelo e combinar o resultado em uma resposta curta. Cada ferramenta tem timeout individual e as chamadas passam por redaction nos logs.",
        ],
        table: {
          caption: "Ferramentas do agente",
          headers: ["Ferramenta", "Uso"],
          rows: [
            ["calculate", "Cálculos e conversões locais, sem chamar o modelo em fast-path."],
            ["weather", "Previsão do tempo via Open-Meteo."],
            ["market_quote", "Bolsa, câmbio e cripto via Yahoo Finance, AwesomeAPI e Brapi opcional."],
            ["sports", "Placar e resultados via ESPN."],
            ["web_search", "Pesquisa web com fontes via Tavily ou fallback DuckDuckGo/Wikipedia."],
            ["fetch_page", "Leitura segura de páginas com bloqueio anti-SSRF."],
            ["create_embed", "Criação de embeds com tokens de src/brand.ts."],
            ["render_canvas", "Geração de gráficos, diagramas, funções e ilustrações em PNG."],
          ],
        },
      },
      {
        id: "memoria",
        heading: "Memória e privacidade",
        paragraphs: [
          "Turnos recentes ficam em RAM por ACE_AI_MEMORY_TTL_MS. Resumos persistidos expiram em 7 dias e memos de usuário ou servidor em 90 dias por padrão.",
          "Cada pessoa pode limpar as próprias memórias com a.agente limpar eu ou a.agente esquecer. Limpar canal ou servidor exige Gerenciar servidor.",
        ],
        bullets: [
          "a.agente memorias lista suas memórias, as do servidor e o resumo recente do canal.",
          "a.agente limpar eu remove memos pessoais, turnos atribuídos ao autor e resumos participativos.",
          "a.agente limpar canal limpa o histórico e o resumo do canal atual.",
          "a.agente limpar servidor apaga as memórias compartilhadas do servidor.",
          "O painel também lista e limpa as memórias do servidor.",
        ],
      },
      {
        id: "seguranca-limites",
        heading: "Limites, concorrência e segurança",
        paragraphs: [
          "O agente mantém até 3 autores conversando em paralelo, aplica cooldown por usuário (5s) e limites por minuto por usuário (8/min) e por servidor (24/min).",
          "A ferramenta fetch_page bloqueia IPs privados e redes locais (anti-SSRF) e todos os logs passam por redaction para nunca expor chaves de provedores de IA ou chaves Tavily.",
        ],
        bullets: [
          "Mensagens de bots só recebem resposta com menção com texto ou reply, e a corrente para após o limite de turnos entre bots.",
          "Mensagens com prefixo de comando não acionam o agente.",
          "Erro 429 ou travamento antes do primeiro byte aplica cooldown com Retry-After e failover automático.",
          "O limite de corpo e as respostas de erro nunca expõem segredos.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos de perguntas",
        paragraphs: [
          "O agente responde curto e direto, com links de fontes quando usa pesquisa. Alguns exemplos do que pedir:",
        ],
        code: {
          title: "exemplos de prompts",
          copyLabel: "Copiar prompts de exemplo",
          content: [
            "@Ace faz um gráfico comparando os jogos mais votados da semana",
            "@Ace como está o clima em Curitiba agora?",
            "@Ace quanto está o dólar hoje?",
            "@Ace resume as principais regras do vôlei de quadra",
            "@Ace calcula 18% de 2450",
          ].join("\n"),
        },
      },
    ],
  },
  {
    slug: "agente-configuracao",
    title: "Configurar o agente",
    group: "Agente",
    summary:
      "Todas as formas de configurar o agente: pelo chat com a.agente, pelo painel, por variáveis de ambiente, provedores, modelos, limites e solução de problemas.",
    related: ["agente-ia", "dashboard-agente", "configuracao-avancada", "cmd-agente"],
    sections: [
      {
        id: "comece-por-aqui",
        heading: "Comece por aqui",
        visual: {
          type: "command",
          title: "Configuração pelo chat",
          command: "a.agente estilo curto",
          output: "Estilo do agente definido para curto neste servidor!",
        },
        note:
          "Se você não programa, use o painel do servidor. As variáveis de ambiente são opcionais e só importam para quem hospeda o bot.",
        paragraphs: [
          "Para ligar, desligar ou mudar estilo, canais e recursos, use o painel em #/dashboard ou o comando a.agente no chat. As duas formas alteram a mesma configuração do servidor.",
        ],
        bullets: [
          "Painel: abra o servidor e entre em Agente.",
          "Chat: use a.agente para ver o painel atual e os subcomandos.",
          "Avançado: chaves de provedor, modelos e limites globais ficam no .env.",
        ],
      },
      {
        id: "pelo-chat",
        heading: "Configurar pelo chat com a.agente",
        paragraphs: [
          "O comando a.agente mostra o painel do servidor e altera todas as opções locais. Alterações exigem a permissão Gerenciar servidor; consultar o painel e limpar as próprias memórias é livre.",
        ],
        code: {
          title: "exemplos de agente",
          copyLabel: "Copiar exemplos de agente",
          content: [
            "a.agente",
            "a.agente on",
            "a.agente off",
            "a.agente estilo curto",
            "a.agente cooldown 10",
            "a.agente canais #ia #ajuda",
            "a.agente canais todos",
            "a.agente canvas off",
            "a.agente web off",
            "a.agente memoria off",
            "a.agente bots off",
            "a.agente modelos",
            "a.agente memorias",
            "a.agente limpar eu",
            "a.agente limpar canal",
            "a.agente limpar servidor",
            "a.agente reset",
          ].join("\n"),
        },
        table: {
          caption: "Subcomandos do a.agente",
          headers: ["Comando", "Efeito"],
          rows: [
            ["a.agente", "Mostra status, canais, estilo, cooldown, recursos, memórias e modelos."],
            ["a.agente on|off", "Liga ou desliga o agente no servidor."],
            ["a.agente estilo padrao|curto|tecnico", "Define o tom das respostas."],
            ["a.agente cooldown <1-120|padrao>", "Intervalo por usuário em segundos."],
            ["a.agente canais #canal...|todos", "Limita os canais onde o agente responde (até 20)."],
            ["a.agente canvas|web|memoria|bots on|off", "Liga ou desliga recursos do servidor."],
            ["a.agente modelos", "Mostra modelos, pool, ferramentas, orçamento e memória."],
            ["a.agente memorias", "Lista memórias pessoais, do servidor e resumo do canal."],
            ["a.agente limpar eu|canal|servidor", "Apaga memórias do escopo escolhido."],
            ["a.agente reset", "Volta todas as configurações do servidor ao padrão."],
          ],
        },
      },
      {
        id: "pelo-painel",
        heading: "Configurar pelo painel",
        paragraphs: [
          "No painel, o módulo Agente em #/dashboard/<id>/ai expõe estado, estilo, intervalo, recursos ativos, canais permitidos, runtime e memórias do servidor.",
          "O painel usa os mesmos dados do comando a.agente. O passo a passo detalhado está na página Agente no painel.",
        ],
        bullets: [
          "O switch principal liga ou desliga sem apagar o resto.",
          "Estilo: Padrão, Curto ou Técnico.",
          "Recursos: Gráficos e imagens, Pesquisa na web e Memória do servidor.",
          "Canais permitidos: sem seleção, responde em todos; máximo de 20.",
          "Memórias do servidor: lista e botão Limpar memórias (permanente).",
        ],
      },
      {
        id: "variaveis-ambiente",
        heading: "Variáveis de ambiente",
        paragraphs: [
          "As credenciais, provedores, modelos e limites globais ficam no .env. Elas valem para todos os servidores e não aparecem no painel.",
        ],
        code: {
          title: ".env, agente completo",
          copyLabel: "Copiar .env do agente",
          content: [
            "# Provedores",
            "GROQ_API_KEY=gq-chave-1,gq-chave-2",
            "NVIDIA_NIM_API_KEY=nv-chave-1",
            "NVIDIA_NIM_MODEL=moonshotai/kimi-k3.1-pro",
            "",
            "# Fallback Cloudflare",
            "# CF_ACCOUNT_ID=account-1,account-2",
            "# CF_API_TOKEN=token-1,token-2",
            "# ACE_AI_CLASSIFIER_MODEL=@cf/cloudflare/clef-flash",
            "# ACE_AI_MODEL_FAST=@cf/google/gemma-4-26b-a4b-it",
            "# ACE_AI_MODEL_DEEP=@cf/openai/gpt-oss-120b",
            "",
            "# Busca web",
            "TAVILY_API_KEY=tvly-chave-1,tvly-chave-2",
            "",
            "# Limites globais",
            "ACE_AI_USER_COOLDOWN_MS=5000",
            "ACE_AI_USER_MAX_PER_MINUTE=8",
            "ACE_AI_GUILD_MAX_PER_MINUTE=24",
            "ACE_AI_MAX_CONCURRENT_AUTHORS=3",
            "ACE_AI_MAX_MEMORY_TURNS=12",
          ].join("\n"),
        },
        table: {
          caption: "Variáveis mais usadas do agente",
          headers: ["Variável", "Padrão", "Função"],
          rows: [
            ["ACE_AI_ENABLED", "1", "Liga ou desliga o agente globalmente."],
            ["ACE_AI_ALLOW_DMS", "1", "Permite responder por DM."],
            ["ACE_AI_OWNERS_ONLY", "0", "Restringe o agente aos donos."],
            ["ACE_AI_USER_COOLDOWN_MS", "5000", "Intervalo por usuário."],
            ["ACE_AI_USER_MAX_PER_MINUTE", "8", "Limite por usuário por minuto."],
            ["ACE_AI_GUILD_MAX_PER_MINUTE", "24", "Limite por servidor por minuto."],
            ["ACE_AI_MAX_CONCURRENT_AUTHORS", "3", "Autores em paralelo."],
            ["ACE_AI_FIRST_BYTE_TIMEOUT_MS", "5500", "Tempo até o primeiro byte antes do failover."],
            ["ACE_AI_REQUEST_TIMEOUT_MS", "15000", "Timeout da requisição."],
            ["ACE_AI_MAX_TOOL_STEPS", "4", "Rodadas de ferramentas por resposta."],
            ["ACE_AI_MAX_MEMORY_TURNS", "12", "Turnos em RAM."],
            ["ACE_AI_MEMORY_TTL_MS", "1800000", "TTL dos turnos em RAM."],
            ["ACE_AI_MEMORY_SUMMARY_TTL_MS", "604800000", "TTL dos resumos (7 dias)."],
            ["ACE_AI_MEMORY_MEMO_TTL_MS", "7776000000", "TTL dos memos (90 dias)."],
          ],
        },
      },
      {
        id: "modelos-provedores",
        heading: "Modelos e provedores",
        paragraphs: [
          "O pool usa a Groq como primário e a NVIDIA NIM como fallback; sem essas chaves, entra o modo legado Cloudflare. Cada provedor pode ter várias chaves separadas por vírgula; erro 429 ou travamento antes do primeiro byte troca de conta.",
        ],
        table: {
          caption: "Perfis de modelo e padrões",
          headers: ["Perfil", "Função", "Padrão Cloudflare"],
          rows: [
            ["ultra_fast", "Papo curto e compactação", "@cf/zai-org/glm-4.7-flash"],
            ["fast / agent", "Dúvidas médias e ferramentas", "@cf/google/gemma-4-26b-a4b-it"],
            ["deep", "Análises profundas e código", "@cf/openai/gpt-oss-120b"],
            ["fallback", "Reserva automática", "@cf/google/gemma-4-26b-a4b-it"],
            ["classificador", "Roteamento no modo Cloudflare", "@cf/cloudflare/clef-flash"],
          ],
        },
        bullets: [
          "Com Groq ou NVIDIA, use GROQ_BASE_URL, NVIDIA_NIM_BASE_URL e NVIDIA_NIM_MODEL.",
          "No modo Cloudflare, use os overrides ACE_AI_MODEL_*.",
          "ACE_AI_CLASSIFIER_ENABLED=0 desliga o classificador no modo Cloudflare.",
          "ACE_AI_REASONING_EFFORT ajusta o esforço de raciocínio no modo Cloudflare.",
        ],
      },
      {
        id: "exemplos",
        heading: "Exemplos de configuração por servidor",
        paragraphs: [
          "Um servidor de suporte pode restringir o agente a dois canais e desligar canvas. Um servidor de comunidade pode manter tudo ligado e só aumentar o cooldown.",
        ],
        code: {
          title: "exemplos de configuração",
          copyLabel: "Copiar configurações de exemplo",
          content: [
            "a.agente canais #ia #ajuda",
            "a.agente canvas off",
            "a.agente cooldown 10",
            "a.agente estilo tecnico",
            "a.agente memoria on",
            "a.agente",
          ].join("\n"),
        },
      },
      {
        id: "solucao-problemas",
        heading: "Solução de problemas",
        bullets: [
          "IA desativada: confira se existe GROQ_API_KEY, NVIDIA_NIM_API_KEY ou par CF_ACCOUNT_ID/CF_API_TOKEN no .env.",
          "Não responde no canal: veja se o agente está on no servidor e se o canal está na lista de canais permitidos.",
          "Responde devagar ou falha: confira cooldown, limites por minuto e o pool de chaves.",
          "Não responde em DM: confira ACE_AI_ALLOW_DMS e ACE_AI_OWNERS_ONLY.",
          "Memória estranha: limpe com a.agente limpar eu, canal ou servidor; no painel use Limpar memórias.",
          "Ajustes não aplicam: salve no painel ou confirme a resposta do comando a.agente.",
        ],
      },
    ],
  },
  {
    slug: "dashboard-agente",
    title: "Agente no painel",
    group: "Agente",
    summary:
      "Como configurar o agente de IA pelo painel: estado, estilo, intervalo, recursos, canais, runtime, memórias e exemplos passo a passo.",
    related: ["agente-ia", "agente-configuracao", "cmd-agente", "dashboard"],
    sections: [
      {
        id: "estado-estilo",
        heading: "Estado, estilo e intervalo",
        visual: {
          type: "panel",
          title: "Agente",
          subtitle: "Comunidade Fluxer",
          rows: [
            { label: "Agente no servidor", detail: "Responde quando mencionado", state: "on", tag: "Ativo" },
            { label: "Estilo de resposta", detail: "Padrão, curto ou técnico", state: "on", tag: "Curto" },
            { label: "Intervalo por usuário", detail: "Entre 1 e 120 segundos", state: "on", tag: "10s" },
            { label: "Canais permitidos", detail: "Até 20 canais", state: "on", tag: "#ia" },
          ],
        },
        paragraphs: [
          "O módulo Agente controla se o Ace responde quando é mencionado com @Ace. O switch principal desliga ou liga o agente sem apagar as demais configurações.",
          "O estilo define o tom das respostas: Padrão, Curto ou Técnico. O intervalo por usuário vai de 1 a 120 segundos e evita respostas em sequência da mesma pessoa.",
        ],
        bullets: [
          "O estilo e o intervalo equivalem às opções de a.agente estilo e a.agente cooldown.",
          "Alterações só valem para o bot depois de Salvar alterações.",
          "O intervalo por usuário não substitui os limites globais de minuto do .env.",
        ],
      },
      {
        id: "recursos",
        heading: "Recursos ativos",
        paragraphs: [
          "Os chips ligam ou desligam ferramentas do agente no servidor.",
        ],
        bullets: [
          "Gráficos e imagens: libera render_canvas para gerar PNGs e gráficos.",
          "Pesquisa na web: libera busca e leitura de páginas com fontes.",
          "Memória do servidor: permite salvar e usar memórias compartilhadas do servidor.",
        ],
      },
      {
        id: "canais",
        heading: "Canais permitidos",
        paragraphs: [
          "Sem nenhum canal selecionado, o agente responde em todos os canais. A lista aceita até 20 canais, escolhidos na lista de recursos ou adicionados por ID numérico.",
          "No modo real, o servidor recusa IDs de canais que não pertencem ao servidor ou que não aceitam mensagens de texto.",
        ],
      },
      {
        id: "runtime-memorias",
        heading: "Runtime e memórias",
        paragraphs: [
          "O rodapé do cartão mostra se a IA está online, quantas contas de provedor estão ativas e os modelos rápido e profundo em uso. Sem credenciais configuradas, aparece IA desativada.",
          "O cartão Memórias do servidor lista os fatos salvos pelo Ace e permite limpar tudo. A limpeza é permanente e não pode ser desfeita.",
        ],
        bullets: [
          "Memórias também podem ser limpas pelo comando a.agente limpar.",
          "As chaves de provedores e os limites de uso ficam nas variáveis de ambiente, não no painel.",
          "O botão Atualizar recarrega runtime, memórias e configuração do servidor.",
        ],
      },
      {
        id: "passo-a-passo",
        heading: "Exemplo passo a passo",
        paragraphs: [
          "Para restringir o agente ao canal #ia com estilo curto e cooldown de 10 segundos:",
        ],
        bullets: [
          "Abra #/dashboard/<id>/ai.",
          "Confirme o switch Agente no servidor ligado.",
          "Escolha o estilo Curto.",
          "Defina o intervalo por usuário como 10.",
          "Selecione o canal #ia em Canais permitidos.",
          "Clique em Salvar alterações e teste com @Ace uma pergunta no #ia.",
        ],
      },
      {
        id: "erros-comuns",
        heading: "Erros comuns no painel",
        bullets: [
          "Intervalo fora de 1 a 120: a validação mostra um link para a seção Agente.",
          "Mais de 20 canais: o campo recusa adicionar além do limite.",
          "IA desativada no rodapé: falta credencial de provedor no .env.",
          "Limpar memórias pede confirmação porque a ação é permanente.",
        ],
      },
    ],
  },
];
