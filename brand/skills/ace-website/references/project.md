# Contexto do projeto Ace

## O que é

O Ace é um bot para o **Fluxer** (plataforma de comunidades com servidores, canais, cargos e emojis personalizados), construído sobre o framework **Yuzuha** (`yuzuha` 0.8). O nome aparece como `ace` nas respostas e `Ace` no início de frase. O prefixo padrão é `a.` e cada servidor troca o seu com `a.setprefix`.

Autor/repositório: **horizzon3507** — `https://github.com/horizzon3507/ace`. Licença **AGPL-3.0-only**. Versão em desenvolvimento: `1.0-alpha` (manifesto `1.0.0-alpha`, versionamento Hory `MAJOR.MINOR` sem `v`; só o Bot é versionado); a branch `canary` é homologação e `main` é produção.

## Stack e execução

- Desenvolvimento local com Bun 1.4.2+ (`bun run dev`, `bun run test`); produção com Node 22.21+ (`npm install` e `npm start` via `tsx`). TypeScript; testes em `test/`; `tsc --noEmit` para typecheck.
- Dependências do bot: `yuzuha` e `@napi-rs/canvas`.
- Comandos locais: `bun run dev` (CLI com hot-reload de `commands/` e parte de `src/`), `bun run test`, `bun run typecheck`, `bun run lint`, `bun run check`, `bun run doctor`, `bun run brand:check`, `bun run build:estudio`. Produção: `npm install` e `npm start`.
- Configuração: `.env` (nunca versionado) com `FLUXER_BOT_TOKEN`, `PREFIX` e chaves opcionais; `yuzuha.config.ts` define o bot; dados do Yuzuha ficam em `data/` sob o nome `ace`.
- O estado global que precisa sobreviver a reload mora na store do Yuzuha; caches de prefixo, por exemplo.

## Sistemas do bot

- **Comandos** em `commands/` com `defineCommand` (nome, descrição, aliases, cooldown, `guildOnly`, `permissions`, `botPermissions`). Categorias: Moderação, Servidor, Configuração, Informações e Utilidades. Um comando novo entra também no `categories` de `commands/ajuda.ts`, nos testes e no `CHANGELOG.md`.
- **Moderação:** `a.kick`, `a.ban`, `a.softban`, `a.unban`, `a.timeout`, `a.lock`, `a.unlock`, `a.clear`, `a.purge`, com permissões equivalentes e registro de auditoria.
- **Servidor:** `a.cargo` (criar/dar/tirar/editar/apagar), `a.canal` (criar/renomear/tópico/slowmode/apagar), `a.servidor` (nome/sistema/AFK), `a.private`, `a.unprivate` e `a.description`. Esses seis comandos exigem o beta.
- **Configuração:** `a.setprefix`, `a.beta` e `a.novato`.
- **Sistemas:** logs, convite do Ace, agente, cargos por reação, tickets e autorole estão disponíveis apenas no dashboard. O acesso ao painel exige beta ativo no servidor.
- **Informações e utilidades:** `a.ajuda`, `a.ping`, `a.uptime`, `a.changelog`, `a.avatar`, `a.userbanner`, `a.guildicon`, `a.guildbanner`, `a.userinfo`, `a.guildinfo`, `a.emojilist`, `a.emojidump`, `a.stickerdump`. O comando interno `a.iddrop` é oculto e não entra no catálogo público.
- **Agente de IA (experimental):** responde a menção (`@Ace`), reply a uma mensagem do Ace ou DM. Provedores: Groq primário, NVIDIA NIM como fallback e Cloudflare Workers AI como legado; ferramentas locais (cálculo/conversão, clima, bolsa/câmbio/cripto, esportes, pesquisa web, leitura segura de páginas anti-SSRF, embeds com tokens de `src/brand.ts`); memória com TTL e resumos; sem chaves configuradas, fica desativado silenciosamente.
- **Dashboard/painel:** OAuth2 do Fluxer, API iniciada pelo CLI em `dev`/`start` (nunca pela importação de `yuzuha.config.ts`), `ACE_DASHBOARD_PORT`, `ACE_DASHBOARD_HOST` (use `0.0.0.0` em hospedagem como Altare), `ACE_DASHBOARD_TRUST_PROXY`, `ACE_DASHBOARD_WEB_ORIGIN`/`FLUXER_REDIRECT_URI`, build estático do site e módulos de configuração do servidor com sidebar (Visão geral, Prefixo, Agente, Autorole, Novato, Logs e Cargos por Reação). Logs e Cargos por Reação aceitam canais de texto, anúncio e de voz (chat do canal de voz); o agente de IA fica só em texto e anúncio. Na `main`, os recursos novos (comandos novos, IA, logs, novato, cargos por reação, administração e painel) ficam atrás do `a.beta`; a prévia local do painel só existe em desenvolvimento (`import.meta.env.DEV`), em produção sem login aparece a tela de entrada.
- **Infraestrutura:** CLI com guarda de instância única, `deploy-watch` (observa a branch de deploy), `doctor` offline, métricas e lock de instância.

## Website

Fica em `website/`: React 19, TypeScript e Vite, com o design system próprio **Ace UI**. Rotas hash: `#/` (landing), `#/comandos`, `#/projeto`, `#/agente`, `#/dashboard`, `#/docs/<slug>`, `#/changelog` e `#/uitests`. O manual público fica em `#/docs/marca` (com o Estúdio embutido); a categoria **Projeto** nas docs reúne Manual de marca, Segurança, Contribuir, Licença, Termos e condições, Privacidade e Uitests.

- **Deploy:** `wrangler.jsonc` + `worker/index.ts` publicam o site na Cloudflare Workers (domínio principal `tryace.site`, `www.tryace.site` redirecionando para ele e fallback `ace.hory.one`). O Worker entrega `website/dist` via binding `ASSETS` e encaminha `/api/*` para `ACE_API_ORIGIN` (origin público do bot, ex.: `http://sg-sgp02.altare.global:25232`), preservando cookies, `Origin` e `X-Forwarded-*`; `run_worker_first: true` impede o fallback de SPA de engolir `/api/*`. Build no Workers Builds: `npm --prefix website ci && npm --prefix website run build` e deploy `npx wrangler deploy`.
- **Estúdio:** embutido no manual de marca (`#/docs/marca`, seção Estúdio); gerador vetorial do Ace com personalização, timeline e exportação SVG/PNG/WebP/GIF/APNG/vídeo/folha/JSON; build standalone `npm run build:estudio` gera `dist-estudio/ace-estudio.html`.
- **Ace UI:** `website/src/brand/` (tokens, primitivas `--ace-*`, papéis, componentes React, ícones, fontes).
- **Documentação:** `website/src/data/docs.ts` define grupos e páginas; `docs-page.tsx` renderiza o leitor, busca e índice.
- **Marca:** organização em `brand/` (tokens, kit, fontes, skills `ace-bot` e `ace-website`, scripts de verificação). A hierarquia atual: Ace Blue é o personagem/bot padrão; Electric é a UI e a esfera do novo Ace Canary; Canary Orange é deprecated em `brand/kit/canary/`, com kit ativo em `brand/kit/canary-electric/`; olhos e estados não mudam; White `#FFFFFF` é o branco de complemento.

## Convenções

- Commits pequenos e lógicos em pt-BR no infinitivo, com prefixos `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `build:`.
- Antes de commitar: `bun run typecheck`, `bun run lint`, `bun run test` e `bun run check`. Nada de segredo, `.env` ou `data/` no Git.
- Nada é pushado sem pedido do dono do repositório.
- Textos do bot em pt-BR, emojis via `src/emoji.ts`, respostas curtas e diretas; manuais e documentos em tom formal, sem gírias.
