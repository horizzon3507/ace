#!/usr/bin/env python3
"""Renderizador oficial do Ace (mascote do bot Ace para o Fluxer).

O Ace é uma esfera chapada com dois olhos de cor única (#F1F1F1) desenhados sobre a
superfície da esfera, em perspectiva. Este script gera qualquer expressão, em qualquer cor
de estado, mantendo exatamente a geometria do kit.

Uso:
  python render_ace.py --expr normal --color "#648DE5" --size 512 --out ace.png
  python render_ace.py --expr instavel --color "#8C919A" --bg "#171717" --out ace-instavel.png
  python render_ace.py --sheet --color "#648DE5" --out folha.png        # as 11 expressões
  python render_ace.py --list

Requer Pillow.
"""
import argparse, math, os, sys
from PIL import Image, ImageDraw, ImageFont

EYE_COLOR = (0xF1, 0xF1, 0xF1)            # única cor de olho permitida
POSES = {'assinatura': (0.3794, 0.5258, -0.6234),   # olhando para o canto superior direito (logo)
         'frontal':    (0.30, 0.24, -0.18)}         # mais frontal; melhor para folhas de expressões
RU, HH, U0 = 0.1282, 0.2781, 0.3242        # meia-largura, meia-altura e afastamento dos olhos (rad)

EXPRESSIONS = [  # id, rótulo, uso recomendado no bot
    ('normal', 'Normal', 'padrão'), ('feliz', 'Feliz', 'sucesso'), ('sonolento', 'Sonolento', 'ociosidade'),
    ('surpreso', 'Surpreso', 'novo evento'), ('pontos', 'Pontos', 'carregando'), ('irritado', 'Irritado', 'permissão negada'),
    ('triste', 'Triste', 'falha comum'), ('empolgado', 'Empolgado', 'celebração'), ('indiferente', 'Indiferente', 'sem resultado'),
    ('erro', 'Erro', 'falha crítica'), ('instavel', 'Instável', 'serviço degradado')]

def capsule(uc, ru, hh, phi=0.0, vc=0.0, n=14):
    rv = min(ru, hh); pts = []
    for j in range(n + 1):
        t = math.pi * j / n; pts.append((ru * math.cos(t), -(hh - rv) - rv * math.sin(t)))
    for j in range(n + 1):
        t = math.pi * j / n; pts.append((-ru * math.cos(t), (hh - rv) + rv * math.sin(t)))
    c, s = math.cos(phi), math.sin(phi)
    return [(uc + u * c - v * s, vc + u * s + v * c) for u, v in pts]

def stroke(path, uc, r, n=18, vc=0.0):
    dense = []
    for p, q in zip(path, path[1:]):
        for j in range(n): dense.append((uc + p[0] + (q[0] - p[0]) * j / n, vc + p[1] + (q[1] - p[1]) * j / n))
    dense.append((uc + path[-1][0], vc + path[-1][1]))
    return [[(u + r * math.cos(2 * math.pi * j / 12), v + r * math.sin(2 * math.pi * j / 12)) for j in range(12)] for u, v in dense]

def circle(uc, vc, r): return [(uc + r * math.cos(2 * math.pi * j / 20), vc + r * math.sin(2 * math.pi * j / 20)) for j in range(20)]

def sparkle(uc, a=0.20, n=64):
    return [(uc + a * math.cos(2 * math.pi * k / n) ** 3, a * math.sin(2 * math.pi * k / n) ** 3) for k in range(n)]

def eye_polygons(expr, s):
    """Polígonos (em coordenadas angulares locais) do olho do lado s (-1 esquerdo, +1 direito)."""
    u0 = s * U0; r = RU * 0.55
    if expr == 'normal':      return [capsule(u0, RU, HH)]
    if expr == 'feliz':       return stroke([(-.19, .09), (0, -.12), (.19, .09)], u0, r)
    if expr == 'sonolento':   return stroke([(-.18, -.07), (-.09, .03), (0, .065), (.09, .03), (.18, -.07)], u0, r)
    if expr == 'surpreso':    return [capsule(u0, RU * 0.8, HH * 1.22)]
    if expr == 'pontos':      return [capsule(u0, RU * 1.05, RU * 1.05)]
    if expr == 'irritado':    return [capsule(u0, RU, HH, phi=-0.5 * s)]
    if expr == 'triste':      return [capsule(u0, RU, HH, phi=0.5 * s)]
    if expr == 'empolgado':   g = -s; return stroke([(-.11 * g, -.13), (.11 * g, 0), (-.11 * g, .13)], u0, r)
    if expr == 'indiferente': return [capsule(u0, RU, HH * 0.75, phi=math.pi / 2)]
    if expr == 'erro':        return stroke([(-.10, -.10), (.10, .10)], u0, r) + stroke([(.10, -.10), (-.10, .10)], u0, r)
    if expr == 'instavel':    # traços finos e desalinhados: o olho direito fica mais baixo e mais curto
        return stroke([(-.17, 0), (.17, 0)], u0, 0.05, vc=-0.02) if s == -1 else stroke([(-.12, 0), (.12, 0)], u0, 0.05, vc=0.06)
    raise SystemExit(f'expressão desconhecida: {expr}. Use --list.')

def _rot(x, y, z, a, b, c):
    x, y = x * math.cos(c) - y * math.sin(c), x * math.sin(c) + y * math.cos(c)
    x, z = x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)
    y, z = y * math.cos(b) - z * math.sin(b), y * math.sin(b) + z * math.cos(b)
    return x, y, z

def project(u, v, pose, cx, cy, R):
    x, y, z = _rot(math.sin(u) * math.cos(v), math.sin(v), math.cos(u) * math.cos(v), *pose)
    return cx + R * x, cy + R * y

def hex2rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def draw_ace(draw, cx, cy, R, expr, color, pose, gaze=(0.0, 0.0)):
    """Desenha o Ace em um ImageDraw. gaze=(gx,gy) em [-1,1]; gy positivo olha para baixo."""
    a, b, c = pose; a += gaze[0] * 0.45; b -= gaze[1] * 0.40
    fill = color + ((255,) if draw.im.mode == 'RGBA' else ())
    draw.ellipse([cx - R, cy - R, cx + R, cy + R], fill=fill)
    for s in (-1, 1):
        for poly in eye_polygons(expr, s):
            draw.polygon([project(u, v, (a, b, c), cx, cy, R) for u, v in poly], fill=EYE_COLOR + ((255,) if draw.im.mode == 'RGBA' else ()))

def render(expr='normal', color='#648DE5', size=512, bg=None, pose='assinatura', radius=0.46, ss=3, gaze=(0, 0)):
    W = size * ss; col = hex2rgb(color)
    img = Image.new('RGBA', (W, W), (hex2rgb(bg) + (255,)) if bg else (col + (0,)))
    draw_ace(ImageDraw.Draw(img), W / 2, W / 2, radius * W, expr, col, POSES[pose] if isinstance(pose, str) else pose, gaze)
    return img.resize((size, size), Image.BOX)

def sheet(color='#648DE5', cols=4, cell=(340, 420), bg='#FFFFFF', pose='frontal'):
    rows = math.ceil(len(EXPRESSIONS) / cols); img = Image.new('RGB', (cell[0] * cols, cell[1] * rows), hex2rgb(bg)); d = ImageDraw.Draw(img)
    try: font = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 28)
    except OSError: font = ImageFont.load_default()
    for i, (eid, label, _) in enumerate(EXPRESSIONS):
        t = render(eid, color, 260, pose=pose); x = (i % cols) * cell[0] + (cell[0] - 260) // 2; y = (i // cols) * cell[1] + 30
        img.paste(t, (x, y), t); w = d.textlength(label, font=font); d.text(((i % cols) * cell[0] + cell[0] / 2 - w / 2, y + 285), label, font=font, fill=(0x17, 0x17, 0x17))
    return img

if __name__ == '__main__':
    p = argparse.ArgumentParser(description='Renderiza o Ace')
    p.add_argument('--expr', default='normal'); p.add_argument('--color', default='#648DE5'); p.add_argument('--size', type=int, default=512)
    p.add_argument('--bg', default=None, help='cor de fundo; omita para transparente'); p.add_argument('--pose', default='assinatura', choices=list(POSES))
    p.add_argument('--radius', type=float, default=0.46); p.add_argument('--out', default='ace.png'); p.add_argument('--sheet', action='store_true'); p.add_argument('--list', action='store_true')
    a = p.parse_args()
    if a.list:
        for eid, label, uso in EXPRESSIONS: print(f'{eid:12s} {label:12s} {uso}')
        sys.exit()
    (sheet(a.color) if a.sheet else render(a.expr, a.color, a.size, a.bg, a.pose, a.radius)).save(a.out); print('salvo em', os.path.abspath(a.out))
