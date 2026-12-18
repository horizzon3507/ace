<div align="center">
  <table>
    <tr>
      <td><img src="assets/readme/banner.gif" width="900" alt=""></td>
    </tr>
  </table>
</div>

# Ace

Bot do Fluxer chamado Ace, feito em cima do Yuzuha: utilidades, moderação e prefixo por servidor.

## Rodar

Precisa de Node 22.21 ou mais novo.

```sh
npm install
cp .env.example .env
```

Preencha `FLUXER_BOT_TOKEN` no `.env`. O `PREFIX` já vem como `a.`.

```sh
npm run dev        # CLI com recarga ao salvar
npm start          # mesma CLI, sem recarga
npm test           # suíte de testes
npm run typecheck  # tsc --noEmit
npm run check      # config, sem ler o .env
npm run doctor     # diagnostico offline de ambiente e caches
```

Com `npm run dev`, salvar recarrega `commands/` e, dentro de `src/`, a menção, o prefixo, a marca, os emojis, o cargo de entrada e o kick/ban, além do `PREFIX` do `.env`. `yuzuha.config.ts`, a própria CLI, os demais arquivos de `src/` e o token pedem reinício. Um listener novo no `setup` também.

## Comandos

O prefixo padrão é `a.`; cada servidor troca o seu com `a.setprefix`. Argumentos entre `[colchetes]` são opcionais.

| Comando | Argumentos | Faz |
|---|---|---|
| `a.ajuda` | `[página]` | Lista os comandos do Ace, já na página pedida. |
| `a.ping` | | Latência do Ace. |
| `a.uptime` | | Há quanto tempo o Ace está acordado. |
| `a.changelog` | `[página\|versão]` | Mostra as notas de versão do Ace paginadas por reação. |
| `a.avatar` | `[usuário]` | Avatar seu ou de outro usuário. |
| `a.userbanner` | `[usuário]` | Banner seu ou de outro usuário. |
| `a.guildicon` | | Ícone do servidor atual. |
| `a.guildbanner` | | Banner do servidor atual. |
| `a.userinfo` | `[usuário]` | Informações suas ou de outro usuário. |
| `a.guildinfo` | | Informações do servidor atual. |
| `a.emojilist` | | Lista os emojis do servidor (15 por página, navegação por reação). |
| `a.emojidump` | | Anexa um zip com todos os emojis do servidor. |
| `a.stickerdump` | | Anexa um zip com todos os stickers do servidor. |
| `a.kick` | `<usuário> [motivo]` | Expulsa um membro do servidor. |
| `a.ban` | `<usuário> [motivo]` | Bane um membro do servidor. |
| `a.softban` | `<usuário> [motivo]` | Expulsa um membro e limpa as mensagens recentes dele. |
| `a.unban` | `<usuário> [motivo]` | Remove o banimento de um usuário. |
| `a.timeout` | `<usuário> <duração> [motivo]` | Silencia um membro temporariamente (até 28 dias). |
| `a.lock` | `[canal] [motivo]` | Tranca o canal para novas mensagens. |
| `a.unlock` | `[canal] [motivo]` | Destranca o canal novamente. |
| `a.clear` | `<n>` | Apaga as últimas mensagens do canal. |
| `a.purge` | `<usuário> [n]` | Apaga mensagens recentes de um membro no canal. |
| `a.setprefix` | `<prefixo>` ou `reset` | Troca o prefixo do Ace no servidor. |
| `a.autorole` | `<all|user|app> [cargos]`, `reset <categoria>` ou `off` | Cargos automáticos pra quem entra, por tipo de conta. |
| `a.reactionrole` | `add/remover/listar/limpar ...` | Liga emojis de mensagens (ID ou link) a cargos; reagir entrega e tirar a reação remove. |
| `a.novato` | `<cargo> <duração> [all|user|app]`, `off` ou `reset` | Cargo temporário para membros novos, removido sozinho depois do tempo. |
| `a.logs` | `#canal`, `<categoria> #canal`, `<categoria> off`, `ignorar` ou `testar` | Configura logs de mensagens, membros, moderação, servidor e voz. |
| `a.agente` | `modelos/canais/cooldown/estilo/memorias/off ...` | Mostra informações e configura o agente de IA no servidor. |
| `a.cargo` | `criar/dar/tirar/editar/apagar ...` | Administra cargos, permissões, cor, separação, menção e posição. |
| `a.canal` | `criar/renomear/topico/slowmode/apagar ...` | Cria e edita canais, categoria, posição, modo lento e NSFW. |
| `a.servidor` | `nome/sistema/afk/afktempo ...` | Edita nome, canal de sistema e configuração AFK do servidor. |

`usuário` aceita menção, ID ou nome (nome resolve por busca no servidor; no `a.unban`, na lista de bans). Sem argumento, `a.avatar`, `a.userbanner` e `a.userinfo` mostram o seu.

`a.guildicon`, `a.guildbanner`, `a.userinfo`, `a.guildinfo`, `a.emojilist`, `a.emojidump`, `a.stickerdump`, `a.kick`, `a.ban`, `a.softban`, `a.unban`, `a.timeout`, `a.lock`, `a.unlock`, `a.clear`, `a.purge`, `a.setprefix`, `a.autorole`, `a.reactionrole`, `a.novato`, `a.logs`, `a.cargo`, `a.canal` e `a.servidor` só rodam dentro de um servidor. `a.kick`, `a.ban`, `a.softban` e `a.unban` pedem a permissão equivalente; `a.timeout` pede Moderar Membros; `a.lock`, `a.unlock`, `a.autorole`, `a.reactionrole` e `a.novato` pedem Gerenciar Cargos; `a.clear` e `a.purge` pedem Gerenciar Mensagens; `a.setprefix`, `a.logs` e `a.servidor` pedem Gerenciar Servidor; configurar o `a.agente` também pede Gerenciar Servidor; `a.cargo` pede Gerenciar Cargos; `a.canal` pede Gerenciar Canais. O `a.reactionrole` também exige que o Ace tenha Adicionar Reações no canal da mensagem.

## Agente de IA (experimental `1.0.0-canary`)

Na branch `canary`, o Ace traz um agente conversacional com ferramentas rodando preferencialmente em **Cerebras, Groq e NVIDIA NIM** (com **Cloudflare Workers AI** como alternativa) — sem comando dedicado por enquanto: basta mencionar `@Ace <pergunta>`, responder (reply) a uma mensagem do Ace ou mandar DM. A menção seca (`@Ace`) segue exibindo o prefixo e ajuda.

- **Provedores com failover:** configure `CEREBRAS_API_KEY`, `GROQ_API_KEY` e/ou `NVIDIA_NIM_API_KEY` (listas separadas por vírgula). O pool prefere Cerebras, depois Groq, depois NVIDIA, rotacionando chaves do mesmo provedor com cooldown e `Retry-After`. Sem essas chaves, o modo Cloudflare continua usando `CF_ACCOUNT_ID` + `CF_API_TOKEN` em pares na mesma posição.
- **Ferramentas integradas:** cálculos e conversões locais, previsão do tempo (Open-Meteo), bolsa/câmbio/cripto (Yahoo Finance / AwesomeAPI / Brapi opcional), esportes (ESPN), pesquisa web com fontes (`TAVILY_API_KEY` multi-chave opcional ou fallback DuckDuckGo/Wikipedia), leitura segura de páginas (anti-SSRF) e criação de embeds com tokens de `src/brand.ts`.
- **Memória com retenção e privacidade:** turnos recentes ficam em RAM por `ACE_AI_MEMORY_TTL_MS`; resumos persistidos expiram em 7 dias e memos em 90 dias por padrão (`ACE_AI_MEMORY_SUMMARY_TTL_MS` / `ACE_AI_MEMORY_MEMO_TTL_MS`). `a.agente limpar eu` remove memos pessoais, turnos atribuídos ao autor e resumos participativos; `a.agente limpar canal|servidor` exige Gerenciar Servidor.
- **Sem credenciais:** se nenhuma chave Cerebras/Groq/NVIDIA nem par `CF_ACCOUNT_ID`/`CF_API_TOKEN` estiver definido, o agente fica silenciosamente desativado. Veja todas as variáveis em [`.env.example`](.env.example).

## Website

O website multi-página (landing, catálogo de comandos, página do agente de IA, documentação do bot e do painel, changelog e dashboard OAuth) fica em [`website/`](website/), construído com React, TypeScript, Vite e o design system próprio **Ace UI** na paleta **Ace Blue** (`#648DE5`). A API da dashboard é iniciada apenas pelo CLI em `dev`/`start`, nunca pela simples importação de `yuzuha.config.ts`; atrás de proxy reverso, `ACE_DASHBOARD_TRUST_PROXY=1` ativa explicitamente `X-Forwarded-*`. A marca (tokens, kit, fontes e as skills `ace-bot` e `ace-website`) fica em [`brand/`](brand/README.md).

```sh
cd website
npm install
npm run dev        # servidor local do site
npm run build      # typecheck + build de produção
npm run typecheck  # tsc sem gerar build
```

## Dados

O token fica só no `.env`; `data/` e `.env` nunca entram no Git. Variáveis (como o prefixo de cada servidor) vão para o diretório de dados do Yuzuha sob o nome `ace`.

`assets/` guarda a arte do Ace, fora de runtime: o avatar na raiz e o banner em `assets/readme/`.

## Roadmap

- Em estudo: `warn`, `snipe` e lembretes.
- Não planejado por enquanto: casos de moderação numerados.

## Mais

- [BRAND.md](BRAND.md): manual de marca — símbolo, cores, tipografia e voz do Ace.
- [CHANGELOG.md](CHANGELOG.md): versões no estilo Hory, `v0.1.3-alpha` em desenvolvimento.
- [CONTRIBUTING.md](CONTRIBUTING.md): convenções de commit, testes e novos comandos.
- [LICENSE](LICENSE): AGPL-3.0.
