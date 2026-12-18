#!/usr/bin/env python3
"""Cria, confere e anima expressões do Ace a partir de especificações JSON.

  # estático (PNG transparente)
  python create_expression.py static  --specs ../assets/specs/expressions.json --id empolgado --color "#648DE5" --out e.png
  # folha com todas (ou com --ids a,b,c)
  python create_expression.py sheet   --specs ../assets/specs/expressions.json --color "#648DE5" --out folha.png
  # conferência de robustez: a mesma expressão em 5 olhares e 3 tamanhos
  python create_expression.py check   --specs minha.json --id minha_expressao --out check.png
  # animação (GIF ou APNG)
  python create_expression.py animate --specs ../assets/specs/expressions.json --anim ../assets/specs/animations/erro-com-tremor.json --color "#E53E3E" --out erro.apng
"""
import argparse, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ace_expr as AE
from PIL import Image, ImageDraw, ImageFont

def font(sz):
    for p in ('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',):
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def merge_specs(paths):
    out = {}
    for p in paths.split(','): out.update(AE.load_specs(p))
    return out

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('cmd', choices=['static', 'sheet', 'check', 'animate'])
    p.add_argument('--specs', required=True, help='JSON(s) de expressões, separados por vírgula'); p.add_argument('--id'); p.add_argument('--ids')
    p.add_argument('--anim'); p.add_argument('--color', default='#648DE5'); p.add_argument('--size', type=int, default=512)
    p.add_argument('--bg', default=None); p.add_argument('--pose', default='assinatura', choices=list(AE.POSES)); p.add_argument('--gaze', type=float, nargs=2, default=[0, 0])
    p.add_argument('--out', required=True); a = p.parse_args(); S = merge_specs(a.specs)
    if a.cmd == 'static':
        AE.render_frame(S[a.id], a.size, a.color, a.bg, a.pose, tuple(a.gaze)).save(a.out)
    elif a.cmd == 'sheet':
        ids = a.ids.split(',') if a.ids else list(S); cols = 5; rows = -(-len(ids) // cols); cell = (340, 420)
        img = Image.new('RGB', (cell[0] * cols, cell[1] * rows), (255, 255, 255)); d = ImageDraw.Draw(img); f = font(28)
        for i, k in enumerate(ids):
            t = AE.render_frame(S[k], 260, a.color, None, 'frontal'); x = (i % cols) * cell[0] + 40; y = (i // cols) * cell[1] + 30
            img.paste(t, (x, y), t); w = d.textlength(S[k].get('label', k), font=f); d.text(((i % cols) * cell[0] + cell[0] / 2 - w / 2, y + 285), S[k].get('label', k), font=f, fill=(23, 23, 23))
        img.save(a.out)
    elif a.cmd == 'check':   # 5 olhares x (256 px) + 3 tamanhos: confere perspectiva, limite da esfera e leitura em tamanho pequeno
        gz = [(0, 0), (0.9, 0), (-0.9, 0), (0, -0.8), (0, 0.8)]; img = Image.new('RGB', (256 * 5, 256 + 150), (255, 255, 255)); d = ImageDraw.Draw(img)
        for i, g in enumerate(gz):
            t = AE.render_frame(S[a.id], 256, a.color, None, a.pose, g); img.paste(t, (i * 256, 0), t)
        x = 20
        for sz in (128, 64, 32):
            t = AE.render_frame(S[a.id], sz, a.color, None, a.pose); img.paste(t, (x, 266), t); x += sz + 30
        d.text((x + 20, 300), f'{a.id}: 5 olhares (cima) e 128/64/32 px (baixo)', font=font(22), fill=(23, 23, 23)); img.save(a.out)
    else:
        anim = json.load(open(a.anim, encoding='utf-8')); fr = AE.animate(anim, S, a.color, a.size, a.bg, a.pose); AE.save_frames(fr, a.out, anim['fps'])
    print('salvo em', os.path.abspath(a.out))
main()
