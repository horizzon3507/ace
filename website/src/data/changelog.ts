export type ChangelogRelease = {
  readonly version: string;
  readonly date: string;
  readonly channel: "canary" | "stable" | "alpha";
  readonly summary: string;
  readonly highlights: readonly string[];
};

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: "v1.0.0-canary.0",
    date: "19/11/2026",
    channel: "canary",
    summary:
      "Agente de IA multi-provedor com Groq primário e NVIDIA NIM como fallback, Cloudflare Workers AI como legado, geração de imagens em Yuzuha Canvas, Yuzuha 0.8 e novo website em Ace UI.",
    highlights: [
      "Atualização do framework yuzuha de 0.7.0 para 0.8.0.",
      "Roteamento com Groq primário e NVIDIA NIM como fallback; no modo Cloudflare, Clef Flash escolhe entre Gemma 4 26B A4B, GLM 4.7 Flash, Qwen e GPT-OSS.",
      "Ferramenta render_canvas com @napi-rs/canvas para gráficos, diagramas, funções matemáticas e ilustrações em PNG.",
      "Pool multi-chave por provedor com failover por primeiro byte e cooldown respeitando Retry-After.",
      "Concorrência de até 3 autores em paralelo e medidor de velocidade de input e output nos logs.",
      "Comando a.beta com confirmação por reação para ligar ou desligar o acesso antecipado (canal beta) por servidor.",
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
