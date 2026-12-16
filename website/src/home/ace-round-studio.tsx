/* Ace Round Studio — faixas de fita do Ace (working/done) e utilitários de cor.
   Geometria em viewBox 0–100, como no contrato do open-bot-avatar (MIT). */

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Noise sem estado em [0,1): qualquer frame é reproduzível, sem Math.random. */
export function aceRoundNoise(seed: number, n: number): number {
  let h = (seed ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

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
  readonly weight: number;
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
  readonly weight: number;
  readonly sweep: number;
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
