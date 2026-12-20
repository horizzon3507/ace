#!/usr/bin/env python3
"""Renderiza o vídeo de motion design do Ace sincronizado com a batida de uma música.

Estrutura (tudo ancorado no instante do drop e na grade de batidas):
  1. subida: o Ace cresce, treme, o olhar acelera e anéis pulsam a cada batida;
  2. silêncio: meia batida só com os olhos sobre o preto;
  3. drop: flash, o Ace pulsa a cada kick, grade de mini Aces rolando, anéis, fundo alternando a cada 4 batidas;
  4. saída: o Ace encolhe e a tela escurece.

  python render_video.py --bpm 167.6 --drop 4.52 --out ace.mp4                       # sem áudio
  python render_video.py --bpm 167.6 --drop 4.52 --audio musica.mp3 --out ace.mp4    # com áudio (fade no fim)
  python render_video.py --bpm 128 --drop 12.3 --size 1920x1080 --color "#165DF5" --out canary.mp4

Use analyze_audio.py para obter --bpm e --drop. Requer ffmpeg, numpy e Pillow.
"""
import argparse, math, os, random, subprocess, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ace_expr as AE

HERE = os.path.dirname(os.path.abspath(__file__)); SPECS = AE.load_specs(os.path.join(HERE, '..', 'assets', 'specs', 'expressions.json'))
A0, B0, C0 = AE.POSES['assinatura']; EYE = AE.EYE_COLOR
sst = AE.sst
cfg = {}
POLY = {}                                   # cache: polígonos locais por expressão e lado

def mix(c1, c2, a): return tuple(int(c1[i] * (1 - a) + c2[i] * a) for i in range(3))
def polys(expr, side):
    k = (expr, side)
    if k not in POLY: POLY[k] = AE.eye_polygons(SPECS[expr], side)
    return POLY[k]

def ace(d, cx, cy, R, expr, color, pose, q=1.0, border=None):
    if border: d.ellipse([cx - R * 1.07, cy - R * 1.07, cx + R * 1.07, cy + R * 1.07], fill=border)
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=color)
    for s in (-1, 1): AE.draw_polys(d, polys(expr, s), s * AE.U0, q, pose, cx, cy, R, EYE)

GAZE = [(0, 0), (.9, 0), (-.9, 0), (0, -.8), (.5, .5), (-.6, -.4), (.9, .2), (0, .7)]
def kick(p): return math.exp(-7 * (p - math.floor(p)))
def pose_g(gx, gy): return (A0 + gx * 0.45, B0 - gy * 0.40, C0)

def frame(i):
    c = cfg; W, H, SS, FPS, b = c['W'], c['H'], c['SS'], c['fps'], c['b']; t = i / FPS; TD = c['drop']; GAP = c['gap']
    U = min(W, H) * SS; cx, cy = W * SS / 2, H * SS / 2; rng = random.Random(5)
    BALL, DARK, LIGHT = c['ball'], c['dark'], c['light']
    drop = t >= TD
    bg = DARK
    if drop:
        bar = int((t - TD) / b // 4); bg = [DARK, LIGHT][bar % 2] if t < TD + c['drop_beats'] * b else DARK
    img = Image.new('RGB', (W * SS, H * SS), bg); d = ImageDraw.Draw(img); flash = 0.0
    ring_dark = mix(DARK, BALL, 0.28)
    if t < TD - GAP * b:                                            # 1. subida
        Tb = TD - GAP * b; p = t / Tb * 8; pr = (t - TD) / b; k0 = kick(pr); prog = t / Tb
        for m in range(math.floor(pr) - 1, math.floor(pr) + 1):
            age = (t - (TD + m * b)) / (2.0 * b)
            if 0 <= age < 1:
                rr = U * (0.18 + 0.55 * age); wd = max(2, int(U * 0.012 * (1 - age))); d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=ring_dark, width=wd)
        step = p if p < 4 else 4 + (p - 4) * 2 if p < 6 else 8 + (p - 6) * 4 if p < 7 else 12 + (p - 7) * 8
        s0 = GAZE[int(step) % len(GAZE)]; s1 = GAZE[(int(step) + 1) % len(GAZE)]; w = sst(0, 0.35, step - math.floor(step))
        gx, gy = s0[0] + (s1[0] - s0[0]) * w, s0[1] + (s1[1] - s0[1]) * w
        if p < 1.5: gx, gy = gx * 0.3, gy * 0.3
        blink = 0.0; dd = abs(p - 2.5) / 0.12; blink = 0 if dd >= 1 else 0.5 + 0.5 * math.cos(math.pi * dd)
        R = U * (0.17 + 0.07 * prog) * (1 + 0.06 * k0 * (0.4 + prog)); amp = prog ** 2 * U * 0.006
        sx, sy = rng.uniform(-1, 1) * amp * (1 + k0), rng.uniform(-1, 1) * amp * (1 + k0)
        ace(d, cx + sx, cy + sy, R, 'normal', BALL, pose_g(gx, gy), 1 - 0.93 * blink)
        if p > 7: flash = 0.10 * (((p * 8) % 1) < 0.5)
    elif t < TD:                                                    # 2. silêncio: só os olhos
        if (t - (TD - GAP * b)) / (GAP * b) > 0.2: ace(d, cx, cy, U * 0.24, 'normal', DARK, (A0, B0, C0))
    else:                                                           # 3. drop e 4. saída
        td = t - TD; p = td / b; k0 = kick(p); n = int(p)
        if c['minis']:
            sp = (210 * U / (1080 * SS), 182 * U / (1080 * SS)); sp = (sp[0] * SS * SS / SS, sp[1])
            spx, spy = 210 * U / 1080 / SS * SS / SS * 1.0, 182 * U / 1080 / SS * 1.0
            spx, spy = 210 * (U / SS) / 1080, 182 * (U / SS) / 1080                       # passo em px de saída
            ox = (td * 70 * (U / SS) / 1080) % spx; oy = (td * 42 * (U / SS) / 1080) % spy; Rm = (U / SS) * 0.058 * (1 + 0.10 * k0) * SS
            for row in range(-2, int(H / spy) + 3):
                for col in range(-2, int(W / spx) + 3):
                    x = (col * spx + (spx / 2 if row % 2 else 0) - ox) * SS; y = (row * spy - oy) * SS
                    r2 = random.Random(row * 1009 + col * 917 + n * 131 + c['seed']); a_, b_, cc = r2.uniform(-.9, .9), r2.uniform(-.7, .7), r2.uniform(-.55, .55)
                    ace(d, x, y, Rm, r2.choice(c['mini_expr']), BALL, (a_, b_, cc))
        for m in range(n - 1, n + 1):
            if m < 0: continue
            age = (td - m * b) / (2.0 * b)
            if 0 <= age < 1: d.ellipse([cx - U * (0.2 + 0.75 * age), cy - U * (0.2 + 0.75 * age), cx + U * (0.2 + 0.75 * age), cy + U * (0.2 + 0.75 * age)], outline=BALL, width=max(2, int(U * 0.03 * (1 - age))))
        if p < c['drop_beats']:
            seq = ['normal', 'normal', 'feliz', 'feliz', 'empolgado', 'normal', 'surpreso', 'feliz']
            ex = seq[(n // 2) % len(seq)] if n >= 2 else 'normal'
            gx, gy = GAZE[(n * 3) % len(GAZE)]; pg = GAZE[((n - 1) * 3) % len(GAZE)]; w = sst(0, 0.18, p - n)
            gx, gy = pg[0] + (gx - pg[0]) * w, pg[1] + (gy - pg[1]) * w
            if ex == 'feliz': gx, gy = gx * 0.3, gy * 0.3
            R = U * 0.27 * (1 + 0.20 * k0); amp = U * 0.012 * k0
            ace(d, cx + rng.uniform(-1, 1) * amp, cy - U * 0.035 * k0 + rng.uniform(-1, 1) * amp * 0.7, R, ex, BALL, pose_g(gx, gy), border=bg)
            flash = 0.85 * math.exp(-6 * p) if n == 0 else c['flash'] * k0
        else:
            q = (td - c['drop_beats'] * b) / (c['outro'] * b); R = U * 0.27 * (1 - 0.3 * sst(0, 1, q))
            ace(d, cx, cy, R, 'feliz' if q < 0.6 else 'normal', BALL, (A0, B0, C0), border=bg)
            img = Image.blend(img, Image.new('RGB', img.size, DARK), sst(0.5, 1.0, q))
    img = img.resize((W, H), Image.BOX)
    if flash > 0: img = Image.blend(img, Image.new('RGB', (W, H), (255, 255, 255)), min(1, flash))
    return np.asarray(img).tobytes()

def main():
    global cfg
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--bpm', type=float, required=True); p.add_argument('--drop', type=float, required=True, help='instante do drop (s), alinhado à grade')
    p.add_argument('--out', required=True); p.add_argument('--audio'); p.add_argument('--audio-start', type=float, default=0.0, help='ponto do áudio que corresponde ao tempo 0 do vídeo')
    p.add_argument('--size', default='1080x1080'); p.add_argument('--fps', type=int, default=30); p.add_argument('--supersample', type=int, default=2)
    p.add_argument('--color', default='#648DE5'); p.add_argument('--dark', default='#171717'); p.add_argument('--light', default='#EAF0FD')
    p.add_argument('--drop-beats', type=int, default=32); p.add_argument('--outro-beats', type=float, default=1); p.add_argument('--gap-beats', type=float, default=0.5)
    p.add_argument('--no-minis', action='store_true'); p.add_argument('--seed', type=int, default=7); p.add_argument('--preview', help='salva folha de contato com quadros-chave'); p.add_argument('--workers', type=int, default=4)
    a = p.parse_args(); W, H = [int(v) for v in a.size.lower().split('x')]
    if W % 2 or H % 2: sys.exit('largura e altura precisam ser pares (yuv420p)')
    b = 60.0 / a.bpm; flash = 0.12 if a.bpm <= 175 else 0.08
    if a.bpm > 190: print('ATENÇÃO: BPM muito alto; os pulsos de brilho foram reduzidos para segurança (fotossensibilidade).')
    cfg = dict(W=W, H=H, SS=a.supersample, fps=a.fps, b=b, drop=a.drop, gap=a.gap_beats, drop_beats=a.drop_beats, outro=a.outro_beats, flash=flash,
               ball=AE.hex2rgb(a.color), dark=AE.hex2rgb(a.dark), light=AE.hex2rgb(a.light), minis=not a.no_minis, seed=a.seed, mini_expr=['normal', 'feliz', 'pontos', 'surpreso', 'empolgado', 'normal', 'sonolento', 'indiferente'])
    tend = a.drop + (a.drop_beats + a.outro_beats) * b; nf = int(tend * a.fps) + 1
    cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(a.fps), '-i', '-']
    if a.audio: cmd += ['-ss', str(a.audio_start), '-i', a.audio, '-map', '0:v', '-map', '1:a', '-t', f'{tend:.3f}', '-c:a', 'aac', '-b:a', '192k', '-af', f'afade=t=out:st={max(0, tend - 0.65):.3f}:d=0.65']
    cmd += ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart', a.out]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE); keep = {int(t * a.fps): None for t in (0.5 * a.drop, a.drop - 0.5 * b, a.drop + 0.05, a.drop + 4 * b, a.drop + 12 * b, a.drop + (a.drop_beats + 0.6) * b)}
    with Pool(a.workers, initializer=lambda c: globals().update(cfg=c), initargs=(cfg,)) as pl:
        for i, fb in enumerate(pl.imap(frame, range(nf), chunksize=4)):
            ff.stdin.write(fb)
            if i in keep: keep[i] = Image.frombytes('RGB', (W, H), fb)
    ff.stdin.close(); ff.wait()
    if a.preview:
        ims = [v for v in keep.values() if v]; sc = 360 / max(W, H); tw, th = int(W * sc), int(H * sc)
        sheet = Image.new('RGB', (tw * len(ims), th), (255, 255, 255))
        for k, im in enumerate(ims): sheet.paste(im.resize((tw, th)), (k * tw, 0))
        sheet.save(a.preview)
    print(f'ok: {a.out}  {nf} quadros, {tend:.2f} s, drop em {a.drop} s, BPM {a.bpm}')
if __name__ == '__main__': main()
