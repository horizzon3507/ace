# Formato do spec e primitivas

Um arquivo de expressões é um JSON `{"expressions": [ ... ]}`. Cada item:

```json
{
 "id": "normal",
 "label": "Normal",
 "uso": "padrão; avatar; resposta neutra",
 "eyes": {
   "left":  [ {"t":"capsule","ru":0.1282,"hh":0.2781} ],
   "right": "mirror"
 }
}
```

## Coordenadas
Angulares, em radianos, **relativas ao centro de cada olho**. `du` positivo vai para a direita; `dv` positivo vai para baixo. O olho esquerdo fica em u = −0,3242 e o direito em +0,3242. A rotação `phi` das cápsulas é em radianos, sentido horário na tela.

## Primitivas

| `t` | Campos | Descrição |
|---|---|---|
| `capsule` | `ru` (meia-largura), `hh` (meia-altura), `phi=0`, `du=0`, `dv=0` | Pílula. Com `hh` igual a `ru` vira círculo; com `phi=1,5708`, fica deitada |
| `stroke` | `pts` [[du,dv],...], `r` (espessura, padrão 0,0705) | Linha poligonal com pontas redondas |
| `circle` | `r`, `du=0`, `dv=0` | Disco |
| `sparkle` | `a` (raio), `du=0`, `dv=0` | Brilho de quatro pontas (astroide) |
| `poly` | `pts` [[du,dv],...] | Polígono livre (fechado); use para símbolos |

## Espelho
`"right": "mirror"` gera o olho direito a partir do esquerdo: `du → −du`, `phi → −phi`, pontos x → −x. Para "> <", escreva só o ">" no esquerdo.

## Morph e troca
Para animar de uma expressão para outra por **morph**, as duas precisam ser formadas só por `capsule`, `stroke` e `circle` (viram segmentos). `sparkle` e `poly` não fazem morph; use a **troca por piscada** (`"via": "swap"`).

## Exemplos prontos
Todas as 11 expressões estão em `assets/specs/expressions.json`. Copie a mais próxima e altere. Modelo em branco: `assets/templates/new-expression.json`.
