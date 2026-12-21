# Changelog

Seguimos o versionamento Hory (**`MAJOR.MINOR` simples**) e o [Keep a Changelog](https://keepachangelog.com/). O Ace tem uma superfície única: o **Bot**.

<details>
<summary>Para saber mais sobre o versionamento, expanda aqui.</summary>

Por padrão, as versões usam **`MAJOR.MINOR`** **sem `v`** na frente (ex.: `1.0`, `1.1-beta`).

- **`0.x`**: ainda não está estável nem completo, mas já dá pra usar.
- **`1.0`**: estável e pronto pro uso diário.
- **Correções silenciosas**: só o terceiro número sobe no `package.json` (`1.0.1` → `1.0.4`), sem entrada aqui nem anúncio; publicamente continua `1.0` até a próxima versão `MAJOR.MINOR` anunciada juntar tudo nas notas dela.

A superfície versionada é o **Bot** (o `ace` rodando no Fluxer via `npm run dev` / `npm start`). O site e o painel recebem atualizações, mas não são versionados nem entram neste changelog.

| Parte | O que você usa | Exemplo |
| --- | --- | --- |
| **Bot** | o Ace no seu servidor do Fluxer | `1.0-alpha` |

Com uma superfície só não existe `m` na versão nem seções por superfície — só as notas da versão.

Cada título de release é a versão e a data (`## 1.0-alpha · 19/12/2026`); embaixo, um resumo curto termina numa frase simples tipo: "Esta versão foi feita para Bot com canal de release alpha em 19/12/2026 (1.0-alpha)."

### O que o sufixo de pré-release significa

| Sufixo | Em palavras simples |
| --- | --- |
| **-alpha** | Bem cedo. Espere peças faltando e muitos bugs. |
| **-beta** | Quase lá, mas ainda áspero. Dá pra usar; não é a versão "oficial". |
| **(sem sufixo)** | Estável — pronto pro uso diário. É o que vai pra GitHub Releases. |

Versões estáveis não levam sufixo de canal.

Até `v0.1.3-alpha` as versões seguiam o formato antigo (com `v`, três números e `-stable`) e ficam aqui como foram publicadas. A partir de `1.0-alpha`, toda versão segue o formato acima.

</details>

## 1.0-alpha · 19/12/2026

Primeira prévia da 1.0: agente de IA por menção, acesso antecipado por servidor, cargos por reação, logs, cargo de novato, comandos de administração e Yuzuha 0.9.1. Esta versão foi feita para Bot com canal de release alpha em 19/12/2026 (1.0-alpha).

- Agente de IA acionado por menção (`@Ace <pedido>`), reply em mensagens do Ace ou DM, sem comando dedicado; a menção seca continua mostrando o prefixo e a ajuda. O Ace também responde a outros bots por reply e menção, com teto anti-loop.
- Tickets privados pelo painel nos servidores que ativaram `a.beta`. O painel permite escolher o cargo de suporte, ver os tickets abertos e confirmar a exclusão do canal ao encerrar.
- `a.private`, `a.unprivate` e `a.description` escondem, reexibem e definem a descrição de canais no canal beta. O `a.ajuda` agora separa Moderação, Servidor, Configuração, Informações (só sobre o Ace) e Utilidades; a página inicial usa campos inline para prefixo, comandos e versão, o paginador fica ativo por 5 minutos, não usa botão de início e refaz a barra nas pontas para manter a seta de voltar antes da de avançar.
- Provedores OpenAI-compatíveis do agente: `CEREBRAS_API_KEY` usa `inkling-2-small` como primário, `GROQ_API_KEY` usa `openai/gpt-oss-20b` e `NVIDIA_NIM_API_KEY`/`NVIDIA_API_KEY` entra como fallback na mesma conversa com `moonshotai/kimi-k3.1-pro`; sem essas chaves, o modo legado Cloudflare Workers AI continua disponível com pool multi-conta (`CF_ACCOUNT_ID` e `CF_API_TOKEN` separados por vírgula), rotação sticky, failover automático, cooldown respeitando `Retry-After`, redaction de credenciais e `CF_AI_GATEWAY` opcional.
- Roteamento heurístico em 0 ms entre os perfis `ultra_fast`, `fast`, `agent`, `deep` e `fallback`, sobrescrevível via `ACE_AI_MODEL_*`/`NVIDIA_NIM_MODEL` no `.env`.
- Ferramentas do agente em paralelo com cache TTL: `calculate` (parser matemático seguro e conversões), `weather` (Open-Meteo), `market_quote` (Yahoo Finance / Brapi / AwesomeAPI), `sports` (ESPN Scoreboard), `web_search` (Tavily multi-chave com fallback DuckDuckGo/Wikipedia), `fetch_page` (leitura limpa com anti-SSRF), `create_embed` e `render_canvas` (gráficos, diagramas, linhas do tempo e ilustrações em PNG), com prefetch paralelo de página, clima e cotação.
- `a.agente off` desliga as respostas do agente para todos na DM ou no grupo privado atual, inclusive menções e respostas diretas. Use `a.agente on` para reativar. Nos servidores, configure o agente pelo painel.
- Com `a.beta`, Métricas acompanha mensagens, horários de pico, membros, canais e sistemas por até 90 dias. O Ace pode publicar retrospectivas semanais ou mensais no canal escolhido.
- Cargos por Atividade concede cargos por meta diária, pico de mensagens em dez minutos ou posição no ranking do dia.
- Até 3 pessoas em paralelo no agente, cooldown por usuário e servidor, trava de concorrência por canal e memória em duas camadas (RAM + `bot.store` com resumo assíncrono em background).
- No canal beta, o agente participa sem menção: responde quando chamado pelo nome, continua a conversa anterior e, se `ACE_AI_INTERJECT_ENABLED=1`, entra em perguntas abertas ao grupo; um classificador rápido evita responder a citações soltas. Ele também responde qual modelo está usando sem inventar identidade.
- Visão em anexos: imagens confiáveis do Fluxer (PNG/JPEG/WebP até 5 MB) são enviadas aos modelos listados em `ACE_AI_VISION_MODELS`, com aviso textual quando o modelo ativo não aceita imagem.
- Administração por menção do dono do bot (`ACE_AI_ADMIN_TOOLS_ENABLED=1`): cria canal ou cargo, alterna os toggles do servidor e gerencia crenças do servidor (`ACE_AI_BELIEFS_ENABLED`), sempre com confirmação por código de 8 dígitos válido por 60s no mesmo canal.
- Progresso editável durante o turno (`ACE_AI_PROGRESS_ENABLED`) mostra o passo da ferramenta e vira a resposta final com rodapé de tokens, velocidade e tempo; o prompt ensina o markdown do Fluxer (spoiler, texto pequeno, tabelas, alertas e timestamps).
- `a.beta` liga ou desliga o acesso antecipado por servidor (canal beta), com confirmação por reação ✅/❌, permissão Gerenciar Servidor e aviso de risco de perda de dados. Na `main`, os recursos novos (comandos novos, agente de IA, logs, novato, cargos por reação, administração e painel do servidor) ficam bloqueados até o servidor ativar o `a.beta`; quem não ativou continua só com os comandos antigos.
- Cargos por reação no painel: admins ligam emoji + mensagem + cargo (até 25 mensagens e 20 reações por mensagem), o Ace reage na mensagem ao configurar, reagir entrega o cargo e tirar a reação remove, inclusive quando o gateway agrupa reações rápidas; cargos duplicados em mais de uma reação só saem quando a última reação correspondente é removida. Emojis custom são canonicalizados (`<:vip:123>` → `vip:123`).
- O sistema de logs registra mensagens, membros, moderação, servidor e voz em canais configuráveis (texto, anúncio, voz e palco), cobrindo o registro de auditoria com ator e motivo, com cache LRU dedicado e fusão de eventos.
- `a.novato` dá um cargo temporário para quem acabou de entrar no servidor.
- Administração com `a.cargo`, `a.canal` e `a.servidor`, que pedem Gerenciar Cargos, Gerenciar Canais e Gerenciar Servidor.
- `a.changelog` mostra estas notas com paginação por reação, direto numa página (`a.changelog 2`) ou numa versão (`a.changelog 1.0-alpha`).
- `a.stickerdump` manda um zip com todos os stickers do servidor.
- API do painel do servidor iniciada pelo bot no `dev`/`start`: OAuth2 do Fluxer com sessões persistidas, configuração por servidor (prefixo, agente, autorole, novato, logs e cargos por reação), `/api/status` e `/api/metrics`, com validação e privacidade reforçadas.
- Runtime: Node 22 com `tsx` em produção e Bun no desenvolvimento local, recarga por snapshots de módulos ESM, guarda de instância única com lock em escrita atômica e CLI com `status`, `commands` e banner compacto que esconde segredos.
- Atualização da biblioteca `yuzuha` de `^0.7.0` para `^0.9.1`.
- `a.setprefix` recusa prefixo múltiplo ou com espaços, `a.guildinfo` traz diagnóstico inline e `a.emojidump` foi refeito.
- Correção: `a.userbanner` e `a.userinfo` voltam a mostrar o banner do perfil dentro de servidores, em vez de uma imagem quebrada.
- Lint de comentários (`npm run lint`) no CI.
- Várias outras correções
## v0.1.3-alpha · 19/11/2026

Migração da yuzuha para 0.7.0, enxurrada de otimizações e cobertura de testes — ainda em construção, ainda não é release. Esta versão foi feita para Bot com canal de release alpha em 19/11/2026 (v0.1.3-alpha).

- Atualização da biblioteca `yuzuha` de `^0.3.2` para `^0.7.0`, ativando `memberCache`, `cacheSweepers`, `concurrency`, `owners`, drenagem limitada (`destroy({ timeoutMs })`), suporte a `ErrorReportInfo` no `onError` e script `doctor` (`npm run doctor`).
- `ctx.isOwner()` passa a usar o `owners` da yuzuha no `a.iddrop`, com fallback pro `BOT_OWNER_ID` do env.
- Otimizações de performance em runtime e comandos: caches LRU com coalescência concorrente para prefixos e autoroles, ordenação de snowflakes sem `BigInt`, `buildZip` com alocação única de buffer, regexes pré-compiladas, metadados congelados nos 23 comandos e short-circuit de mensagens sem prefixo no `MessageCreate`.
- Polling de deploy protegido contra sobreposição e timeout pendurado; classificação de watch-plan indexada em `Set` (O(1)).
- Cobertura de testes ampliada: suítes dedicadas para `ban`, `kick`, `softban`, `avatar`, `userbanner`, `guildicon`, `guildbanner`, `iddrop`, paginador, embed, resolvedores, formatadores, config da yuzuha 0.7.0 e benchmark/regressão de performance.
- `tsconfig` com verificações de compilação mais estritas e `.env.example` documentando variáveis opcionais.

## v0.1.2-alpha · 18/11/2026

Autorole por tipo de conta e ajuda mais direta — ainda em construção, ainda não é release. Esta versão foi feita para Bot com canal de release alpha em 18/11/2026 (v0.1.2-alpha).

- `a.ajuda` aceita o número da página (`a.ajuda 3`) e já abre nela com a barra de reações certa; página fora do intervalo avisa quantas existem.
- Autorole por servidor em três categorias — `a.autorole all|user|app <cargos>` define até 15 cargos (menção, ID ou nome) pra quem entra (`all` cobre usuários e apps, `user` só usuários, `app` só bots); `a.autorole` mostra as três listas, `a.autorole reset <categoria>` desliga uma e `a.autorole off` desliga as três. Recusa cargo gerenciado, `@everyone` ou acima da hierarquia do bot ou do autor.
- Correção: os exemplos nas mensagens de erro respeitam o prefixo do servidor em vez de assumir `a.`.

## v0.1.1-stable · 13/11/2026

Primeira versão estável do bot do Fluxer — dez comandos novos, listas paginadas por reação e deploy automático. Esta versão foi feita para Bot com canal de release stable em 13/11/2026 (v0.1.1-stable).

- Informação `a.userinfo` (conta criada, tag, pronomes, entrada no servidor, cargos, hierarquia e silenciamento) e `a.guildinfo` (dono, membros, criação do servidor, recursos e diagnóstico das permissões do bot).
- Limpeza `a.clear` (últimas n mensagens do canal, 1–99 incluindo a do comando) e `a.purge` (mensagens recentes de um membro, padrão 10 e máximo 99); as duas exigem Gerenciar Mensagens e a confirmação se apaga em segundos.
- Moderação `a.timeout` com duração `10m`/`2h`/`1d` até 28 dias, exigindo Moderar Membros; `a.unban` por menção, ID ou nome da lista de bans; e `a.softban`, que expulsa e limpa as mensagens recentes sem manter o ban — exigindo Banir Membros.
- Emojis `a.emojilist` (lista paginada por reação, mais recentes primeiro), `a.emojidump` (zip com todos os emojis anexado na mesma mensagem) e `a.iddrop` (menções em linha reta pra cópia, oculto e restrito ao dono do bot).
- `a.ajuda` paginado por reação: primeira página de apresentação do Ace e categorias Moderação, Informações e Utilidades. O paginador navega com ◀, ▶ e home, muda a barra por página e deixa só as reações do bot.
- `a.lock` e `a.unlock` também cobrem canais de voz e anúncios.
- Correção: `a.userbanner` lê o banner pelo endpoint de perfil.
- O bot se auto-atualiza quando a branch `main` muda no GitHub (deploy watch) e o hot-reload cobre mais módulos sem reiniciar.

## v0.1.0-alpha · 03/11/2026

Primeiro corte em desenvolvimento do bot do Fluxer — em construção, ainda não é release. Esta versão foi feita para Bot com canal de release alpha em 03/11/2026 (v0.1.0-alpha).

- CLI `ace` com banner em pt-BR, cores conforme TTY (`NO_COLOR`/`FORCE_COLOR`) e reload ao vivo de comandos, emojis, menção, prefixo, marca, cargo de entrada e moderação; demais mudanças e o token pedem reinício.
- Prefixo por servidor com `a.setprefix` (exige Gerenciar Servidor), persistido no diretório de dados do Yuzuha com cache em memória; `PREFIX` no `.env` segue o padrão global.
- Comandos de utilidade `a.ajuda` (embed), `a.ping` (qualificação da conexão), `a.uptime` (duração em dias/horas/minutos) e `a.avatar`, `a.userbanner`, `a.guildicon`, `a.guildbanner` em resolução máxima do CDN.
- Moderação `a.kick` e `a.ban` com alvo por menção, ID ou nome (busca com fallback), motivo, hierarquia e casos numerados.
- `a.lock` e `a.unlock` trancam/destrancam canais de texto via overwrite de `SendMessages` no `@everyone`, com canal opcional por menção ou ID, motivo no audit log e recusa de canais de voz e categorias.
- Menção com apresentação e link de convite, aviso de comando desconhecido e cargo automático de entrada.
- Licença AGPL-3.0.
- Various other small tweaks
