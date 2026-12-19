export type ChangelogRelease = {
  readonly version: string;
  readonly date: string;
  readonly channel: "alpha" | "beta" | "stable";
  readonly summary: string;
  readonly highlights: readonly string[];
};

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: "1.0-alpha",
    date: "19/12/2026",
    channel: "alpha",
    summary:
      "Primeira prévia da 1.0: agente de IA por menção, acesso antecipado por servidor, cargos por reação, logs, cargo de novato, comandos de administração e Yuzuha 0.8.",
    highlights: [
      "Agente de IA por menção, reply ou DM, com Groq primário, NVIDIA NIM como fallback e Cloudflare Workers AI como modo legado.",
      "Ferramentas do agente em paralelo: cálculo, clima, cotações, esportes, busca web, leitura de páginas, embeds e render_canvas em PNG.",
      "a.beta liga o acesso antecipado por servidor; na main, os recursos novos ficam atrás dele.",
      "Cargos por reação com a.reactionrole, logs configuráveis com a.logs e cargo temporário para novatos com a.novato.",
      "Administração com a.cargo, a.canal e a.servidor, além de a.agente, a.changelog e a.stickerdump.",
      "Atualização da Yuzuha de 0.7 para 0.8 e correção do banner em a.userbanner e a.userinfo.",
    ],
  },
  {
    version: "v0.1.3-alpha",
    date: "19/11/2026",
    channel: "alpha",
    summary:
      "Migração para Yuzuha 0.7.0, caches LRU com coalescência concorrente e ampliação de testes.",
    highlights: [
      "Ativação de memberCache, cacheSweepers, concurrency, owners e script npm run doctor.",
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
