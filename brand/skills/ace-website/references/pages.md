# Páginas e camadas do site

## Editorial × técnica

| Tipo | Exemplos | Dither/halftone | Gradientes | Acento |
|---|---|---|---|---|
| Editorial | Home, projetos, security, contribuições, termos | Permitido | Permitido (kit/UI) | Electric (`--ace-accent`) |
| Técnica | `uitests`, docs, dashboard, comandos | Proibido | Só onde o componente pedir | Electric (`--ace-accent`) |

Em qualquer página, o personagem Ace continua Ace Blue (ou Canary no cenário canary). Dither/halftone nunca pinta a esfera do Ace.

## Superfícies

| Superfície | Acento | Personagem | Observação |
|---|---|---|---|
| Site público editorial | Electric | Ace Blue | Pode usar dither/halftone e gradientes. |
| Site público técnico e docs | Electric | Ace Blue | Limpo, chapado. |
| Painel do servidor (dashboard) | Electric | Ace Blue em avatar/estado | Componentes da Ace UI; limpo. |
| Página de testes (`uitests`) | Electric | Ace Blue | Limpa; o seletor de hue tem só Ace Blue e Electric. |
| Embeds e mensagens do bot | Cor específica do estado | Ace Blue ou estado | Pertence à skill `ace-bot`; faixa lateral com a cor do estado. |

## Componentes da Ace UI

Catálogo em `website/src/brand/ace-ui/`:

- **AceButton** — variantes `primary`, `solid`, `outline`, `ghost`, `danger`; tamanhos `sm` e `md`.
- **AceBadge** — `accent`, `success`, `warn`, `danger`, `neutral`, `outline`.
- **AceChip** — filtro/seleção com `pressed`.
- **AceSwitch** — alternância com rótulo.
- **AceField** — campo com rótulo e dica.
- **AceCard** — `raised`, `accent` e padrão.
- **Avatar** — avatar do Ace com estado.

Regras: use o componente existente; não crie hex nem variantes de tema; o foco usa `--ace-accent-line`; texto sobre acento usa `--ace-on-accent`.

## Gradientes

- UI: `linear-gradient(225deg, #ECF2FD 0%, #165DF5 100%)` (Electric).
- Kit claro: `#FFFFFF → #CFDDF5`; Canary Electric: `#ECF2FD → #165DF5`. O gradiente laranja `#FFF3E9 → #F5841F` é deprecated.
- Sempre diagonais (canto superior direito mais claro → inferior esquerdo mais escuro).

## Estúdio do Ace

Fica no manual de marca (`#/docs/marca`, seção Estúdio) e no Brandkit. É o gerador completo da marca; detalhes em `references/studio.md`.

## Light mode

- Página: `#FFFFFF` (branco de complemento). Superfície: `#F6F5F2`; superfície-2 `#EFEEEA`.
- Tinta: `#0F0F0D`; secundária `#4A4943`; terciária `#6B6A63`; linhas `#E6E4DF`/`#CFCDC6`.
- Acento: Electric `#165DF5`, hover `#0E4CD8`, pressed `#0C41B8`, wash `#E3EDFF`, foco `#134DD1`.
- Texto sobre acento: `#FFFFFF` no claro (5,36:1); no escuro `#0F0F0D` sobre `#2B78FF` (4,78:1).
- Landing: hero claro (`#FFFFFF → #F7FAFF → #EAF2FF → #D7E6FF → #C3D9FF → #ECF4FF → #FFFFFF`), CTA claro (`#E3EDFF → #CFE0FF → #EEF5FF`), texto em Ink e pill sólido Electric com texto branco.
