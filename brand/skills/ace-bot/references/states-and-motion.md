# Estados e movimento

## Estados

| Estado | Cor da esfera | Olhos | Faixas laterais | Movimento |
|---|---|---|---|---|
| Online | `#34B878` | `normal` | Aces verdes felizes (^ ^) subindo | Olhar suave, piscadas |
| Erro / offline | `#E53E3E` | `erro` (x x) | Aces vermelhos com x x | Tremor ao exibir o x; depois volta ao normal em morph |
| Instável | `#8C919A` | `instavel` (traços) | Aces cinza com traços | Olhar errático: saltos, repetições, pausas |
| Padrão (marca) | `#648DE5` / Canary Electric `#165DF5` | `normal` | n/a | Olhar suave, respiração |

As faixas laterais ficam rente às bordas (esquerda e direita), com os Aces subindo em loop contínuo. O Ace central e os das faixas têm sempre a mesma cor de estado.

## Princípios de movimento

1. **Olhar com física de mola:** chega com leve ultrapassagem e estabiliza. Não é instantâneo (exceto no estado instável, onde o salto seco é o efeito desejado).
2. **Piscadas irregulares:** a cada 3 a 6 segundos; fechamento de cerca de 93% e duração de cerca de 0,2 s. Nunca em intervalo fixo.
3. **Avatar:** olhar de quase 360° em ritmo lento e respiração sutil (escala ±1,4% e flutuação de 0,8% do tamanho, duas por volta). Sem anéis, pontos ou outros efeitos adicionais.
4. **Divisão celular em gota:** bulbo, pescoço, estrangulamento e separação em cerca de 0,3 s. O original cede massa e se recupera com leve oscilação; os olhos do novo aparecem só depois da separação.
5. **Erro:** o x aparece com tremor que decai em cerca de 1 s; o retorno aos olhos normais é um morph suave.
6. **Instável:** glitch em preto e branco apenas pontual, em rajadas curtas; fora delas o Ace permanece estável.
7. **Loops contínuos:** o último quadro leva ao primeiro. Simule a mola por três ciclos e use o último para fechar o loop.

## Taxas de quadros e saída

| Peça | fps | Observação |
|---|---|---|
| Divisão celular | 50 | GIF, 512 × 512 |
| Avatar | 30 (3 cs por quadro) | GIF, 512 × 512, fundo `#171717` |
| Padrão, status, erro | 25 | |
| Online, emojis, banners | 20 | |

GIF: use paleta global (evita cintilação de cores entre quadros) e repetição infinita. Para fundos transparentes prefira APNG; o GIF tem transparência de 1 bit e a borda da esfera fica levemente serrilhada. Renderize em resolução 2× ou 3× e reduza com filtro de caixa para suavizar as bordas.
