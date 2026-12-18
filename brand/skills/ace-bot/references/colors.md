# Cores

Fonte única: `assets/tokens.json` (seção `character` para o personagem e `ui` para a interface). Os valores abaixo são o mesmo dado em forma de leitura.

## Hierarquia

| Categoria | Cores | Onde podem ser protagonistas |
|---|---|---|
| Principais | Electric `#165DF5`, Ace Blue `#648DE5`, branco de complemento `#FFFFFF` (superfície `#F6F5F2` no claro) | UI do site/docs/dashboard (Electric), personagem/bot/arte/motion (Ace Blue), superfície (branco) |
| Específicas | Canary `#F5841F`, Online `#34B878`, Online Text `#1F9E60`, Error `#E53E3E`, Unstable `#8C919A` | Só no próprio cenário: canal/perfil canary, status online, embed de erro/instabilidade. Nunca protagonistas de anúncios nem do rosto do bot. |

O rosto do bot é sempre Ace Blue. Anúncios usam os principais; as específicas entram só quando o assunto é aquele estado ou o canal canary.

## Núcleo

| Nome | Hex | RGB | Uso |
|---|---|---|---|
| Ace Blue | `#648DE5` | 100, 141, 229 | Cor principal do Ace |
| Ace Blue Deep | `#2D4780` | 45, 71, 128 | Detalhes e contraste na família azul |
| Ace Blue Light | `#9EB7E5` | 158, 183, 229 | Apoio e detalhes na família azul |
| Ink | `#171717` | 23, 23, 23 | Fundo escuro e texto principal |
| Ace Eye | `#F1F1F1` | 241, 241, 241 | **Única cor de olhos** |
| White | `#FFFFFF` | 255, 255, 255 | Fundo claro |
| Secondary Text | `#5B6475` | 91, 100, 117 | Texto secundário sobre fundo claro |

## Estados (iguais no Ace azul e no Canary)

| Estado | Hex | Olhos | Faixas laterais |
|---|---|---|---|
| Online | `#34B878` | normal | Aces felizes, movimento ascendente |
| Erro / offline | `#E53E3E` | x x | Aces com x x |
| Instável | `#8C919A` | traços finos e desalinhados | Aces com traços |
| Texto "online" | `#1F9E60` (fundo claro) · `#34B878` (fundo escuro) | n/a | n/a |

## Ace Canary (variante laranja, cor específica)

Substitui somente a família azul. Nada que seja cor de estado, cor de olhos ou neutro muda. É cor específica do canal canary: não é principal, não entra em anúncio como protagonista e não substitui o Ace Blue no rosto do bot.

| Azul | Canary |
|---|---|
| Ace Blue `#648DE5` | Canary Orange `#F5841F` |
| Ace Blue Deep `#2D4780` | Canary Deep `#A94A0C` |
| Ace Blue Light `#9EB7E5` | Canary Light `#F9C697` |
| Gradiente claro `#FFFFFF` → `#CFDDF5` | `#FFFFFF` → `#FFE3CC` |
| Gradiente azul `#ECF2FD` → `#648DE5` | `#FFF3E9` → `#F5841F` |
| Quase branco `#FFFFFF` → `#F1F5FD` | `#FFFFFF` → `#FFF6EE` |

Nos banners multicoloridos (formas e cores), os dois tons de azul viram laranja e laranja profundo `#D95F0A`. Os demais tons (verde, vermelho, roxo, rosa, verde-água, âmbar) permanecem.

## Electric e a camada de interface

Electric `#165DF5` é o azul de ação da interface (site e painel), **não** uma cor do personagem. A esfera do Ace continua sempre Ace Blue; Canary só entra pelo canal canary.

| Papel | Claro | Escuro | Uso |
|---|---|---|---|
| `--ace-accent` | `var(--ace-electric)` (`#165DF5`) | `#2B78FF` | Ação primária: botão, link, foco, CTA |
| `--ace-accent-hover` | `#0E4CD8` | `#4A8DFF` | Hover do acento |
| `--ace-accent-active` | `#0C41B8` | `var(--ace-electric)` | Pressionado |
| `--ace-accent-wash` | `#E3EDFF` | `#0C1E42` | Seleção, chip suave, fundo de destaque |
| `--ace-accent-line` | `#134DD1` | `#2B78FF` | Foco, contorno, ícone sobre branco |
| `--ace-on-accent` | `#0F0F0D` | `#0F0F0D` | Texto sobre o acento |

Detalhes de componentes e superfícies: skill `ace-website`.

## Cores complementares (formas e variações)

Roxo `#8B66E0`, rosa `#F06FA8`, laranja `#F5822E`, verde-água `#25AEB0`, índigo `#4A5AD3`, âmbar `#EE9B1B`. São usadas apenas em peças com várias formas e cores, nunca no Ace padrão.

## Gradientes

Diagonais, do canto superior direito (mais claro) ao inferior esquerdo (mais escuro). Use "quase branco" por trás de avatares e status; os gradientes azul/laranja, em banners e fundos de destaque. Aplique um ruído muito leve (±0,5 nível) para evitar faixas visíveis em PNG e GIF.

Na interface, os gradientes usam o Electric no lugar do Ace Blue: `linear-gradient(225deg, #ECF2FD 0%, #165DF5 100%)` para o azul da UI, mantendo o gradiente claro e o canary do kit.

## Contraste

Os olhos são formas gráficas, não texto; mesmo assim, mantenha cada olho com largura mínima de 12% do diâmetro da esfera em tamanhos pequenos.

| Par | Razão |
|---|---|
| Ink sobre branco | 17,9 : 1 |
| `#5B6475` (texto secundário) sobre branco | 6,0 : 1 |
| `#1F9E60` sobre branco | 3,4 : 1 (apenas texto grande ou em negrito) |
| `#34B878` sobre Ink | 7,1 : 1 |
| Ace Eye sobre Ink | 15,9 : 1 |
| Ace Eye sobre Ace Blue / Canary Orange | 2,9 : 1 / 2,3 : 1 (elemento gráfico) |

Nunca coloque texto sobre a esfera do Ace; coloque-o ao lado, em Ink ou Ace Eye sobre o fundo.
