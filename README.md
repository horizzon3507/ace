<div align="center">
  <table>
    <tr>
      <td><img src="assets/readme/banner.gif" width="900" alt=""></td>
    </tr>
  </table>
</div>

# Ace

Bot do Fluxer chamado Ace, feito com Yuzuha: agente de IA, utilidades, moderação e prefixo por servidor. Desenvolvimento local com Bun; produção com Node.

## Rodar

Precisa de Node 22.21 ou mais novo.

```sh
npm install
cp .env.example .env
```

Use `.env` para produção (`npm start`) e `.env.canary` para desenvolvimento (`bun run dev` ou `npm run dev:node`). Crie cada um a partir de `.env.example` com o `FLUXER_BOT_TOKEN` e o `PREFIX` do respectivo bot. Para o agente de IA, configure `GROQ_API_KEY` e, como fallback, `NVIDIA_NIM_API_KEY`.

```sh
npm run dev        # CLI com recarga ao salvar
npm start          # mesma CLI, sem recarga
npm test       # suíte de testes
npm run typecheck  # tsc --noEmit
npm run check      # config, sem ler o .env
npm run doctor     # diagnostico offline de ambiente e caches
```

Com `npm run dev`, salvar recarrega `commands/` e, dentro de `src/`, a menção, o prefixo, a marca, os emojis, o cargo de entrada e o kick/ban, além do `PREFIX` do `.env.canary`. `yuzuha.config.ts`, a própria CLI, os demais arquivos de `src/` e o token pedem reinício. Um listener novo no `setup` também.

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
| `a.beta` | | Entra ou sai do canal beta (acesso antecipado) deste servidor, com confirmação por reação; libera os recursos novos e avisa sobre risco de perda de dados. |
| `a.novato` | `<cargo> <duração> [all|user|app]`, `off` ou `reset` | Cargo temporário para membros novos, removido sozinho depois do tempo. |
| `a.logs` | `#canal`, `<categoria> #canal`, `<categoria> off`, `ignorar` ou `testar` | Configura logs de mensagens, membros, moderação, servidor e voz. |
| `a.agente` | `modelos/canais/cooldown/estilo/memorias/off ...` | Mostra informações e configura o agente de IA no servidor. |
| `a.cargo` | `criar/dar/tirar/editar/apagar ...` | Administra cargos, permissões, cor, separação, menção e posição. |
| `a.canal` | `criar/renomear/topico/slowmode/apagar ...` | Cria e edita canais, categoria, posição, modo lento e NSFW. |
| `a.servidor` | `nome/sistema/afk/afktempo ...` | Edita nome, canal de sistema e configuração AFK do servidor. |

Na `main`, os comandos e recursos novos (agente de IA, logs, novato, cargos por reação, administração, changelog, stickerdump e painel do servidor) ficam atrás do `a.beta`. Quem não ativou o acesso antecipado continua só com os comandos antigos; o `a.beta` libera tudo e mostra o aviso de risco de perda de dados.

`usuário` aceita menção, ID ou nome (nome resolve por busca no servidor; no `a.unban`, na lista de bans). Sem argumento, `a.avatar`, `a.userbanner` e `a.userinfo` mostram o seu.

`a.guildicon`, `a.guildbanner`, `a.userinfo`, `a.guildinfo`, `a.emojilist`, `a.emojidump`, `a.stickerdump`, `a.kick`, `a.ban`, `a.softban`, `a.unban`, `a.timeout`, `a.lock`, `a.unlock`, `a.clear`, `a.purge`, `a.setprefix`, `a.autorole`, `a.reactionrole`, `a.beta`, `a.novato`, `a.logs`, `a.cargo`, `a.canal` e `a.servidor` só rodam dentro de um servidor. `a.kick`, `a.ban`, `a.softban` e `a.unban` pedem a permissão equivalente; `a.timeout` pede Moderar Membros; `a.lock`, `a.unlock`, `a.autorole`, `a.reactionrole` e `a.novato` pedem Gerenciar Cargos; `a.clear` e `a.purge` pedem Gerenciar Mensagens; `a.setprefix`, `a.logs`, `a.beta` e `a.servidor` pedem Gerenciar Servidor; configurar o `a.agente` também pede Gerenciar Servidor; `a.cargo` pede Gerenciar Cargos; `a.canal` pede Gerenciar Canais. O `a.reactionrole` também exige que o Ace tenha Adicionar Reações no canal da mensagem.

## Agente de IA (experimental `1.0-alpha`)

Na branch `canary`, o Ace traz um agente conversacional com ferramentas — sem comando dedicado para conversar: basta mencionar `@Ace <pergunta>`, responder (reply) a uma mensagem do Ace ou mandar DM. A menção seca (`@Ace`) segue exibindo o prefixo e ajuda.

- **Cerebras primeiro:** configure `CEREBRAS_API_KEY` (aceita várias chaves separadas por vírgula). O padrão é `inkling-2-small`; `CEREBRAS_MODEL` e `CEREBRAS_BASE_URL` permitem sobrescrever modelo e endpoint.
- **Fallback Groq:** configure `GROQ_API_KEY`. O modelo padrão é `openai/gpt-oss-20b`; o pool volta a priorizar Cerebras quando a conta sair do cooldown.
- **Fallback NVIDIA NIM:** configure `NVIDIA_NIM_API_KEY` (ou `NVIDIA_API_KEY`). O modelo padrão é `moonshotai/kimi-k3.1-pro` (configurável com `NVIDIA_NIM_MODEL`); depois de uma falha, o pool tenta o próximo provedor e prioriza Cerebras novamente na próxima chamada.
- **Modo alternativo Cloudflare:** `CF_ACCOUNT_ID` + `CF_API_TOKEN` ativam Workers AI somente se nenhuma chave Cerebras, Groq ou NVIDIA estiver definida. Cloudflare não é adicionado ao pool externo como fallback final.
- **Ferramentas integradas:** cálculos e conversões locais, previsão do tempo (Open-Meteo), bolsa/câmbio/cripto (Yahoo Finance / AwesomeAPI / Brapi opcional), esportes (ESPN), pesquisa web com fontes (`TAVILY_API_KEY` multi-chave opcional ou fallback DuckDuckGo/Wikipedia), leitura segura de páginas (anti-SSRF) e criação de embeds com tokens de `src/brand.ts`.
- **Memória com retenção e privacidade:** turnos recentes ficam em RAM por `ACE_AI_MEMORY_TTL_MS`; resumos persistidos expiram em 7 dias e memos em 90 dias por padrão (`ACE_AI_MEMORY_SUMMARY_TTL_MS` / `ACE_AI_MEMORY_MEMO_TTL_MS`). `a.agente limpar eu` remove memos pessoais, turnos atribuídos ao autor e resumos participativos; `a.agente limpar canal|servidor` exige Gerenciar Servidor.
- **Participação no canal beta:** em servidores com `a.beta`, o agente também responde por nome, continuação de conversa e interjeição opcional (`ACE_AI_NAME_MENTION_ENABLED`, `ACE_AI_FOLLOWUP_ENABLED`, `ACE_AI_INTERJECT_ENABLED`, `ACE_AI_SOCIAL_CLASSIFIER_ENABLED`).
- **Visão e administração:** `ACE_AI_VISION_MODELS` habilita imagens nos modelos escolhidos; `ACE_AI_ADMIN_TOOLS_ENABLED=1` libera, para o dono do bot, criar canal/cargo, alternar toggles e gerenciar crenças do servidor por menção com confirmação por código.
- **Progresso:** `ACE_AI_PROGRESS_ENABLED` (ligado no `dev`/`start`) edita uma mensagem com o passo em andamento e anexa tokens, velocidade e tempo ao final.
- **Sem credenciais:** se nenhuma chave de IA estiver definida, o agente fica silenciosamente desativado. Veja todas as variáveis em [`.env.example`](.env.example).

## Website

O website multi-página (landing, catálogo de comandos, página do agente de IA, documentação do bot e do painel, changelog e dashboard OAuth) fica em [`website/`](website/), construído com React, TypeScript, Vite e o design system próprio **Ace UI** na paleta **Ace Blue** (`#648DE5`). A API da dashboard é iniciada apenas pelo CLI em `dev`/`start`, nunca pela simples importação de `yuzuha.config.ts`; atrás de proxy reverso, `ACE_DASHBOARD_TRUST_PROXY=1` ativa explicitamente `X-Forwarded-*`. A marca (tokens, kit, fontes e as skills `ace-bot` e `ace-website`) fica em [`brand/`](brand/README.md).

```sh
cd website
bun install
bun run dev        # servidor local do site
bun run build      # typecheck + build de produção
bun run typecheck  # tsc sem gerar build
```

## Deploy do website (Cloudflare Workers)

O Worker em `worker/index.ts` serve o build estático de `website/dist` e encaminha `/api/*` para o bot, mantendo o painel e o login OAuth2 na mesma origem do site. Em produção, `https://tryace.site` é o site principal, `https://docs.tryace.site` serve a documentação e `https://dash.tryace.site` serve o painel; `ace.hory.one` e `www.tryace.site` redirecionam para `tryace.site` com HTTP 308, preservando caminho, query e método.

1. No bot (produção), deixe configurado:

```env
ACE_DASHBOARD_ENABLED=1
ACE_DASHBOARD_PORT=3480
ACE_DASHBOARD_WEB_ORIGIN=https://dash.tryace.site,https://tryace.site
FLUXER_REDIRECT_URI=https://dash.tryace.site/api/auth/callback,https://tryace.site/api/auth/callback
ACE_DASHBOARD_TRUST_PROXY=1
```

Cadastre todas as `FLUXER_REDIRECT_URI` no app OAuth do Fluxer. `ACE_DASHBOARD_WEB_ORIGIN` e `FLUXER_REDIRECT_URI` aceitam listas separadas por vírgula: a API escolhe a entrada correspondente ao `Host` da requisição e usa a primeira quando não há correspondência; `dash.tryace.site` deve ser a primeira para o painel.

2. O Worker precisa alcançar a API do bot por um endereço público. Em hospedagem como a Altare, use a allocation do servidor e deixe o painel escutando nela: `ACE_DASHBOARD_HOST=0.0.0.0` e `ACE_DASHBOARD_PORT=<porta da allocation>`; o `ACE_API_ORIGIN` do Worker vira `http://<host-da-allocation>:<porta>`.

3. Em `wrangler.jsonc`, troque `ACE_API_ORIGIN` pelo origin público do bot (ex.: `https://ace-api.seudominio`).

4. Build e deploy:

```sh
npm --prefix website ci
npm --prefix website run build
npx wrangler login
npx wrangler deploy
```

No Workers Builds conectado ao repositório: root `/`, build `npm --prefix website ci && npm --prefix website run build` e deploy `npx wrangler deploy`. No Ace, `wrangler.jsonc` registra `tryace.site`, `docs.tryace.site` e `dash.tryace.site` como domínios próprios; `www.tryace.site` e `ace.hory.one` ficam apenas como entradas de redirect para `tryace.site`. Em `tryace.site`, `/dashboard`, `/console` e `/dash` redirecionam para `dash.tryace.site`, e `/docs` redireciona para `docs.tryace.site`.

Teste rápido: `https://ace.seudominio/api/status` deve responder com a API do bot.

## Dados

O token fica só no `.env`; `data/` e `.env` nunca entram no Git. Variáveis (como o prefixo de cada servidor) vão para o diretório de dados do Yuzuha sob o nome `ace`.

`assets/` guarda a arte do Ace, fora de runtime: o avatar na raiz e o banner em `assets/readme/`.

## Roadmap

- Em estudo: `warn`, `snipe` e lembretes.
- Não planejado por enquanto: casos de moderação numerados.

## Mais

- [BRAND.md](BRAND.md): manual de marca — símbolo, cores, tipografia e voz do Ace.
- [CHANGELOG.md](CHANGELOG.md): versões no estilo Hory (`MAJOR.MINOR`, sem `v`), `1.0-alpha` em desenvolvimento.
- [CONTRIBUTING.md](CONTRIBUTING.md): convenções de commit, testes e novos comandos.
- [LICENSE](LICENSE): AGPL-3.0.
