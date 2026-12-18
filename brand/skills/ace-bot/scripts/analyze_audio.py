#!/usr/bin/env python3
"""Analisa uma música para sincronizar vídeos: BPM, fase da grade de batidas e candidatos a drop.

  python analyze_audio.py musica.mp3                    # resumo legível
  python analyze_audio.py musica.mp3 --json out.json    # também salva em JSON
  python analyze_audio.py musica.mp3 --min-bpm 140 --max-bpm 200

Requer ffmpeg, numpy e scipy. O BPM é estimado na região mais forte da faixa (onde o ritmo é mais marcado),
e a fase é ajustada para que a grade caia nos kicks. Os drops são os maiores saltos de energia de graves,
ajustados para o primeiro ataque forte (>= 50% do maior da região) e depois alinhados à grade. Sempre confira de ouvido com sync_check.py.
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np
import scipy.io.wavfile as wf, scipy.signal as sg

def load(path, sr=22050):
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'a.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-ac', '1', '-ar', str(sr), w], check=True)
        r, x = wf.read(w)
    return r, x.astype(np.float32) / 32768

def analyze(path, min_bpm=120, max_bpm=200):
    sr, x = load(path); dur = len(x) / sr
    lo = sg.sosfilt(sg.butter(4, [35, 180], 'band', fs=sr, output='sos'), x)
    dt = 0.005; h = int(sr * dt); n = len(lo) // h
    env = np.sqrt((lo[:n * h].reshape(n, h) ** 2).mean(1)); env = np.convolve(env, np.ones(3) / 3, 'same')
    d = np.maximum(0, np.diff(env, prepend=0)); d /= max(d.max(), 1e-9)
    # energia por 100 ms (graves) e janela mais forte de 25 s para estimar o ritmo
    hop = int(sr * 0.1); m = len(lo) // hop
    low = np.sqrt((lo[:m * hop].reshape(m, hop) ** 2).mean(1)); sm = np.convolve(low, np.ones(10) / 10, 'same')
    win = min(250, m); csum = np.concatenate([[0], np.cumsum(sm)]); best = int(np.argmax(csum[win:] - csum[:-win])) if m > win else 0
    a0, a1 = best * 0.1, best * 0.1 + win * 0.1
    sc = (0, 0, 0)
    for bpm in np.arange(min_bpm, max_bpm, 0.05):
        P = 60 / bpm
        for ph in np.arange(0, P, 0.005):
            ts = np.arange(a0 + ph, a1, P); idx = (ts / dt).astype(int); idx = idx[idx < n - 3]
            s = sum(d[max(0, i - 2):i + 3].max() for i in idx) / max(1, len(idx))
            if s > sc[0]: sc = (s, bpm, ph)
    _, bpm, ph = sc; P = 60 / bpm; first = (a0 + ph) % P
    # candidatos a drop: razão entre a energia dos próximos 4 s e a dos 3 s anteriores
    cands = []
    for i in range(30, m - 40):
        before = sm[i - 30:i].mean() + 1e-6; after = sm[i:i + 40].mean()
        if after > 0.5 * sm.max(): cands.append((after / before, i * 0.1))
    cands.sort(reverse=True); drops = []
    for ratio, t in cands:
        if any(abs(t - q['t_aprox']) < 10 for q in drops): continue
        i0, i1 = int(max(0, t - 0.8) / dt), int(min(dur, t + 1.2) / dt)
        seg = d[i0:i1]; pk = (i0 + int(np.argmax(seg >= 0.5 * seg.max()))) * dt   # primeiro ataque forte
        k = round((pk - first) / P); grid = first + k * P
        drops.append(dict(t_aprox=round(t, 2), t_ataque=round(pk, 3), t_grade=round(grid, 3), razao=round(float(ratio), 2)))
        if len(drops) == 5: break
    drops.sort(key=lambda q: q['t_aprox'])
    return dict(arquivo=os.path.basename(path), duracao=round(dur, 2), bpm=round(float(bpm), 2), batida_base=round(float(first), 3),
                periodo=round(P, 4), forca_da_grade=round(float(sc[0]), 3), drops=drops)

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('audio'); p.add_argument('--json'); p.add_argument('--min-bpm', type=float, default=120); p.add_argument('--max-bpm', type=float, default=200)
    a = p.parse_args(); r = analyze(a.audio, a.min_bpm, a.max_bpm)
    print(f"{r['arquivo']}  duração {r['duracao']} s")
    print(f"BPM estimado: {r['bpm']}  (período {r['periodo']} s; uma batida da grade em {r['batida_base']} s)")
    if r['forca_da_grade'] < 0.2: print('ATENÇÃO: grade fraca; o ritmo pode ser sincopado ou o BPM pode estar na metade/dobro. Confira com sync_check.py.')
    print('Candidatos a drop (t_ataque = primeiro ataque forte; t_grade = alinhado à grade):')
    for q in r['drops']: print(f"  ~{q['t_aprox']:7.2f} s   ataque {q['t_ataque']:7.3f} s   grade {q['t_grade']:7.3f} s   salto x{q['razao']}")
    if a.json: json.dump(r, open(a.json, 'w'), indent=1, ensure_ascii=False); print('JSON salvo em', a.json)
