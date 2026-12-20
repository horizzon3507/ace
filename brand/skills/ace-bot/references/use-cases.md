# Casos de uso

Escolha a superfície e a peça antes de produzir. A regra que atravessa todos os casos: **o personagem mantém a cor da marca/estado; a interface usa Electric como acento; o novo Canary usa Electric no próprio perfil e nas suas peças; cores de estado ficam no próprio estado**.

**Dither/halftone:** só nas páginas editoriais do site (home, projetos, security, contribuições, termos e afins). Nunca em `uitests`, docs, dashboard e outras páginas técnicas.

## Bot no Fluxer

| Peça | Regras | Onde ver |
|---|---|---|
| Avatar do bot | 512 × 512 px, esfera inteira dentro do corte circular, fundo `#171717`, pose de assinatura. | `references/fluxer.md`, `references/expressions.md` |
| Banners | 1000 × 500 px; Ace azul ou Canary; gradientes do kit; texto em Geist 56–64 px. | `references/colors.md`, `references/typography.md` |
| Emojis | 512 × 512 px (128 × 128 recomendado), fundo transparente, nome `ace_*`; padrão, online, instável e erro. | `references/fluxer.md` |
| Stickers | WebP ou GIF, expressão única, fundo transparente. | `references/fluxer.md` |
| Status | Online: esfera verde e olhos `normal`; erro/offline: vermelha e `erro` (x x); instável: cinza e `instavel` (traços). Faixas laterais com a mesma cor. | `references/states-and-motion.md` |
| Mensagens e embeds | Faixa lateral na cor do estado: `brand.primary` (Ace Blue), `brand.online`, `brand.error`, `brand.unstable`; Canary só no canal canary. Emoji do Ace com a expressão do resultado. | `references/expressions.md`, `references/fluxer.md` |
| Respostas de comando | Texto curto e direto em pt-BR; nome `ace` nas respostas e `Ace` no início de frase; expressão escolhida pelo significado. | `SKILL.md` |

Combinações coerentes de estado e expressão:

- Online: `normal`, `feliz`, `empolgado`.
- Erro: `erro`, `triste`, `irritado`.
- Instável: `instavel`, `indiferente`.
- Padrão: qualquer expressão do kit; em dúvida, `normal`.

## Site e painel (Ace UI)

Pertencem à skill `ace-website`: Electric como acento do site/docs/dashboard/componentes, Ace Blue como personagem, branco de complemento, dither/halftone só em página editorial e o Estúdio no manual da marca (`#/docs/marca`, seção Estúdio).

## Documentos e manuais

- Formato: A4 ou equivalente, margens generosas, texto à esquerda, até 70 caracteres por linha.
- Título em Geist 700; corpo em Geist 400; comandos e IDs em Geist Mono.
- Ace à esquerda do texto, altura das maiúsculas do texto ≈ metade do diâmetro da esfera, espaço de ≈ um quarto do diâmetro. Texto nunca sobre a esfera.
- Paleta em tabela ou amostras; não use o azul da marca em texto corrido.
- Tom formal, português do Brasil, sem gírias. Destaque de "online" em `#1F9E60` no claro e `#34B878` no escuro.

## Peças gráficas e sociais

- Banner 1000 × 500: chamada 56–64 px (700), apoio 24–28 px (500); evite texto abaixo de 20 px.
- Anúncios e peças de destaque: protagonistas são Electric, Ace Blue e o branco de complemento. Canary e cores de estado só aparecem quando o anúncio é sobre aquele canal/estado.
- Rosto do bot: Ace Blue; perfil do novo canary: Electric (específico do canal).
- Slide/apresentação: display 48/56 px, título 32/40 px, subtítulo 24/32 px, corpo 16/24 px.
- Papel de parede ou capa: aceita a paleta complementar (roxo, rosa, laranja, verde-água, índigo, âmbar) em formas, nunca no Ace padrão.
- Gradientes sempre diagonais (canto superior direito mais claro → inferior esquerdo mais escuro).

## Vídeo e animação

- Avatar animado: olhar quase 360°, respiração sutil, sem efeitos extras; 512 × 512, 30 fps.
- Emojis animados: 512 × 512 (ou 128 × 128), APNG para transparência suave, GIF com paleta global.
- Vídeo de motion: sincronizado à batida; medir BPM e drop antes de renderizar; estrutura subida → silêncio → drop → saída; sem strobo; MP4 H.264 `yuv420p`, dimensões pares. Detalhes em `references/motion-video-*.md`.

## Quando recusar ou propor alternativa

Se o pedido exigir boca, sobrancelha, lágrima, olhos de outra cor, sombra ou brilho na esfera, ou texto sobre a esfera, explique a regra e proponha o equivalente mais próximo (por exemplo, tristeza com cápsulas inclinadas para fora em vez de lágrima). Electric na esfera é oficial para o novo Ace Canary. Não acrescente anéis, brilho, contorno ou efeitos não pedidos.
