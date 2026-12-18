#!/usr/bin/env python3
"""Gera um vídeo de conferência da sincronia: contador de batidas na tela e "clique" sobreposto à música.

Ouça (ou assista) para confirmar se a grade de batidas (BPM e fase) bate com os kicks da música antes de renderizar o vídeo final.

  python sync_check.py --audio musica.mp3 --bpm 167.6 --beat 4.52 --start 0 --dur 20 --out sync.mp4

--beat é o instante de QUALQUER batida da grade (use o do drop). O número 1 aparece na batida do drop e a cada 4 batidas depois.
Se o clique cair antes ou depois do kick, ajuste --beat (fase) ou revise o --bpm.
"""
import argparse, os, subprocess, sys, tempfile, math
import numpy as np
import scipy.io.wavfile as wf
from PIL import Image, ImageDraw, ImageFont

p = argparse.ArgumentParser(); p.add_argument('--audio', required=True); p.add_argument('--bpm', type=float, required=True); p.add_argument('--beat', type=float, required=True)
p.add_argument('--start', type=float, default=0.0); p.add_argument('--dur', type=float, default=20.0); p.add_argument('--out', required=True); p.add_argument('--fps', type=int, default=24)
a = p.parse_args(); P = 60 / a.bpm; W, H = 640, 360; SR = 44100
# faixa de cliques (relativa a --start)
n = int(a.dur * SR); click = np.zeros(n, np.float32); k0 = math.ceil((a.start - a.beat) / P)
t = a.beat + k0 * P
while t < a.start + a.dur:
    i = int((t - a.start) * SR); L = int(0.03 * SR); env = np.exp(-np.arange(L) / (0.006 * SR)); tone = np.sin(2 * np.pi * (1800 if round((t - a.beat) / P) % 4 == 0 else 1100) * np.arange(L) / SR)
    if 0 <= i < n - L: click[i:i + L] += (env * tone * 0.5).astype(np.float32)
    t += P
tmp = tempfile.mkdtemp(); cw = os.path.join(tmp, 'click.wav'); wf.write(cw, SR, (click * 32767).astype(np.int16))
try: f1 = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 150); f2 = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 28)
except OSError: f1 = f2 = ImageFont.load_default()
cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(a.fps), '-i', '-', '-ss', str(a.start), '-t', str(a.dur), '-i', a.audio, '-i', cw,
       '-filter_complex', '[1:a]volume=0.8[m];[2:a]volume=1.0[c];[m][c]amix=inputs=2:duration=first:normalize=0[o]', '-map', '0:v', '-map', '[o]', '-t', str(a.dur),
       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-c:a', 'aac', '-b:a', '160k', a.out]
ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for i in range(int(a.dur * a.fps)):
    ts = a.start + i / a.fps; k = (ts - a.beat) / P; kb = math.floor(k); ph = k - kb
    glow = math.exp(-8 * ph); img = Image.new('RGB', (W, H), (int(23 + 120 * glow), int(23 + 140 * glow), int(23 + 200 * glow))); d = ImageDraw.Draw(img)
    num = str(kb % 4 + 1); w = d.textlength(num, font=f1); d.text(((W - w) / 2, 70), num, font=f1, fill=(241, 241, 241))
    d.text((20, 20), f't = {ts:6.2f} s    batida {kb}    {a.bpm} BPM', font=f2, fill=(241, 241, 241))
    d.rectangle([20, H - 40, 20 + (W - 40) * ph, H - 24], fill=(100, 141, 229))
    ff.stdin.write(np.asarray(img).tobytes())
ff.stdin.close(); ff.wait(); print('ok:', a.out)
