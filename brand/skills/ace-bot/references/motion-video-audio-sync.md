# Sincronia com a música

## O que é medido
- **BPM e período:** `P = 60 / BPM` segundos por batida.
- **Fase da grade:** o instante da primeira batida da grade (`batida_base`). Com BPM e fase, qualquer batida cai em `batida_base + k·P`.
- **Drop:** o instante em que a energia de graves salta e o kick principal entra.

## Como o `scripts/analyze_audio.py` mede
1. Decodifica o áudio (mono, 22 kHz) e isola a faixa de graves (35–180 Hz), onde moram os kicks.
2. Calcula o envelope em passos de 5 ms e a **subida** do envelope (ataques).
3. Escolhe a região mais forte da faixa (25 s) e testa BPMs de `min` a `max` (passo 0,05) e fases de 5 ms. A grade que mais cai sobre ataques vence. Estimar numa região forte evita que a intro, mais fraca, engane.
4. Procura saltos de energia (próximos 4 s ÷ 3 s anteriores), mantém até 5 candidatos separados por 10 s, e refina cada um para o **primeiro ataque forte** (≥ 50% do maior na região). Depois alinha esse ataque à grade.

## Erros comuns e correções
| Sintoma | Causa provável | Correção |
|---|---|---|
| Clique cai sempre um pouco antes/depois | Fase errada | Ajuste `--beat` em passos de 10–30 ms e reouça |
| Clique fica "escorregando" ao longo da faixa | BPM levemente errado | Refine o BPM (ex.: 167,25 → 167,6) até o clique ficar parado |
| Clique no meio dos kicks (a cada 2 kicks) | BPM no dobro ou na metade | Reanalise com outra faixa de BPM |
| O drop detectado é o mais forte, não o primeiro | Há vários drops | Use a lista de candidatos e escolha com o usuário |
| Kicks sincopados, grade fraca (`forca_da_grade` < 0,2) | Ritmo irregular | Ancore só no drop e use poucas batidas; avise o usuário |

## Observações
- O drop em música eletrônica costuma cair numa batida da grade; se o ataque medido e a grade diferirem mais de ~60 ms, desconfie da fase.
- Para outro drop da mesma faixa, use `t_grade` do candidato escolhido e `--audio-start` se quiser cortar o áudio.
- O vídeo só precisa do BPM e do instante do drop: o resto é a grade ancorada neles.
