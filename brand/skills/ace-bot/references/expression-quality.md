# Qualidade: verificação e armadilhas

## Lista de verificação
- [ ] Legível a 32 px e distinta das 15 existentes.
- [ ] `check` visto: 5 olhares sem deformação feia nem sumiço indevido.
- [ ] Olhos só em `#F1F1F1`; sem boca, sombra, contorno ou brilho (o validador confere).
- [ ] Nome formal em português, `id` sem acento, `uso` de uma linha.
- [ ] Animação: transição por morph ou piscada; olhar com mola; loop fechando; piscadas irregulares.
- [ ] Imagens geradas foram visualizadas (quadros-chave), não só o primeiro quadro.
- [ ] Arquivo dentro do limite do destino (emoji: 256 KB no Fluxer, conforme a documentação consultada).

## Armadilhas encontradas e soluções
| Problema | Causa | Solução |
|---|---|---|
| Olhar para cima/baixo invertido | `gy` positivo é para baixo; a inclinação do olhar é `b - gy*0,40` | Mantenha a convenção do motor; teste com o `check` |
| Setas e arcos inclinados demais | Pose de assinatura tem rolagem forte | Confira também na pose `frontal`; encurte ou rotacione a primitiva em `phi` |
| Traços com pontinhas serrilhadas | Linhas com `joint` do PIL | O motor usa círculos densos ao longo do traço; não troque por `line()` |
| Bordas serrilhadas | Desenho em resolução final | Renderize em 2× ou 3× e reduza com filtro de caixa (já feito) |
| Olho desaparece em olhares extremos | Pontos atrás do horizonte (z < 0) | Aceitável em ângulos extremos; se a expressão precisa ser visível, diminua o afastamento ou a largura |
| Forma côncava (brilho) fica assimétrica | Perspectiva em olhares laterais | Reduza o raio `a` ou limite o olhar na animação |
| Morph "estranho" | Estruturas muito diferentes (poucos traços para muitos) | O excedente nasce do centroide; se ainda ficar ruim, use `via: swap` |
| GIF com cores piscando | Paleta por quadro | Use paleta global (o motor já faz) |
| Borda feia em GIF transparente | Transparência de 1 bit | Entregue também APNG ou PNG |
| Loop com salto | Primeira e última expressão diferentes, ou piscada na fronteira | Feche a sequência e afaste as piscadas das bordas |
| Dois olhos se encostando | Primitivas largas demais | Meia-largura até ~0,24; reduza |

## Quando recusar ou propor alternativa
Se o pedido exigir boca, sobrancelha, lágrima, olhos de outra cor ou sombra na esfera, explique a regra e proponha uma expressão equivalente só com formas de olho (por exemplo, tristeza como cápsulas inclinadas para fora, em vez de lágrima).
