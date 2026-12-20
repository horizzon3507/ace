---
name: ace-website
description: Sistema de design do site do Ace (Ace UI): site público, docs, dashboard e componentes. Define os dois principais da interface (Ace Blue e Electric), o branco de complemento, Canary Electric, legado deprecated e cores de estado, dither/halftone só em páginas editoriais, tokens, papéis claro/escuro e uso dos componentes.
---

# Site do Ace — Ace UI

Esta skill cobre **site público, docs, dashboard e componentes**. A marca do personagem, bot, embeds, emojis, arte, motion e vídeo pertence à skill irmã **`ace-bot`**.

## Os dois principais

No website, os dois principais são:

1. **Ace Blue `#648DE5`** — o personagem. A esfera do Ace padrão continua Ace Blue em qualquer página, tema ou componente. O novo Ace Canary usa Electric; estados e olhos não mudam.
2. **Electric `#165DF5`** — a interface. Botões, foco, links, ação e destaque usam `--ace-accent` (Electric no claro; `#2B78FF` no escuro).

O **branco de complemento** `#FFFFFF` é a base de página; a superfície usa o papel quente `#F6F5F2` (superfície-2 `#EFEEEA`), com tinta `#0F0F0D`.

## Cores específicas

**Canary Electric `#165DF5`, Online `#34B878`, Online Text `#1F9E60`, Error `#E53E3E` e Unstable `#8C919A`** são específicas:

- Só aparecem no próprio cenário: canal/perfil canary, status online, embed de erro/instabilidade.
- Cores de estado não são acento de UI. O novo Canary usa Electric no seu perfil e nas suas peças, sem alterar o Ace padrão.
- Canary usa Electric, sem criar um terceiro hue principal; o seletor de spec tem só Ace Blue e Electric.

## Páginas editoriais × técnicas

**Dither/halftone** pertencem ao site, mas só às páginas editoriais:

| Páginas editoriais (podem usar dither/halftone, gradientes, camada expressiva) | Páginas técnicas (limpas, chapadas) |
|---|---|
| Home, projetos, security, contribuições, termos e afins | `uitests`, docs, dashboard, comandos e qualquer página de dados/ferramenta |

Em todas elas o acento de UI continua Electric e o personagem padrão continua Ace Blue; no contexto do novo Canary, a esfera usa Electric.

## Regras da interface

1. **Nunca hex manual.** Consuma `var(--ace-*)` em CSS e `aceBrandHex` em TS/canvas; a fonte é `brand/tokens.json`, verificada por `npm run brand:check`.
2. **Claro e escuro usam papéis.** `--ace-accent`, `--ace-accent-hover`, `--ace-accent-active`, `--ace-accent-wash`, `--ace-accent-line`, `--ace-on-accent`; `[data-theme="dark"]` resolve os valores.
3. **A esfera do Ace não muda com o tema.** Continua Ace Blue (ou Canary no cenário canary).
4. **Componentes da Ace UI primeiro.** Antes de criar botão, campo, card, chip, switch ou badge, use `website/src/brand/ace-ui/`.
5. **Foco visível** com `--ace-accent-line` em todo interativo; contraste AA em texto.
6. **Canary é canal, não padrão.** Só no cenário canary.
7. **Copy segue `references/writing.md`.** Voz, termos, botões, erros, confirmação, estados vazios e placeholders.
8. **Light mode definido:** página `#FFFFFF`, superfície `#F6F5F2`, texto `#0F0F0D`, linhas `#E6E4DF`; texto sobre Electric é `#FFFFFF` no claro e `#0F0F0D` no escuro.

## Onde está

| Caminho | Papel |
|---|---|
| `brand/tokens.json` | Fonte única de tokens (personagem, UI, papéis, tipografia). |
| `brand/kit/` | Kit oficial (logo, expressões, emojis, banners etc.). |
| `brand/fonts/` | Geist, Geist Mono e Geist Serif (WOFF2 + OFL); cópia em `brand/skills/ace-website/assets/fonts/`. |
| `website/src/brand/ace-brand.css` | Primitivas `--ace-*` e papéis claro/escuro. |
| `website/src/brand/ace-brand.ts` | Espelho TS para canvas/TSX. |
| `website/src/brand/ace-ui.css`, `ace-ui/` | Tokens, base e componentes da Ace UI. |
| `website/src/brand/fonts.css` | Carregamento das fontes. |
| `website/src/home/ace-studio-panel.tsx` | Gerador do Estúdio: customização, timeline e exportação. |
| `assets/fonts/` | Geist, Geist Mono e Geist Serif (WOFF2) + licenças OFL. |
| `wrangler.jsonc` / `worker/index.ts` | Deploy do site na Cloudflare Workers: assets de `website/dist` e proxy `/api/*` para `ACE_API_ORIGIN`. |
| `assets/tokens.json` | Cópia autocontida dos tokens oficiais. |
| `assets/estudio/ace-estudio.html` | Estúdio completo standalone (HTML único, abre direto do disco). |
| Skill irmã `ace-bot` | Bot/personagem (tipografia detalhada em `references/typography.md`). |

## Estúdio

Embutido no manual de marca (`#/docs/marca`, seção Estúdio) e no Brandkit. Gera SVG, PNG, WebP, GIF, APNG, vídeo MP4/WebM, folha de expressões PNG e JSON de configuração, com formatos de avatar a banner, color picker, fundos, poses, olhar e timeline de keyframes. Detalhes em `references/studio.md`.

## Como alterar a interface

1. Identifique o tipo de página: editorial (pode ter dither/halftone) ou técnica (limpa).
2. Escolha o papel correto: Electric para ação/foco, Ace Blue para o personagem, específica só para estado/canal.
3. Use o componente da Ace UI existente; se criar variante, use os papéis `--ace-*`, nunca hex.
4. Confira claro e escuro, foco visível e contraste.
5. Rode `npm run brand:check` e o typecheck do website.

## Lista de verificação

- A UI usa Electric via `--ace-accent`, o Ace padrão usa Ace Blue e o novo Canary usa Electric?
- Canary/Online/Error/Unstable aparecem só no cenário deles, sem substituir o Ace padrão?
- A página é técnica e está limpa de dither/halftone, ou editorial e usando a camada expressiva?
- Algum hex solto fora dos tokens?
- Claro e escuro conferidos? Foco visível em todo interativo?
- `npm run brand:check` passa?

- Identidade ativa e legado: `references/canary.md` (novo Canary Electric; laranja deprecated).

## Referências

- `references/manual.md`: manual de marca completo (resumo executivo).
- `references/project.md`: contexto do bot, autor, stack, sistemas, website, convenções.
- `references/ui.md`: Ace UI, tokens, papéis, componentes e superfícies.
- `references/pages.md`: páginas editoriais × técnicas, dither/halftone, gradientes e catálogo de componentes.
- `references/writing.md`: voz, vocabulário, botões, links, erros, confirmação, estados vazios e placeholders.
- `references/studio.md`: Estúdio do Ace (manual `#/docs/marca`, seção Estúdio), personalização, timeline e exportações.
- Skill `ace-bot`: personagem, expressões, tipografia, movimento e vídeo.
