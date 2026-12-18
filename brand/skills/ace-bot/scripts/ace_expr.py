#!/usr/bin/env python3
"""Motor de expressões do Ace: especificações declarativas -> PNG, GIF e APNG.

Os olhos do Ace são desenhados sobre a superfície de uma esfera, em coordenadas ANGULARES
(radianos). Cada expressão é uma lista de primitivas (cápsula, traço, círculo, brilho,
polígono) por olho; o olho direito pode ser "mirror" (espelho do esquerdo).

Coordenadas locais de uma primitiva: (du, dv) relativas ao centro do olho.
  du > 0 = para a direita; dv > 0 = para baixo. O centro do olho esquerdo fica em u = -U0 e o do direito em +U0.
"""
import json, math, os, random
from PIL import Image, ImageDraw

EYE_COLOR = (0xF1, 0xF1, 0xF1)             # única cor de olhos permitida
POSES = {'assinatura': (0.3794, 0.5258, -0.6234), 'frontal': (0.30, 0.24, -0.18)}
RU, HH, U0 = 0.1282, 0.2781, 0.3242         # meia-largura, meia-altura e afastamento dos olhos (rad)
ST_R = RU * 0.55                           # espessura padrão dos traços

def hex2rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def sst(a, b, t):
    u = min(1, max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u)

# ------------------------------------------------------------------ primitivas
def _capsule(ru, hh, phi, du, dv, n=14):
    rv = min(ru, hh); pts = []
    for j in range(n + 1):
        t = math.pi * j / n; pts.append((ru * math.cos(t), -(hh - rv) - rv * math.sin(t)))
    for j in range(n + 1):
        t = math.pi * j / n; pts.append((-ru * math.cos(t), (hh - rv) + rv * math.sin(t)))
    c, s = math.cos(phi), math.sin(phi)
    return [(du + u * c - v * s, dv + u * s + v * c) for u, v in pts]

def _circle(r, du, dv, n=20): return [(du + r * math.cos(2 * math.pi * j / n), dv + r * math.sin(2 * math.pi * j / n)) for j in range(n)]
def _sparkle(a, du=0.0, dv=0.0, n=64): return [(du + a * math.cos(2 * math.pi * k / n) ** 3, dv + a * math.sin(2 * math.pi * k / n) ** 3) for k in range(n)]

def stroke_polys(strokes, n=20):
    """Une círculos ao longo de segmentos (p1, p2, r): gera traços suaves, com pontas redondas."""
    out = []
    for p1, p2, r in strokes:
        if r <= 1e-4: continue
        for j in range(n + 1):
            f = j / n; cu = p1[0] + (p2[0] - p1[0]) * f; cv = p1[1] + (p2[1] - p1[1]) * f
            out.append([(cu + r * math.cos(2 * math.pi * k / 12), cv + r * math.sin(2 * math.pi * k / 12)) for k in range(12)])
    return out

def mirror_prim(p):
    q = dict(p); t = p['t']
    if t == 'capsule': q['du'] = -p.get('du', 0.0); q['phi'] = -p.get('phi', 0.0)
    elif t in ('stroke', 'poly'): q['pts'] = [[-x, y] for x, y in p['pts']]
    elif t in ('circle', 'sparkle'): q['du'] = -p.get('du', 0.0)
    return q

def side_prims(spec, side):
    e = spec['eyes']
    if side == -1: return e['left']
    return [mirror_prim(p) for p in e['left']] if e.get('right', 'mirror') == 'mirror' else e['right']

def prim_polys(p):
    t = p['t']
    if t == 'capsule': return [_capsule(p['ru'], p['hh'], p.get('phi', 0.0), p.get('du', 0.0), p.get('dv', 0.0))]
    if t == 'stroke':
        pts = p['pts']; return stroke_polys([(pts[i], pts[i + 1], p.get('r', ST_R)) for i in range(len(pts) - 1)])
    if t == 'circle': return [_circle(p['r'], p.get('du', 0.0), p.get('dv', 0.0))]
    if t == 'sparkle': return [_sparkle(p['a'], p.get('du', 0.0), p.get('dv', 0.0))]
    if t == 'poly': return [[tuple(q) for q in p['pts']]]
    raise ValueError(f'primitiva desconhecida: {t}')

def to_strokes(prims):
    """Converte primitivas em segmentos (p1,p2,r) para permitir morph. Devolve None se não for possível."""
    out = []
    for p in prims:
        t = p['t']
        if t == 'capsule':
            ru, hh, phi = p['ru'], p['hh'], p.get('phi', 0.0); du, dv = p.get('du', 0.0), p.get('dv', 0.0); L = max(0.0, hh - ru)
            c, s = math.cos(phi), math.sin(phi)
            out.append(((du + L * s, dv - L * c), (du - L * s, dv + L * c), ru))
        elif t == 'stroke':
            pts = p['pts']; out += [(tuple(pts[i]), tuple(pts[i + 1]), p.get('r', ST_R)) for i in range(len(pts) - 1)]
        elif t == 'circle': out.append(((p.get('du', 0.0), p.get('dv', 0.0)), (p.get('du', 0.0), p.get('dv', 0.0)), p['r']))
        else: return None
    return out

def morph_strokes(a, b, e):
    """Interpola duas listas de segmentos; o excedente cresce/encolhe a partir do centroide (técnica pílula <-> x)."""
    def centroid(L):
        xs = [q[0] for s in L for q in s[:2]]; ys = [q[1] for s in L for q in s[:2]]; return (sum(xs) / len(xs), sum(ys) / len(ys))
    ca, cb = centroid(a), centroid(b); n = max(len(a), len(b)); out = []
    for i in range(n):
        sa = a[i] if i < len(a) else (ca, ca, 0.0); sb = b[i] if i < len(b) else (cb, cb, 0.0)
        lerp = lambda p, q: (p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e)
        out.append((lerp(sa[0], sb[0]), lerp(sa[1], sb[1]), sa[2] + (sb[2] - sa[2]) * e))
    return out

def load_specs(path):
    d = json.load(open(path, encoding='utf-8'))
    return {s['id']: s for s in (d if isinstance(d, list) else d['expressions'])}

# ------------------------------------------------------------------ projeção na esfera
def _rot(x, y, z, a, b, c):
    x, y = x * math.cos(c) - y * math.sin(c), x * math.sin(c) + y * math.cos(c)
    x, z = x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)
    y, z = y * math.cos(b) - z * math.sin(b), y * math.sin(b) + z * math.cos(b)
    return x, y, z

def project(u, v, pose):
    return _rot(math.sin(u) * math.cos(v), math.sin(v), math.cos(u) * math.cos(v), *pose)

def draw_polys(draw, polys, u0, q, pose, cx, cy, R, fill):
    """Projeta e desenha polígonos. Pontos atrás do horizonte (z<0) são descartados: o olho some ao contornar a esfera."""
    for poly in polys:
        pts = []
        for du, dv in poly:
            x, y, z = project(u0 + du, dv * q, pose)
            if z >= 0.02: pts.append((cx + R * x, cy + R * y))
        if len(pts) >= 3: draw.polygon(pts, fill=fill)

# ------------------------------------------------------------------ estado e quadro
def eye_polygons(spec, side, other=None, e=0.0):
    """Polígonos locais de um olho. Com 'other' e e>0, faz morph por traços (ou None se impossível)."""
    A = side_prims(spec, side)
    if other is None or e <= 0: return [pl for p in A for pl in prim_polys(p)]
    B = side_prims(other, side); sa, sb = to_strokes(A), to_strokes(B)
    if sa is None or sb is None: return None
    return stroke_polys(morph_strokes(sa, sb, e))

def render_frame(spec, size=512, color='#648DE5', bg=None, pose='assinatura', gaze=(0, 0), q=1.0, other=None, morph=0.0,
                 shake=(0, 0), scale=1.0, bob=0.0, radius=0.46, ss=3):
    W = size * ss; col = hex2rgb(color) if isinstance(color, str) else color
    img = Image.new('RGBA', (W, W), (hex2rgb(bg) + (255,)) if bg else (col + (0,)))
    d = ImageDraw.Draw(img); cx = W / 2 + shake[0] * W; cy = W / 2 + shake[1] * W + bob * W; R = radius * W * scale
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=col + (255,))
    a, b, c = POSES[pose] if isinstance(pose, str) else pose; pz = (a + gaze[0] * 0.45, b - gaze[1] * 0.40, c)
    for s in (-1, 1):
        polys = eye_polygons(spec, s, other, morph)
        if polys is None: polys = eye_polygons(spec if morph < 0.5 else other, s)
        draw_polys(d, polys, s * U0, q, pz, cx, cy, R, EYE_COLOR + (255,))
    return img.resize((size, size), Image.BOX)

# ------------------------------------------------------------------ animação
def simulate_gaze(targets, duration, fps, k=70.0, dmp=13.0):
    """Mola amortecida seguindo alvos [[t,gx,gy],...]. Simula 3 ciclos e devolve o último: o loop fecha."""
    def tg(t):
        cur = (0.0, 0.0)
        for te, gx, gy in targets:
            if t >= te: cur = (gx, gy)
        return cur
    sub = 20; dt = 1 / (fps * sub); n = int(round(duration * fps)); x = y = vx = vy = 0.0; out = []
    for cyc in range(3):
        for i in range(n * sub):
            tx, ty = tg(i * dt); vx += (k * (tx - x) - dmp * vx) * dt; vy += (k * (ty - y) - dmp * vy) * dt; x += vx * dt; y += vy * dt
            if cyc == 2 and i % sub == 0: out.append((x, y))
    return out

def pulse(t, centers, half=0.1):
    m = 0.0
    for c in centers:
        d = abs(t - c) / half; m = max(m, 0.0 if d >= 1 else 0.5 + 0.5 * math.cos(math.pi * d))
    return m

def animate(anim, specs, color='#648DE5', size=512, bg=None, pose='assinatura', ss=2):
    """Gera os quadros (RGBA) de uma animação descrita em JSON. Veja references/animation.md."""
    fps = anim['fps']; dur = anim['duration']; n = int(round(dur * fps))
    G = simulate_gaze(anim.get('gaze', [[0, 0, 0]]), dur, fps, **anim.get('spring', {}))
    seq = sorted(anim['expr'], key=lambda x: x['t']); frames = []
    for i in range(n):
        t = i / fps; idx = max([j for j, s in enumerate(seq) if s['t'] <= t] or [0])
        cur = seq[idx]; prev = seq[idx - 1] if idx > 0 else None
        spec, other, morph, k = specs[cur['expr']], None, 0.0, 0.0
        if prev and cur.get('via', 'morph') != 'cut' and 0 <= t - cur['t'] < cur.get('dur', 0.22):
            u = (t - cur['t']) / cur.get('dur', 0.22); pspec = specs[prev['expr']]
            if cur.get('via', 'morph') == 'morph' and to_strokes(side_prims(pspec, -1)) is not None and to_strokes(side_prims(spec, -1)) is not None:
                other, spec, morph = specs[cur['expr']], pspec, sst(0, 1, u)
            else:                                      # troca por piscada: fecha, troca no pico, reabre
                k = math.sin(math.pi * u); spec = pspec if u < 0.5 else spec
        k = max(k, pulse(t, anim.get('blinks', []), anim.get('blink_half', 0.1)))
        sx = sy = 0.0
        for sh in anim.get('shake', []):
            if sh['t0'] <= t < sh['t1']:
                a = sh['amp'] * (1 - sst(sh['t0'], sh['t1'], t)); rr = random.Random(i * 7 + 3); sx += rr.uniform(-1, 1) * a; sy += rr.uniform(-1, 1) * a * 0.7
        br = anim.get('breath', {}); ph = 2 * math.pi * br.get('cycles', 2) * t / dur
        frames.append(render_frame(spec, size, color, bg, pose, G[i], 1 - 0.93 * k, other, morph, (sx, sy), 1 + br.get('amp', 0) * math.sin(ph), -br.get('bob', 0) * math.sin(ph), ss=ss))
    return frames

def save_frames(frames, path, fps):
    import numpy as np
    ext = os.path.splitext(path)[1].lower(); ms = max(20, int(round(1000 / fps / 10)) * 10)
    if ext in ('.apng', '.png'):
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=ms, loop=0, format='PNG'); return
    transparent = min(f.getchannel('A').getextrema()[0] for f in frames) < 255
    sheet = Image.new('RGB', (frames[0].width, frames[0].height * 3))
    for k, i in enumerate((0, len(frames) // 3, 2 * len(frames) // 3)): sheet.paste(frames[i].convert('RGB'), (0, k * frames[0].height))
    nc = 63 if transparent else 128
    pal = sheet.quantize(nc, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    flat = pal.getpalette()[:nc * 3]; flat += [0] * (768 - len(flat)); out = []
    for f in frames:
        arr = np.array(f.convert('RGB').quantize(palette=pal, dither=Image.Dither.NONE))
        if transparent: arr[np.array(f.getchannel('A')) < 128] = 255
        im = Image.fromarray(arr, 'P'); im.putpalette(flat); out.append(im)
    kw = dict(transparency=255, disposal=2) if transparent else dict(disposal=1)
    out[0].save(path, save_all=True, append_images=out[1:], duration=ms, loop=0, optimize=False, **kw)
