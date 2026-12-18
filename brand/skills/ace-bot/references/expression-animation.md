# Animação

Um arquivo de animação é um JSON:

```json
{
 "fps": 25, "duration": 6.0,
 "expr":   [ {"t":0,"expr":"normal"}, {"t":2.6,"expr":"erro","via":"morph","dur":0.22}, {"t":4.4,"expr":"normal","via":"morph","dur":0.5} ],
 "gaze":   [ [0,0,0], [0.4,0.9,0], [1.0,-0.9,0] ],
 "blinks": [1.45, 5.2],
 "shake":  [ {"t0":2.6,"t1":3.9,"amp":0.03} ],
 "breath": {"amp":0.012,"cycles":2,"bob":0.008},
 "spring": {"k":70,"dmp":13}
}
```

| Campo | Significado |
|---|---|
| `expr` | Sequência de expressões com o instante de início. `via`: `morph` (padrão), `swap` (fecha, troca e reabre) ou `cut` (corte seco). `dur`: duração da transição (padrão 0,22 s) |
| `gaze` | Alvos de olhar `[t, gx, gy]` em [−1, 1]; `gy` positivo olha para baixo. O olhar segue os alvos com uma mola |
| `blinks` | Instantes (centros) das piscadas; janela de 0,2 s |
| `shake` | Tremor com amplitude em fração do quadro; decai até zero em `t1` |
| `breath` | Respiração: escala (`amp`) e flutuação vertical (`bob`), `cycles` por volta (inteiro, para fechar o loop) |
| `spring` | Rigidez `k` e amortecimento `dmp` da mola do olhar |

## Receitas
- **Olhar e piscada:** `assets/specs/animations/olhar-e-piscada.json`. Alvos a cada 0,7 a 1 s, piscadas irregulares.
- **Erro com tremor:** `assets/specs/animations/erro-com-tremor.json`. Morph rápido para x x (0,22 s), tremor decaindo por ~1,3 s, volta ao normal em morph lento (0,5 s) e piscada final.
- **Troca por piscada:** `assets/specs/animations/troca-por-piscada.json`, para expressões sem morph.
- **Instável:** use alvos de olhar com saltos curtos e `via: cut`; o corte seco é o efeito.

## Tempos de referência
- Morph: 0,2 a 0,5 s (entrada rápida, saída lenta). Troca por piscada: 0,3 s.
- Piscada: 0,2 s, fecha ~93%; intervalos irregulares de 3 a 6 s.
- Tremor: amplitude 2 a 3% do quadro, decaindo em ~1 s.
- Mola do olhar: `k` 70 e `dmp` 13 dá chegada com leve ultrapassagem; `k` maior fica mais seco.
- Quadros por segundo: 25 (padrão), 20 (emojis), 30 ou 50 para avatar e efeitos rápidos. Em GIF, o atraso é arredondado para múltiplos de 10 ms.

## Loops
1. A primeira e a última expressão da sequência devem ser iguais (como em `assets/specs/animations/erro-com-tremor.json`: normal → erro → normal).
2. O olhar no fim deve voltar ao do início; o motor simula a mola por três ciclos e usa o último para fechar.
3. Nenhuma piscada pode atravessar a fronteira do loop; mantenha `blinks` a mais de 0,15 s do início e do fim.
4. `cycles` de respiração deve ser inteiro.
5. Confirme com `validate_expression.py` (verifica a diferença entre o último e o primeiro quadro).

## Exportação
- **APNG** (`.apng`): fundo transparente com borda suave. Melhor qualidade.
- **GIF**: paleta global (sem cintilação de cor) e transparência de 1 bit, com bordas levemente serrilhadas. Para fundo sólido, passe `--bg`.
- Emojis do Fluxer: em 128 × 128 px a maioria cabe em 256 KB; em 512 × 512 reduza a duração ou a taxa de quadros.
