---
name: ace-bot
description: Sistema de marca do Ace para o bot e o personagem: esfera Ace Blue, olhos Ace Eye, Canary Electric, legado laranja deprecated e estados específicos, tipografia, 11 expressões, criação e animação de expressões, movimento, vídeo sincronizado, embeds, emojis do Fluxer e ferramentas oficiais de renderização.
---

# Marca do Ace — bot e personagem

O Ace é uma esfera chapada com dois olhos e sem boca. Toda a expressividade vem dos olhos. Esta skill cobre o **bot e o personagem**: esfera, embeds, emojis do Fluxer, arte, motion, vídeo e expressões.

A interface do site, docs, dashboard e componentes pertence à skill irmã **`ace-website`** (Electric como acento, Ace Blue como personagem, branco de complemento). Aqui os principais são **Ace Blue** (personagem) e **Ace Eye** (olhos/contraste); **Ink** é apoio. **Canary, Online, Error e Unstable são cores específicas**: aparecem só no seu cenário (canal canary, perfil do canary, status, embed de erro/instabilidade) e não substituem o Ace padrão; o perfil e as peças do novo Canary usam Electric.

**Dither/halftone:** pertencem às páginas editoriais do site, não ao bot nem à arte do personagem. Páginas técnicas — `uitests`, docs, dashboard etc. — são limpas.

A função principal do Ace é ser a identidade visual do bot no Fluxer; o uso como mascote é secundário e segue as mesmas regras. Quando houver dúvida entre os dois contextos, trate como bot: sobriedade, clareza e consistência vêm antes de personalidade.

**Voz do bot:** respostas curtas e diretas em pt-BR, mantendo as respostas consagradas dos comandos (`pong!`, `trancado.`, `feito.`). O nome aparece como `ace` nas respostas e `Ace` no início de frase. Em manuais, guias e documentos, tom formal, sem gírias. Copy de interface do site segue `ace-website/references/writing.md`.

## Mapa da skill

Esta skill é autocontida: referências, scripts, fontes, specs e o kit essencial ficam dentro dela.

| Caminho | Conteúdo |
|---|---|
| `references/` | Regras, cores, tipografia, expressões, movimento, vídeo, Fluxer, casos de uso e contexto do projeto. |
| `scripts/` | `render_ace.py`, `create_expression.py`, `validate_expression.py`, `analyze_audio.py`, `sync_check.py`, `render_video.py` e `ace_expr.py`. |
| `assets/kit/` | Kit essencial: logo, cores, expressões, emojis e `00-LEIA-ME.txt`. |
| `assets/fonts/` | Geist, Geist Mono e Geist Serif (WOFF2) + licenças OFL. |
| `assets/specs/` | `expressions.json`, animações e template de expressão. |
| `assets/tokens.json` | Cópia autocontida dos tokens oficiais (`brand/tokens.json` no repositório). |
| `assets/estudio/ace-estudio.html` | Estúdio completo standalone (HTML único, abre direto do disco). |

No repositório do Ace, a fonte canônica é `brand/tokens.json`, o kit completo fica em `brand/kit/` e os espelhos são `src/brand.ts`, `website/src/brand/ace-brand.css` e `website/src/brand/ace-brand.ts`. Nunca escreva hex oficial à mão; rode `npm run brand:check` para conferir.

## Regras que não mudam

Estas regras existem para o Ace continuar reconhecível em qualquer tamanho e em qualquer peça. Se o pedido do usuário as contrariar, aponte o conflito antes de produzir.

1. **Forma:** esfera inteira, sem boca. Nenhum contorno, sombra, degradê ou brilho dentro da esfera. A sensação de volume vem somente da perspectiva dos olhos sobre a esfera.
2. **Olhos com uma única cor, padronizada:** Ace Eye `#F1F1F1`, em todas as expressões, cores e estados. Nunca use olhos pretos, coloridos ou com contorno.
3. **A cor da esfera indica o estado.** Azul `#648DE5` é o Ace padrão; verde `#34B878`, vermelho `#E53E3E` e cinza `#8C919A` indicam online, erro e instável.
4. **Ace Canary** usa Electric `#165DF5`, substituindo somente a família azul. Estados, olhos e neutros permanecem iguais. Ace Blue continua sendo o padrão. Canary Orange `#F5841F` é deprecated e fica apenas no kit histórico.
5. **No mesmo desenho, o Ace central e os Aces das faixas laterais usam a mesma cor de estado.**
6. **Electric também é Ace Canary.** Botões, foco, CTA e links usam `--ace-accent` (Electric `#165DF5`, ou `#2B78FF` no escuro); a esfera do novo Canary usa `#165DF5`, sem variar com o tema.
7. **Respeite o contexto.** O bot padrão usa Ace Blue; o novo Canary usa Electric no seu perfil e nas suas peças. Online, Error e Unstable só aparecem no próprio estado. Anúncios gerais usam Electric, Ace Blue e o branco de complemento.
8. **Dither/halftone só em página editorial do site.** Home, projetos, security, contribuições e termos podem usar; `uitests`, docs, dashboard e outras páginas técnicas são limpas.
9. **Texto formal e profissional** em manuais, guias e documentos: sem gírias nem apelidos. Use "faixas laterais", não termos coloquiais. Português do Brasil, com acentuação correta.
10. **Nunca coloque texto sobre a esfera do Ace.** Texto ao lado, em Ink ou Ace Eye sobre o fundo.

## Cores essenciais

| Uso | Nome | Hex |
|---|---|---|
| Ace padrão | Ace Blue | `#648DE5` |
| Ace Canary | Canary Electric | `#165DF5` |
| Canary legado (deprecated) | Canary Orange | `#F5841F` |
| Olhos (sempre) | Ace Eye | `#F1F1F1` |
| Fundo escuro e texto | Ink | `#171717` |
| Fundo claro | White | `#FFFFFF` |
| Texto secundário (claro) | Secondary Text | `#5B6475` |
| Estado online | Online | `#34B878` (texto em fundo claro: `#1F9E60`) |
| Estado erro/offline | Error | `#E53E3E` |
| Estado instável | Unstable | `#8C919A` |
| Acento da interface | Electric | `#165DF5` (escuro: `#2B78FF`) |

Paleta completa, Canary, extras, gradientes e contraste: `references/colors.md`. Tipografia: `references/typography.md`. Interface do site: skill `ace-website`.

## Casos de uso

- **Bot no Fluxer:** avatar, banners, emojis, stickers, mensagens e embeds, status online/erro/instável, comandos. Use a expressão pelo significado e a cor pelo estado. Detalhes em `references/use-cases.md` e `references/fluxer.md`.
- **Site e painel (Ace UI):** pertencem à skill `ace-website`. Electric é o acento da UI; a esfera do Ace padrão é Ace Blue; a do novo Canary é Electric. Use os componentes e tokens de `website/src/brand/`, nunca hex manual; o Estúdio fica no manual de marca (`#/docs/marca`, seção Estúdio).
- **Documentos e manuais:** Geist, capitalização de frase, tom formal, contraste AA, Ace à esquerda do texto. Detalhes em `references/typography.md` e `references/use-cases.md`.
- **Peças gráficas e vídeo:** banners 1000 × 500, folhas de expressão, GIF/APNG, vídeos sincronizados à música. Detalhes em `references/use-cases.md`, `references/states-and-motion.md` e `references/motion-video-*.md`.
- **Expressões novas ou animadas:** método, primitivas, animação e validação em `references/expression-*.md`; ferramentas em `scripts/`.

## Como produzir uma peça

1. **Identifique o contexto:** bot no Fluxer ou mascote? Interface do site? Ace azul ou Canary? Qual estado (online, erro, instável) ou expressão? Qual caso de uso em `references/use-cases.md`?
2. **Escolha a expressão** pelo significado, não pela estética. A tabela das 15 está em `references/expressions.md`; "instável" é a 15ª.
3. **Gere o Ace com o renderizador oficial** em vez de redesenhar à mão:
   ```bash
   python scripts/render_ace.py --expr normal --color "#648DE5" --size 512 --out ace.png
   python scripts/render_ace.py --expr instavel --color "#8C919A" --bg "#171717" --out ace-instavel.png
   python scripts/render_ace.py --sheet --color "#165DF5" --out folha-canary.png
   ```
   Ele desenha os olhos sobre a esfera, com a geometria exata do kit. Em animações, importe `render_ace.draw_ace` e varie `gaze` e a expressão quadro a quadro. Os PNGs prontos ficam em `assets/kit/04-expressoes/`.
4. **Aplique tipografia e layout** conforme `references/typography.md` (Geist; sentence case; contrastes). Em documentos, o Ace fica à esquerda do texto.
5. **Aplique movimento** conforme `references/states-and-motion.md` quando a peça for animada.
6. **Na interface**, siga a skill `ace-website`: tokens e componentes da Ace UI (`var(--ace-*)`), nunca hex manual.
7. **Confira os limites da plataforma** em `references/fluxer.md` (tamanhos, formatos, peso máximo dos emojis).
8. **Verifique antes de entregar** (lista abaixo).

## Ferramentas oficiais

Todas ficam em `scripts/`:

| Ferramenta | Para quê |
|---|---|
| `render_ace.py` | Renderiza o Ace em qualquer expressão, cor, pose e tamanho; folha de expressões (`--sheet`, `--list`). |
| `create_expression.py` | Cria expressão estática (`static`), folha (`sheet`), confere olhares e tamanhos (`check`) e anima (`animate`) a partir de specs JSON. |
| `validate_expression.py` | Valida PNG/GIF/APNG: cor da esfera, olhos `#F1F1F1`, loop e limites. |
| `analyze_audio.py` | Mede BPM, fase da grade e candidatos a drop de uma faixa. |
| `sync_check.py` | Gera vídeo de conferência com clique sobre a batida. |
| `render_video.py` | Renderiza o vídeo de motion do Ace sincronizado (MP4, horizontal, vertical ou quadrado). |
| `ace_expr.py` | Motor de olhos usado pelos scripts de expressão e de vídeo. |

Specs e modelos: `assets/specs/expressions.json`, `assets/specs/animations/`, `assets/templates/new-expression.json` e `assets/example-config.md`.

## Lista de verificação

- Os olhos estão em `#F1F1F1` e a esfera inteira aparece, sem corte indevido?
- Não há boca, contorno, sombra, brilho ou degradê na esfera?
- A cor corresponde ao contexto: Ace Blue no padrão, Electric no novo Canary, ou a cor do estado? Olhos e estados permanecem inalterados?
- Texto em Geist (ou alternativa documentada), em capitalização de frase, com contraste adequado?
- Texto ao lado do Ace, nunca sobre a esfera?
- A peça cabe no tamanho e no peso exigidos (emoji: 512 × 512 px, 128 × 128 px recomendado)?
- Em animações: loop contínuo, sem salto entre o último e o primeiro quadro?
- Em vídeos: BPM e drop medidos, sem strobo, largura e altura pares?
- Linguagem formal e sem gírias em qualquer texto de manual ou documento?
- Em código: tokens de `assets/tokens.json` via espelhos (`src/brand.ts`, `var(--ace-*)`), sem hex manual?

- Identidade ativa e legado: `references/canary.md` (novo Canary Electric; laranja deprecated).

## Referências (leia só o que for necessário)

- `references/manual.md`: manual de marca completo (resumo executivo).
- `references/project.md`: contexto do bot, autor, stack, sistemas, website, convenções.
- `references/colors.md`: paleta completa, estados, Canary, extras, gradientes, contraste e Electric.
- `references/typography.md`: famílias, escala, regras, contrastes e uso por tipo de peça.
- `references/use-cases.md`: o que fazer em cada superfície e peça (bot, docs, gráfico, vídeo; site na skill `ace-website`).
- `references/expressions.md`: as 11 expressões, significado, uso no bot, poses e como criar novas.
- `references/expression-method.md`: raciocínio de design de expressões (intenção, silhueta, simetria, escala, perspectiva).
- `references/expression-primitives.md`: formato do spec, unidades, primitivas e espelho.
- `references/expression-animation.md`: formato de animação, receitas, tempos e loops.
- `references/expression-quality.md`: verificação e armadilhas de expressões.
- `references/states-and-motion.md`: estados, princípios e parâmetros de movimento, taxas de quadros.
- `references/motion-video-audio-sync.md`: como BPM, fase e drop são medidos e corrigidos.
- `references/motion-video-scenes.md`: receitas de cena, tempos, easings e parâmetros do vídeo.
- `references/motion-video-export.md`: formatos, ffmpeg, áudio, fade, tamanhos e segurança visual.
- `references/motion-video-quality.md`: lista de verificação e armadilhas do vídeo.
- `references/fluxer.md`: especificações técnicas e recomendações para o Fluxer.
