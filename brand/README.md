# Marca do Ace

Fonte única e organização da marca. Duas skills cobrem as duas superfícies:

- **`skills/ace-bot/`** — bot e personagem: Ace Blue + Ace Eye como principais, Ink de apoio, expressões, emojis, embeds, movimento, vídeo, Fluxer e ferramentas.
- **`skills/ace-website/`** — site, docs, dashboard e componentes (Ace UI): Ace Blue + Electric como principais, Ink de apoio, branco de complemento, dither/halftone editorial, escrita e o Estúdio.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `tokens.json` | Fonte única: personagem, estados, Canary, extras, gradientes, UI (Electric e papéis) e tipografia. |
| `kit/` | Kit padrão; `canary-electric/` é o novo Canary ativo e `canary/` é o laranja legado deprecated. |
| `fonts/` | Geist, Geist Mono e Geist Serif (WOFF2) + licenças OFL. |
| `skills/ace-bot/` | Skill do bot/personagem: referências (projeto, manual, cores, tipografia, expressões, movimento, vídeo, Fluxer), scripts, kit essencial, fontes, specs, tokens e Estúdio standalone. |
| `skills/ace-website/` | Skill do site/UI: referências (projeto, manual, UI, páginas, escrita, Estúdio), fontes, tokens e Estúdio standalone. |
| `docs/` | Fonte do manual de marca e do guia de skills. |
| `scripts/check.mjs` | Verifica tokens ↔ CSS ↔ TS ↔ bot ↔ kit (`npm run brand:check`). |

## Hierarquia de cores

- **Bot:** principais = Ace Blue `#648DE5` e Ace Eye `#F1F1F1`; apoio = Ink `#171717`.
- **Website:** principais = Ace Blue `#648DE5` e Electric `#165DF5`; apoio = Ink `#171717`; complemento = White `#FFFFFF`; superfície `#F6F5F2` no claro.
- **Específicas (apenas no próprio contexto):** Canary Electric `#165DF5`, Online `#34B878`, Online Text `#1F9E60`, Error `#E53E3E`, Unstable `#8C919A`.

## Páginas

- **Editorial** (home, projetos, security, contribuições, termos): pode usar dither/halftone e gradientes.
- **Técnica** (uitests, docs, dashboard, comandos): limpa, chapada.
- **Estúdio:** embutido no manual de marca (`#/docs/marca`, seção Estúdio) e no Brandkit; gerador completo de expressões, formatos, timeline e exportações. Detalhes em `skills/ace-website/references/studio.md`.

## Verificação

```bash
npm run brand:check
```

O `BRAND.md` na raiz é o resumo executivo; o manual em PDF fica em `kit/01-guia/`.

O novo Canary usa `character.canary` em Electric; o laranja histórico usa `character.deprecatedCanary`. O manual ativo fica em `kit/canary-electric/01-guia/`; o PDF laranja não é regenerado. Avisos da UI usam `ui.warning`, separados da identidade Canary.
