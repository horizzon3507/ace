# Manual de marca — Ace

O Ace é uma esfera chapada com dois olhos e sem boca. Toda a expressividade vem dos olhos. A função principal é a identidade visual do bot no Fluxer; o uso como mascote segue as mesmas regras.

Este arquivo é o resumo executivo. A organização completa fica em [`brand/`](brand/README.md), com tokens em [`brand/tokens.json`](brand/tokens.json), kit em [`brand/kit/`](brand/kit/) e duas skills: [`ace-bot`](brand/skills/ace-bot/SKILL.md) e [`ace-website`](brand/skills/ace-website/SKILL.md). O manual padrão está em [`brand/kit/01-guia/ace-manual-de-marca.pdf`](brand/kit/01-guia/ace-manual-de-marca.pdf) e o novo Canary em [`brand/kit/canary-electric/01-guia/ace-canary-manual-de-marca.pdf`](brand/kit/canary-electric/01-guia/ace-canary-manual-de-marca.pdf). O [PDF laranja legado](brand/kit/canary/01-guia/ace-canary-manual-de-marca.pdf) permanece preservado, deprecated.

## Regras que não mudam

- Esfera inteira, sem boca, sem contorno, sombra, degradê ou brilho.
- Olhos sempre em Ace Eye `#F1F1F1`, em qualquer expressão, cor ou estado.
- A cor da esfera indica o estado: azul é o Ace padrão; verde, vermelho e cinza são online, erro e instável.
- Ace Canary usa Electric `#165DF5`: só a família azul muda; olhos, neutros e estados continuam iguais. Canary Orange `#F5841F` é deprecated e permanece apenas no kit legado.
- Electric é o acento da interface e a cor da esfera do novo Ace Canary. O Ace padrão permanece Ace Blue.
- Texto de manual e documento é formal, sem gírias, em português do Brasil.
- Nunca coloque texto sobre a esfera do Ace.

## Hierarquia de cores

- **Bot:** principais = Ace Blue `#648DE5` e Ace Eye `#F1F1F1`; apoio = Ink `#171717`.
- **Website:** principais = Ace Blue `#648DE5` e Electric `#165DF5`; apoio = Ink `#171717`; complemento = White `#FFFFFF`; superfície `#F6F5F2` no claro.
- **Específicas (apenas no próprio contexto):** Canary Electric `#165DF5`, Online `#34B878`, Online Text `#1F9E60`, Error `#E53E3E`, Unstable `#8C919A`.

| Uso | Nome | Hex |
|---|---|---|
| Ace padrão | Ace Blue | `#648DE5` |
| Ace Canary | Canary Electric | `#165DF5` |
| Canary legado (deprecated) | Canary Orange | `#F5841F` |
| Olhos (sempre) | Ace Eye | `#F1F1F1` |
| Fundo escuro e texto | Ink | `#171717` |
| Fundo claro | White | `#FFFFFF` |
| Acento da interface | Electric | `#165DF5` (escuro: `#2B78FF`) |
| Online | Online | `#34B878` (texto em fundo claro: `#1F9E60`) |
| Erro / offline | Error | `#E53E3E` |
| Instável | Unstable | `#8C919A` |

No código, nunca escreva o hex à mão: no bot importe `brand` de `src/brand.ts`; no site use `var(--ace-*)` / `aceBrandHex`. Rode `npm run brand:check`.

## Páginas do site

- **Editorial** (home, projetos, security, contribuições, termos): pode usar dither/halftone e gradientes.
- **Técnica** (uitests, docs, dashboard, comandos): limpa, chapada.
- **Estúdio:** embutido no manual de marca (`#/docs/marca`, seção Estúdio) e no Brandkit; gerador completo com timeline e exportação SVG/PNG/WebP/GIF/APNG/vídeo/folha.

## Assets

`brand/kit/` segue a estrutura do kit oficial (`00-LEIA-ME.txt` descreve cada pasta):

- `01-guia/` — manual em PDF
- `02-logo/` — logo em SVG e PNG
- `03-cores/` — paleta e tokens
- `04-expressoes/` — expressões do kit
- `05-avatar/` — avatar animado e variações
- `06-banners/` — banners e gradientes
- `07-status/` — estados online, erro e instável
- `08-emojis/` — emojis 512×512 para o Fluxer
- `09-animacoes/` — GIFs, vídeo de motion e protótipo 3D
- `canary/` — kit laranja legado, deprecated
- `canary-electric/` — kit ativo do novo Ace Canary, com avatar 512 × 512 e banners Discord 1500 × 600

Fontes em `brand/fonts/`: Geist Variable, Geist Mono Variable e Geist Serif (WOFF2) + licenças OFL.

## Tipografia

- **Geist Variable** (400–700) — principal.
- **Geist Mono Variable** — comandos, IDs e código.
- **Geist Serif** — apoio editorial.
- Escala: Display 48/56 700, Título 32/40 700, Subtítulo 24/32 600, Corpo 16/24 400, Pequeno 14/20 400, Legenda 12/16 500.

## Voz e escrita

O bot responde curto e direto em pt-BR (`pong!`, `trancado.`, `feito.`). O nome aparece como `ace` nas respostas e `Ace` no início de frase. Em manuais e documentos, tom formal, sem gírias. Copy de interface segue `brand/skills/ace-website/references/writing.md`: botões verbo-first, erros com correção, confirmação destrutiva clara, estados vazios com próximo passo e placeholders como exemplo.
