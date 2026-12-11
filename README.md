<div align="center">
  <table>
    <tr>
      <td><img src="assets/readme/banner.gif" width="900" alt=""></td>
    </tr>
  </table>
</div>

# Ace

Bot do Fluxer chamado Ace, feito com Bun + Yuzuha: agente de IA, utilidades, moderação e prefixo por servidor.

## Rodar

Precisa de Bun 1.4.2 ou mais novo.

```sh
bun install
cp .env.example .env
```

Preencha `FLUXER_BOT_TOKEN` no `.env`. O `PREFIX` já vem como `a.`. Para o agente de IA, configure `GROQ_API_KEY` e, como fallback, `NVIDIA_NIM_API_KEY`.

```sh
bun run dev        # CLI com recarga ao salvar
bun start          # mesma CLI, sem recarga
bun run test       # suíte de testes
bun run typecheck  # tsc --noEmit
bun run check      # config, sem ler o .env
bun run doctor     # diagnostico offline de ambiente e caches
```

Com `bun run dev`, salvar recarrega `commands/` e, dentro de `src/`, a menção, o prefixo, a marca, os emojis, o cargo de entrada e o kick/ban, além do `PREFIX` do `.env`. `yuzuha.config.ts`, a própria CLI, os demais arquivos de `src/` e o token pedem reinício. Um listener novo no `setup` também.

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
| `a.agente` | `[modelos|memorias|canais|cooldown|estilo]` | Mostra e configura o agente de IA no servidor. |

`usuário` aceita menção, ID ou nome (nome resolve por busca no servidor; no `a.unban`, na lista de bans). Sem argumento, `a.avatar`, `a.userbanner` e `a.userinfo` mostram o seu.

`a.guildicon`, `a.guildbanner`, `a.userinfo`, `a.guildinfo`, `a.emojilist`, `a.emojidump`, `a.stickerdump`, `a.kick`, `a.ban`, `a.softban`, `a.unban`, `a.timeout`, `a.lock`, `a.unlock`, `a.clear`, `a.purge`, `a.setprefix` e `a.autorole` só rodam dentro de um servidor. `a.kick`, `a.ban`, `a.softban` e `a.unban` pedem a permissão equivalente; `a.timeout` pede Moderar Membros; `a.lock`, `a.unlock` e `a.autorole` pedem Gerenciar Cargos; `a.clear` e `a.purge` pedem Gerenciar Mensagens; `a.setprefix` pede Gerenciar Servidor.

## Agente de IA (experimental `1.0.0-canary`)

Na branch `canary`, o Ace traz um agente conversacional com ferramentas — sem comando dedicado para conversar: basta mencionar `@Ace <pergunta>`, responder (reply) a uma mensagem do Ace ou mandar DM. A menção seca (`@Ace`) segue exibindo o prefixo e ajuda.

- **Groq primeiro:** configure `GROQ_API_KEY` no `.env` (uma ou mais chaves separadas por vírgula). O modelo padrão na Groq é `openai/gpt-oss-20b` em todos os perfis, com `reasoning_effort` baixo para respostas rápidas.
- **Fallback NVIDIA NIM:** configure `NVIDIA_NIM_API_KEY` (ou `NVIDIA_API_KEY`). Como o NIM removeu `openai/gpt-oss-20b`, o fallback usa `moonshotai/kimi-k3.1-pro` por padrão (configurável com `NVIDIA_NIM_MODEL`) e volta a priorizar a Groq nas próximas mensagens.
- **Legado Cloudflare:** sem chaves Groq/NVIDIA, `CF_ACCOUNT_ID` + `CF_API_TOKEN` continuam ativando o modo Workers AI anterior.
- **Ferramentas integradas:** cálculos e conversões locais, previsão do tempo (Open-Meteo), bolsa/câmbio/cripto (Yahoo Finance / AwesomeAPI / Brapi opcional), esportes (ESPN), pesquisa web com fontes (`TAVILY_API_KEY` multi-chave opcional ou fallback DuckDuckGo/Wikipedia), leitura segura de páginas (anti-SSRF) e criação de embeds com tokens de `src/brand.ts`.
- **Sem credenciais:** se nenhuma chave de IA estiver definida, o agente fica silenciosamente desativado. Veja todas as variáveis em [`.env.example`](.env.example).

## Website

O website multi-página (landing, catálogo de comandos, página do agente de IA, documentação completa e changelog) fica em [`website/`](website/), construído com Bun, React, TypeScript, Tailwind CSS v4 e o design system **Lime** (`design.how`) retunado para o **Ace Blue** (`#648DE5`).

```sh
cd website
bun install
bun run dev        # servidor local do site
bun run build      # typecheck + build de produção
bun run lint       # npx eslint -c lime.eslint.config.mjs .
```

## Dados

O token fica só no `.env`; `data/` e `.env` nunca entram no Git. Variáveis (como o prefixo de cada servidor) vão para o diretório de dados do Yuzuha sob o nome `ace`.

`assets/` guarda a arte do Ace, fora de runtime: o avatar na raiz e o banner em `assets/readme/`.

## Roadmap

- Em estudo: `warn`, `snipe`, lembretes e log de moderação.
- Não planejado por enquanto: casos de moderação numerados.

## Mais

- [BRAND.md](BRAND.md): manual de marca — símbolo, cores, tipografia e voz do Ace.
- [CHANGELOG.md](CHANGELOG.md): versões no estilo Hory, `v0.1.3-alpha` em desenvolvimento.
- [CONTRIBUTING.md](CONTRIBUTING.md): convenções de commit, testes e novos comandos.
- [LICENSE](LICENSE): AGPL-3.0.
