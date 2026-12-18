# Exemplo de uso real

Faixa de hardtekk (≈167,6 BPM), primeiro drop em 4,52 s:

```bash
python scripts/analyze_audio.py faixa.mp3
python scripts/sync_check.py --audio faixa.mp3 --bpm 167.6 --beat 4.52 --start 0 --dur 20 --out sync.mp4
python scripts/render_video.py --bpm 167.6 --drop 4.52 --out ace-sem-audio.mp4 --preview folha.png
python scripts/render_video.py --bpm 167.6 --drop 4.52 --audio faixa.mp3 --out ace-com-audio.mp4
python scripts/render_video.py --bpm 167.6 --drop 4.52 --color "#F5841F" --light "#FFF1E6" --out ace-canary.mp4
```
