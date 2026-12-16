import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerFonts } from 'yuzuha/canvas';
import type { SKRSContext2D } from 'yuzuha/canvas';

import { brand } from '../../../brand.js';
import { resolveBrandColor } from '../embed.js';

export const MIN_DIM = 240;
export const MAX_DIM = 1600;
export const MAX_OPS = 400;
export const MAX_NODES = 60;
export const MAX_EDGES = 120;
export const MAX_POINTS = 100;
export const MAX_TABLE_ROWS = 40;
export const MAX_TABLE_COLS = 12;
export const MAX_FUNCTIONS = 6;
export const FONT_FAMILY = 'Inter, sans-serif';
export const TERMINAL_FONT_FAMILY = 'monospace, Inter, sans-serif';

const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

export const DEFAULT_PALETTE = [
  '#648de5',
  '#34b878',
  '#f5841f',
  '#a78bfa',
  '#38bdf8',
  '#f43f5e',
  '#eab308',
  '#2dd4bf',
] as const;

export type ThemeName = 'dark' | 'light' | 'midnight' | 'neon' | 'terminal';

export type ThemeTokens = {
  readonly name: ThemeName;
  readonly bg: string;
  readonly bgAccent: string;
  readonly ambientGlowA: string;
  readonly ambientGlowB: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly grid: string;
  readonly axis: string;
  readonly text: string;
  readonly muted: string;
  readonly shadow: string;
  readonly palette: readonly string[];
  readonly fontFamily: string;
};

export const THEMES: Readonly<Record<ThemeName, ThemeTokens>> = Object.freeze({
  dark: Object.freeze({
    name: 'dark',
    bg: '#11141b',
    bgAccent: '#181d28',
    ambientGlowA: 'rgba(100, 141, 229, 0.11)',
    ambientGlowB: 'rgba(52, 184, 120, 0.06)',
    surface: '#1b212d',
    surfaceAlt: '#222938',
    border: 'rgba(255, 255, 255, 0.10)',
    grid: 'rgba(255, 255, 255, 0.075)',
    axis: '#5a6882',
    text: '#f1f5f9',
    muted: '#94a3b8',
    shadow: 'rgba(0, 0, 0, 0.38)',
    palette: DEFAULT_PALETTE,
    fontFamily: FONT_FAMILY,
  }),
  light: Object.freeze({
    name: 'light',
    bg: '#f8fafc',
    bgAccent: '#edf2f7',
    ambientGlowA: 'rgba(59, 111, 216, 0.07)',
    ambientGlowB: 'rgba(14, 165, 233, 0.06)',
    surface: '#ffffff',
    surfaceAlt: '#f1f5f9',
    border: 'rgba(15, 23, 42, 0.11)',
    grid: 'rgba(15, 23, 42, 0.085)',
    axis: '#64748b',
    text: '#0f172a',
    muted: '#475569',
    shadow: 'rgba(15, 23, 42, 0.10)',
    palette: ['#3b6fd8', '#16a34a', '#ea580c', '#7c3aed', '#0284c7', '#e11d48', '#ca8a04', '#0d9488'],
    fontFamily: FONT_FAMILY,
  }),
  midnight: Object.freeze({
    name: 'midnight',
    bg: '#090d1f',
    bgAccent: '#121a38',
    ambientGlowA: 'rgba(99, 102, 241, 0.17)',
    ambientGlowB: 'rgba(56, 189, 248, 0.10)',
    surface: '#131c36',
    surfaceAlt: '#1a2547',
    border: 'rgba(148, 163, 255, 0.16)',
    grid: 'rgba(165, 180, 252, 0.09)',
    axis: '#6377a8',
    text: '#eef2ff',
    muted: '#94a3c8',
    shadow: 'rgba(3, 6, 18, 0.48)',
    palette: ['#818cf8', '#38bdf8', '#34d399', '#f472b6', '#fbbf24', '#c084fc', '#2dd4bf', '#fb7185'],
    fontFamily: FONT_FAMILY,
  }),
  neon: Object.freeze({
    name: 'neon',
    bg: '#090814',
    bgAccent: '#140d26',
    ambientGlowA: 'rgba(0, 245, 212, 0.13)',
    ambientGlowB: 'rgba(255, 46, 151, 0.12)',
    surface: '#131126',
    surfaceAlt: '#1c1836',
    border: 'rgba(0, 245, 212, 0.22)',
    grid: 'rgba(165, 180, 252, 0.09)',
    axis: '#7c6ba8',
    text: '#f8fafc',
    muted: '#a5b4fc',
    shadow: 'rgba(0, 0, 0, 0.52)',
    palette: ['#00f5d4', '#ff2e97', '#a855f7', '#ffe600', '#38bdf8', '#22ff88', '#ff7b00', '#f43f5e'],
    fontFamily: FONT_FAMILY,
  }),
  terminal: Object.freeze({
    name: 'terminal',
    bg: '#070d09',
    bgAccent: '#0c1710',
    ambientGlowA: 'rgba(34, 197, 94, 0.11)',
    ambientGlowB: 'rgba(16, 185, 129, 0.07)',
    surface: '#0d1a12',
    surfaceAlt: '#122318',
    border: 'rgba(74, 222, 128, 0.22)',
    grid: 'rgba(74, 222, 128, 0.10)',
    axis: '#3f7d55',
    text: '#dcfce7',
    muted: '#6ee7b7',
    shadow: 'rgba(0, 0, 0, 0.50)',
    palette: ['#4ade80', '#22d3ee', '#facc15', '#fb923c', '#a3e635', '#34d399', '#f87171', '#c084fc'],
    fontFamily: TERMINAL_FONT_FAMILY,
  }),
});

let fontsReady = false;

export function ensureCanvasFonts(): void {
  if (fontsReady) return;
  fontsReady = true;
  try {
    const resolved = import.meta.resolve('yuzuha');
    const yuzuhaRoot = dirname(dirname(fileURLToPath(resolved)));
    registerFonts(join(yuzuhaRoot, 'assets', 'canvas'));
  } catch {
    // Fallback para fontes do sistema caso o diretório não exista.
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function toNum(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/%$/, '').trim();
    if (trimmed.length > 0) {
      const parsed = Number(trimmed.replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

export function toOptNum(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/%$/, '').trim();
    if (trimmed.length > 0) {
      const parsed = Number(trimmed.replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

export function toStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return fallback;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function hexIntToCss(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

export const CSS_COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\([^)]{3,64}\)|hsla?\([^)]{3,64}\)|transparent)$/i;

export const NAMED_CSS_COLORS: Readonly<Record<string, string>> = Object.freeze({
  white: '#ffffff',
  black: '#000000',
  red: '#ef4444',
  green: '#22c55e',
  blue: '#3b82f6',
  yellow: '#facc15',
  gold: '#fbbf24',
  amber: '#f59e0b',
  orange: '#f97316',
  purple: '#a855f7',
  violet: '#8b5cf6',
  indigo: '#6366f1',
  pink: '#ec4899',
  rose: '#f43f5e',
  cyan: '#06b6d4',
  sky: '#38bdf8',
  teal: '#14b8a6',
  emerald: '#10b981',
  lime: '#84cc16',
  gray: '#94a3b8',
  grey: '#94a3b8',
  slate: '#64748b',
  silver: '#cbd5e1',
  navy: '#1e3a8a',
  cream: '#fef3c7',
  magenta: '#d946ef',
  coral: '#fb7185',
  branco: '#ffffff',
  preto: '#000000',
  vermelho: '#ef4444',
  verde: '#22c55e',
  amarelo: '#facc15',
  dourado: '#fbbf24',
  laranja: '#f97316',
  roxo: '#a855f7',
  rosa: '#ec4899',
  ciano: '#06b6d4',
  cinza: '#94a3b8',
});

export function resolveColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 0xffffff) {
    return hexIntToCss(raw);
  }
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (CSS_COLOR_RE.test(trimmed)) return trimmed;
  const named = NAMED_CSS_COLORS[trimmed.toLowerCase()];
  if (named) return named;
  const resolved = resolveBrandColor(trimmed);
  if (resolved !== brand.primary || /^(?:primary|ace|azul|padrao|padrão|default|blue|info)$/i.test(trimmed)) {
    return hexIntToCss(resolved);
  }
  return fallback;
}

export function resolveTheme(raw: unknown): ThemeTokens {
  const key = stripAccents(toStr(raw, 'dark')).toLowerCase();
  if (key === 'light' || key === 'claro' || key === 'day' || key === 'white') return THEMES.light;
  if (key === 'midnight' || key === 'meia-noite' || key === 'noite' || key === 'indigo') return THEMES.midnight;
  if (key === 'neon' || key === 'cyber' || key === 'cyberpunk' || key === 'synthwave') return THEMES.neon;
  if (key === 'terminal' || key === 'matrix' || key === 'hacker' || key === 'console' || key === 'retro') {
    return THEMES.terminal;
  }
  return THEMES.dark;
}

export function withAlpha(hexOrCss: string, alpha: number): string {
  const a = clamp(alpha, 0, 1);
  const m6 = /^#([0-9a-f]{6})$/i.exec(hexOrCss.trim());
  if (m6?.[1]) {
    const n = Number.parseInt(m6[1], 16);
    const r = (n >> 16) & 0xff;
    const g = (n >> 8) & 0xff;
    const b = n & 0xff;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  const m3 = /^#([0-9a-f]{3})$/i.exec(hexOrCss.trim());
  if (m3?.[1]) {
    const [r, g, b] = m3[1].split('').map((ch) => Number.parseInt(ch + ch, 16));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return hexOrCss;
}

export function sanitizeFilename(raw: unknown, mode: string): string {
  const base = toStr(raw, mode || 'canvas')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.png$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'canvas'}.png`;
}

export function formatCompactNumber(value: number, unit = ''): string {
  const abs = Math.abs(value);
  let numStr: string;
  if (abs >= 1_000_000_000) {
    numStr = `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}B`;
  } else if (abs >= 1_000_000) {
    numStr = `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}M`;
  } else if (abs >= 1_000) {
    numStr = `${(value / 1_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}k`;
  } else if (Number.isInteger(value)) {
    numStr = String(value);
  } else {
    numStr = String(Number(value.toFixed(2))).replace('.', ',');
  }
  if (!unit) return numStr;
  if (unit === 'R$' || unit === '$' || unit === '€') return `${unit} ${numStr}`;
  if (unit === '%' || unit === '°C' || unit === '°F') return `${numStr}${unit}`;
  return `${numStr} ${unit}`;
}

export function computeNiceScale(minVal: number, maxVal: number, targetTicks = 5): {
  min: number;
  max: number;
  step: number;
  ticks: number[];
} {
  let lo = Number.isFinite(minVal) ? minVal : 0;
  let hi = Number.isFinite(maxVal) ? maxVal : 1;
  if (lo === hi) {
    lo = lo > 0 ? 0 : lo - 1;
    hi = hi === 0 ? 10 : hi + Math.abs(hi) * 0.2;
  }
  if (lo > hi) [lo, hi] = [hi, lo];
  const range = hi - lo;
  const roughStep = range / Math.max(2, targetTicks);
  const mag = 10 ** Math.floor(Math.log10(roughStep));
  const norm = roughStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const niceMin = Math.floor(lo / step) * step;
  const niceMax = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Number(v.toPrecision(12)));
    if (ticks.length > 16) break;
  }
  return { min: niceMin, max: niceMax, step, ticks };
}

export function setFont(ctx: SKRSContext2D, size: number, weight: 400 | 700 = 400, theme?: ThemeTokens): void {
  const family = theme?.fontFamily ?? FONT_FAMILY;
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
}

export function wrapText(
  ctx: SKRSContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const safeMaxW = Math.max(16, maxWidth);
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length < maxLines) lines.push('');
      continue;
    }
    let current = words[0]!;
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= safeMaxW) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i]!;
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines).map((line) => {
    if (ctx.measureText(line).width <= safeMaxW) return line;
    const suffix = '…';
    if (ctx.measureText(suffix).width > safeMaxW) return '';

    const ends = [0];
    let low = 0;
    for (const { index, segment } of graphemes.segment(line)) {
      ends.push(index + segment.length);
      const n = ends.length - 1;
      if (n !== Math.max(1, low * 2) && ends[n] !== line.length) continue;
      if (ctx.measureText(line.slice(0, ends[n]) + suffix).width > safeMaxW) break;
      low = n;
    }

    let high = ends.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (ctx.measureText(line.slice(0, ends[mid]) + suffix).width <= safeMaxW) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return line.slice(0, ends[low]) + suffix;
  });
}

export function drawRoundedRectPath(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = clamp(r, 0, Math.min(w, h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function createLinearGradientFromColors(
  ctx: SKRSContext2D,
  box: { x: number; y: number; w: number; h: number },
  colors: readonly unknown[],
  angleDeg = 135,
  fallbackColor: string = DEFAULT_PALETTE[0]!,
): ReturnType<SKRSContext2D['createLinearGradient']> {
  const rad = (angleDeg * Math.PI) / 180;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const len = Math.hypot(box.w, box.h) / 2 || 1;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len,
  );
  const clean = colors.map((c, idx) =>
    resolveColor(c, DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length] ?? fallbackColor),
  );
  if (clean.length === 1) {
    grad.addColorStop(0, clean[0]!);
    grad.addColorStop(1, clean[0]!);
  } else {
    clean.forEach((c, idx) => {
      grad.addColorStop(idx / (clean.length - 1), c);
    });
  }
  return grad;
}

export function drawBackground(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): void {
  const rawGrad = args.backgroundGradient;
  if (isRecord(rawGrad)) {
    const colors = Array.isArray(rawGrad.colors) && rawGrad.colors.length >= 2
      ? rawGrad.colors
      : [rawGrad.from ?? theme.bg, rawGrad.to ?? theme.bgAccent];
    const angleDeg = toNum(rawGrad.angle, 135);
    ctx.fillStyle = createLinearGradientFromColors(ctx, { x: 0, y: 0, w: width, h: height }, colors, angleDeg, theme.bg);
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const rawBg = args.background;
  if (Array.isArray(rawBg) && rawBg.length >= 2) {
    ctx.fillStyle = createLinearGradientFromColors(ctx, { x: 0, y: 0, w: width, h: height }, rawBg, 135, theme.bg);
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const customBg = typeof rawBg === 'string' && rawBg.trim().length > 0
    ? resolveColor(rawBg, theme.bg)
    : undefined;
  if (customBg) {
    ctx.fillStyle = customBg;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Base gradient + subtle ambient radial glows for rich visual finish
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(1, theme.bgAccent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const glowR1 = Math.max(width, height) * 0.58;
  const g1 = ctx.createRadialGradient(width * 0.14, height * 0.08, 0, width * 0.14, height * 0.08, glowR1);
  g1.addColorStop(0, theme.ambientGlowA);
  g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, width, height);

  const glowR2 = Math.max(width, height) * 0.52;
  const g2 = ctx.createRadialGradient(width * 0.88, height * 0.92, 0, width * 0.88, height * 0.92, glowR2);
  g2.addColorStop(0, theme.ambientGlowB);
  g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, width, height);
}

export function drawHeader(
  ctx: SKRSContext2D,
  width: number,
  theme: ThemeTokens,
  title: string,
  subtitle: string,
  padX = 44,
  topY = 36,
): number {
  if (!title && !subtitle) return topY;
  let y = topY;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (title) {
    setFont(ctx, 25, 700, theme);
    ctx.fillStyle = theme.text;
    const lines = wrapText(ctx, title, width - padX * 2, 2);
    for (const line of lines) {
      ctx.fillText(line, padX, y);
      y += 32;
    }
  }
  if (subtitle) {
    setFont(ctx, 14, 400, theme);
    ctx.fillStyle = theme.muted;
    const lines = wrapText(ctx, subtitle, width - padX * 2, 2);
    for (const line of lines) {
      ctx.fillText(line, padX, y + 2);
      y += 21;
    }
  }
  return y + 18;
}

export function drawLegend(
  ctx: SKRSContext2D,
  items: readonly { readonly label: string; readonly color: string }[],
  x: number,
  y: number,
  maxWidth: number,
  theme: ThemeTokens,
): number {
  if (items.length === 0) return y;
  setFont(ctx, 13, 400, theme);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let curX = x;
  let curY = y + 8;
  const lineHeight = 24;

  for (const item of items) {
    const cleanLabel = wrapText(ctx, item.label, Math.max(80, maxWidth * 0.45), 1)[0] ?? item.label;
    const labelW = ctx.measureText(cleanLabel).width;
    const itemW = 14 + 8 + labelW + 18;
    if (curX > x && curX + itemW > x + maxWidth) {
      curX = x;
      curY += lineHeight;
    }
    ctx.fillStyle = item.color;
    drawRoundedRectPath(ctx, curX, curY - 5, 10, 10, 3);
    ctx.fill();
    ctx.fillStyle = theme.muted;
    ctx.fillText(cleanLabel, curX + 16, curY);
    curX += itemW;
  }

  return curY + 18;
}

export function drawArrowhead(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.54);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 0. ULTRA-FORGIVING INPUT NORMALIZATION (FIRST-SHOT LLM SUCCESS)
// ---------------------------------------------------------------------------

export const CHART_TYPE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  bar: 'bar',
  bars: 'bar',
  barra: 'bar',
  barras: 'bar',
  column: 'bar',
  columns: 'bar',
  coluna: 'bar',
  colunas: 'bar',
  vertical_bar: 'bar',
  horizontal_bar: 'horizontal_bar',
  horizontal: 'horizontal_bar',
  horizontalbar: 'horizontal_bar',
  horizontal_bars: 'horizontal_bar',
  hbar: 'horizontal_bar',
  barras_horizontais: 'horizontal_bar',
  barra_horizontal: 'horizontal_bar',
  line: 'line',
  lines: 'line',
  linha: 'line',
  linhas: 'line',
  area: 'area',
  areas: 'area',
  pie: 'pie',
  pies: 'pie',
  pizza: 'pie',
  torta: 'pie',
  donut: 'donut',
  doughnut: 'donut',
  rosca: 'donut',
  rosquinha: 'donut',
  ring: 'donut',
  radar: 'radar',
  spider: 'radar',
  aranha: 'radar',
  web: 'radar',
  scatter: 'scatter',
  dispersao: 'scatter',
  pontos: 'scatter',
  xy: 'scatter',
  bubble: 'scatter',
});

export const MODE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  chart: 'chart',
  graph: 'chart',
  grafico: 'chart',
  diagram: 'diagram',
  diagrama: 'diagram',
  flowchart: 'diagram',
  flow: 'diagram',
  fluxograma: 'diagram',
  fluxo: 'diagram',
  mindmap: 'diagram',
  arquitetura: 'diagram',
  architecture: 'diagram',
  timeline: 'diagram',
  roadmap: 'diagram',
  linha_do_tempo: 'diagram',
  cronologia: 'diagram',
  math_plot: 'math_plot',
  mathplot: 'math_plot',
  math: 'math_plot',
  function: 'math_plot',
  funcao: 'math_plot',
  equation: 'math_plot',
  equacao: 'math_plot',
  table: 'table',
  tabela: 'table',
  card: 'card',
  infographic: 'card',
  infografico: 'card',
  kpi: 'card',
  kpis: 'card',
  dashboard: 'card',
  summary: 'card',
  resumo: 'card',
  freeform: 'freeform',
  draw: 'freeform',
  drawing: 'freeform',
  desenho: 'freeform',
  canvas: 'freeform',
  custom: 'freeform',
  shapes: 'freeform',
  illustration: 'freeform',
});

