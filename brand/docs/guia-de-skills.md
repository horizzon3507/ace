# Guia de skills — Ace

Duas skills cobrem o Ace inteiro. As duas são autocontidas: podem ser copiadas para o diretório de skills do agente sem depender do restante do repositório.

## `ace-bot`

Marca do bot e do personagem: esfera Ace Blue, olhos Ace Eye, Canary e estados específicos, tipografia, 11 expressões, criação/animação de expressões, movimento, vídeo sincronizado, embeds, emojis do Fluxer, contexto do projeto e ferramentas.

- `SKILL.md` — regras, mapa da skill, fluxo de produção e checklist.
- `references/` — `project.md` (o que é o bot, autor, stack, sistemas, website, convenções), `colors.md`, `typography.md`, `expressions.md`, `expression-*`, `states-and-motion.md`, `motion-video-*`, `fluxer.md`, `use-cases.md`.
- `scripts/` — `render_ace.py`, `create_expression.py`, `validate_expression.py`, `analyze_audio.py`, `sync_check.py`, `render_video.py`, `ace_expr.py`.
- `assets/` — `kit/` (logo, cores, expressões, emojis, manual), `fonts/` (Geist, Geist Mono, Geist Serif + OFL), `specs/`, `templates/`, `tokens.json` e `estudio/ace-estudio.html` (Estúdio standalone autocontido).

## `ace-website`

Site, docs, dashboard e componentes (Ace UI): dois principais no website (Ace Blue e Electric), branco de complemento, cores específicas, dither/halftone editorial × técnico, tokens, papéis claro/escuro, escrita e Estúdio.

- `SKILL.md` — regras da interface, páginas, Estúdio e checklist.
- `references/` — `project.md`, `ui.md`, `pages.md`, `writing.md`, `studio.md`.
- `assets/` — `fonts/` (Geist, Geist Mono, Geist Serif + OFL), `tokens.json` e `estudio/ace-estudio.html` (Estúdio standalone autocontido).

## Instalação

Copie a pasta da skill (`brand/skills/ace-bot` e/ou `brand/skills/ace-website`) para o diretório de skills do agente (por exemplo `~/.agents/skills/`), mantendo o nome da pasta. O frontmatter já traz `name` e `description`.

As duas incluem `references/canary.md`: Ace Blue é o padrão, Electric #165DF5 é o novo Ace Canary e Canary Orange é deprecated. Ao atualizar uma instalação existente, preserve alterações locais em `references/project.md`; sincronize tokens, regras, kit ativo e Estúdio standalone.

## Verificação no repositório

```bash
bun run brand:check
bun run typecheck
bun run test
cd website && bun run build
bun run build:estudio
```

`brand:check` confere `brand/tokens.json` contra CSS, TS, espelho do bot e kit.
