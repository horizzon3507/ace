# Exportação

## Parâmetros do ffmpeg (já usados no `scripts/render_video.py`)
`-c:v libx264 -pix_fmt yuv420p -crf 16 -preset medium -movflags +faststart`; áudio `-c:a aac -b:a 192k` com `afade` de 0,65 s no fim. `yuv420p` e `+faststart` garantem reprodução em navegadores e apps de chat.

## Formatos
| Uso | Tamanho | Observação |
|---|---|---|
| Quadrado (padrão) | 1080 × 1080 | Feed, avatar de vídeo, chat |
| Horizontal | 1920 × 1080 | YouTube, telas largas |
| Vertical | 1080 × 1920 | Stories e shorts |
Largura e altura devem ser pares. A taxa padrão é 30 fps.

## Áudio
- `--audio musica.mp3` mistura a faixa a partir de `--audio-start` (0 por padrão) e corta no fim do vídeo, com fade.
- Se o vídeo não começar no início da faixa, ajuste `--audio-start` **e** use no `--drop` o tempo do drop medido a partir do início do vídeo (drop − audio-start).
- Entregue a versão sem áudio em kits e pastas de marca. A música pertence ao usuário e à gravadora.

## Peso e compatibilidade
- 16 s em 1080×1080 a 30 fps fica em torno de 5–10 MB. Para reduzir, aumente `-crf` (por exemplo, 20) ou use 720×720.
- Fluxer e outras plataformas têm limites de upload próprios; confirme na documentação antes de prometer um tamanho.

## Segurança visual (fotossensibilidade)
Evite mais de 3 flashes por segundo. Neste vídeo: um único flash forte no início do drop; depois apenas pulsos de até 12% de branco; o fundo alterna só a cada 4 batidas (menos de 1 vez por segundo). Acima de 175 BPM o script reduz os pulsos para 8%, e acima de 190 BPM avisa. Se o usuário pedir strobo, explique o risco e proponha uma alternativa (pulsos de escala e anéis em vez de flashes).
