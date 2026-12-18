#!/usr/bin/env python3
"""Confere se uma expressão (PNG, GIF ou APNG) do Ace segue as regras do design.

  python validate_expression.py arquivo.png --ball "#648DE5"
  python validate_expression.py animacao.gif --ball "#34B878" --bg "#171717" --emoji

Verifica: cores (esfera, olhos #F1F1F1 e fundo; nada de sombra, brilho, contorno ou olhos de outra cor),
olhos dentro da esfera, esfera inteira no quadro, presença dos olhos e, em animações, fechamento do loop
e peso do arquivo. Saída com código 1 se houver FALHA.
"""
import argparse, os, sys
import numpy as np
from PIL import Image, ImageSequence

EYE = (0xF1, 0xF1, 0xF1)
def hex2rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def near(arr, col, tol=10): return (np.abs(arr[..., :3].astype(int) - np.array(col)).max(-1) <= tol)

def dilate(mask, r=2):
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(mask, dy, 0), dx, 1)
    return out

def check_frame(rgba, ball, bg, allow_crop):
    msgs = []; a = rgba[..., 3] >= 250; H, W = a.shape
    is_ball, is_eye = near(rgba, ball) & a, near(rgba, EYE) & a
    is_bg = near(rgba, bg) & a if bg else np.zeros_like(a)
    exact = is_ball | is_eye | is_bg
    # borda suavizada: até 2 px de um pixel exato de cor diferente
    edge = dilate(is_ball, 2) & dilate(is_eye | is_bg, 2) if bg else dilate(is_ball, 2) & dilate(is_eye, 2)
    edge |= dilate(is_eye, 2) & dilate(is_ball | is_bg, 2)
    foreign = a & ~exact & ~edge
    if not bg: foreign &= True
    frac = foreign.sum() / max(1, a.sum())
    if frac > 0.002: msgs.append(('FALHA', f'{frac*100:.2f}% dos pixels fora da paleta (sombra, brilho, contorno ou cor de olho diferente de #F1F1F1)'))
    ys, xs = np.nonzero(is_ball)
    if len(xs) < 50: return msgs + [('FALHA', 'esfera não encontrada na cor informada')]
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2; R = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2
    if not allow_crop and (xs.min() <= W * 0.01 or ys.min() <= H * 0.01 or xs.max() >= W * 0.99 or ys.max() >= H * 0.99):
        msgs.append(('ATENÇÃO', 'a esfera encosta nas bordas do quadro (use --allow-crop se o corte for intencional)'))
    ey, ex = np.nonzero(is_eye)
    if len(ex) == 0: msgs.append(('ATENÇÃO', 'nenhum pixel de olho neste quadro (normal só durante piscada ou olho atrás do horizonte)'))
    else:
        d = np.hypot(ex - cx, ey - cy)
        if not allow_crop and d.max() > R * 1.02 + 2: msgs.append(('FALHA', 'há pixels de olho fora da esfera'))
        if len(ex) < 0.0008 * W * H: msgs.append(('ATENÇÃO', 'olhos muito pequenos: confira a leitura em 32 px'))
    return msgs

def main():
    p = argparse.ArgumentParser(); p.add_argument('file'); p.add_argument('--ball', required=True); p.add_argument('--bg', default=None)
    p.add_argument('--emoji', action='store_true', help='avisa se passar de 256 KB'); p.add_argument('--allow-crop', action='store_true'); a = p.parse_args()
    im = Image.open(a.file); frames = [f.convert('RGBA').copy() for f in ImageSequence.Iterator(im)]
    ball = hex2rgb(a.ball); bg = hex2rgb(a.bg) if a.bg else None; worst = {}
    step = max(1, len(frames) // 25)
    for i in range(0, len(frames), step):
        for lvl, m in check_frame(np.array(frames[i]), ball, bg, a.allow_crop): worst.setdefault(m, (lvl, i))
    fail = False
    for m, (lvl, i) in worst.items():
        print(f'{lvl}: {m} (quadro {i})'); fail |= lvl == 'FALHA'
    size = os.path.getsize(a.file) / 1024
    print(f'Arquivo: {frames[0].size[0]}x{frames[0].size[1]}, {len(frames)} quadro(s), {size:.0f} KB')
    if a.emoji and size > 256: print('ATENÇÃO: acima de 256 KB (limite de emoji do Fluxer em comunidades gratuitas); reduza para 128x128 ou use PNG')
    if len(frames) > 1:
        arr = [np.array(f.convert('RGB')).astype(int) for f in frames]
        d = [np.abs(arr[i + 1] - arr[i]).mean() for i in range(len(arr) - 1)]; wrap = np.abs(arr[0] - arr[-1]).mean(); med = float(np.median(d)) or 1e-6
        if wrap > max(3 * np.percentile(d, 95), 0.5): print(f'FALHA: o loop não fecha (diferença último->primeiro {wrap:.2f}, típica {med:.2f})'); fail = True
        else: print(f'OK: loop contínuo (último->primeiro {wrap:.2f}; típica entre quadros {med:.2f})')
    if not fail and not worst: print('OK: cores, olhos e posição conforme o design')
    sys.exit(1 if fail else 0)
main()
