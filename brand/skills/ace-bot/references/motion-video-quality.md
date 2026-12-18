# Qualidade

## Lista de verificação
- [ ] BPM e drop medidos com `scripts/analyze_audio.py` (ou fornecidos pelo usuário) e confirmados no `scripts/sync_check.py`.
- [ ] Folha de contato (`--preview`) vista: subida, silêncio, flash, drop, saída.
- [ ] Cores da marca (azul ou Canary), olhos `#F1F1F1`, sem sombra nem brilho na esfera.
- [ ] Sem strobo; flash do drop único.
- [ ] Largura e altura pares; MP4 abre e tem as faixas de vídeo e de áudio esperadas (`ffprobe`).
- [ ] Duração do áudio e do vídeo iguais; fade de saída presente.
- [ ] Versão sem áudio entregue em kits; com áudio só para quem forneceu a música.
- [ ] O usuário foi informado do BPM e do instante do drop usados.

## Armadilhas
| Problema | Causa | Solução |
|---|---|---|
| Vídeo fora do tempo | Fase ou BPM errados | `scripts/sync_check.py`; ajuste `--beat` e `--bpm` |
| ffmpeg falha com "not divisible by 2" | Tamanho ímpar | Use largura e altura pares |
| Vídeo curto demais ou áudio cortado | `--drop-beats` baixo ou `--audio-start` errado | Revise duração: `drop + (drop-beats + outro) · b` |
| Render lento | Muitos minis em tamanho grande | `--workers` maior, `--supersample 1` para rascunhos, ou `--no-minis` |
| Arquivo vazio (poucos bytes) | ffmpeg interrompido | Rode em primeiro plano, veja o erro e use `ffprobe` para conferir |
| Cintilação percebida | Pulsos altos | Mantenha o flash do kick ≤ 12% |

## Rascunho rápido
`--size 480x480 --supersample 1 --drop-beats 8` renderiza em segundos para validar timing e composição antes do render final.
