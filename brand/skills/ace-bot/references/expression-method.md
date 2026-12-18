# Método de design de expressões

## 1. Intenção
Escreva: "O Ace faz isto quando o bot ___". Sem uso claro, a expressão é decoração. Exemplos do kit: feliz = comando concluído; instável = serviço degradado.
Defina também o estado de cor em que ela aparece (azul padrão, verde, vermelho ou cinza). A expressão não muda a cor da esfera.

## 2. Silhueta de olhos
O Ace não tem boca, então cada expressão precisa funcionar como uma silhueta branca pequena. Três testes:
- **Legibilidade:** ainda se entende a 32 px?
- **Distinção:** é diferente das 11 existentes? Compare na folha (`sheet`). Se duas se confundem, simplifique ou mude a forma principal, não só o ângulo.
- **Pureza:** só formas de olho, na cor `#F1F1F1`.

Vocabulário que já funciona:
| Forma | Primitiva | Transmite |
|---|---|---|
| Cápsula | `capsule` | Atenção, estado neutro; a inclinação dá humor |
| Arco para cima (^) | `stroke` | Alegria |
| Arco para baixo (⌣) | `stroke` | Calma, sono |
| Chevron (> <) | `stroke` | Empolgação |
| X | dois `stroke` | Falha crítica |
| Traço fino | `stroke` com `r` pequeno | Instabilidade, indiferença |
| Ponto | `capsule` redonda ou `circle` | Espera, carregamento |
| Brilho de quatro pontas | `sparkle` | Encanto, destaque |
| Exclamação | `capsule` + `circle` | Aviso |

Inclinação da cápsula: para dentro (topo perto do centro) = tensão, irritação; para fora = tristeza. Tamanho assimétrico (um olho pequeno, outro grande) = dúvida, raciocínio.

## 3. Simetria
Use `"right": "mirror"` por padrão: o motor espelha o olho esquerdo (inverte `du`, o ângulo `phi` e os pontos em x). Escreva `right` explicitamente só quando a assimetria é o ponto da expressão (instável).

## 4. Dimensões em radianos
Referência da pílula normal: meia-largura 0,128 e meia-altura 0,278; os centros dos olhos ficam em ±0,324. Limites práticos:
- meia-largura de um olho até ~0,24, para os olhos não se encostarem (distância entre centros 0,648);
- altura total até ~0,70;
- espessura de traço: 0,0705 padrão; 0,05 para linhas finas; acima de 0,09 os traços se fundem e perdem a forma.

## 5. Perspectiva
Os olhos são projetados numa esfera, que depois gira para olhar para os lados. Consequências:
- formas assimétricas se deformam em olhares extremos; por isso o `check` existe;
- pontos que passam do horizonte (z < 0) são descartados, e o olho some atrás da esfera;
- a pose de assinatura tem rolagem forte (−0,62 rad), que inclina tudo; as folhas usam a pose `frontal` para leitura.

## 6. Escala e contraste
Garanta largura mínima de cerca de 12% do diâmetro por olho em tamanhos pequenos. O contraste do olho branco sobre a esfera é baixo em verde e laranja (2,3 : 1); compense com formas mais encorpadas, não com outra cor.

## 7. Integração
Dê ao spec: `id` em minúsculas sem acento (`empolgado`), `label` em português formal, `uso` de uma linha. Acrescente ao `assets/specs/expressions.json`, atualize `references/expressions.md` e o `render_ace.py`.
