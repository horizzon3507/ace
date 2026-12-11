export type DocTable = {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
};

export type DocSection = {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
  readonly code?: {
    readonly title: string;
    readonly copyLabel: string;
    readonly content: string;
  };
  readonly table?: DocTable;
};

export type DocPage = {
  readonly slug: string;
  readonly title: string;
  readonly group: "Primeiros passos" | "Operação" | "Agente e marca";
  readonly summary: string;
  readonly sections: readonly DocSection[];
};

export type ChangelogRelease = {
  readonly version: string;
  readonly date: string;
  readonly channel: "canary" | "stable" | "alpha";
  readonly summary: string;
  readonly highlights: readonly string[];
};

export type AiDemoScenario = {
  readonly id: string;
  readonly title: string;
  readonly expression: string;
  readonly prompt: string;
  readonly model: string;
  readonly tier: string;
  readonly tools: readonly {
    readonly label: string;
    readonly detail: string;
  }[];
  readonly reply: string;
  readonly followUps: readonly string[];
};

export const DOCS_PAGES: readonly DocPage[] = [
  {
    slug: "inicio",
    title: "Início rápido",
    group: "Primeiros passos",
    summary:
      "Como adicionar o Ace no seu servidor do Fluxer ou subir o bot e o website localmente em poucos minutos.",
    sections: [
      {
        id: "adicionar-servidor",
        heading: "Adicionar o Ace no Fluxer",
        paragraphs: [
          "Para usar o Ace sem hospedar nada, abra o link de convite oficial do Fluxer e escolha o servidor onde você tem permissão de gerenciamento.",
          "O prefixo inicial é a., mas qualquer administrador pode alterar para outro prefixo com o comando a.setprefix.",
        ],
        bullets: [
          "Digite a.ajuda para abrir o menu paginado de comandos.",
          "Use a.ping para verificar a latência do gateway.",
          "Mencione @Ace com uma pergunta para conversar com o agente de IA no canal Canary.",
        ],
      },
      {
        id: "rodar-bot",
        heading: "Rodar o bot localmente",
        paragraphs: [
          "O bot exige Bun 1.4.2 ou mais novo e usa o framework Yuzuha 0.8 com recarga ao vivo durante o desenvolvimento.",
        ],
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
          "bun run check valida os 28 comandos sem abrir conexão nem ler o .env.",
          "bun run test executa a suíte de testes automatizados do projeto.",
        ],
      },
      {
        id: "rodar-website",
        heading: "Rodar o website localmente",
        paragraphs: [
          "O website fica isolado em website/, construído com Bun, React, TypeScript, Tailwind CSS v4 e o sistema de design Lime na paleta Ace Blue.",
        ],
        code: {
          title: "terminal, website",
          copyLabel: "Copiar comandos do website",
          content: [
            "cd website",
            "bun install",
            "bun run dev",
            "bun run build",
            "bun run lint",
          ].join("\n"),
        },
      },
    ],
  },
  {
    slug: "configuracao",
    title: "Configuração e .env",
    group: "Primeiros passos",
    summary:
      "Todas as variáveis de ambiente do Ace, incluindo Groq primária, fallback NVIDIA NIM e modo legado Cloudflare Workers AI.",
    sections: [
      {
        id: "essenciais",
        heading: "Variáveis essenciais",
        paragraphs: [
          "Apenas FLUXER_BOT_TOKEN é obrigatório para colocar o bot no ar. O arquivo .env nunca entra no Git.",
        ],
        table: {
          caption: "Variáveis principais do bot",
          headers: ["Variável", "Padrão", "Função"],
          rows: [
            ["FLUXER_BOT_TOKEN", "Obrigatório", "Token do bot no Fluxer."],
            ["PREFIX", "a.", "Prefixo global padrão antes de overrides por servidor."],
            ["NO_COLOR", "Desativado", "Desliga cores ANSI na CLI do terminal."],
            ["AUTO_UPDATE", "0", "Reinicia automaticamente no deploy watch quando a branch muda."],
            ["ACE_METRICS_LOG", "1", "Registra velocidade de input e output nos logs."],
          ],
        },
      },
      {
        id: "multi-conta",
        heading: "Groq primário com fallback NVIDIA NIM",
        paragraphs: [
          "Configure GROQ_API_KEY para usar openai/gpt-oss-20b com latência baixa. Você pode informar várias chaves separadas por vírgula; quando uma retorna erro 429 ou trava antes do primeiro byte, o pool aplica cooldown respeitando Retry-After.",
          "Configure NVIDIA_NIM_API_KEY (ou NVIDIA_API_KEY) como reserva. Se as chaves Groq falharem, o Ace usa moonshotai/kimi-k3.1-pro na NVIDIA NIM — openai/gpt-oss-20b saiu do catálogo NIM — e volta a priorizar a Groq nas próximas mensagens. NVIDIA_NIM_MODEL troca esse fallback. Sem chaves Groq/NVIDIA, CF_ACCOUNT_ID e CF_API_TOKEN continuam ativando o modo legado Cloudflare.",
        ],
        code: {
          title: ".env, agente de IA",
          copyLabel: "Copiar configuração do agente IA",
          content: [
            "GROQ_API_KEY=gsk-chave-1,gsk-chave-2",
            "NVIDIA_NIM_API_KEY=nvapi-chave-1",
            "NVIDIA_NIM_MODEL=moonshotai/kimi-k3.1-pro",
            "TAVILY_API_KEY=tvly-chave-1,tvly-chave-2",
            "ACE_AI_MAX_CONCURRENT_AUTHORS=3",
          ].join("\n"),
        },
      },
      {
        id: "overrides-modelo",
        heading: "Overrides de modelos",
        paragraphs: [
          "No modo Groq/NVIDIA, todos os perfis usam openai/gpt-oss-20b na Groq por padrão; a NVIDIA NIM recebe moonshotai/kimi-k3.1-pro. Você ainda pode sobrescrever qualquer perfil diretamente no .env.",
        ],
        table: {
          caption: "Variáveis de seleção de modelos",
          headers: ["Variável", "Modelo padrão"],
          rows: [
            ["ACE_AI_MODEL_ULTRA_FAST", "openai/gpt-oss-20b"],
            ["ACE_AI_MODEL_FAST", "openai/gpt-oss-20b"],
            ["ACE_AI_MODEL_AGENT", "openai/gpt-oss-20b"],
            ["ACE_AI_MODEL_DEEP", "openai/gpt-oss-20b"],
            ["ACE_AI_MODEL_FALLBACK", "openai/gpt-oss-20b"],
            ["NVIDIA_NIM_MODEL", "moonshotai/kimi-k3.1-pro"],
          ],
        },
      },
    ],
  },
  {
    slug: "moderacao",
    title: "Guia de moderação",
    group: "Operação",
    summary:
      "Como funcionam kick, ban, softban, unban, timeout, lock, unlock, clear e purge com checagem de hierarquia.",
    sections: [
      {
        id: "hierarquia",
        heading: "Hierarquia e resolução de alvos",
        paragraphs: [
          "Todos os comandos de moderação aceitam menção, ID numérico ou nome pesquisado no servidor. No a.unban, a busca por nome consulta diretamente a lista de banimentos.",
          "Antes de executar qualquer ação, o Ace valida se tanto o autor quanto o próprio bot têm a permissão exigida e posição superior na hierarquia de cargos.",
        ],
      },
      {
        id: "permissoes",
        heading: "Mapa de permissões por comando",
        paragraphs: [
          "Cada comando exige apenas a permissão correspondente no servidor, evitando pedidos desnecessários de Administrador.",
        ],
        table: {
          caption: "Permissões exigidas pelos comandos de moderação",
          headers: ["Comandos", "Permissão exigida", "Detalhe"],
          rows: [
            ["a.kick", "Expulsar membros", "Motivo opcional gravado no audit log."],
            ["a.ban, a.softban, a.unban", "Banir membros", "Softban expulsa e limpa mensagens recentes."],
            ["a.timeout", "Moderar membros", "Aceita 10m, 2h, 1d até o limite de 28 dias."],
            ["a.lock, a.unlock", "Gerenciar cargos", "Ajusta SendMessages em canais de texto, voz e anúncios."],
            ["a.clear, a.purge", "Gerenciar mensagens", "Apaga de 1 a 99 mensagens e remove o aviso em 7s."],
          ],
        },
      },
    ],
  },
  {
    slug: "prefixo-autorole",
    title: "Prefixo e autorole",
    group: "Operação",
    summary:
      "Personalize o prefixo em cada servidor e configure cargos automáticos separados para pessoas e bots.",
    sections: [
      {
        id: "setprefix",
        heading: "Prefixo por servidor",
        paragraphs: [
          "Use a.setprefix com a permissão Gerenciar servidor para trocar o prefixo apenas no servidor atual. Os dados ficam persistidos no diretório de dados do Yuzuha com cache LRU em memória.",
        ],
        code: {
          title: "exemplos de setprefix",
          copyLabel: "Copiar exemplos de setprefix",
          content: ["a.setprefix !", "a.setprefix ace.", "a.setprefix reset"].join(
            "\n",
          ),
        },
      },
      {
        id: "autorole",
        heading: "Autorole por tipo de conta",
        paragraphs: [
          "O comando a.autorole aceita até 15 cargos por categoria usando menção, ID ou nome. Ele bloqueia automaticamente cargos gerenciados, @everyone e cargos acima do bot ou do autor.",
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
          ].join("\n"),
        },
      },
    ],
  },
  {
    slug: "agente-ia",
    title: "Agente de IA (Canary)",
    group: "Agente e marca",
    summary:
      "Arquitetura Groq openai/gpt-oss-20b + fallback NVIDIA NIM, execução paralela de 8 ferramentas e geração de imagens via Yuzuha Canvas.",
    sections: [
      {
        id: "acionamento",
        heading: "Como acionar sem comando dedicado",
        paragraphs: [
          "O agente não usa comando com prefixo. Basta mencionar @Ace seguido do pedido, responder (reply) a uma mensagem do Ace ou enviar uma mensagem direta (DM).",
          "Uma menção seca (@Ace sem texto) continua exibindo a apresentação curta do bot e o link de convite.",
        ],
      },
      {
        id: "roteamento",
        heading: "Failover rápido entre Groq e NVIDIA NIM",
        paragraphs: [
          "O Ace envia openai/gpt-oss-20b primeiro para a Groq com reasoning_effort baixo. Se a Groq falhar, a mesma conversa cai para moonshotai/kimi-k3.1-pro na NVIDIA NIM pela API OpenAI-compatível; nas próximas mensagens a Groq volta a ser priorizada.",
          "Quando a intenção é visual, o agente força tool_choice para render_canvas e bloqueia respostas falsas caso nenhum PNG tenha sido realmente gerado. O classificador Clef Flash continua disponível apenas no modo legado Cloudflare.",
        ],
      },
      {
        id: "seguranca-limites",
        heading: "Limites, concorrência e segurança",
        paragraphs: [
          "O agente mantém até 3 autores conversando em paralelo, aplica cooldown por usuário (5s) e limites por minuto por usuário (8/min) e por servidor (24/min).",
          "A ferramenta fetch_page bloqueia IPs privados e redes locais (anti-SSRF) e todos os logs passam por redaction para nunca expor chaves Groq, NVIDIA, Cloudflare ou Tavily.",
        ],
      },
    ],
  },
  {
    slug: "marca",
    title: "Manual de marca",
    group: "Agente e marca",
    summary:
      "Resumo oficial de BRAND.md: geometria da esfera, paleta Ace Blue e Canary Orange, tipografia e tom de voz.",
    sections: [
      {
        id: "simbolo",
        heading: "Regras do símbolo",
        paragraphs: [
          "O Ace é uma esfera chapada com dois olhos e sem boca. Toda a expressividade vem dos olhos, que permanecem sempre em Eye White (#F1F1F1).",
          "A variante Ace Canary troca apenas a família azul por Canary Orange (#F5841F), mantendo as cores de estado idênticas.",
        ],
        bullets: [
          "Esfera inteira, sem boca, sem contorno, sem sombra e sem degradê na marca.",
          "No código do bot, importe tokens de src/brand.ts em vez de escrever hex manualmente.",
          "Nas respostas de comandos, o tom é curto e direto em pt-BR (pong!, trancado., feito.).",
        ],
      },
      {
        id: "cores",
        heading: "Paleta oficial",
        paragraphs: [
          "Este website utiliza o sistema de design Lime retunado para o Ace Blue (#648DE5) como cor principal, garantindo contraste mínimo WCAG AA em tema claro e tema escuro.",
        ],
        table: {
          caption: "Cores oficiais do manual de marca do Ace",
          headers: ["Uso", "Nome", "Hex"],
          rows: [
            ["Ace padrão", "Ace Blue", "#648DE5"],
            ["Ace Canary", "Canary Orange", "#F5841F"],
            ["Olhos", "Eye White", "#F1F1F1"],
            ["Fundo escuro e texto", "Ink", "#171717"],
            ["Online", "Online", "#34B878"],
            ["Erro e offline", "Error", "#E53E3E"],
            ["Instável", "Unstable", "#8C919A"],
          ],
        },
      },
    ],
  },
];

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: "v1.0.0-canary.0",
    date: "19/11/2026",
    channel: "canary",
    summary:
      "Agente de IA com Groq openai/gpt-oss-20b, fallback NVIDIA NIM em Kimi K3.1 Pro, runtime Bun, geração de imagens em Yuzuha Canvas, Yuzuha 0.8 e novo website em Lime.",
    highlights: [
      "Atualização do framework yuzuha de 0.7.0 para 0.8.0.",
      "Groq openai/gpt-oss-20b como provedor primário e NVIDIA NIM com Kimi K3.1 Pro como fallback OpenAI-compatível.",
      "Ferramenta render_canvas com @napi-rs/canvas para gráficos, diagramas, funções matemáticas e ilustrações em PNG.",
      "Migração para Bun com testes isolados, hot-reload por snapshots e modo legado Cloudflare Workers AI preservado.",
      "Concorrência de até 3 autores em paralelo e medidor de velocidade de input e output nos logs.",
      "Website multi-página com landing, catálogo de comandos, página do agente e documentação em website/.",
    ],
  },
  {
    version: "v0.1.3-alpha",
    date: "19/11/2026",
    channel: "alpha",
    summary:
      "Migração para Yuzuha 0.7.0, caches LRU com coalescência concorrente e ampliação de testes.",
    highlights: [
      "Ativação de memberCache, cacheSweepers, concurrency, owners e script bun run doctor.",
      "Caches LRU para prefixos e autoroles, buildZip em alocação única e short-circuit de mensagens sem prefixo.",
      "Suítes dedicadas para moderação, mídias, paginador, resolvedores e regressão de performance.",
    ],
  },
  {
    version: "v0.1.2-alpha",
    date: "18/11/2026",
    channel: "alpha",
    summary:
      "Autorole separado por tipo de conta e navegação direta por número de página no a.ajuda.",
    highlights: [
      "a.autorole all|user|app com suporte a até 15 cargos por categoria e validação de hierarquia.",
      "a.ajuda [página] abre diretamente na página solicitada.",
      "Exemplos em mensagens de erro passam a respeitar o prefixo configurado no servidor.",
    ],
  },
  {
    version: "v0.1.1-stable",
    date: "13/11/2026",
    channel: "stable",
    summary:
      "Primeira versão estável do Ace no Fluxer com 10 comandos novos, listas paginadas por reação e deploy watch.",
    highlights: [
      "Novos comandos a.userinfo, a.guildinfo, a.clear, a.purge, a.timeout, a.unban e a.softban.",
      "Utilitários de mídia e comunidade: a.emojilist, a.emojidump, a.stickerdump e a.iddrop.",
      "Paginação por reação no a.ajuda e auto-atualização controlada no deploy watch.",
    ],
  },
  {
    version: "v0.1.0-alpha",
    date: "03/11/2026",
    channel: "alpha",
    summary:
      "Primeiro corte funcional do Ace com CLI interativa, prefixo por servidor e moderação básica.",
    highlights: [
      "CLI ace com hot-reload ao vivo em desenvolvimento e suporte a NO_COLOR e FORCE_COLOR.",
      "Prefixo configurável com a.setprefix e utilidades a.ping, a.uptime, a.avatar e banners.",
      "Moderação inicial com a.kick, a.ban, a.lock e a.unlock sob licença AGPL-3.0.",
    ],
  },
];

export const AI_DEMO_SCENARIOS: readonly AiDemoScenario[] = [
  {
    id: "canvas",
    title: "Gráficos em imagem",
    expression: "./assets/expressions/ace-09-empolgado.png",
    prompt: "@Ace faz um gráfico comparando os jogos mais votados da semana",
    model: "Gráficos",
    tier: "Imagem",
    tools: [
      {
        label: "Desenhou o gráfico em imagem",
        detail: "Pronto no chat",
      },
    ],
    reply:
      "pronto, mandei a imagem aqui no canal! se quiser trocar as cores ou adicionar outro jogo, é só avisar.",
    followUps: [
      "Como está o clima em Curitiba agora?",
      "Quanto está o dólar hoje?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "weather",
    title: "Previsão do tempo",
    expression: "./assets/expressions/ace-12-pensativo.png",
    prompt: "@Ace como está o clima em Curitiba agora?",
    model: "Clima",
    tier: "Tempo real",
    tools: [
      {
        label: "Consultou a previsão do tempo",
        detail: "Curitiba",
      },
    ],
    reply:
      "em Curitiba agora faz 19 graus com céu parcialmente nublado, vento fraco e máxima prevista de 23 graus para a tarde. chance baixa de chuva até a noite.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Quanto está o dólar hoje?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "market",
    title: "Cotações do dia",
    expression: "./assets/expressions/ace-03-piscada.png",
    prompt: "@Ace quanto está o dólar hoje?",
    model: "Cotações",
    tier: "Tempo real",
    tools: [
      {
        label: "Buscou a cotação atualizada",
        detail: "Com fonte",
      },
    ],
    reply:
      "achei a cotação do dólar comercial atualizada na hora, junto com a variação do dia e o link de referência logo abaixo.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Como está o clima em Curitiba agora?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "deep",
    title: "Pesquisas e resumos",
    expression: "./assets/expressions/ace-02-feliz.png",
    prompt: "@Ace resume as principais regras do vôlei de quadra",
    model: "Pesquisa",
    tier: "Com fontes",
    tools: [
      {
        label: "Pesquisou referências na web",
        detail: "Com fontes",
      },
    ],
    reply:
      "montei um resumo direto com a pontuação dos sets, o rodízio em quadra e o limite de toques, deixando os links das fontes se quiser se aprofundar.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Como está o clima em Curitiba agora?",
      "Quanto está o dólar hoje?",
    ],
  },
];
