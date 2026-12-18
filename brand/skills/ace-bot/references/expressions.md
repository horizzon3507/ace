# Expressões

São 11, geradas por `scripts/render_ace.py` (`--list` mostra as ids). Todas usam olhos `#F1F1F1`. A folha completa (4 × 3) está em `assets/kit/04-expressoes/ace-expressoes-folha.png`.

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

## Regras

- Escolha pelo significado. Em dúvida, use `normal`.
- A expressão não altera a cor da esfera. A cor muda só com o estado (azul padrão, verde, vermelho, cinza).
- Combinações coerentes: online com `normal`, `feliz`, `empolgado`; erro com `erro`, `triste`, `irritado`; instável com `instavel`, `indiferente`.
- Não invente expressões com boca, sobrancelhas, lágrimas ou acessórios. Novas expressões devem usar apenas formas de olhos (cápsulas, traços, pontos, arcos, símbolos), na cor única `#F1F1F1`, e entrar em `render_ace.py`.
- A folha de expressões é renderizada na pose frontal (`--pose frontal`) para ficar legível; o logo e o avatar usam a pose de assinatura (olhando para o canto superior direito).

## Pose

Os olhos são desenhados sobre a esfera em perspectiva. Parâmetros (rotação em radianos: giro, inclinação e rolagem):

| Pose | Valores | Uso |
|---|---|---|
| `assinatura` | 0,3794 · 0,5258 · −0,6234 | Logo, avatar, emojis |
| `frontal` | 0,30 · 0,24 · −0,18 | Folhas de expressões |

Para o olhar em animações, some até ±0,45 rad ao giro e ±0,40 rad à inclinação (`gaze` em `draw_ace`).

## Criar expressões novas

Para criar, ajustar ou animar expressões (estáticas ou animadas, com morph, tremor e loops), siga `references/expression-method.md`, `references/expression-primitives.md`, `references/expression-animation.md` e `references/expression-quality.md`; o motor de especificações em JSON e o validador ficam em `scripts/`. Toda expressão nova deve entrar na tabela acima com a numeração seguinte, em `render_ace.py` e em `assets/kit/04-expressoes/`.
