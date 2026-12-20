# Cenas e parâmetros

Unidade de escala: `U = min(largura, altura)`; todos os tamanhos são frações de `U`, então o mesmo vídeo funciona em 1:1, 16:9 e 9:16.

## 1. Subida
- Ace central com raio crescendo de 0,17 U para 0,24 U; escala pulsa no kick (+6%, mais forte perto do drop).
- Tremor com amplitude `progresso² · 0,006 U`, somado ao kick.
- Olhar passa por 8 alvos; a velocidade dobra, quadruplica e octuplica nas últimas batidas (acelera a tensão).
- Olhos se alargam 25% nas últimas 2 unidades virtuais; uma piscada no meio.
- Anéis: um por batida real (relativa ao drop), nascem em 0,18 U, crescem até 0,73 U em 2 batidas, finos e escuros (cor da esfera misturada ao fundo).
- Cintilação fraca (≤ 10% de branco) só na última unidade antes do silêncio.

## 2. Silêncio
Meia batida (`--gap-beats`). Fundo escuro, esfera na cor do fundo e só os olhos `#F1F1F1` visíveis. Dá a pausa antes do impacto. Não mexa nos olhos nessa janela.

## 3. Drop
- **Flash:** 85% de branco no primeiro quadro, decaindo com `exp(-6p)`; único e curto.
- **Ace grande:** raio 0,27 U, +20% no kick (`kick(p) = exp(-7·frac(p))`), sobe 3,5% de U no kick e treme 1,2% de U. Uma borda na cor do fundo o separa dos minis.
- **Olhar:** alvo novo a cada batida, com transição de 0,18 batida (snappy). Expressões em ciclo de 2 batidas: normal, normal, feliz, feliz, empolgado, normal, surpreso, feliz. No `feliz` o olhar é reduzido (30%).
- **Grade de minis:** hexagonal, passo 210 × 182 px (em 1080), rola a 70 e 42 px/s; raio 0,058 U, +10% no kick. A cada batida cada mini sorteia novo olhar, rolagem e expressão (semente = linha, coluna e batida), então é determinístico.
- **Anéis do kick:** um por batida, de 0,2 U a 0,95 U em 2 batidas, espessura decaindo, cor da marca.
- **Fundo:** alterna escuro/claro a cada 4 batidas (barra).
- **Brilho nos kicks seguintes:** `--flash` interno 12% (8% acima de 175 BPM).

## 4. Saída
Uma batida: o Ace diminui 30%, troca para `normal` após 60% e escurece até o fundo escuro.

## Variações úteis
- Canary Electric: `--color "#165DF5"` (e `--light "#ECF2FD"` para o fundo claro).
- Vertical (1080×1920): os minis continuam cobrindo o quadro; o Ace central usa `U = largura`.
- Cena limpa: `--no-minis` deixa só o Ace, anéis e fundo.
- Outra sequência de expressões: edite as listas `seq` e `mini_expr` em `scripts/render_video.py`. Use só expressões do kit.

## Princípios
- Tudo que se move deve estar **amarrado à batida** (kick, anel, troca de olhar). Movimento solto cria sensação de atraso.
- Contraste de dinâmica: subida densa e escura, silêncio vazio, drop cheio e claro.
- Uma coisa grande por vez: o flash só no primeiro quadro; depois, pulsos pequenos.
