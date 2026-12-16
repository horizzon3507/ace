/* Ace Round Studio — a forma redonda, separada do Estúdio geométrico (ace-studio.tsx).
   Inspirado no open-bot-avatar (MIT, © Dominik Scholz, github.com/DominikScholz/open-bot-avatar):
   reimplementação a partir do contrato/README públicos — definição = path + olhos,
   pose = f(tempo, estado, mood, olhar), marcas que substituem o corpo.
   Um único gesto visual: cabeça redonda, olhos redondos. O que distingue os
   estados é o movimento dos círculos, nunca uma forma nova:
     idle     respira, vagueia o olhar e pisca (slot semeado ~4,2s)
     thinking o corpo cede a três pontos que saltam em turno (marca DOTS)
     working  inclinado sobre o trabalho, olhar dartindo p/ baixo e, a cada
              ~7,5s, uma faixa de fitas varre ao redor do corpo (hoop)
     waiting  inclinado, olhos achatados em fendas, desvio + suspiro
     blocked  o corpo cede a um "!" redondo (barra cápsula + ponto) que salta
     done     celebra em voltas: três hoops cruzados com fitas varrendo
   Mood happy combina com qualquer estado: olhos viram arcos redondos.
   Geometria em viewBox 0–100, como no contrato do open-bot-avatar:
   corpo = círculo; olhos = centro do par + espaçamento (spacing). */

import { useEffect, useId, useRef, useState } from "react";

export type AceRoundState =
  | "idle"
  | "thinking"
  | "working"
  | "waiting"
  | "blocked"
  | "done";

export type AceRoundMood = "neutral" | "happy";

export const ACE_ROUND_STATES: readonly AceRoundState[] = [
  "idle",
  "thinking",
  "working",
  "waiting",
  "blocked",
  "done",
];

export const ACE_ROUND_STATE_LABEL: Record<AceRoundState, string> = {
  idle: "Idle",
  thinking: "Thinking",
  working: "Working",
  waiting: "Waiting",
  blocked: "Blocked",
  done: "Done",
};

export const ACE_ROUND_STATE_USAGE: Record<AceRoundState, string> = {
  idle: "Calmo: respira, vagueia e pisca",
  thinking: "Três pontos que saltam em turno",
  working: "Darting p/ baixo + faixa ao redor",
  waiting: "Fendas, desvio e suspiro",
  blocked: "O “!” redondo que salta",
  done: "Celebração: fitas em voltas",
};

export type AceRoundProps = {
  readonly state?: AceRoundState;
  readonly mood?: AceRoundMood;
  readonly color?: string;
  readonly eyeColor?: string;
  readonly size?: number;
  readonly className?: string;
  readonly followPointer?: boolean;
  readonly reducedMotion?: boolean;
  /** Gestos fora do vocabulário: "excited" salta; "sleepy" inclina e fecha. */
  readonly gesture?: "excited" | "sleepy" | null;
};

const TAU = Math.PI * 2;
const VB = 100;
const CENTER = VB / 2;
const BODY_R = 42;
const EYES_Y = 45;
const EYES_SPACING = 24;

type Pt = readonly [number, number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (u: number) => {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Hash FNV-1a — mesma família do noise do open-bot-avatar (seed por avatar). */
export function aceRoundSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Noise sem estado em [0,1): qualquer frame é reproduzível, sem Math.random. */
export function aceRoundNoise(seed: number, n: number): number {
  let h = (seed ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Blink: um por slot de ~4,2s em offset semeado, às vezes duplo. 0..1. */
export function aceRoundBlink(seed: number, t: number, pace = 1): number {
  const SLOT = 4.2;
  const DUR = 0.19;
  const slot = Math.floor(t / SLOT);
  let closure = 0;
  for (const s of [slot - 1, slot]) {
    const start = s * SLOT + 0.5 + aceRoundNoise(seed, s * 2) * 2.9;
    const starts = aceRoundNoise(seed, s * 2 + 1) > 0.8 ? [start, start + 0.34] : [start];
    for (const b of starts) {
      const u = (t / pace - b) / DUR;
      if (u > 0 && u < 1) closure = Math.max(closure, Math.sin(Math.PI * u));
    }
  }
  return closure;
}

/** Wander idle: alvos curtos com saccades rápidos; centro é o alvo comum. */
export function aceRoundWander(seed: number, t: number): Pt {
  const SLOT = 1.9;
  const s = Math.floor(t / SLOT);
  const target = (k: number): Pt => {
    if (aceRoundNoise(seed, 1000 + k * 3) < 0.4) return [0, 0];
    return [(aceRoundNoise(seed, 1001 + k * 3) * 2 - 1) * 0.6, (aceRoundNoise(seed, 1002 + k * 3) * 2 - 1) * 0.35];
  };
  const a = target(s - 1);
  const b = target(s);
  const e = smooth((t - s * SLOT) / 0.16);
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
}

/** Dart working: saltos de 0,62s pelo trabalho, tendendo para baixo. */
export function aceRoundDart(seed: number, t: number): Pt {
  const SLOT = 0.62;
  const s = Math.floor(t / SLOT);
  const target = (k: number): Pt => [
    (aceRoundNoise(seed, 2001 + k * 3) * 2 - 1) * 0.8,
    0.1 + aceRoundNoise(seed, 2002 + k * 3) * 0.5,
  ];
  const a = target(s - 1);
  const b = target(s);
  const e = smooth((t - s * SLOT) / 0.12);
  return [mix(a[0], b[0], e), mix(a[1], b[1], e)];
}

export type AceRoundPose = {
  readonly roll: number;
  readonly lift: number;
  readonly sx: number;
  readonly sy: number;
  readonly gazeX: number;
  readonly gazeY: number;
  readonly blink: number;
  readonly squintL: number;
  readonly squintR: number;
  /** 0 = ponto, 1 = arco feliz. */
  readonly arc: number;
  /** 0..1 quanto o corpo cedeu à marca (thinking/blocked). */
  readonly markWeight: number;
  /** 0..1 presença das fitas que circulam o corpo. */
  readonly ribbons: number;
  /** 0 = hoop do working; 1 = cage de três hoops do done. */
  readonly cage: number;
  /** Avanço angular das fitas, em radianos. */
  readonly sweep: number;
};

const REST_POSE: AceRoundPose = {
  roll: 0,
  lift: 0,
  sx: 1,
  sy: 1,
  gazeX: 0,
  gazeY: 0,
  blink: 0,
  squintL: 0,
  squintR: 0,
  arc: 0,
  markWeight: 0,
  ribbons: 0,
  cage: 0,
  sweep: 0,
};

/* Mesmos tempos do open-bot-avatar: working varre a cada ~7,5s (primeiro em
   1,2–2,4s, giro de 1,5s, spring criticamente amortecido); done celebra em
   ciclos de ~6,2s com 9 voltas das fitas. */
const WORK_FIRST_S = 1.2;
const WORK_FIRST_JITTER_S = 1.2;
const WORK_GAP_S = 7.5;
const WORK_JITTER_S = 1.5;
const WORK_TURN_S = 1.5;
const WORK_EASE = 6.2;
const DONE_TURN_S = 3.87;
const DONE_CYCLE_S = 6.2;
const DONE_SWEEPS = 9;
const DONE_DRAW_IN_S = 0.5;
const CELEBRATION_END_S = 3.79;
const CELEBRATION_SPEED = (DONE_SWEEPS * TAU + 0.5) / 2.4625;

function workTurn(seed: number, age: number): number | null {
  const first = WORK_FIRST_S + WORK_FIRST_JITTER_S * aceRoundNoise(seed, 41);
  if (age < first) return null;
  const n = Math.floor((age - first) / WORK_GAP_S);
  for (const k of [n, n - 1]) {
    if (k < 0) continue;
    const start = first + k * WORK_GAP_S + (k ? WORK_JITTER_S * aceRoundNoise(seed, 60 + k) : 0);
    if (age >= start && age < start + WORK_TURN_S) return age - start;
  }
  return null;
}

export type AceWorkingRibbon = {
  readonly active: boolean;
  /** 0..1 presença da faixa (fade-in/out). */
  readonly weight: number;
  /** Avanço angular da volta, em radianos. */
  readonly sweep: number;
};

/** Faixa do working como função pura de (seed, idade no estado). */
export function aceRoundWorkingRibbon(seed: number, age: number): AceWorkingRibbon {
  const into = workTurn(seed, age);
  if (into === null) return { active: false, weight: 0, sweep: 0 };
  const e = WORK_EASE * into;
  return {
    active: true,
    weight: clamp(into / 0.16, 0, 1) * clamp((WORK_TURN_S - into) / 0.5, 0, 1),
    sweep: TAU * (1 - (1 + e) * Math.exp(-e)),
  };
}

function celebration(t: number): number {
  const v = CELEBRATION_SPEED;
  if (t <= 0) return 0;
  if (t < 0.24) return -0.25 * (1 - Math.cos((Math.PI * t) / 0.24));
  if (t < 0.54) return -0.5 + (v * (t - 0.24) ** 2) / 0.6;
  if (t < 2.54) return -0.5 + v * (t - 0.39);
  if (t < CELEBRATION_END_S) return -0.5 + v * 2.15 + (1.25 * v * (1 - (1 - (t - 2.54) / 1.25) ** 4)) / 4;
  return DONE_SWEEPS * TAU;
}

export type AceDoneRibbon = {
  readonly active: boolean;
  /** 0..1 presença das fitas (fade-in/out). */
  readonly weight: number;
  /** Avanço angular das fitas, em radianos (alterna o sentido por ciclo). */
  readonly sweep: number;
  /** 0..1 impulso do salto do corpo durante a volta. */
  readonly swell: number;
};

/** Celebração do done como função pura de (seed, idade no estado). */
export function aceRoundDoneRibbon(seed: number, age: number): AceDoneRibbon {
  const length = DONE_CYCLE_S * (1 + 0.15 * aceRoundNoise(seed, 31));
  const cycle = Math.floor(age / length);
  const since = age - cycle * length;
  if (since >= DONE_TURN_S) return { active: false, weight: 0, sweep: 0, swell: 0 };
  const swell = Math.sin((Math.PI * since) / DONE_TURN_S);
  const way = cycle % 2 ? -1 : 1;
  return {
    active: true,
    weight: clamp(since / 0.1, 0, 1) * clamp((DONE_TURN_S - since) / DONE_DRAW_IN_S, 0, 1),
    sweep: way * Math.max(0, celebration(since)),
    swell,
  };
}

/** Pose do estado como função pura de (seed, t, mood, reduced) — o modelo do motion.ts deles. */
export function aceRoundPose(args: {
  readonly seed: number;
  readonly t: number;
  readonly state: AceRoundState;
  readonly stateAge?: number;
  readonly mood?: AceRoundMood;
  readonly reduced?: boolean;
  readonly gesture?: "excited" | "sleepy" | null;
}): AceRoundPose {
  const { seed, t, state, mood = "neutral", reduced = false } = args;
  const age = Number.isFinite(args.stateAge) ? Math.max(0, args.stateAge!) : Math.max(0, t);
  const wave = (period: number, phase = 0) => (reduced ? 0 : Math.sin((TAU * t) / period + phase));
  const base: AceRoundPose = { ...REST_POSE, arc: mood === "happy" ? 1 : 0 };
  if (reduced) return base;

  switch (state) {
    case "idle": {
      const pose = { ...base };
      pose.roll = 1.6 * wave(5.3, 2);
      pose.lift = -0.45 * (1 - Math.cos((TAU * t) / 3.4));
      const breath = wave(3.4, -Math.PI / 2);
      pose.sy = 1 + 0.012 * breath;
      pose.sx = 1 - 0.008 * breath;
      pose.blink = aceRoundBlink(seed, t);
      [pose.gazeX, pose.gazeY] = aceRoundWander(seed, t);
      if (args.gesture === "excited") {
        const period = 0.92;
        const p = (((t % period) + period) % period) / period;
        const air = 4 * p * (1 - p);
        const land = clamp(1 - Math.min(p, 1 - p) / 0.12, 0, 1);
        pose.lift = -3.2 * air;
        pose.sy = 1 - 0.09 * land + 0.03 * air;
        pose.sx = 1 + 0.07 * land - 0.015 * air;
        pose.roll = 4.5 * wave(period * 2);
      }
      if (args.gesture === "sleepy") {
        pose.roll = 6 + 1.4 * wave(6);
        pose.squintL = 0.55;
        pose.squintR = 0.55;
        pose.blink = aceRoundBlink(seed, t, 1.6);
        pose.lift = -0.2 * (1 - Math.cos((TAU * t) / 5));
      }
      return pose;
    }
    case "thinking": {
      const pose = { ...base };
      pose.roll = -5 + 1.4 * wave(4.1);
      pose.lift = -0.5 * (1 - Math.cos((TAU * t) / 5.2));
      pose.gazeX = 0.55 + 0.3 * wave(5.6);
      pose.gazeY = -0.8;
      pose.squintL = 0.22;
      pose.squintR = 0.32 + 0.1 * wave(3.1);
      pose.blink = aceRoundBlink(seed, t * 0.7);
      pose.markWeight = 1;
      return pose;
    }
    case "working": {
      const pose = { ...base };
      const beat = wave(0.7);
      pose.roll = 3 + 0.6 * beat;
      pose.lift = -0.3 * (0.5 + 0.5 * beat);
      pose.sy = 0.99 - 0.008 * beat;
      pose.sx = 1.005 + 0.005 * beat;
      pose.squintL = 0.25;
      pose.squintR = 0.25;
      [pose.gazeX, pose.gazeY] = aceRoundDart(seed, t);
      pose.blink = aceRoundBlink(seed, t * 1.3);
      const ribbon = aceRoundWorkingRibbon(seed, age);
      if (ribbon.active) {
        const turn = ribbon.sweep;
        const swell = Math.sin(turn / 2);
        pose.ribbons = ribbon.weight;
        pose.sweep = turn;
        pose.roll += 3 * swell;
        pose.lift -= 1.2 * swell;
        pose.gazeX = clamp(pose.gazeX * (1 - swell) - 0.85 * Math.sin(turn), -1, 1);
        pose.gazeY = pose.gazeY * (1 - swell) - 0.3 * swell;
      }
      return pose;
    }
    case "waiting": {
      const pose = { ...base };
      const p = (((t % 6.5) + 6.5) % 6.5) / 6.5;
      const sigh = Math.sin(TAU * clamp(p / 0.33, 0, 1));
      pose.roll = 7 + 1.2 * wave(6.4, 2);
      pose.lift = -0.3 * (1 - Math.cos((TAU * t) / 6.5));
      pose.sy = 1 + 0.025 * sigh;
      pose.sx = 1 - 0.012 * sigh;
      pose.gazeX = 0.5 + 0.15 * wave(8.2);
      pose.gazeY = 0.1;
      pose.squintL = pose.squintR = 0.62;
      pose.blink = aceRoundBlink(seed, t * 0.6);
      return pose;
    }
    case "blocked": {
      return { ...base, sy: 1.02, sx: 0.99, markWeight: 1 };
    }
    case "done": {
      const pose = { ...base };
      pose.roll = 1.6 * wave(6.6, 2);
      pose.lift = -0.45 * (1 - Math.cos((TAU * t) / 4.25));
      const breath = wave(4.25, -Math.PI / 2);
      pose.sy = 1 + 0.012 * breath;
      pose.sx = 1 - 0.008 * breath;
      pose.blink = aceRoundBlink(seed, t, 1.25);
      [pose.gazeX, pose.gazeY] = aceRoundWander(seed, t);
      const done = aceRoundDoneRibbon(seed, age);
      if (done.active) {
        pose.lift -= 2.2 * done.swell;
        pose.sy += 0.04 * done.swell;
        pose.ribbons = done.weight;
        pose.cage = 1;
        pose.sweep = done.sweep;
      }
      return pose;
    }
    default:
      return base;
  }
}

/* Olho do redondo = cápsula vertical (pill) do contrato deles: ~4,5 de largura
   por ~13 de altura em escala 1 — pontas 100% redondas, eixo vertical. Não é um
   círculo solto: a cápsula tem direção (olha para cima/baixo sem deformar) e o
   blink vira achatamento vertical dela, como no renderer. */
const EYE_W = 4.6; // largura da cápsula (escala 1 deles ≈ 4)
const EYE_H = 13; // altura da cápsula (escala 1 deles ≈ 11, um pouco maior p/ leitura)

type EyeShape = {
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
  readonly arc: boolean;
};

function eyeShapes(pose: AceRoundPose, gaze: Pt, mood: AceRoundMood): EyeShape[] {
  const gx = clamp(pose.gazeX * 0.75 + gaze[0] * 2.2, -2.8, 2.8);
  const gy = clamp(pose.gazeY * 0.75 + gaze[1] * 2.2, -2.2, 2.2);
  const make = (side: -1 | 1, squint: number): EyeShape => {
    const cx = CENTER + side * (EYES_SPACING / 2) + gx;
    const cy = EYES_Y + gy + pose.blink * 1.0;
    if (mood === "happy" || pose.arc >= 1) {
      // Arco feliz: meia-lua de círculo, mais larga que a cápsula (como o deles).
      return { cx, cy: cy + 1.2, w: EYE_W * 2.1, h: EYE_H * 0.52, arc: true };
    }
    const open = Math.max(0.05, (1 - pose.blink) * (1 - squint * 0.85));
    return { cx, cy, w: EYE_W, h: EYE_H * open, arc: false };
  };
  return [make(-1, pose.squintL), make(1, pose.squintR)];
}

function pillEyePath(cx: number, cy: number, w: number, hEff: number): string {
  // Cápsula como <rect rx> equivalente em path (mesma silhueta do pill deles).
  const r = Math.min(w, hEff) / 2;
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const y0 = cy - hEff / 2;
  const y1 = cy + hEff / 2;
  const f = (n: number) => {
    const v = Math.round(n * 100) / 100;
    return (Object.is(v, -0) ? 0 : v).toString();
  };
  if (hEff <= w) {
    // Fechada/piscando: vira uma lentilha horizontal (a cápsula achatou).
    return `M${f(x0)} ${f(cy)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(cy)}A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(cy)}Z`;
  }
  return [
    `M${f(cx)} ${f(y0)}`,
    `A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y0 + r)}`,
    `L${f(x1)} ${f(y1 - r)}`,
    `A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(y1 - r)}`,
    `L${f(x0)} ${f(y0 + r)}`,
    `A${f(r)} ${f(r)} 0 0 1 ${f(cx)} ${f(y0)}`,
    "Z",
  ].join("");
}

function arcEyePath(e: EyeShape): string {
  // Meia-lua do arco feliz: arco superior de círculo + base fechada.
  const r = e.w * 0.41;
  const f = (n: number) => {
    const v = Math.round(n * 100) / 100;
    return (Object.is(v, -0) ? 0 : v).toString();
  };
  return `M${f(e.cx - r)} ${f(e.cy + r * 0.3)} A${f(r)} ${f(r)} 0 0 1 ${f(e.cx + r)} ${f(e.cy + r * 0.3)} Z`;
}

/** DOTS do open-bot-avatar: três círculos que saltam em turno (beat de 1,25s). */
export function aceRoundDots(t: number, reduced: boolean): { x: number; y: number; r: number }[] {
  const u = 26;
  const r = 0.1 * u;
  const step = 0.31 * u;
  return [0, 1, 2].map((i) => {
    const p = reduced ? 0 : (((t - i * 0.17) % 1.25) + 1.25) % 1.25 / 1.25;
    const hop = p < 0.4 ? Math.sin(Math.PI * (p / 0.4)) : 0;
    return {
      x: CENTER + (i - 1) * step,
      y: CENTER - 0.16 * u * hop,
      r: r * (1 + 0.12 * hop),
    };
  });
}

/** BANG redondo: barra cápsula + ponto, salto de alarme a cada 2,6s. */
export function aceRoundBang(t: number, reduced: boolean): { bar: { x: number; y: number; w: number; h: number }; dot: { x: number; y: number; r: number } } {
  const u = 26;
  const barW = 0.21 * u;
  const barH = 0.5 * u;
  const dotR = 0.115 * u;
  const gap = 0.1 * u;
  const total = barH + gap + 2 * dotR;
  const p = reduced ? 1 : (((t % 2.6) + 2.6) % 2.6) / 2.6;
  const alarm = p < 0.3 ? p / 0.3 : 1;
  const jump = reduced ? 0 : Math.sin(Math.PI * alarm);
  const lift = -0.09 * u * jump;
  const barY = CENTER - total / 2 + barH / 2 + lift;
  const dotY = CENTER + total / 2 - dotR + lift * 0.45;
  return {
    bar: { x: CENTER, y: barY, w: barW, h: barH },
    dot: { x: CENTER, y: dotY, r: dotR },
  };
}

/** Capsule vertical como path (utilitário do contrato deles, reimplementado). */
function capsulePath(w: number, h: number): string {
  const r = w / 2;
  const y = h / 2 - r;
  const f = (n: number) => {
    const v = Math.round(n * 100) / 100;
    return (Object.is(v, -0) ? 0 : v).toString();
  };
  return `M${f(-r)} ${f(-y)}A${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-y)}L${f(r)} ${f(y)}A${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(y)}Z`;
}

/** Mistura um hex (#rgb/#rrggbb) com branco (k>0) ou preto (k<0). */
export function shadeHex(hex: string, k: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return hex;
  const n = parseInt(full, 16);
  const target = k >= 0 ? 255 : 0;
  const amt = Math.abs(k);
  const ch = (shift: number) => {
    const v = (n >> shift) & 255;
    return Math.round(v + (target - v) * amt);
  };
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** Padrão de dashes com pontas redondas: cada dash é uma fita do band. */
export function ribbonDash(count: number): string {
  const slot = 100 / count;
  const dash = slot * 0.42;
  return `${dash.toFixed(2)} ${(slot - dash).toFixed(2)}`;
}

const RIBBON_R = 48;

export function AceRoundSvg({
  state = "idle",
  mood = "neutral",
  color = "#648de5",
  eyeColor = "#f1f1f1",
  size = 300,
  className,
  followPointer = false,
  reducedMotion,
  gesture = null,
}: AceRoundProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const reactId = useId();
  const clipUid = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
  const seedRef = useRef(aceRoundSeed(`ace-round-${reactId}`));
  const stateRef = useRef({ state, mood, gesture });
  stateRef.current = { state, mood, gesture };
  const followRef = useRef(followPointer);
  followRef.current = followPointer;

  const [frame, setFrame] = useState(0);
  const [age, setAge] = useState(0);
  const [gazeEvt, setGazeEvt] = useState<Pt>([0, 0]);
  const bornRef = useRef<number | null>(null);
  const lastStateRef = useRef<AceRoundState>(state);
  const stateBornRef = useRef(0);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const systemReduced =
      reducedMotion !== undefined
        ? reducedMotion
        : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let alive = true;
    let visible = true;

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(svg);

    const onPointer = (e: PointerEvent) => {
      if (!followRef.current || !visible) return;
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2);
      const y = (e.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2);
      setGazeEvt([clamp(x, -1, 1), clamp(y, -1, 1)]);
    };
    if (followPointer) window.addEventListener("pointermove", onPointer);

    const tick = (ms: number) => {
      if (!alive) return;
      const t = ms / 1000;
      if (bornRef.current === null) {
        bornRef.current = t;
        stateBornRef.current = t;
      }
      if (stateRef.current.state !== lastStateRef.current) {
        lastStateRef.current = stateRef.current.state;
        stateBornRef.current = t;
      }
      if (visible || systemReduced) {
        setFrame(t);
        setAge(t - stateBornRef.current);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      if (followPointer) window.removeEventListener("pointermove", onPointer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followPointer, reducedMotion]);

  const reduced =
    reducedMotion !== undefined
      ? reducedMotion
      : typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pose = aceRoundPose({
    seed: seedRef.current,
    t: reduced ? 0 : frame,
    state,
    stateAge: reduced ? 0 : age,
    mood,
    reduced,
    gesture,
  });
  const eyes = eyeShapes(pose, reduced ? [0, 0] : gazeEvt, mood);
  const dots = pose.markWeight > 0 && state === "thinking" ? aceRoundDots(frame, reduced) : [];
  const bang = pose.markWeight > 0 && state === "blocked" ? aceRoundBang(frame, reduced) : null;
  const bodyOpacity = 1 - pose.markWeight;
  const bodyR = BODY_R * (state === "done" && !reduced ? 1 + 0.012 * Math.sin(TAU * frame * 0.9) : 1);

  // Faixas/fitas ao redor do corpo (working = 1 hoop; done = cage de 3 hoops).
  const ribbonWeight = reduced ? 0 : pose.ribbons;
  const ribbons =
    ribbonWeight > 0.01
      ? pose.cage > 0.5
        ? [-32, 0, 32].map((tilt, idx) => ({ tilt, count: 3, idx }))
        : [{ tilt: 0, count: 4, idx: 0 }]
      : [];
  const sweepDeg = (pose.sweep * 180) / Math.PI;

  const renderRibbon = (
    ring: { readonly tilt: number; readonly count: number; readonly idx: number },
    side: "front" | "back",
    key: string,
  ) => (
    <g
      key={key}
      clipPath={`url(#${clipUid}-${side})`}
      transform={`rotate(${ring.tilt} ${CENTER} ${CENTER})`}
    >
      <g transform={`rotate(${sweepDeg} ${CENTER} ${CENTER})`}>
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RIBBON_R}
          fill="none"
          stroke={side === "front" ? shadeHex(color, 0.42 + ring.idx * 0.05) : shadeHex(color, -0.15)}
          strokeWidth={4.2}
          strokeLinecap="round"
          strokeDasharray={ribbonDash(ring.count)}
          pathLength={100}
        />
      </g>
    </g>
  );

  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox={`0 0 ${VB} ${VB}`}
      width={size}
      height={size}
      role="img"
      aria-label={`Ace redondo — ${ACE_ROUND_STATE_LABEL[state]}`}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      <defs>
        {/* Metade de cima (na frente do corpo) e de baixo (atrás do corpo). */}
        <clipPath id={`${clipUid}-front`}>
          <rect x="0" y="0" width={VB} height={CENTER} />
        </clipPath>
        <clipPath id={`${clipUid}-back`}>
          <rect x="0" y={CENTER} width={VB} height={CENTER} />
        </clipPath>
      </defs>
      <g
        opacity={bodyOpacity}
        transform={`translate(${CENTER + pose.gazeX * 0} ${CENTER + pose.lift}) rotate(${pose.roll} ${CENTER} ${CENTER}) scale(${pose.sx} ${pose.sy}) translate(${-CENTER} ${-CENTER})`}
      >
        {ribbons.length > 0 && (
          <g opacity={ribbonWeight}>{ribbons.map((r) => renderRibbon(r, "back", `back-${r.idx}`))}</g>
        )}
        <circle cx={CENTER} cy={CENTER} r={bodyR} fill={color} />
        {eyes.map((e, i) =>
          e.arc ? (
            <path key={i} d={arcEyePath(e)} fill={eyeColor} />
          ) : (
            <path key={i} d={pillEyePath(e.cx, e.cy, e.w, e.h)} fill={eyeColor} />
          ),
        )}
        {ribbons.length > 0 && (
          <g opacity={ribbonWeight}>{ribbons.map((r) => renderRibbon(r, "front", `front-${r.idx}`))}</g>
        )}
      </g>

      {pose.markWeight > 0 && state === "thinking" &&
        dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={color} />)}

      {pose.markWeight > 0 && bang && (
        <g fill={color}>
          <path
            d={capsulePath(bang.bar.w, bang.bar.h)}
            transform={`translate(${bang.bar.x} ${bang.bar.y})`}
          />
          <circle cx={bang.dot.x} cy={bang.dot.y} r={bang.dot.r} />
        </g>
      )}
    </svg>
  );
}
