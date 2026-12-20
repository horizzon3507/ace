# Manual de marca — Ace

## O Ace

O Ace é uma esfera chapada com dois olhos e sem boca. Toda a expressividade vem dos olhos. É o bot do Fluxer construído sobre o Yuzuha, feito por horizzon3507 (`github.com/horizzon3507/ace`, licença AGPL-3.0-only). A função principal é ser a identidade visual do bot no Fluxer; o uso como mascote é secundário e segue as mesmas regras.

## Regras que não mudam

1. Esfera inteira, sem boca, sem contorno, sem sombra, sem brilho e sem degradê dentro da esfera.
2. Olhos sempre em **Ace Eye `#F1F1F1`**, em qualquer expressão, cor ou estado.
3. A cor da esfera indica o estado: azul `#648DE5` é o Ace padrão; verde `#34B878`, vermelho `#E53E3E` e cinza `#8C919A` são online, erro e instável.
4. **Ace Canary** usa Electric `#165DF5`: só a família azul muda; estados, olhos e neutros não mudam. O Ace padrão permanece Ace Blue. Canary Orange `#F5841F` é deprecated; seus arquivos históricos ficam em `brand/kit/canary/`.
5. **Electric** é o acento da interface e a cor da esfera do novo Ace Canary; não muda o Ace padrão nem as cores de estado.
6. O rosto do bot padrão é Ace Blue; o perfil e as peças do novo Ace Canary usam Electric. Online, Error e Unstable só aparecem no seu estado.
7. Nunca coloque texto sobre a esfera do Ace.
8. Texto de manual e documento é formal, sem gírias, em português do Brasil.

## Hierarquia de cores

- **Bot:** principais = Ace Blue `#648DE5` e Ace Eye `#F1F1F1`; apoio = Ink `#171717`.
- **Website:** principais = Ace Blue `#648DE5` e Electric `#165DF5`; apoio = Ink `#171717`; complemento = White `#FFFFFF` (superfície `#F6F5F2` no claro).
- **Específicas:** Canary Electric `#165DF5`, Online `#34B878`, Online Text `#1F9E60`, Error `#E53E3E`, Unstable `#8C919A`.

| Uso | Nome | Hex |
|---|---|---|
| Ace padrão | Ace Blue | `#648DE5` |
| Ace Canary | Canary Electric | `#165DF5` |
| Canary legado (deprecated) | Canary Orange | `#F5841F` |
| Olhos (sempre) | Ace Eye | `#F1F1F1` |
| Fundo escuro e texto | Ink | `#171717` |
| Fundo claro | White | `#FFFFFF` |
| Acento da interface | Electric | `#165DF5` (escuro `#2B78FF`) |
| Online | Online | `#34B878` (texto no claro `#1F9E60`) |
| Erro / offline | Error | `#E53E3E` |
| Instável | Unstable | `#8C919A` |

Paleta completa, variações Canary, extras e gradientes: `brand/kit/03-cores/` e `brand/tokens.json`. No código, use os espelhos (`src/brand.ts`, `var(--ace-*)`, `aceBrandHex`) e nunca hex manual.

## Tipografia

- **Geist Variable** (400–700) — principal. **Geist Mono Variable** — comandos e código. **Geist Serif** — apoio editorial.
- Arquivos em `brand/fonts/` e nas skills (`assets/fonts/`), com licenças OFL.
- Escala: Display 48/56 700 (−1%), Título 32/40 700, Subtítulo 24/32 600, Corpo 16/24 400, Pequeno 14/20 400, Legenda 12/16 500 (+1%).
- Banners 1000 × 500: chamada 56–64 px (700), apoio 24–28 px (500). Documentos: título 40 px (700), corpo 20 px (400), legendas 15 px (400), mono 14–16 px (400).
- Capitalização de frase; Ink sobre claro e Ace Eye sobre escuro; destaque de "online" em `#1F9E60` no claro e `#34B878` no escuro. Ace à esquerda do texto, nunca sobre a esfera.

## Expressões (11)

| # | Id | Aparência | Uso recomendado no bot |
|---|---|---|---|
| 1 | `normal` | Dois olhos em cápsula, levemente inclinados | Padrão; avatar; resposta neutra |
| 2 | `feliz` | Dois arcos para cima (^ ^) | Comando concluído com sucesso |
| 3 | `sonolento` | Dois arcos para baixo | Ociosidade; modo de espera |
| 4 | `surpreso` | Cápsulas altas e finas | Novo evento; algo inesperado |
| 5 | `pontos` | Dois pontos | Carregando; aguardando |
| 6 | `irritado` | Cápsulas inclinadas para dentro | Permissão negada; limite excedido |
| 7 | `triste` | Cápsulas inclinadas para fora | Falha comum; sem resultados |
| 8 | `empolgado` | > < | Celebração; marco atingido |
| 9 | `indiferente` | Traços horizontais grossos | Sem alteração; nada a informar |
| 10 | `erro` | x x | Falha crítica |
| 11 | `instavel` | Traços finos, o direito mais baixo e curto | Serviço degradado; conexão instável |

Escolha pelo significado; em dúvida, `normal`. A expressão não altera a cor da esfera. Combinações coerentes: online com `normal`, `feliz`, `empolgado`; erro com `erro`, `triste`, `irritado`; instável com `instavel`, `indiferente`. Folha em `brand/kit/04-expressoes/ace-expressoes-folha.png` (4 × 3).

## Estados

| Estado | Cor da esfera | Olhos | Faixas laterais | Movimento |
|---|---|---|---|---|
| Online | `#34B878` | `normal` | Aces verdes felizes (^ ^) subindo | Olhar suave, piscadas |
| Erro / offline | `#E53E3E` | `erro` (x x) | Aces vermelhos com x x | Tremor ao exibir o x; depois volta ao normal em morph |
| Instável | `#8C919A` | `instavel` (traços) | Aces cinza com traços | Olhar errático: saltos, repetições, pausas |
| Padrão (marca) | `#648DE5` / Canary Electric `#165DF5` | `normal` | n/a | Olhar suave, respiração |

O Ace central e os Aces das faixas laterais usam sempre a mesma cor de estado.

## Movimento

1. Olhar com física de mola: chega com leve ultrapassagem e estabiliza; no estado instável o salto seco é o efeito.
2. Piscadas irregulares a cada 3–6 s, fechamento de cerca de 93% e duração de cerca de 0,2 s.
3. Avatar: olhar de quase 360° em ritmo lento e respiração sutil (escala ±1,4%, flutuação de 0,8%, duas por volta), sem efeitos extras.
4. Divisão celular em gota em cerca de 0,3 s; olhos do novo aparecem só depois da separação.
5. Erro: x com tremor que decai em cerca de 1 s; retorno por morph suave.
6. Instável: glitch pontual em rajadas curtas; fora delas o Ace permanece estável.
7. Loops contínuos: o último quadro leva ao primeiro; simule a mola por três ciclos.

Taxas: divisão celular 50 fps; avatar 30 fps; padrão/status/erro 25 fps; online/emojis/banners 20 fps. GIF com paleta global e repetição infinita; APNG para transparência suave; renderize em 2× ou 3× e reduza com filtro de caixa.

## Aplicações

- **Bot no Fluxer:** avatar 512 × 512 px dentro do corte circular com fundo `#171717`; banners 1000 × 500; emojis 512 × 512 (128 × 128 recomendado), fundo transparente, nomes `ace_*`; stickers WebP/GIF. Embeds usam faixa lateral na cor do estado (`brand.primary`, `brand.online`, `brand.error`, `brand.unstable`; Canary só no canal canary), autor com avatar e imagem do recurso; sem gradiente ou dither nos embeds. Electric é permitido na faixa e na esfera do novo Canary. Limite de emoji: 256 KB em comunidades gratuitas (confirme na documentação oficial do Fluxer).
- **Site e painel (Ace UI):** Electric é o acento do site, docs, dashboard e componentes; a esfera do Ace padrão continua Ace Blue; o novo Canary usa Electric. Componentes da Ace UI em `website/src/brand/ace-ui/`. Texto sobre Electric: `#FFFFFF` no claro e `#0F0F0D` no escuro. Light mode: página `#FFFFFF`, superfície `#F6F5F2`, tinta `#0F0F0D`, linhas `#E6E4DF`.
- **Editorial × técnica:** home, projetos, security, contribuições e termos podem usar dither/halftone e gradientes; `uitests`, docs, dashboard e comandos são limpos.
- **Estúdio:** embutido no manual de marca (`#/docs/marca`, seção Estúdio) e no Brandkit; gerador com personalização, timeline e exportação SVG/PNG/WebP/GIF/APNG/vídeo/folha/JSON; artefato standalone em `dist-estudio/ace-estudio.html` (`npm run build:estudio`).

## Voz e escrita

O bot responde curto e direto em pt-BR (`pong!`, `trancado.`, `feito.`). O nome aparece como `ace` nas respostas e `Ace` no início de frase. Em manuais e documentos, tom formal, sem gírias. Copy de interface: botões verbo-first, links com destino, erros com correção ao lado do campo, confirmação destrutiva com verbo + objeto, estados vazios com próximo passo e placeholders como exemplo. Regras completas em `brand/skills/ace-website/references/writing.md`.

## Organização

- `brand/tokens.json` — fonte única de tokens.
- `brand/kit/` — kit padrão, `canary-electric/` ativo e `canary/` laranja deprecated.
- `brand/fonts/` — Geist, Geist Mono, Geist Serif + licenças.
- `brand/skills/ace-bot/` — skill do bot/personagem (autocontida).
- `brand/skills/ace-website/` — skill do site/UI/Estúdio (autocontida).
- `brand/docs/` — este manual e o guia de skills.
- `brand/scripts/check.mjs` — `npm run brand:check`.
