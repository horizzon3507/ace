import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, Path2D, registerFonts } from 'yuzuha/canvas';
import type { SKRSContext2D } from 'yuzuha/canvas';

import { brand } from '../../brand.js';
import type { ToolDefinition, ToolResult } from '../types.js';
import { evaluateMath } from './calc.js';
import { resolveBrandColor } from './embed.js';

const MIN_DIM = 240;
const MAX_DIM = 1600;
const MAX_OPS = 400;
const MAX_NODES = 60;
const MAX_EDGES = 120;
const MAX_POINTS = 100;
const MAX_TABLE_ROWS = 40;
const MAX_TABLE_COLS = 12;
const MAX_FUNCTIONS = 6;
const FONT_FAMILY = 'Inter, sans-serif';
const TERMINAL_FONT_FAMILY = 'monospace, Inter, sans-serif';

const DEFAULT_PALETTE = [
  '#648de5',
  '#34b878',
  '#f5841f',
  '#a78bfa',
  '#38bdf8',
  '#f43f5e',
  '#eab308',
  '#2dd4bf',
] as const;

type ThemeName = 'dark' | 'light' | 'midnight' | 'neon' | 'terminal';

type ThemeTokens = {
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

const THEMES: Readonly<Record<ThemeName, ThemeTokens>> = Object.freeze({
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function toNum(value: unknown, fallback: number): number {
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

function toOptNum(value: unknown): number | undefined {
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

function toStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hexIntToCss(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

const CSS_COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\([^)]{3,64}\)|hsla?\([^)]{3,64}\)|transparent)$/i;

const NAMED_CSS_COLORS: Readonly<Record<string, string>> = Object.freeze({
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

function resolveColor(raw: unknown, fallback: string): string {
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

function resolveTheme(raw: unknown): ThemeTokens {
  const key = stripAccents(toStr(raw, 'dark')).toLowerCase();
  if (key === 'light' || key === 'claro' || key === 'day' || key === 'white') return THEMES.light;
  if (key === 'midnight' || key === 'meia-noite' || key === 'noite' || key === 'indigo') return THEMES.midnight;
  if (key === 'neon' || key === 'cyber' || key === 'cyberpunk' || key === 'synthwave') return THEMES.neon;
  if (key === 'terminal' || key === 'matrix' || key === 'hacker' || key === 'console' || key === 'retro') {
    return THEMES.terminal;
  }
  return THEMES.dark;
}

function withAlpha(hexOrCss: string, alpha: number): string {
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

function sanitizeFilename(raw: unknown, mode: string): string {
  const base = toStr(raw, mode || 'canvas')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.png$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'canvas'}.png`;
}

function formatCompactNumber(value: number, unit = ''): string {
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

function computeNiceScale(minVal: number, maxVal: number, targetTicks = 5): {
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

function setFont(ctx: SKRSContext2D, size: number, weight: 400 | 700 = 400, theme?: ThemeTokens): void {
  const family = theme?.fontFamily ?? FONT_FAMILY;
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
}

function wrapText(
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

  return lines.slice(0, maxLines).map((line, idx) => {
    if (ctx.measureText(line).width <= safeMaxW) return line;
    let cut = line;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > safeMaxW) {
      cut = cut.slice(0, -1);
    }
    return idx === maxLines - 1 || cut.length < line.length ? `${cut}…` : cut;
  });
}

function drawRoundedRectPath(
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

function createLinearGradientFromColors(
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

function drawBackground(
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

function drawHeader(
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

function drawLegend(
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

function drawArrowhead(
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

const CHART_TYPE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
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

const MODE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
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

function normalizeChartType(raw: unknown): string | undefined {
  const key = stripAccents(toStr(raw)).toLowerCase().replace(/[\s-]+/g, '_');
  if (!key) return undefined;
  return CHART_TYPE_ALIASES[key];
}

function normalizeDiagramDirection(raw: unknown): string {
  const key = stripAccents(toStr(raw, 'LR')).toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'timeline' || key === 'linha_do_tempo' || key === 'cronologia' || key === 'roadmap' || key === 'milestones') {
    return 'TIMELINE';
  }
  if (key === 'radial' || key === 'mindmap' || key === 'circle' || key === 'star') return 'RADIAL';
  if (key === 'grid' || key === 'grade' || key === 'matrix') return 'GRID';
  if (key === 'td' || key === 'tb' || key === 'vertical' || key === 'top_down' || key === 'down') return 'TD';
  return 'LR';
}

function normalizeCanvasArgs(rawArgs: Record<string, unknown>): {
  mode: string;
  args: Record<string, unknown>;
} {
  const args: Record<string, unknown> = { ...rawArgs };

  // Flatten nested mode container if LLM wrapped payload (e.g. { chart: { ... } })
  const nestedContainers: ReadonlyArray<readonly [string, string]> = [
    ['chart', 'chart'],
    ['diagram', 'diagram'],
    ['table', 'table'],
    ['card', 'card'],
    ['math_plot', 'math_plot'],
    ['mathPlot', 'math_plot'],
    ['freeform', 'freeform'],
  ];
  let nestedModeHint = '';
  for (const [key, targetMode] of nestedContainers) {
    const val = args[key];
    if (isRecord(val)) {
      nestedModeHint = nestedModeHint || targetMode;
      for (const [k, v] of Object.entries(val)) {
        if (args[k] === undefined) args[k] = v;
      }
    } else if (Array.isArray(val) && val.length > 0) {
      nestedModeHint = nestedModeHint || targetMode;
      if (targetMode === 'freeform' && args.ops === undefined) args.ops = val;
      else if (targetMode === 'math_plot' && args.functions === undefined) args.functions = val;
      else if (targetMode === 'diagram' && args.nodes === undefined) args.nodes = val;
      else if (targetMode === 'chart' && args.data === undefined) args.data = val;
    }
  }

  // Common top-level aliases
  if (args.background === undefined && args.bg !== undefined) args.background = args.bg;
  if (args.background === undefined && args.backgroundColor !== undefined) args.background = args.backgroundColor;
  if (args.accentColor === undefined && args.borderColor !== undefined) args.accentColor = args.borderColor;
  if (args.xMin === undefined && (args.x_min !== undefined || args.xmin !== undefined)) {
    args.xMin = args.x_min ?? args.xmin;
  }
  if (args.xMax === undefined && (args.x_max !== undefined || args.xmax !== undefined)) {
    args.xMax = args.x_max ?? args.xmax;
  }
  if (args.yMin === undefined && (args.y_min !== undefined || args.ymin !== undefined)) {
    args.yMin = args.y_min ?? args.ymin;
  }
  if (args.yMax === undefined && (args.y_max !== undefined || args.ymax !== undefined)) {
    args.yMax = args.y_max ?? args.ymax;
  }

  // Normalize freeform op container aliases
  if (args.ops === undefined) {
    const opSource = args.commands ?? args.shapes ?? args.elements ?? args.draw;
    if (Array.isArray(opSource)) args.ops = opSource;
  }

  // Normalize math_plot aliases
  if (args.functions === undefined) {
    if (Array.isArray(args.expressions)) {
      args.functions = args.expressions;
    } else if (Array.isArray(args.fns)) {
      args.functions = args.fns;
    } else if (Array.isArray(args.fn)) {
      args.functions = args.fn;
    } else if (typeof args.fn === 'string' && args.fn.trim()) {
      args.functions = [{ expr: args.fn.trim() }];
    } else if (typeof args.expression === 'string' && args.expression.trim()) {
      args.functions = [{ expr: args.expression.trim() }];
    }
  }

  // Normalize table aliases
  if (args.headers === undefined && Array.isArray(args.columns)) {
    const colAligns: string[] = [];
    const colKeys: string[] = [];
    const colHeaders: string[] = [];
    let hasObjectCols = false;
    for (const col of args.columns) {
      if (isRecord(col)) {
        hasObjectCols = true;
        const lbl = toStr(col.label ?? col.title ?? col.name ?? col.header ?? col.key);
        colHeaders.push(lbl);
        colKeys.push(toStr(col.key ?? col.field ?? lbl));
        if (typeof col.align === 'string') colAligns.push(col.align);
      } else {
        const lbl = toStr(col);
        colHeaders.push(lbl);
        colKeys.push(lbl);
      }
    }
    args.headers = colHeaders;
    if (args.align === undefined && colAligns.length > 0) args.align = colAligns;
    if (hasObjectCols && Array.isArray(args.rows)) {
      args.rows = args.rows.map((r) =>
        isRecord(r) ? colKeys.map((k) => toStr(r[k])) : r,
      );
    }
  }

  // Normalize card aliases
  if (args.stats === undefined) {
    const statSource = args.metrics ?? args.kpis;
    if (Array.isArray(statSource)) args.stats = statSource;
  }
  if (args.bars === undefined && Array.isArray(args.progress)) {
    args.bars = args.progress;
  }
  if (args.body === undefined) {
    const bodySource = args.description ?? args.text ?? args.content;
    if (typeof bodySource === 'string' && bodySource.trim()) args.body = bodySource;
  }

  // Normalize chart aliases
  if (args.datasets === undefined && Array.isArray(args.series)) {
    args.datasets = args.series;
  }

  // Determine mode from explicit mode / type / kind aliases
  const rawModeInput = toStr(args.mode ?? args.kind ?? args.type, '');
  const rawModeKey = stripAccents(rawModeInput).toLowerCase().replace(/[\s-]+/g, '_');

  let mode = '';
  if (rawModeKey) {
    if (CHART_TYPE_ALIASES[rawModeKey]) {
      mode = 'chart';
      if (args.chartType === undefined) args.chartType = CHART_TYPE_ALIASES[rawModeKey];
    } else if (MODE_ALIASES[rawModeKey]) {
      mode = MODE_ALIASES[rawModeKey]!;
      if (
        (rawModeKey === 'timeline' ||
          rawModeKey === 'linha_do_tempo' ||
          rawModeKey === 'cronologia' ||
          rawModeKey === 'roadmap') &&
        args.direction === undefined &&
        args.layout === undefined
      ) {
        args.direction = 'timeline';
      } else if (rawModeKey === 'mindmap' && args.direction === undefined && args.layout === undefined) {
        args.direction = 'radial';
      }
    } else if (rawModeKey === 'plot') {
      mode = args.functions ? 'math_plot' : 'chart';
    } else {
      // Preserve unknown explicit `mode` if no inference hints override it
      if (args.mode !== undefined) mode = rawModeKey;
    }
  }

  // Normalize chartType aliases if provided
  if (args.chartType !== undefined) {
    const normalizedCT = normalizeChartType(args.chartType);
    if (normalizedCT) args.chartType = normalizedCT;
  } else if (args.type !== undefined) {
    const normalizedCT = normalizeChartType(args.type);
    if (normalizedCT) args.chartType = normalizedCT;
  }

  // Normalize diagram aliases (steps/milestones/edges/links)
  const hasDiagramNodes =
    Array.isArray(args.nodes) ||
    Array.isArray(args.steps) ||
    Array.isArray(args.milestones) ||
    Array.isArray(args.edges) ||
    Array.isArray(args.links) ||
    Array.isArray(args.connections);

  const itemsLookLikeDiagram =
    Array.isArray(args.items) &&
    args.items.length > 0 &&
    (args.layout !== undefined ||
      args.direction !== undefined ||
      args.edges !== undefined ||
      args.items.every(
        (it) =>
          typeof it === 'string' ||
          (isRecord(it) && (it.date !== undefined || it.time !== undefined || it.id !== undefined || it.sublabel !== undefined || it.value === undefined)),
      ));

  const itemsLookLikeChart =
    Array.isArray(args.items) &&
    args.items.length > 0 &&
    !itemsLookLikeDiagram &&
    args.items.some((it) => isRecord(it) && (toOptNum(it.value ?? it.y) !== undefined));

  // Auto-infer mode if not yet determined
  if (!mode) {
    if (nestedModeHint) {
      mode = nestedModeHint;
    } else if (
      Array.isArray(args.ops) &&
      args.ops.length > 0 &&
      !args.data &&
      !args.datasets &&
      !args.values &&
      !hasDiagramNodes &&
      !args.headers &&
      !args.rows
    ) {
      mode = 'freeform';
    } else if (hasDiagramNodes || itemsLookLikeDiagram) {
      mode = 'diagram';
    } else if (Array.isArray(args.functions) && args.functions.length > 0) {
      mode = 'math_plot';
    } else if (Array.isArray(args.headers) || Array.isArray(args.rows)) {
      mode = 'table';
    } else if (
      Array.isArray(args.stats) ||
      Array.isArray(args.bars) ||
      Array.isArray(args.sections) ||
      Array.isArray(args.bullets) ||
      Array.isArray(args.pairs) ||
      Array.isArray(args.fields) ||
      isRecord(args.pairs)
    ) {
      mode = 'card';
    } else if (
      Array.isArray(args.labels) ||
      Array.isArray(args.datasets) ||
      Array.isArray(args.values) ||
      args.data !== undefined ||
      itemsLookLikeChart ||
      args.chartType !== undefined
    ) {
      mode = 'chart';
    } else if (args.badge !== undefined || args.body !== undefined) {
      mode = 'card';
    } else {
      mode = 'chart';
    }
  }

  // Mode-specific final normalization
  if (mode === 'diagram') {
    if (args.nodes === undefined) {
      const src = args.steps ?? args.milestones ?? args.items;
      if (Array.isArray(src)) {
        args.nodes = src;
        if (args.milestones !== undefined && args.direction === undefined && args.layout === undefined) {
          args.direction = 'timeline';
        }
      }
    }
    if (args.edges === undefined) {
      const edgeSrc = args.links ?? args.connections;
      if (Array.isArray(edgeSrc)) args.edges = edgeSrc;
    }
  } else if (mode === 'chart') {
    if (args.data === undefined && itemsLookLikeChart) {
      args.data = args.items;
    }
  } else if (mode === 'table') {
    if (args.rows === undefined && Array.isArray(args.data)) {
      args.rows = args.data;
    }
  } else if (mode === 'card') {
    if (args.bullets === undefined && Array.isArray(args.items) && args.items.every((x) => typeof x === 'string')) {
      args.bullets = args.items;
    }
    if (args.pairs === undefined && (Array.isArray(args.fields) || isRecord(args.fields))) {
      args.pairs = args.fields;
    }
  }

  return { mode, args };
}

// ---------------------------------------------------------------------------
// 1. CHART MODE
// ---------------------------------------------------------------------------

type ChartSeries = {
  readonly label: string;
  readonly values: readonly number[];
  readonly color: string;
};

type ScatterPoint = {
  readonly x: number;
  readonly y: number;
  readonly label?: string;
  readonly color: string;
};

function parseChartInput(args: Record<string, unknown>, palette: readonly string[]): {
  chartType: string;
  labels: string[];
  datasets: ChartSeries[];
  pointColors: string[];
  scatterPoints: ScatterPoint[];
} {
  const chartType = normalizeChartType(args.chartType ?? args.type) ?? toStr(args.chartType ?? args.type, 'bar').toLowerCase();
  const labels: string[] = [];
  const datasets: ChartSeries[] = [];
  const pointColors: string[] = [];
  const scatterPoints: ScatterPoint[] = [];

  if (Array.isArray(args.labels)) {
    for (const lbl of args.labels.slice(0, MAX_POINTS)) {
      labels.push(toStr(lbl, ''));
    }
  }

  if (Array.isArray(args.datasets) && args.datasets.length > 0) {
    args.datasets.slice(0, 8).forEach((rawDs, idx) => {
      if (Array.isArray(rawDs)) {
        const values = rawDs.slice(0, MAX_POINTS).map((v) => toNum(v, 0));
        datasets.push({
          label: `Série ${idx + 1}`,
          values,
          color: palette[idx % palette.length]!,
        });
        return;
      }
      if (!isRecord(rawDs)) return;
      const rawVals = Array.isArray(rawDs.values)
        ? rawDs.values
        : Array.isArray(rawDs.data)
          ? rawDs.data
          : Array.isArray(rawDs.points)
            ? rawDs.points
            : undefined;
      if (!rawVals) return;
      const values = rawVals.slice(0, MAX_POINTS).map((v) => {
        if (isRecord(v)) return toNum(v.value ?? v.y, 0);
        return toNum(v, 0);
      });
      const color = resolveColor(
        rawDs.color ?? rawDs.backgroundColor ?? rawDs.bg ?? rawDs.borderColor,
        palette[idx % palette.length]!,
      );
      datasets.push({
        label: toStr(rawDs.label ?? rawDs.name ?? rawDs.title, `Série ${idx + 1}`),
        values,
        color,
      });
    });
    const maxLen = Math.max(0, ...datasets.map((d) => d.values.length));
    while (labels.length < maxLen) labels.push(`${labels.length + 1}`);
  } else if (Array.isArray(args.values) && args.values.length > 0) {
    const values = args.values.slice(0, MAX_POINTS).map((v) => toNum(v, 0));
    while (labels.length < values.length) labels.push(`${labels.length + 1}`);
    values.forEach((_, idx) => pointColors.push(palette[idx % palette.length]!));
    datasets.push({
      label: toStr(args.seriesLabel, ''),
      values,
      color: resolveColor(args.color ?? args.accentColor, palette[0]!),
    });
  } else if (Array.isArray(args.data) && args.data.length > 0) {
    const values: number[] = [];
    const hadPresetLabels = labels.length > 0;
    args.data.slice(0, MAX_POINTS).forEach((entry, idx) => {
      if (typeof entry === 'number' || typeof entry === 'string') {
        const num = toOptNum(entry);
        if (num === undefined) return;
        if (!hadPresetLabels) labels.push(`${idx + 1}`);
        values.push(num);
        pointColors.push(palette[idx % palette.length]!);
        return;
      }
      if (!isRecord(entry)) return;
      const fallbackColor = palette[idx % palette.length]!;
      const color = resolveColor(entry.color ?? entry.bg ?? entry.backgroundColor, fallbackColor);
      if (chartType === 'scatter') {
        const px = toNum(entry.x, idx);
        const py = toNum(entry.y ?? entry.value, 0);
        const lbl = toStr(entry.label ?? entry.name, '');
        scatterPoints.push({ x: px, y: py, ...(lbl ? { label: lbl } : {}), color });
        return;
      }
      if (!hadPresetLabels) {
        labels.push(toStr(entry.label ?? entry.name ?? entry.x ?? entry.category ?? entry.key, `${idx + 1}`));
      }
      values.push(toNum(entry.value ?? entry.y ?? entry.count ?? entry.total ?? entry.amount, 0));
      pointColors.push(color);
    });
    while (labels.length < values.length) labels.push(`${labels.length + 1}`);
    if (values.length > 0) {
      datasets.push({
        label: toStr(args.seriesLabel, ''),
        values,
        color: resolveColor(args.color ?? args.accentColor, palette[0]!),
      });
    }
  } else if (isRecord(args.data)) {
    const entries = Object.entries(args.data).slice(0, MAX_POINTS);
    const values: number[] = [];
    entries.forEach(([k, v], idx) => {
      const num = toOptNum(v);
      if (num === undefined) return;
      labels.push(k);
      values.push(num);
      pointColors.push(palette[idx % palette.length]!);
    });
    if (values.length > 0) {
      datasets.push({
        label: toStr(args.seriesLabel, ''),
        values,
        color: resolveColor(args.color ?? args.accentColor, palette[0]!),
      });
    }
  }

  return { chartType, labels, datasets, pointColors, scatterPoints };
}

function renderChartMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const { chartType, labels, datasets, pointColors, scatterPoints } = parseChartInput(args, theme.palette);
  if (chartType === 'scatter' ? scatterPoints.length === 0 : datasets.length === 0 || labels.length === 0) {
    return 'Informe "data" ([{label, value}]) ou "labels" + "datasets" para gerar o gráfico.';
  }

  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const unit = toStr(args.unit);
  const xLabel = toStr(args.xLabel);
  const yLabel = toStr(args.yLabel);
  const showValues = args.showValues !== false;

  let topY = drawHeader(ctx, width, theme, title, subtitle);

  if (datasets.length > 1 || (datasets.length === 1 && datasets[0]!.label)) {
    topY = drawLegend(
      ctx,
      datasets.map((d) => ({ label: d.label, color: d.color })),
      44,
      topY - 6,
      width - 88,
      theme,
    );
  }

  if (chartType === 'pie' || chartType === 'donut') {
    const values = datasets[0]!.values.map((v) => Math.max(0, v));
    const total = values.reduce((acc, v) => acc + v, 0);
    if (total <= 0) return 'Valores do gráfico de pizza precisam somar mais que zero.';

    const areaH = height - topY - 36;
    const radius = Math.min(areaH * 0.42, width * 0.22, 200);
    const cx = Math.max(44 + radius + 14, width * 0.31);
    const cy = topY + areaH / 2;
    const innerR = chartType === 'donut' ? radius * 0.56 : 0;

    ctx.save();
    ctx.shadowColor = theme.shadow;
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.restore();

    let startAngle = -Math.PI / 2;
    for (let i = 0; i < values.length; i += 1) {
      const slice = (values[i]! / total) * Math.PI * 2;
      const endAngle = startAngle + slice;
      const color = pointColors[i] ?? theme.palette[i % theme.palette.length]!;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(startAngle) * innerR, cy + Math.sin(startAngle) * innerR);
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      if (innerR > 0) {
        ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
      } else {
        ctx.lineTo(cx, cy);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      startAngle = endAngle;
    }

    if (chartType === 'donut') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      setFont(ctx, 13, 400, theme);
      ctx.fillStyle = theme.muted;
      ctx.fillText('total', cx, cy - 14);
      setFont(ctx, 22, 700, theme);
      ctx.fillStyle = theme.text;
      const totalStr = wrapText(ctx, formatCompactNumber(total, unit), innerR * 1.75, 1)[0] ?? '';
      ctx.fillText(totalStr, cx, cy + 12);
    }

    const legendX = cx + radius + 40;
    const rightEdge = width - 36;
    const rowH = Math.min(34, Math.max(22, areaH / Math.max(1, labels.length)));
    let ly = cy - (labels.length * rowH) / 2 + rowH / 2;
    ctx.textBaseline = 'middle';

    for (let i = 0; i < labels.length; i += 1) {
      const color = pointColors[i] ?? theme.palette[i % theme.palette.length]!;
      const pct = ((values[i]! / total) * 100).toFixed(1).replace('.', ',');
      const valText = `${formatCompactNumber(values[i]!, unit)} (${pct}%)`;

      ctx.fillStyle = color;
      drawRoundedRectPath(ctx, legendX, ly - 6, 12, 12, 3);
      ctx.fill();

      setFont(ctx, 13, 400, theme);
      const valW = ctx.measureText(valText).width;
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(valText, rightEdge, ly);

      setFont(ctx, 14, 700, theme);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      const labelMaxW = Math.max(40, rightEdge - valW - (legendX + 20) - 12);
      const labelText = wrapText(ctx, labels[i]!, labelMaxW, 1)[0] ?? labels[i]!;
      ctx.fillText(labelText, legendX + 20, ly);
      ly += rowH;
    }
    return null;
  }

  if (chartType === 'radar') {
    const count = labels.length;
    if (count < 3) return 'Gráfico radar precisa de pelo menos 3 eixos.';
    const maxVal = Math.max(1, ...datasets.flatMap((d) => d.values));
    const scale = computeNiceScale(0, maxVal, 4);
    const areaH = height - topY - 40;
    const radius = Math.min(areaH * 0.37, width * 0.31, 200);
    const cx = width / 2;
    const cy = topY + areaH / 2 + 8;

    for (let level = 1; level <= 4; level += 1) {
      const r = (radius * level) / 4;
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    setFont(ctx, 13, 700, theme);
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
      const ex = cx + Math.cos(ang) * radius;
      const ey = cy + Math.sin(ang) * radius;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.stroke();

      const lx = cx + Math.cos(ang) * (radius + 18);
      const ly = cy + Math.sin(ang) * (radius + 18);
      const align = Math.cos(ang) > 0.2 ? 'left' : Math.cos(ang) < -0.2 ? 'right' : 'center';
      const maxLblW =
        align === 'left'
          ? Math.max(50, width - lx - 16)
          : align === 'right'
            ? Math.max(50, lx - 16)
            : Math.max(80, width * 0.4);
      ctx.fillStyle = theme.text;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      const lbl = wrapText(ctx, labels[i]!, maxLblW, 1)[0] ?? labels[i]!;
      ctx.fillText(lbl, lx, ly);
    }

    for (const ds of datasets) {
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        const val = clamp(ds.values[i] ?? 0, 0, scale.max);
        const r = (val / scale.max) * radius;
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / count;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = withAlpha(ds.color, 0.24);
      ctx.fill();
      ctx.strokeStyle = ds.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    return null;
  }

  if (chartType === 'scatter') {
    const xs = scatterPoints.map((p) => p.x);
    const ys = scatterPoints.map((p) => p.y);
    const xScale = computeNiceScale(Math.min(...xs), Math.max(...xs), 5);
    const yScale = computeNiceScale(Math.min(...ys), Math.max(...ys), 5);

    setFont(ctx, 12, 400, theme);
    const maxYTickW = Math.max(...yScale.ticks.map((t) => ctx.measureText(formatCompactNumber(t, unit)).width));
    const padLeft = clamp(Math.ceil(maxYTickW) + (yLabel ? 42 : 26), 68, 132);
    const padRight = 44;
    const padBottom = xLabel ? 72 : 52;
    const plotX = padLeft;
    const plotY = topY + 6;
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = Math.max(120, height - plotY - padBottom);

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = theme.muted;

    for (const tick of yScale.ticks) {
      const py = plotY + plotH - ((tick - yScale.min) / (yScale.max - yScale.min)) * plotH;
      ctx.beginPath();
      ctx.moveTo(plotX, py);
      ctx.lineTo(plotX + plotW, py);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatCompactNumber(tick, unit), plotX - 10, py);
    }
    for (const tick of xScale.ticks) {
      const px = plotX + ((tick - xScale.min) / (xScale.max - xScale.min)) * plotW;
      ctx.beginPath();
      ctx.moveTo(px, plotY);
      ctx.lineTo(px, plotY + plotH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatCompactNumber(tick), px, plotY + plotH + 10);
    }

    for (const p of scatterPoints) {
      const px = plotX + ((p.x - xScale.min) / (xScale.max - xScale.min)) * plotW;
      const py = plotY + plotH - ((p.y - yScale.min) / (yScale.max - yScale.min)) * plotH;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = withAlpha(p.color, 0.88);
      ctx.fill();
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (p.label) {
        setFont(ctx, 11, 700, theme);
        ctx.fillStyle = theme.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const shortLbl = wrapText(ctx, p.label, 96, 1)[0] ?? p.label;
        ctx.fillText(shortLbl, clamp(px, plotX + 20, plotX + plotW - 20), Math.max(plotY + 14, py - 9));
      }
    }
    return null;
  }

  if (chartType === 'horizontal_bar') {
    const allValues = datasets.flatMap((d) => d.values);
    const scale = computeNiceScale(Math.min(0, ...allValues), Math.max(0, ...allValues), 5);
    const padLeft = Math.min(210, Math.max(116, width * 0.24));
    const padRight = showValues ? 74 : 44;
    const padBottom = xLabel ? 72 : 52;
    const plotX = padLeft;
    const plotY = topY + 6;
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = Math.max(120, height - plotY - padBottom);
    const zeroX = plotX + ((0 - scale.min) / (scale.max - scale.min)) * plotW;

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    setFont(ctx, 12, 400, theme);
    for (const tick of scale.ticks) {
      const px = plotX + ((tick - scale.min) / (scale.max - scale.min)) * plotW;
      ctx.beginPath();
      ctx.moveTo(px, plotY);
      ctx.lineTo(px, plotY + plotH);
      ctx.strokeStyle = tick === 0 ? theme.axis : theme.grid;
      ctx.lineWidth = tick === 0 ? 1.5 : 1;
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatCompactNumber(tick, unit), px, plotY + plotH + 10);
    }

    const groupH = plotH / labels.length;
    const barGap = 4;
    const innerH = groupH * 0.72;
    const barH = Math.max(8, (innerH - barGap * (datasets.length - 1)) / datasets.length);

    for (let i = 0; i < labels.length; i += 1) {
      const groupTop = plotY + i * groupH + (groupH - innerH) / 2;
      setFont(ctx, 13, 700, theme);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const lbl = wrapText(ctx, labels[i]!, padLeft - 24, 1)[0] ?? labels[i]!;
      ctx.fillText(lbl, plotX - 12, plotY + i * groupH + groupH / 2);

      for (let d = 0; d < datasets.length; d += 1) {
        const val = datasets[d]!.values[i] ?? 0;
        const valX = plotX + ((val - scale.min) / (scale.max - scale.min)) * plotW;
        const bx = Math.min(zeroX, valX);
        const bw = Math.max(2, Math.abs(valX - zeroX));
        const by = groupTop + d * (barH + barGap);
        const color = datasets.length === 1 ? (pointColors[i] ?? datasets[0]!.color) : datasets[d]!.color;

        const grad = ctx.createLinearGradient(bx, by, bx + bw, by);
        grad.addColorStop(0, withAlpha(color, 0.82));
        grad.addColorStop(1, color);
        drawRoundedRectPath(ctx, bx, by, bw, barH, Math.min(6, barH / 2));
        ctx.fillStyle = grad;
        ctx.fill();

        if (showValues && labels.length <= 16) {
          setFont(ctx, 12, 700, theme);
          ctx.fillStyle = theme.text;
          ctx.textAlign = val >= 0 ? 'left' : 'right';
          ctx.textBaseline = 'middle';
          const textX = val >= 0 ? Math.min(width - 14, bx + bw + 8) : Math.max(plotX + 6, bx - 8);
          ctx.fillText(formatCompactNumber(val, unit), textX, by + barH / 2);
        }
      }
    }
    return null;
  }

  // Vertical bar / line / area
  const allValues = datasets.flatMap((d) => d.values);
  const minCandidate = chartType === 'bar' ? Math.min(0, ...allValues) : Math.min(...allValues);
  const maxCandidate = Math.max(0, ...allValues);
  const scale = computeNiceScale(minCandidate, maxCandidate, 5);

  setFont(ctx, 12, 400, theme);
  const maxYTickW = Math.max(...scale.ticks.map((t) => ctx.measureText(formatCompactNumber(t, unit)).width));
  const padLeft = clamp(Math.ceil(maxYTickW) + (yLabel ? 42 : 26), 68, 132);
  const padRight = 44;
  const hasLongXLabels = labels.some((l) => ctx.measureText(l).width > Math.max(64, (width - padLeft - padRight) / Math.max(1, labels.length) - 8));
  const padBottom = (xLabel ? 72 : 52) + (hasLongXLabels ? 14 : 0);
  const plotX = padLeft;
  const plotY = topY + 6;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = Math.max(120, height - plotY - padBottom);

  const yOf = (v: number): number =>
    plotY + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;

  // Grid & Y ticks
  setFont(ctx, 12, 400, theme);
  for (const tick of scale.ticks) {
    const py = yOf(tick);
    ctx.beginPath();
    ctx.moveTo(plotX, py);
    ctx.lineTo(plotX + plotW, py);
    ctx.strokeStyle = tick === 0 ? theme.axis : theme.grid;
    ctx.lineWidth = tick === 0 ? 1.5 : 1;
    ctx.stroke();

    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatCompactNumber(tick, unit), plotX - 10, py);
  }

  // Axis labels
  if (yLabel) {
    ctx.save();
    ctx.translate(18, plotY + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    setFont(ctx, 12, 700, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wrapText(ctx, yLabel, plotH, 1)[0] ?? yLabel, 0, 0);
    ctx.restore();
  }
  if (xLabel) {
    setFont(ctx, 12, 700, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(wrapText(ctx, xLabel, plotW, 1)[0] ?? xLabel, plotX + plotW / 2, height - 10);
  }

  const slotW = plotW / labels.length;

  // X tick labels (wrapped up to 2 lines when long to prevent clipping/overlap)
  const skipStep = Math.max(1, Math.ceil(labels.length / Math.max(1, Math.floor(plotW / 68))));
  setFont(ctx, 12, 400, theme);
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const maxLabelW = Math.max(46, slotW * skipStep - 10);
  for (let i = 0; i < labels.length; i += skipStep) {
    const cx = chartType === 'bar'
      ? plotX + i * slotW + slotW / 2
      : labels.length === 1
        ? plotX + plotW / 2
        : plotX + (i / (labels.length - 1)) * plotW;
    const xLines = wrapText(ctx, labels[i]!, maxLabelW, hasLongXLabels ? 2 : 1);
    xLines.forEach((ln, idx) => {
      ctx.fillText(ln, cx, plotY + plotH + 10 + idx * 14);
    });
  }

  if (chartType === 'line' || chartType === 'area') {
    const xOf = (i: number): number =>
      labels.length === 1 ? plotX + plotW / 2 : plotX + (i / (labels.length - 1)) * plotW;

    for (const ds of datasets) {
      const pts = ds.values.map((v, i) => ({ x: xOf(i), y: yOf(v), v }));
      if (pts.length === 0) continue;

      if (chartType === 'area') {
        const grad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
        grad.addColorStop(0, withAlpha(ds.color, 0.34));
        grad.addColorStop(1, withAlpha(ds.color, 0.02));
        ctx.beginPath();
        ctx.moveTo(pts[0]!.x, yOf(Math.max(scale.min, 0)));
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(pts[pts.length - 1]!.x, yOf(Math.max(scale.min, 0)));
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = ds.color;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      if (pts.length <= 24) {
        for (const p of pts) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = ds.color;
          ctx.fill();
          ctx.strokeStyle = theme.bg;
          ctx.lineWidth = 2;
          ctx.stroke();

          if (showValues && datasets.length === 1 && pts.length <= 12) {
            setFont(ctx, 11, 700, theme);
            ctx.fillStyle = theme.text;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(formatCompactNumber(p.v, unit), p.x, p.y - 8);
          }
        }
      }
    }
    return null;
  }

  // Vertical Bar chart
  const groupW = slotW * 0.72;
  const barGap = 4;
  const barW = Math.max(6, (groupW - barGap * (datasets.length - 1)) / datasets.length);
  const zeroY = yOf(0);

  for (let i = 0; i < labels.length; i += 1) {
    const groupLeft = plotX + i * slotW + (slotW - groupW) / 2;
    for (let d = 0; d < datasets.length; d += 1) {
      const val = datasets[d]!.values[i] ?? 0;
      const py = yOf(val);
      const bx = groupLeft + d * (barW + barGap);
      const by = Math.min(zeroY, py);
      const bh = Math.max(2, Math.abs(zeroY - py));
      const color = datasets.length === 1 ? (pointColors[i] ?? datasets[0]!.color) : datasets[d]!.color;

      const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, color);
      grad.addColorStop(1, withAlpha(color, 0.72));
      drawRoundedRectPath(ctx, bx, by, barW, bh, Math.min(7, barW / 2));
      ctx.fillStyle = grad;
      ctx.fill();

      if (showValues && labels.length * datasets.length <= 18) {
        setFont(ctx, 12, 700, theme);
        ctx.fillStyle = theme.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = val >= 0 ? 'bottom' : 'top';
        ctx.fillText(formatCompactNumber(val, unit), bx + barW / 2, val >= 0 ? by - 6 : by + bh + 6);
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 2. DIAGRAM MODE (flowcharts, architectures, mindmaps, graphs, timelines)
// ---------------------------------------------------------------------------

type DiagramNode = {
  readonly id: string;
  readonly label: string;
  readonly sublabel: string;
  readonly date: string;
  readonly shape: 'rounded' | 'rect' | 'pill' | 'diamond' | 'circle' | 'cylinder';
  readonly color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  readonly explicitX?: number;
  readonly explicitY?: number;
};

type DiagramEdge = {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly dashed: boolean;
  readonly bidirectional: boolean;
  readonly color?: string;
};

function renderTimelineDiagram(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  topY: number,
  theme: ThemeTokens,
  nodes: readonly DiagramNode[],
): void {
  const padX = 44;
  const padBottom = 34;
  const areaW = Math.max(240, width - padX * 2);
  const areaH = Math.max(220, height - topY - padBottom);
  const railY = topY + areaH * 0.5;
  const n = nodes.length;

  // Compute guaranteed non-overlapping card width for alternating above/below layout
  const rawMaxW = n <= 2
    ? Math.min(270, areaW * 0.44)
    : (2 * areaW - 16 * (n - 1)) / (n + 1);
  const cardW = clamp(Math.floor(rawMaxW), 108, 250);
  const cardH = clamp(Math.floor(areaH * 0.34), 76, 128);
  const stemH = clamp(Math.floor(areaH * 0.08), 18, 30);

  const railStart = n === 1 ? padX + areaW / 2 : padX + cardW / 2;
  const railEnd = n === 1 ? padX + areaW / 2 : width - padX - cardW / 2;
  const trackLeft = Math.max(padX, railStart - 24);
  const trackRight = Math.min(width - padX, railEnd + 24);

  // Horizontal timeline rail with gradient
  const railGrad = ctx.createLinearGradient(trackLeft, railY, trackRight, railY);
  railGrad.addColorStop(0, nodes[0]!.color);
  railGrad.addColorStop(1, nodes[n - 1]!.color);
  ctx.save();
  drawRoundedRectPath(ctx, trackLeft, railY - 2.5, Math.max(24, trackRight - trackLeft), 5, 2.5);
  ctx.fillStyle = railGrad;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.restore();
  drawArrowhead(ctx, trackRight + 4, railY, 0, 10, nodes[n - 1]!.color);

  for (let i = 0; i < n; i += 1) {
    const node = nodes[i]!;
    const nx = n === 1 ? railStart : railStart + (i / (n - 1)) * (railEnd - railStart);
    const isTop = i % 2 === 0;
    const cardLeft = clamp(nx - cardW / 2, padX, width - padX - cardW);
    const cardTop = isTop
      ? clamp(railY - stemH - cardH, topY, railY - cardH - 12)
      : clamp(railY + stemH, railY + 12, height - padBottom - cardH);

    // Connector stem
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(nx, railY);
    ctx.lineTo(nx, isTop ? cardTop + cardH : cardTop);
    ctx.strokeStyle = withAlpha(node.color, 0.72);
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.restore();

    // Milestone node on rail
    ctx.save();
    ctx.beginPath();
    ctx.arc(nx, railY, 13, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(node.color, 0.22);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(nx, railY, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = node.color;
    ctx.fill();
    ctx.strokeStyle = theme.bg;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Date / step pill on the opposite side of the rail
    const pillText = node.date || String(i + 1).padStart(2, '0');
    setFont(ctx, 11, 700, theme);
    const shortPill = wrapText(ctx, pillText, Math.min(cardW, 130), 1)[0] ?? pillText;
    const pillW = clamp(ctx.measureText(shortPill).width + 18, 32, Math.min(cardW, 140));
    const pillH = 22;
    const pillX = clamp(nx - pillW / 2, padX, width - padX - pillW);
    const pillY = isTop ? railY + 18 : railY - 18 - pillH;
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fillStyle = withAlpha(node.color, 0.18);
    ctx.fill();
    ctx.strokeStyle = withAlpha(node.color, 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = node.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortPill, pillX + pillW / 2, pillY + pillH / 2);

    // Milestone card
    ctx.save();
    ctx.shadowColor = theme.shadow;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    drawRoundedRectPath(ctx, cardLeft, cardTop, cardW, cardH, 12);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Top accent bar inside card
    drawRoundedRectPath(ctx, cardLeft + 12, cardTop, cardW - 24, 3.5, 2);
    ctx.fillStyle = node.color;
    ctx.fill();

    // Card text
    const textX = cardLeft + 14;
    const textMaxW = cardW - 28;
    let ty = cardTop + 14;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    setFont(ctx, cardW < 150 ? 12 : 14, 700, theme);
    ctx.fillStyle = theme.text;
    const titleLines = wrapText(ctx, node.label, textMaxW, 2);
    const titleStep = cardW < 150 ? 16 : 18;
    for (const line of titleLines) {
      ctx.fillText(line, textX, ty);
      ty += titleStep;
    }

    if (node.sublabel && ty < cardTop + cardH - 16) {
      setFont(ctx, cardW < 150 ? 10 : 12, 400, theme);
      ctx.fillStyle = theme.muted;
      const maxSubLines = cardTop + cardH - ty >= 34 ? 2 : 1;
      const subLines = wrapText(ctx, node.sublabel, textMaxW, maxSubLines);
      for (const line of subLines) {
        if (ty > cardTop + cardH - 14) break;
        ctx.fillText(line, textX, ty + 2);
        ty += cardW < 150 ? 13 : 15;
      }
    }
  }
}

function renderDiagramMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  if (!Array.isArray(args.nodes) || args.nodes.length === 0) {
    return 'Informe "nodes" ([{id, label}]) para gerar o diagrama.';
  }

  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const direction = normalizeDiagramDirection(args.direction ?? args.layout);
  const topY = drawHeader(ctx, width, theme, title, subtitle);

  const nodes: DiagramNode[] = [];
  const nodeMap = new Map<string, DiagramNode>();

  args.nodes.slice(0, MAX_NODES).forEach((raw, idx) => {
    const colorFallback = theme.palette[idx % theme.palette.length]!;
    if (typeof raw === 'string' && raw.trim()) {
      const id = `n${idx + 1}`;
      const label = raw.trim();
      setFont(ctx, 15, 700, theme);
      const labelW = ctx.measureText(label).width;
      const node: DiagramNode = {
        id,
        label,
        sublabel: '',
        date: '',
        shape: 'rounded',
        color: colorFallback,
        x: 0,
        y: 0,
        w: clamp(labelW + 42, 124, 230),
        h: 54,
      };
      nodes.push(node);
      nodeMap.set(id, node);
      return;
    }
    if (!isRecord(raw)) return;
    const id = toStr(raw.id, `n${idx + 1}`);
    const label = toStr(raw.label ?? raw.name ?? raw.title ?? raw.text, id);
    const sublabel = toStr(raw.sublabel ?? raw.subtitle ?? raw.description ?? raw.desc ?? raw.detail);
    const date = toStr(raw.date ?? raw.time ?? raw.year ?? raw.period ?? raw.badge ?? raw.tag);
    const rawShape = toStr(raw.shape, 'rounded').toLowerCase();
    const shape: DiagramNode['shape'] =
      rawShape === 'rect' ||
      rawShape === 'pill' ||
      rawShape === 'diamond' ||
      rawShape === 'circle' ||
      rawShape === 'cylinder'
        ? rawShape
        : 'rounded';
    const color = resolveColor(raw.color ?? raw.borderColor ?? raw.bg ?? raw.background, colorFallback);

    setFont(ctx, 15, 700, theme);
    const labelW = ctx.measureText(label).width;
    setFont(ctx, 12, 400, theme);
    const subW = sublabel ? ctx.measureText(sublabel).width : 0;
    const defaultW = shape === 'circle'
      ? clamp(Math.max(labelW, subW) + 34, 84, 136)
      : shape === 'diamond'
        ? clamp(Math.max(labelW, subW) + 64, 130, 210)
        : clamp(Math.max(labelW, subW) + 42, 124, 230);
    const defaultH = shape === 'circle'
      ? defaultW
      : shape === 'diamond'
        ? clamp(defaultW * 0.62, 82, 128)
        : sublabel
          ? 70
          : 54;

    const expX = toOptNum(raw.x);
    const expY = toOptNum(raw.y);
    const node: DiagramNode = {
      id,
      label,
      sublabel,
      date,
      shape,
      color,
      x: 0,
      y: 0,
      w: toNum(raw.width, defaultW),
      h: toNum(raw.height, defaultH),
      ...(expX !== undefined ? { explicitX: expX } : {}),
      ...(expY !== undefined ? { explicitY: expY } : {}),
    };
    nodes.push(node);
    nodeMap.set(id, node);
  });

  if (nodes.length === 0) return 'Nenhum nó válido encontrado em "nodes".';

  if (direction === 'TIMELINE') {
    renderTimelineDiagram(ctx, width, height, topY, theme, nodes);
    return null;
  }

  const edges: DiagramEdge[] = [];
  if (Array.isArray(args.edges)) {
    for (const raw of args.edges.slice(0, MAX_EDGES)) {
      if (!isRecord(raw)) continue;
      const from = toStr(raw.from ?? raw.source);
      const to = toStr(raw.to ?? raw.target);
      if (!from || !to || !nodeMap.has(from) || !nodeMap.has(to)) continue;
      const rawColorStr = raw.color ?? raw.borderColor;
      const rawColor = typeof rawColorStr === 'string' && rawColorStr.trim() ? resolveColor(rawColorStr, theme.axis) : undefined;
      edges.push({
        from,
        to,
        label: toStr(raw.label ?? raw.text),
        dashed: toStr(raw.style).toLowerCase() === 'dashed' || raw.dashed === true,
        bidirectional: raw.bidirectional === true,
        ...(rawColor ? { color: rawColor } : {}),
      });
    }
  } else if (Array.isArray(args.steps) && nodes.length > 1) {
    // Auto-connect sequential steps when caller supplied `steps` without explicit `edges`
    for (let i = 0; i < nodes.length - 1; i += 1) {
      edges.push({
        from: nodes[i]!.id,
        to: nodes[i + 1]!.id,
        label: '',
        dashed: false,
        bidirectional: false,
      });
    }
  }

  // Auto-layout
  const padX = 52;
  const padBottom = 42;
  const areaW = Math.max(200, width - padX * 2);
  const areaH = Math.max(180, height - topY - padBottom);

  if (direction === 'RADIAL') {
    const center = nodes[0]!;
    center.x = padX + areaW / 2;
    center.y = topY + areaH / 2;
    const orbitCount = Math.max(1, nodes.length - 1);
    const rx = Math.max(100, areaW * 0.36);
    const ry = Math.max(90, areaH * 0.36);
    for (let i = 1; i < nodes.length; i += 1) {
      const ang = -Math.PI / 2 + ((i - 1) * Math.PI * 2) / orbitCount;
      nodes[i]!.x = center.x + Math.cos(ang) * rx;
      nodes[i]!.y = center.y + Math.sin(ang) * ry;
    }
  } else if (direction === 'GRID') {
    const cols = Math.ceil(Math.sqrt(nodes.length));
    const rows = Math.ceil(nodes.length / cols);
    for (let i = 0; i < nodes.length; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      nodes[i]!.x = padX + ((col + 0.5) / cols) * areaW;
      nodes[i]!.y = topY + ((row + 0.5) / rows) * areaH;
    }
  } else {
    // Topological layering for LR / TD
    const inDeg = new Map<string, number>();
    const outMap = new Map<string, string[]>();
    for (const n of nodes) {
      inDeg.set(n.id, 0);
      outMap.set(n.id, []);
    }
    for (const e of edges) {
      if (e.from === e.to) continue;
      outMap.get(e.from)?.push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
    }

    const layerOf = new Map<string, number>();
    const queue: string[] = [];
    for (const n of nodes) {
      if ((inDeg.get(n.id) ?? 0) === 0) {
        layerOf.set(n.id, 0);
        queue.push(n.id);
      }
    }
    if (queue.length === 0) {
      layerOf.set(nodes[0]!.id, 0);
      queue.push(nodes[0]!.id);
    }

    let head = 0;
    while (head < queue.length && head < nodes.length * 4) {
      const u = queue[head++]!;
      const uLayer = layerOf.get(u) ?? 0;
      for (const v of outMap.get(u) ?? []) {
        if (!layerOf.has(v)) {
          layerOf.set(v, uLayer + 1);
          queue.push(v);
        }
      }
    }
    for (const n of nodes) {
      if (!layerOf.has(n.id)) layerOf.set(n.id, 0);
    }

    const layers = new Map<number, DiagramNode[]>();
    for (const n of nodes) {
      const l = layerOf.get(n.id) ?? 0;
      const bucket = layers.get(l) ?? [];
      bucket.push(n);
      layers.set(l, bucket);
    }
    const sortedLayerKeys = [...layers.keys()].sort((a, b) => a - b);
    const numLayers = Math.max(1, sortedLayerKeys.length);

    const isTD = direction === 'TD';
    sortedLayerKeys.forEach((layerKey, lIdx) => {
      const bucket = layers.get(layerKey)!;
      const count = bucket.length;
      bucket.forEach((node, nIdx) => {
        if (isTD) {
          const maxNodeW = (areaW - Math.max(0, count - 1) * 18) / count;
          if (node.w > maxNodeW && maxNodeW >= 90) node.w = maxNodeW;
          node.x = padX + ((nIdx + 0.5) / count) * areaW;
          node.y = numLayers === 1
            ? topY + areaH / 2
            : topY + node.h / 2 + 8 + (lIdx / (numLayers - 1)) * Math.max(10, areaH - node.h - 16);
        } else {
          const maxNodeW = (areaW - Math.max(0, numLayers - 1) * 36) / numLayers;
          if (node.w > maxNodeW && maxNodeW >= 96) node.w = maxNodeW;
          node.x = numLayers === 1
            ? padX + areaW / 2
            : padX + node.w / 2 + 6 + (lIdx / (numLayers - 1)) * Math.max(10, areaW - node.w - 12);
          node.y = topY + ((nIdx + 0.5) / count) * areaH;
        }
      });
    });
  }

  // Apply explicit coordinates when supplied
  for (const n of nodes) {
    if (n.explicitX !== undefined) {
      n.x = n.explicitX <= 1 && n.explicitX >= 0 ? padX + n.explicitX * areaW : n.explicitX;
    }
    if (n.explicitY !== undefined) {
      n.y = n.explicitY <= 1 && n.explicitY >= 0 ? topY + n.explicitY * areaH : n.explicitY;
    }
  }

  // Draw edges underneath nodes
  for (const edge of edges) {
    const a = nodeMap.get(edge.from)!;
    const b = nodeMap.get(edge.to)!;
    if (a === b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const anchorOffset = (node: DiagramNode, dirX: number, dirY: number): { x: number; y: number } => {
      if (node.shape === 'circle') {
        const r = Math.min(node.w, node.h) / 2 + 3;
        return { x: node.x + dirX * r, y: node.y + dirY * r };
      }
      const hw = node.w / 2 + 3;
      const hh = node.h / 2 + 3;
      const tx = Math.abs(dirX) > 1e-4 ? hw / Math.abs(dirX) : Number.POSITIVE_INFINITY;
      const ty = Math.abs(dirY) > 1e-4 ? hh / Math.abs(dirY) : Number.POSITIVE_INFINITY;
      const t = Math.min(tx, ty);
      return { x: node.x + dirX * t, y: node.y + dirY * t };
    };

    const start = anchorOffset(a, ux, uy);
    const end = anchorOffset(b, -ux, -uy);
    const strokeColor = edge.color ?? theme.axis;

    const hasReverse = edges.some((other) => other.from === edge.to && other.to === edge.from);
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const curveOffset = hasReverse ? 24 : 0;
    const ctrlX = midX - uy * curveOffset;
    const ctrlY = midY + ux * curveOffset;

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
    if (edge.dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    if (curveOffset !== 0) {
      ctx.quadraticCurveTo(ctrlX, ctrlY, end.x, end.y);
    } else {
      ctx.lineTo(end.x, end.y);
    }
    ctx.stroke();
    ctx.restore();

    const endAngle = Math.atan2(end.y - ctrlY, end.x - ctrlX);
    drawArrowhead(ctx, end.x, end.y, endAngle, 10, strokeColor);
    if (edge.bidirectional) {
      const startAngle = Math.atan2(start.y - ctrlY, start.x - ctrlX);
      drawArrowhead(ctx, start.x, start.y, startAngle, 10, strokeColor);
    }

    if (edge.label) {
      const lx = curveOffset !== 0 ? 0.25 * start.x + 0.5 * ctrlX + 0.25 * end.x : midX;
      const ly = curveOffset !== 0 ? 0.25 * start.y + 0.5 * ctrlY + 0.25 * end.y : midY;
      setFont(ctx, 11, 700, theme);
      const shortEdgeLabel = wrapText(ctx, edge.label, 120, 1)[0] ?? edge.label;
      const tw = ctx.measureText(shortEdgeLabel).width;
      const pw = tw + 14;
      const ph = 20;
      drawRoundedRectPath(ctx, lx - pw / 2, ly - ph / 2, pw, ph, 10);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortEdgeLabel, lx, ly);
    }
  }

  // Draw nodes
  for (const node of nodes) {
    const left = node.x - node.w / 2;
    const top = node.y - node.h / 2;

    ctx.save();
    ctx.shadowColor = theme.shadow;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;

    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = node.color;
    ctx.lineWidth = 2.2;

    if (node.shape === 'circle') {
      const r = Math.min(node.w, node.h) / 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
    } else if (node.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(node.x, top);
      ctx.lineTo(left + node.w, node.y);
      ctx.lineTo(node.x, top + node.h);
      ctx.lineTo(left, node.y);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
    } else if (node.shape === 'cylinder') {
      const ry = Math.min(11, node.h * 0.2);
      ctx.beginPath();
      ctx.ellipse(node.x, top + ry, node.w / 2, ry, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(left + node.w, top + node.h - ry);
      ctx.ellipse(node.x, top + node.h - ry, node.w / 2, ry, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(node.x, top + ry, node.w / 2, ry, 0, 0, Math.PI);
      ctx.strokeStyle = withAlpha(node.color, 0.7);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      const r = node.shape === 'rect' ? 4 : node.shape === 'pill' ? node.h / 2 : 12;
      drawRoundedRectPath(ctx, left, top, node.w, node.h, r);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      if (node.shape === 'rounded' || node.shape === 'rect') {
        ctx.fillStyle = withAlpha(node.color, 0.14);
        drawRoundedRectPath(ctx, left + 1, top + 1, node.w - 2, node.h - 2, Math.max(2, r - 1));
        ctx.fill();
      }
    }
    ctx.restore();

    // Node typography
    const textMaxW = node.shape === 'diamond' ? node.w * 0.62 : node.w - 22;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 14, 700, theme);
    ctx.fillStyle = theme.text;
    const labelLines = wrapText(ctx, node.label, textMaxW, 2);

    if (node.sublabel) {
      const baseY = node.y - (labelLines.length === 2 ? 12 : 9);
      labelLines.forEach((line, idx) => {
        ctx.fillText(line, node.x, baseY + idx * 17);
      });
      setFont(ctx, 11, 400, theme);
      ctx.fillStyle = theme.muted;
      const sub = wrapText(ctx, node.sublabel, textMaxW, 1)[0] ?? node.sublabel;
      ctx.fillText(sub, node.x, node.y + (labelLines.length === 2 ? 18 : 13));
    } else {
      const totalH = labelLines.length * 18;
      const startY = node.y - totalH / 2 + 9;
      labelLines.forEach((line, idx) => {
        ctx.fillText(line, node.x, startY + idx * 18);
      });
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// 3. MATH PLOT MODE (safe y = f(x) using evaluateMath)
// ---------------------------------------------------------------------------

function substituteX(expr: string, x: number): string {
  const numStr = `(${x.toFixed(8)})`;
  return expr.replace(/(?<![a-zA-Z0-9_])x(?![a-zA-Z0-9_])/gi, numStr);
}

function renderMathPlotMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const rawFns = Array.isArray(args.functions)
    ? args.functions
    : Array.isArray(args.expressions)
      ? args.expressions.map((expr) => ({ expr }))
      : typeof args.expression === 'string'
        ? [{ expr: args.expression }]
        : [];

  const funcs: { readonly expr: string; readonly label: string; readonly color: string }[] = [];
  rawFns.slice(0, MAX_FUNCTIONS).forEach((entry, idx) => {
    const colorFallback = theme.palette[idx % theme.palette.length]!;
    if (typeof entry === 'string' && entry.trim()) {
      funcs.push({
        expr: entry.trim(),
        label: `f(x) = ${entry.trim()}`,
        color: colorFallback,
      });
      return;
    }
    if (!isRecord(entry)) return;
    const expr = toStr(entry.expr ?? entry.expression ?? entry.fn ?? entry.formula);
    if (!expr) return;
    funcs.push({
      expr,
      label: toStr(entry.label ?? entry.name, `y = ${expr}`),
      color: resolveColor(entry.color ?? entry.stroke, colorFallback),
    });
  });

  if (funcs.length === 0) {
    return 'Informe "functions" ([{expr: "sin(x)"}]) para plotar o gráfico matemático.';
  }

  const xMin = toNum(args.xMin, -10);
  const xMax = toNum(args.xMax, 10);
  if (xMax <= xMin) return 'xMax deve ser maior que xMin.';

  const samples = 240;
  const sampledSeries = funcs.map((fn) => {
    const pts: Array<{ x: number; y: number } | null> = [];
    for (let i = 0; i <= samples; i += 1) {
      const x = xMin + (i / samples) * (xMax - xMin);
      try {
        const res = evaluateMath(substituteX(fn.expr, x));
        if (Number.isFinite(res.value) && Math.abs(res.value) < 1e7) {
          pts.push({ x, y: res.value });
        } else {
          pts.push(null);
        }
      } catch {
        pts.push(null);
      }
    }
    return { fn, pts };
  });

  const validYs = sampledSeries
    .flatMap((s) => s.pts)
    .filter((p): p is { x: number; y: number } => p !== null)
    .map((p) => p.y);
  if (validYs.length === 0) {
    return 'Não consegui avaliar nenhuma função no intervalo informado.';
  }

  const sortedYs = [...validYs].sort((a, b) => a - b);
  const p05 = sortedYs[Math.floor(sortedYs.length * 0.02)]!;
  const p95 = sortedYs[Math.floor(sortedYs.length * 0.98)]!;
  const autoYMin = toOptNum(args.yMin) ?? p05;
  const autoYMax = toOptNum(args.yMax) ?? p95;
  const xScale = computeNiceScale(xMin, xMax, 6);
  const yScale = computeNiceScale(autoYMin, autoYMax, 5);

  const title = toStr(args.title, 'Gráfico de função');
  const subtitle = toStr(args.subtitle);
  let topY = drawHeader(ctx, width, theme, title, subtitle);
  topY = drawLegend(
    ctx,
    funcs.map((f) => ({ label: f.label, color: f.color })),
    44,
    topY - 6,
    width - 88,
    theme,
  );

  setFont(ctx, 12, 400, theme);
  const maxYTickW = Math.max(...yScale.ticks.map((t) => ctx.measureText(formatCompactNumber(t)).width));
  const plotX = clamp(Math.ceil(maxYTickW) + 26, 68, 120);
  const plotY = topY + 6;
  const plotW = Math.max(120, width - plotX - 40);
  const plotH = Math.max(120, height - plotY - 52);

  const xOf = (x: number): number => plotX + ((x - xMin) / (xMax - xMin)) * plotW;
  const yOf = (y: number): number => plotY + plotH - ((y - yScale.min) / (yScale.max - yScale.min)) * plotH;

  // Grid & axes
  setFont(ctx, 12, 400, theme);
  for (const tick of yScale.ticks) {
    const py = yOf(tick);
    ctx.beginPath();
    ctx.moveTo(plotX, py);
    ctx.lineTo(plotX + plotW, py);
    ctx.strokeStyle = tick === 0 ? theme.axis : theme.grid;
    ctx.lineWidth = tick === 0 ? 1.8 : 1;
    ctx.stroke();
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatCompactNumber(tick), plotX - 10, py);
  }
  for (const tick of xScale.ticks) {
    if (tick < xMin - 1e-9 || tick > xMax + 1e-9) continue;
    const px = xOf(tick);
    ctx.beginPath();
    ctx.moveTo(px, plotY);
    ctx.lineTo(px, plotY + plotH);
    ctx.strokeStyle = tick === 0 ? theme.axis : theme.grid;
    ctx.lineWidth = tick === 0 ? 1.8 : 1;
    ctx.stroke();
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatCompactNumber(tick), px, plotY + plotH + 10);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotX, plotY, plotW, plotH);
  ctx.clip();

  const yJumpLimit = (yScale.max - yScale.min) * 0.75;
  for (const series of sampledSeries) {
    ctx.beginPath();
    ctx.strokeStyle = series.fn.color;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    let penDown = false;
    let prevY = 0;

    for (const pt of series.pts) {
      if (!pt || (penDown && Math.abs(pt.y - prevY) > yJumpLimit)) {
        penDown = false;
        continue;
      }
      const px = xOf(pt.x);
      const py = yOf(pt.y);
      if (!penDown) {
        ctx.moveTo(px, py);
        penDown = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevY = pt.y;
    }
    ctx.stroke();
  }

  ctx.restore();
  return null;
}

// ---------------------------------------------------------------------------
// 4. TABLE MODE
// ---------------------------------------------------------------------------

function extractTableData(args: Record<string, unknown>): {
  headers: string[];
  rows: string[][];
} {
  let headers = Array.isArray(args.headers)
    ? args.headers.slice(0, MAX_TABLE_COLS).map((h) => toStr(h))
    : [];

  let rows: string[][] = [];
  if (Array.isArray(args.rows)) {
    const sliced = args.rows.slice(0, MAX_TABLE_ROWS);
    const hasObjectRows = sliced.some((r) => isRecord(r));
    if (hasObjectRows && headers.length === 0) {
      const firstObj = sliced.find(isRecord);
      if (firstObj) headers = Object.keys(firstObj).slice(0, MAX_TABLE_COLS);
    }
    rows = sliced
      .map((r) => {
        if (Array.isArray(r)) return r.slice(0, MAX_TABLE_COLS).map((cell) => toStr(cell));
        if (isRecord(r)) {
          return headers.length > 0
            ? headers.map((h) => toStr(r[h]))
            : Object.values(r).slice(0, MAX_TABLE_COLS).map((cell) => toStr(cell));
        }
        return null;
      })
      .filter((r): r is string[] => r !== null);
  }
  return { headers, rows };
}

function computeTableLayout(
  ctx: SKRSContext2D,
  width: number,
  theme: ThemeTokens,
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): {
  colCount: number;
  colWidths: number[];
  headerH: number;
  rowHeights: number[];
  wrappedRows: string[][][];
  tableW: number;
  tableH: number;
} {
  const padX = 44;
  const tableW = Math.max(160, width - padX * 2);
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 0);
  const weights = new Array<number>(colCount).fill(64);

  setFont(ctx, 14, 700, theme);
  for (let c = 0; c < colCount; c += 1) {
    if (headers[c]) weights[c] = Math.max(weights[c]!, Math.min(280, ctx.measureText(headers[c]!).width + 28));
  }
  setFont(ctx, 14, 400, theme);
  for (const row of rows) {
    for (let c = 0; c < colCount; c += 1) {
      if (row[c]) weights[c] = Math.max(weights[c]!, Math.min(340, ctx.measureText(row[c]!).width + 28));
    }
  }
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const colWidths = weights.map((w) => (w / weightSum) * tableW);

  const headerH = headers.length > 0 ? 44 : 0;
  const wrappedRows: string[][][] = [];
  const rowHeights: number[] = [];

  setFont(ctx, 14, 400, theme);
  for (const row of rows) {
    const rowWrapped: string[][] = [];
    let maxLines = 1;
    for (let c = 0; c < colCount; c += 1) {
      const cellMaxW = Math.max(30, colWidths[c]! - 24);
      const lines = wrapText(ctx, row[c] ?? '', cellMaxW, 2);
      rowWrapped.push(lines);
      if (lines.length > maxLines) maxLines = lines.length;
    }
    wrappedRows.push(rowWrapped);
    rowHeights.push(maxLines > 1 ? 56 : 40);
  }

  const tableH = headerH + rowHeights.reduce((acc, h) => acc + h, 0);
  return { colCount, colWidths, headerH, rowHeights, wrappedRows, tableW, tableH };
}

function renderTableMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const { headers, rows } = extractTableData(args);
  if (headers.length === 0 && rows.length === 0) {
    return 'Informe "headers" e "rows" para gerar a tabela.';
  }

  const layout = computeTableLayout(ctx, width, theme, headers, rows);
  if (layout.colCount === 0) return 'A tabela precisa ter pelo menos 1 coluna.';

  const aligns: ('left' | 'center' | 'right')[] = Array.isArray(args.align)
    ? args.align.map((a) => (a === 'center' || a === 'right' ? a : 'left'))
    : [];
  const highlightSet = new Set<number>(
    Array.isArray(args.highlightRows)
      ? args.highlightRows
          .map((n) => toOptNum(n))
          .filter((n): n is number => n !== undefined && Number.isInteger(n))
      : [],
  );

  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const accent = resolveColor(args.accentColor ?? args.color, theme.palette[0]!);
  const topY = drawHeader(ctx, width, theme, title, subtitle);

  const padX = 44;
  const maxTableH = Math.max(80, height - topY - 32);
  // Scale rows down proportionally if explicit height is tighter than natural table height
  const naturalBodyH = layout.tableH - layout.headerH;
  const availBodyH = Math.max(40, maxTableH - layout.headerH);
  const rowScale = naturalBodyH > availBodyH && naturalBodyH > 0 ? availBodyH / naturalBodyH : 1;
  const scaledRowHeights = layout.rowHeights.map((h) => Math.max(26, Math.floor(h * rowScale)));
  const tableH = layout.headerH + scaledRowHeights.reduce((acc, h) => acc + h, 0);

  // Outer card with subtle elevation shadow
  ctx.save();
  ctx.shadowColor = theme.shadow;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  drawRoundedRectPath(ctx, padX, topY, layout.tableW, tableH, 14);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, padX, topY, layout.tableW, tableH, 14);
  ctx.clip();

  if (layout.headerH > 0) {
    ctx.fillStyle = withAlpha(accent, 0.22);
    ctx.fillRect(padX, topY, layout.tableW, layout.headerH);
    setFont(ctx, 14, 700, theme);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'middle';
    let cx = padX;
    for (let c = 0; c < layout.colCount; c += 1) {
      const cw = layout.colWidths[c]!;
      const align = aligns[c] ?? 'left';
      ctx.textAlign = align;
      const tx = align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 14 : cx + 14;
      const text = wrapText(ctx, headers[c] ?? '', cw - 24, 1)[0] ?? '';
      ctx.fillText(text, tx, topY + layout.headerH / 2);
      cx += cw;
    }
  }

  let curY = topY + layout.headerH;
  for (let r = 0; r < rows.length; r += 1) {
    const rh = scaledRowHeights[r]!;
    if (highlightSet.has(r)) {
      ctx.fillStyle = withAlpha(accent, 0.16);
      ctx.fillRect(padX, curY, layout.tableW, rh);
    } else if (r % 2 === 1) {
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fillRect(padX, curY, layout.tableW, rh);
    }

    ctx.beginPath();
    ctx.moveTo(padX, curY);
    ctx.lineTo(padX + layout.tableW, curY);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    setFont(ctx, rh < 32 ? 12 : 14, highlightSet.has(r) ? 700 : 400, theme);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'middle';
    let cx = padX;
    for (let c = 0; c < layout.colCount; c += 1) {
      const cw = layout.colWidths[c]!;
      const align = aligns[c] ?? 'left';
      ctx.textAlign = align;
      const tx = align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 14 : cx + 14;
      const lines = rh < 44
        ? [wrapText(ctx, rows[r]![c] ?? '', cw - 24, 1)[0] ?? '']
        : layout.wrappedRows[r]![c]!;
      if (lines.length === 1) {
        ctx.fillText(lines[0] ?? '', tx, curY + rh / 2);
      } else {
        const lineStep = 18;
        const startY = curY + rh / 2 - ((lines.length - 1) * lineStep) / 2;
        lines.forEach((ln, idx) => {
          ctx.fillText(ln, tx, startY + idx * lineStep);
        });
      }
      cx += cw;
    }
    curY += rh;
  }
  ctx.restore();

  drawRoundedRectPath(ctx, padX, topY, layout.tableW, tableH, 14);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  return null;
}

// ---------------------------------------------------------------------------
// 5. CARD / INFOGRAPHIC MODE
// ---------------------------------------------------------------------------

type CardPair = { readonly label: string; readonly value: string };
type CardSection = { readonly title: string; readonly text: string };

function extractCardContent(args: Record<string, unknown>): {
  title: string;
  subtitle: string;
  badge: string;
  body: string;
  footer: string;
  stats: Record<string, unknown>[];
  bars: Record<string, unknown>[];
  pairs: CardPair[];
  bullets: string[];
  sections: CardSection[];
} {
  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const badge = toStr(args.badge);
  const body = toStr(args.body ?? args.description);
  const footer = toStr(args.footer);
  const stats = Array.isArray(args.stats) ? args.stats.filter(isRecord).slice(0, 8) : [];
  const bars = Array.isArray(args.bars) ? args.bars.filter(isRecord).slice(0, 8) : [];

  const pairs: CardPair[] = [];
  if (Array.isArray(args.pairs)) {
    for (const p of args.pairs.slice(0, 12)) {
      if (!isRecord(p)) continue;
      const lbl = toStr(p.label ?? p.key ?? p.name);
      const val = toStr(p.value ?? p.val);
      if (lbl || val) pairs.push({ label: lbl, value: val });
    }
  } else if (isRecord(args.pairs)) {
    for (const [k, v] of Object.entries(args.pairs).slice(0, 12)) {
      pairs.push({ label: k, value: toStr(v) });
    }
  }

  const bullets: string[] = Array.isArray(args.bullets)
    ? args.bullets.slice(0, 12).map((b) => toStr(b)).filter(Boolean)
    : [];

  const sections: CardSection[] = [];
  if (Array.isArray(args.sections)) {
    for (const s of args.sections.slice(0, 6)) {
      if (typeof s === 'string' && s.trim()) {
        sections.push({ title: '', text: s.trim() });
        continue;
      }
      if (!isRecord(s)) continue;
      const sTitle = toStr(s.title ?? s.heading ?? s.label);
      const sText = Array.isArray(s.items)
        ? s.items.map((x) => `• ${toStr(x)}`).filter(Boolean).join('\n')
        : toStr(s.body ?? s.text ?? s.content);
      if (sTitle || sText) sections.push({ title: sTitle, text: sText });
    }
  }

  return { title, subtitle, badge, body, footer, stats, bars, pairs, bullets, sections };
}

function estimateCardHeight(
  ctx: SKRSContext2D,
  width: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): number {
  const c = extractCardContent(args);
  const pad = 36;
  const innerW = Math.max(120, width - (pad + 32) * 2);
  let y = pad + 26;

  if (c.badge) y += 38;
  if (c.title) {
    setFont(ctx, 28, 700, theme);
    y += wrapText(ctx, c.title, innerW, 2).length * 35;
  }
  if (c.subtitle) {
    setFont(ctx, 15, 400, theme);
    y += wrapText(ctx, c.subtitle, innerW, 2).length * 22;
  }
  y += 14;

  if (c.stats.length > 0) {
    const cols = Math.min(c.stats.length, 4);
    const rows = Math.ceil(c.stats.length / cols);
    y += rows * (88 + 14) + 6;
  }

  if (c.bars.length > 0) {
    y += c.bars.length * 44 + 4;
  }

  if (c.pairs.length > 0) {
    const pairRows = Math.ceil(c.pairs.length / 2);
    y += pairRows * 38 + 10;
  }

  if (c.bullets.length > 0) {
    setFont(ctx, 14, 400, theme);
    for (const b of c.bullets) {
      y += wrapText(ctx, b, innerW - 22, 2).length * 20 + 6;
    }
    y += 8;
  }

  if (c.sections.length > 0) {
    for (const sec of c.sections) {
      if (sec.title) y += 22;
      if (sec.text) {
        setFont(ctx, 14, 400, theme);
        y += wrapText(ctx, sec.text, innerW - 18, 4).length * 20;
      }
      y += 14;
    }
  }

  if (c.body) {
    setFont(ctx, 15, 400, theme);
    y += wrapText(ctx, c.body, innerW, 12).length * 22 + 8;
  }

  if (c.footer) y += 32;
  y += pad + 18;
  return clamp(Math.ceil(y), 480, MAX_DIM);
}

function renderCardMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const { title, subtitle, badge, body, footer, stats, bars, pairs, bullets, sections } = extractCardContent(args);
  const accent = resolveColor(args.accentColor ?? args.color, theme.palette[0]!);

  if (!title && !body && stats.length === 0 && bars.length === 0 && pairs.length === 0 && bullets.length === 0 && sections.length === 0) {
    return 'Informe pelo menos title, body, stats, bars, pairs, bullets ou sections para gerar o card.';
  }

  const pad = 36;
  ctx.save();
  ctx.shadowColor = theme.shadow;
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  drawRoundedRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, 18);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Top accent strip
  drawRoundedRectPath(ctx, pad + 24, pad, width - pad * 2 - 48, 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  let y = pad + 26;
  const innerX = pad + 32;
  const innerW = width - (pad + 32) * 2;
  const bottomSafe = height - pad - (footer ? 44 : 20);

  if (badge) {
    setFont(ctx, 12, 700, theme);
    const shortBadge = wrapText(ctx, badge, innerW - 24, 1)[0] ?? badge;
    const bw = ctx.measureText(shortBadge).width + 22;
    drawRoundedRectPath(ctx, innerX, y, bw, 26, 13);
    ctx.fillStyle = withAlpha(accent, 0.2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortBadge, innerX + 11, y + 13);
    y += 38;
  }

  if (title) {
    setFont(ctx, 28, 700, theme);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, title, innerW, 2)) {
      ctx.fillText(line, innerX, y);
      y += 35;
    }
  }
  if (subtitle) {
    setFont(ctx, 15, 400, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, subtitle, innerW, 2)) {
      ctx.fillText(line, innerX, y + 2);
      y += 22;
    }
  }
  y += 14;

  if (stats.length > 0) {
    const cols = Math.min(stats.length, 4);
    const rows = Math.ceil(stats.length / cols);
    const gap = 14;
    const tileW = (innerW - gap * (cols - 1)) / cols;
    const tileH = 88;
    for (let i = 0; i < stats.length; i += 1) {
      const s = stats[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = innerX + col * (tileW + gap);
      const ty = y + row * (tileH + gap);
      const sColor = resolveColor(s.color, accent);

      drawRoundedRectPath(ctx, tx, ty, tileW, tileH, 12);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      setFont(ctx, 12, 400, theme);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(wrapText(ctx, toStr(s.label ?? s.name ?? s.title), tileW - 24, 1)[0] ?? '', tx + 14, ty + 14);

      setFont(ctx, 24, 700, theme);
      ctx.fillStyle = sColor;
      const rawVal = s.value ?? s.val ?? s.number;
      const valStr = typeof rawVal === 'number' ? formatCompactNumber(rawVal) : toStr(rawVal);
      ctx.fillText(wrapText(ctx, valStr, tileW - 24, 1)[0] ?? '', tx + 14, ty + 36);

      const delta = toStr(s.delta ?? s.change ?? s.trend);
      if (delta) {
        setFont(ctx, 12, 700, theme);
        ctx.fillStyle = delta.startsWith('-') ? '#f43f5e' : '#34b878';
        ctx.fillText(wrapText(ctx, delta, tileW - 24, 1)[0] ?? delta, tx + 14, ty + 66);
      }
    }
    y += rows * (tileH + gap) + 6;
  }

  if (bars.length > 0) {
    for (let i = 0; i < bars.length; i += 1) {
      if (y > bottomSafe - 36) break;
      const b = bars[i]!;
      const bLabel = toStr(b.label ?? b.name, `Item ${i + 1}`);
      const val = toNum(b.value, 0);
      const max = Math.max(0.0001, toNum(b.max, 100));
      const pct = clamp(val / max, 0, 1);
      const bColor = resolveColor(b.color ?? b.fill, theme.palette[i % theme.palette.length]!);

      const valLabel = `${formatCompactNumber(val)} / ${formatCompactNumber(max)}`;
      setFont(ctx, 13, 700, theme);
      const valW = ctx.measureText(valLabel).width;
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(wrapText(ctx, bLabel, Math.max(60, innerW - valW - 14), 1)[0] ?? bLabel, innerX, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.muted;
      ctx.fillText(valLabel, innerX + innerW, y);

      y += 20;
      drawRoundedRectPath(ctx, innerX, y, innerW, 12, 6);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      if (pct > 0) {
        drawRoundedRectPath(ctx, innerX, y, Math.max(12, innerW * pct), 12, 6);
        ctx.fillStyle = bColor;
        ctx.fill();
      }
      y += 24;
    }
  }

  if (pairs.length > 0 && y < bottomSafe - 30) {
    const gap = 12;
    const colW = (innerW - gap) / 2;
    const rowH = 34;
    for (let i = 0; i < pairs.length; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const px = innerX + col * (colW + gap);
      const py = y + row * (rowH + 6);
      if (py + rowH > bottomSafe) break;

      drawRoundedRectPath(ctx, px, py, colW, rowH, 8);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      setFont(ctx, 12, 400, theme);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapText(ctx, pairs[i]!.label, colW * 0.48, 1)[0] ?? '', px + 12, py + rowH / 2);

      setFont(ctx, 13, 700, theme);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'right';
      ctx.fillText(wrapText(ctx, pairs[i]!.value, colW * 0.48, 1)[0] ?? '', px + colW - 12, py + rowH / 2);
    }
    const pairRows = Math.ceil(pairs.length / 2);
    y += pairRows * (rowH + 6) + 8;
  }

  if (bullets.length > 0 && y < bottomSafe - 20) {
    setFont(ctx, 14, 400, theme);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const item of bullets) {
      if (y > bottomSafe - 18) break;
      ctx.beginPath();
      ctx.arc(innerX + 6, y + 8, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = theme.text;
      const lines = wrapText(ctx, item, innerW - 22, 2);
      for (const ln of lines) {
        if (y > bottomSafe - 16) break;
        ctx.fillText(ln, innerX + 18, y);
        y += 20;
      }
      y += 6;
    }
    y += 6;
  }

  if (sections.length > 0 && y < bottomSafe - 24) {
    for (const sec of sections) {
      if (y > bottomSafe - 24) break;
      const secStartY = y;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (sec.title) {
        setFont(ctx, 14, 700, theme);
        ctx.fillStyle = accent;
        ctx.fillText(wrapText(ctx, sec.title, innerW - 18, 1)[0] ?? sec.title, innerX + 14, y);
        y += 21;
      }
      if (sec.text) {
        setFont(ctx, 14, 400, theme);
        ctx.fillStyle = theme.text;
        for (const ln of wrapText(ctx, sec.text, innerW - 18, 4)) {
          if (y > bottomSafe - 16) break;
          ctx.fillText(ln, innerX + 14, y);
          y += 20;
        }
      }
      // Left vertical accent rule for section
      drawRoundedRectPath(ctx, innerX, secStartY + 2, 3, Math.max(16, y - secStartY - 4), 1.5);
      ctx.fillStyle = withAlpha(accent, 0.7);
      ctx.fill();
      y += 12;
    }
  }

  if (body) {
    setFont(ctx, 15, 400, theme);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, body, innerW, 12)) {
      if (y > bottomSafe - 18) break;
      ctx.fillText(line, innerX, y);
      y += 22;
    }
  }

  if (footer) {
    setFont(ctx, 12, 400, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(wrapText(ctx, footer, innerW, 1)[0] ?? footer, innerX, height - pad - 18);
  }

  return null;
}

// ---------------------------------------------------------------------------
// 6. FREEFORM / OVERLAY OPS ENGINE (draw anything!)
// ---------------------------------------------------------------------------

function resolveOpFill(
  ctx: SKRSContext2D,
  op: Record<string, unknown>,
  fallbackBox: { x: number; y: number; w: number; h: number },
  theme: ThemeTokens,
): string | ReturnType<SKRSContext2D['createLinearGradient']> | undefined {
  const defaultColor = theme.palette[0]!;

  // 1. Explicit `gradient` property (array of colors or gradient object)
  if (Array.isArray(op.gradient) && op.gradient.length >= 2) {
    return createLinearGradientFromColors(ctx, fallbackBox, op.gradient, toNum(op.angle ?? op.gradientAngle, 135), defaultColor);
  }
  if (isRecord(op.gradient)) {
    const g = op.gradient;
    if (Array.isArray(g.colors) && g.colors.length >= 2) {
      return createLinearGradientFromColors(ctx, fallbackBox, g.colors, toNum(g.angle, 135), defaultColor);
    }
    const x0 = toNum(g.x0, fallbackBox.x);
    const y0 = toNum(g.y0, fallbackBox.y);
    const x1 = toNum(g.x1, fallbackBox.x + fallbackBox.w);
    const y1 = toNum(g.y1, fallbackBox.y + fallbackBox.h);
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    if (Array.isArray(g.stops) && g.stops.length >= 2) {
      for (const stop of g.stops) {
        if (!isRecord(stop)) continue;
        grad.addColorStop(clamp(toNum(stop.offset, 0), 0, 1), resolveColor(stop.color, defaultColor));
      }
    } else {
      grad.addColorStop(0, resolveColor(g.from, defaultColor));
      grad.addColorStop(1, resolveColor(g.to, theme.palette[1] ?? '#34b878'));
    }
    return grad;
  }

  // 2. `fill` as color array: `fill: ['#hex1', '#hex2']`
  const rawFill = op.fill ?? op.bg ?? op.backgroundColor;
  if (Array.isArray(rawFill) && rawFill.length >= 2) {
    return createLinearGradientFromColors(ctx, fallbackBox, rawFill, toNum(op.gradientAngle ?? op.angle, 135), defaultColor);
  }

  // 3. `fill` as gradient object: `fill: { gradient: ['#hex1', '#hex2'], angle? }` or `fill: { from, to }`
  if (isRecord(rawFill)) {
    if (Array.isArray(rawFill.gradient) && rawFill.gradient.length >= 2) {
      return createLinearGradientFromColors(ctx, fallbackBox, rawFill.gradient, toNum(rawFill.angle ?? op.angle, 135), defaultColor);
    }
    if (Array.isArray(rawFill.colors) && rawFill.colors.length >= 2) {
      return createLinearGradientFromColors(ctx, fallbackBox, rawFill.colors, toNum(rawFill.angle ?? op.angle, 135), defaultColor);
    }
    if (rawFill.from !== undefined || rawFill.to !== undefined) {
      return createLinearGradientFromColors(
        ctx,
        fallbackBox,
        [rawFill.from ?? defaultColor, rawFill.to ?? theme.palette[1] ?? '#34b878'],
        toNum(rawFill.angle ?? op.angle, 135),
        defaultColor,
      );
    }
  }

  if (rawFill !== undefined && rawFill !== null && rawFill !== '') {
    return resolveColor(rawFill, defaultColor);
  }
  if (!op.stroke && !op.borderColor && op.color !== undefined && op.color !== null && op.color !== '') {
    return resolveColor(op.color, defaultColor);
  }
  return undefined;
}

function normalizeOpKind(raw: Record<string, unknown>): string {
  const k = stripAccents(toStr(raw.op ?? raw.type ?? raw.kind ?? raw.shape)).toLowerCase().replace(/[\s-]+/g, '_');
  if (k === 'roundrect' || k === 'rounded_rect' || k === 'roundedrect' || k === 'box') return 'roundRect';
  if (k === 'progress_bar' || k === 'progressbar') return 'progress';
  if (k === 'pill' || k === 'tag' || k === 'chip') return 'badge';
  if (k === 'tri') return 'triangle';
  if (k === 'bezier' || k === 'quadratic' || k === 'quad') return 'curve';
  if (k === 'label') return 'text';
  if (k === 'dot' || k === 'point') return 'dot';
  return k;
}

function readPointPair(val: unknown): [number, number] | undefined {
  if (Array.isArray(val) && val.length >= 2) {
    const x = toOptNum(val[0]);
    const y = toOptNum(val[1]);
    if (x !== undefined && y !== undefined) return [x, y];
  } else if (isRecord(val)) {
    const x = toOptNum(val.x);
    const y = toOptNum(val.y);
    if (x !== undefined && y !== undefined) return [x, y];
  }
  return undefined;
}

function executeDrawOps(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  rawOps: readonly unknown[],
  startAutoY = 104,
): number {
  let executed = 0;
  let autoY = startAutoY;
  const primaryColor = theme.palette[0]!;

  for (const raw of rawOps.slice(0, MAX_OPS)) {
    if (!isRecord(raw)) continue;
    const kind = normalizeOpKind(raw);
    if (!kind) continue;

    ctx.save();
    const opacity = toOptNum(raw.opacity);
    if (opacity !== undefined) ctx.globalAlpha = clamp(opacity, 0, 1);

    if (isRecord(raw.shadow)) {
      ctx.shadowColor = resolveColor(raw.shadow.color, theme.shadow);
      ctx.shadowBlur = clamp(toNum(raw.shadow.blur, 10), 0, 64);
      ctx.shadowOffsetX = toNum(raw.shadow.offsetX, 0);
      ctx.shadowOffsetY = toNum(raw.shadow.offsetY, 4);
    }

    if (raw.dashed === true) {
      ctx.setLineDash([8, 5]);
    } else if (Array.isArray(raw.dash)) {
      const dash = raw.dash.map((d) => clamp(toNum(d, 4), 1, 64)).slice(0, 8);
      if (dash.length > 0) ctx.setLineDash(dash);
    }

    const strokeRaw = raw.stroke ?? raw.borderColor;

    if (kind === 'grid') {
      const spacing = clamp(toNum(raw.spacing, 32), 8, 256);
      const gx = toNum(raw.x, 0);
      const gy = toNum(raw.y, 0);
      const gw = toNum(raw.width, width);
      const gh = toNum(raw.height, height);
      const color = resolveColor(raw.color ?? raw.stroke, theme.grid);
      const style = toStr(raw.style, 'lines').toLowerCase();
      if (style === 'dots') {
        ctx.fillStyle = color;
        for (let x = gx; x <= gx + gw; x += spacing) {
          for (let y = gy; y <= gy + gh; y += spacing) {
            ctx.fillRect(x - 1, y - 1, 2, 2);
          }
        }
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 1), 0.5, 8);
        ctx.beginPath();
        for (let x = gx; x <= gx + gw; x += spacing) {
          ctx.moveTo(x, gy);
          ctx.lineTo(x, gy + gh);
        }
        for (let y = gy; y <= gy + gh; y += spacing) {
          ctx.moveTo(gx, y);
          ctx.lineTo(gx + gw, y);
        }
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'rect' || kind === 'roundRect') {
      const x = toNum(raw.x, 0);
      const y = toNum(raw.y, 0);
      const w = Math.max(1, toNum(raw.width ?? raw.w, 100));
      const h = Math.max(1, toNum(raw.height ?? raw.h, 60));
      const radius = toNum(raw.radius ?? raw.r, kind === 'roundRect' ? 12 : 0);
      drawRoundedRectPath(ctx, x, y, w, h, radius);
      const fill = resolveOpFill(ctx, raw, { x, y, w, h }, theme);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 2), 0.5, 48);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'circle' || kind === 'dot') {
      const x = toNum(raw.x ?? raw.cx, width / 2);
      const y = toNum(raw.y ?? raw.cy, height / 2);
      const r = Math.max(1, toNum(raw.radius ?? raw.r, kind === 'dot' ? 5 : 40));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      const fill = resolveOpFill(ctx, raw, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, theme);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 2), 0.5, 48);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'triangle') {
      let pts: Array<[number, number]> | null = null;
      if (Array.isArray(raw.points) && raw.points.length >= 3) {
        const parsed: Array<[number, number]> = [];
        for (const pt of raw.points.slice(0, 3)) {
          const pair = readPointPair(pt);
          if (pair) parsed.push(pair);
        }
        if (parsed.length === 3) pts = parsed;
      } else if (
        raw.x1 !== undefined &&
        raw.y1 !== undefined &&
        raw.x2 !== undefined &&
        raw.y2 !== undefined &&
        raw.x3 !== undefined &&
        raw.y3 !== undefined
      ) {
        pts = [
          [toNum(raw.x1, 0), toNum(raw.y1, 0)],
          [toNum(raw.x2, 100), toNum(raw.y2, 0)],
          [toNum(raw.x3, 50), toNum(raw.y3, 100)],
        ];
      }

      if (!pts) {
        const cx = toNum(raw.x ?? raw.cx, width / 2);
        const cy = toNum(raw.y ?? raw.cy, height / 2);
        const size = Math.max(4, toNum(raw.size ?? raw.radius ?? raw.r, 64));
        const tw = Math.max(4, toNum(raw.width ?? raw.w, size * 1.15));
        const th = Math.max(4, toNum(raw.height ?? raw.h, size));
        const dir = toStr(raw.direction, 'up').toLowerCase();
        const rotDeg = toOptNum(raw.rotation);
        const angle =
          rotDeg !== undefined
            ? (rotDeg * Math.PI) / 180
            : dir === 'down'
              ? Math.PI
              : dir === 'right'
                ? Math.PI / 2
                : dir === 'left'
                  ? -Math.PI / 2
                  : 0;
        const local: Array<[number, number]> = [
          [0, -th / 2],
          [tw / 2, th / 2],
          [-tw / 2, th / 2],
        ];
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        pts = local.map(([lx, ly]) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos]);
      }

      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const box = { x: minX, y: minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) };

      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      ctx.lineTo(pts[1]![0], pts[1]![1]);
      ctx.lineTo(pts[2]![0], pts[2]![1]);
      ctx.closePath();

      const fill = resolveOpFill(ctx, raw, box, theme) ?? (!strokeRaw ? primaryColor : undefined);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 2), 0.5, 48);
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'heart') {
      const cx = toNum(raw.x ?? raw.cx, width / 2);
      const cy = toNum(raw.y ?? raw.cy, height / 2);
      const size = clamp(toNum(raw.size ?? raw.radius ?? raw.r ?? raw.width, 64), 8, 600);
      const rot = (toNum(raw.rotation, 0) * Math.PI) / 180;
      const s = size / 2;

      ctx.translate(cx, cy);
      if (rot !== 0) ctx.rotate(rot);

      ctx.beginPath();
      ctx.moveTo(0, s * 0.85);
      ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.05, -s * 0.9, 0, -s * 0.28);
      ctx.bezierCurveTo(s * 1.05, -s * 0.9, s * 1.15, s * 0.15, 0, s * 0.85);
      ctx.closePath();

      const fill = resolveOpFill(ctx, raw, { x: -s, y: -s, w: size, h: size }, theme) ?? (!strokeRaw ? '#f43f5e' : undefined);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 2), 0.5, 32);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'star') {
      const x = toNum(raw.x ?? raw.cx, width / 2);
      const y = toNum(raw.y ?? raw.cy, height / 2);
      const outerR = Math.max(2, toNum(raw.radius ?? raw.r ?? raw.outerRadius, 20));
      const innerR = Math.max(1, toNum(raw.innerRadius, outerR * 0.45));
      const spikes = clamp(Math.trunc(toNum(raw.points ?? raw.spikes, 5)), 3, 16);
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i += 1) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const ang = -Math.PI / 2 + (i * Math.PI) / spikes;
        const px = x + Math.cos(ang) * rad;
        const py = y + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const fill = resolveOpFill(ctx, raw, { x: x - outerR, y: y - outerR, w: outerR * 2, h: outerR * 2 }, theme) ?? '#facc15';
      ctx.fillStyle = fill;
      ctx.fill();
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 1.5), 0.5, 24);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'ellipse') {
      const x = toNum(raw.x ?? raw.cx, width / 2);
      const y = toNum(raw.y ?? raw.cy, height / 2);
      const rx = Math.max(1, toNum(raw.rx ?? raw.radiusX, 60));
      const ry = Math.max(1, toNum(raw.ry ?? raw.radiusY, 40));
      const rot = (toNum(raw.rotation, 0) * Math.PI) / 180;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      const fill = resolveOpFill(ctx, raw, { x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 }, theme);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.lineWidth, 2), 0.5, 48);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'arc') {
      const x = toNum(raw.x ?? raw.cx, width / 2);
      const y = toNum(raw.y ?? raw.cy, height / 2);
      const r = Math.max(1, toNum(raw.radius ?? raw.r, 40));
      const isDeg = raw.degrees === true;
      const factor = isDeg ? Math.PI / 180 : 1;
      const start = toNum(raw.startAngle, 0) * factor;
      const end = toNum(raw.endAngle, isDeg ? 180 : Math.PI) * factor;
      ctx.beginPath();
      ctx.arc(x, y, r, start, end, raw.counterclockwise === true);
      const fill = resolveOpFill(ctx, raw, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, theme);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (strokeRaw || !fill) {
        ctx.strokeStyle = resolveColor(strokeRaw ?? raw.color, primaryColor);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.width, 3), 0.5, 48);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'line') {
      const fromPt = readPointPair(raw.from);
      const toPt = readPointPair(raw.to);
      const x1 = fromPt ? fromPt[0] : toNum(raw.x1, 0);
      const y1 = fromPt ? fromPt[1] : toNum(raw.y1, 0);
      const x2 = toPt ? toPt[0] : toNum(raw.x2, 100);
      const y2 = toPt ? toPt[1] : toNum(raw.y2, 100);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = resolveColor(raw.color ?? strokeRaw, theme.text);
      ctx.lineWidth = clamp(toNum(raw.width ?? raw.strokeWidth ?? raw.lineWidth, 2.5), 0.5, 48);
      ctx.lineCap = raw.cap === 'butt' || raw.cap === 'square' ? raw.cap : 'round';
      ctx.stroke();
      executed += 1;
    } else if (kind === 'curve') {
      const strokeColor = resolveColor(strokeRaw ?? raw.color, primaryColor);
      const lw = clamp(toNum(raw.width ?? raw.strokeWidth ?? raw.lineWidth, 3), 0.5, 48);
      let endPt: [number, number] | null = null;
      let ctrlBeforeEnd: [number, number] | null = null;

      ctx.beginPath();
      if (Array.isArray(raw.points) && raw.points.length >= 2) {
        const pts: Array<[number, number]> = [];
        for (const pt of raw.points.slice(0, 200)) {
          const pair = readPointPair(pt);
          if (pair) pts.push(pair);
        }
        if (pts.length >= 2) {
          ctx.moveTo(pts[0]![0], pts[0]![1]);
          if (pts.length === 2) {
            ctx.lineTo(pts[1]![0], pts[1]![1]);
            ctrlBeforeEnd = pts[0]!;
            endPt = pts[1]!;
          } else {
            for (let i = 1; i < pts.length - 1; i += 1) {
              const mx = (pts[i]![0] + pts[i + 1]![0]) / 2;
              const my = (pts[i]![1] + pts[i + 1]![1]) / 2;
              ctx.quadraticCurveTo(pts[i]![0], pts[i]![1], mx, my);
            }
            const last = pts[pts.length - 1]!;
            const prev = pts[pts.length - 2]!;
            ctx.lineTo(last[0], last[1]);
            ctrlBeforeEnd = prev;
            endPt = last;
          }
        }
      } else {
        const fromPt = readPointPair(raw.from);
        const toPt = readPointPair(raw.to);
        const x1 = fromPt ? fromPt[0] : toNum(raw.x1, 40);
        const y1 = fromPt ? fromPt[1] : toNum(raw.y1, height / 2);
        const x2 = toPt ? toPt[0] : toNum(raw.x2, width - 40);
        const y2 = toPt ? toPt[1] : toNum(raw.y2, height / 2);
        ctx.moveTo(x1, y1);
        const cx1 = toOptNum(raw.cx1 ?? raw.cp1x);
        const cy1 = toOptNum(raw.cy1 ?? raw.cp1y);
        const cx2 = toOptNum(raw.cx2 ?? raw.cp2x);
        const cy2 = toOptNum(raw.cy2 ?? raw.cp2y);
        if (cx1 !== undefined && cy1 !== undefined && cx2 !== undefined && cy2 !== undefined) {
          ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
          ctrlBeforeEnd = [cx2, cy2];
        } else {
          const cx = toNum(raw.cx ?? raw.cpx, (x1 + x2) / 2);
          const cy = toNum(raw.cy ?? raw.cpy, (y1 + y2) / 2 - 50);
          ctx.quadraticCurveTo(cx, cy, x2, y2);
          ctrlBeforeEnd = [cx, cy];
        }
        endPt = [x2, y2];
      }

      if (raw.closed === true) ctx.closePath();
      const fill = resolveOpFill(ctx, raw, { x: 0, y: 0, w: width, h: height }, theme);
      if (fill && raw.fill !== undefined) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      if (raw.arrow === true && endPt && ctrlBeforeEnd) {
        ctx.setLineDash([]);
        drawArrowhead(
          ctx,
          endPt[0],
          endPt[1],
          Math.atan2(endPt[1] - ctrlBeforeEnd[1], endPt[0] - ctrlBeforeEnd[0]),
          clamp(toNum(raw.headSize, 11), 6, 36),
          strokeColor,
        );
      }
      executed += 1;
    } else if (kind === 'arrow') {
      const fromPt = readPointPair(raw.from);
      const toPt = readPointPair(raw.to);
      const x1 = fromPt ? fromPt[0] : toNum(raw.x1, 0);
      const y1 = fromPt ? fromPt[1] : toNum(raw.y1, 0);
      const x2 = toPt ? toPt[0] : toNum(raw.x2, 100);
      const y2 = toPt ? toPt[1] : toNum(raw.y2, 100);
      const color = resolveColor(raw.color ?? strokeRaw, primaryColor);
      const lw = clamp(toNum(raw.width ?? raw.strokeWidth ?? raw.lineWidth, 2.5), 0.5, 32);
      const headSize = clamp(toNum(raw.headSize, 11), 6, 36);
      const curve = toNum(raw.curve, 0);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const ctrlX = (x1 + x2) / 2 - (dy / dist) * curve;
      const ctrlY = (y1 + y2) / 2 + (dx / dist) * curve;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      if (curve !== 0) ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
      else ctx.lineTo(x2, y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowhead(ctx, x2, y2, Math.atan2(y2 - ctrlY, x2 - ctrlX), headSize, color);
      if (raw.bidirectional === true) {
        drawArrowhead(ctx, x1, y1, Math.atan2(y1 - ctrlY, x1 - ctrlX), headSize, color);
      }

      const label = toStr(raw.label);
      if (label) {
        const lx = curve !== 0 ? 0.25 * x1 + 0.5 * ctrlX + 0.25 * x2 : (x1 + x2) / 2;
        const ly = curve !== 0 ? 0.25 * y1 + 0.5 * ctrlY + 0.25 * y2 : (y1 + y2) / 2;
        setFont(ctx, 12, 700, theme);
        ctx.fillStyle = theme.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, lx, ly - 6);
      }
      executed += 1;
    } else if (kind === 'polyline' || kind === 'polygon') {
      if (Array.isArray(raw.points) && raw.points.length >= 2) {
        const pts: Array<[number, number]> = [];
        for (const pt of raw.points.slice(0, 200)) {
          const pair = readPointPair(pt);
          if (pair) pts.push(pair);
        }
        if (pts.length >= 2) {
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const box = {
            x: minX,
            y: minY,
            w: Math.max(1, Math.max(...xs) - minX),
            h: Math.max(1, Math.max(...ys) - minY),
          };
          ctx.beginPath();
          pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          if (kind === 'polygon' || raw.closed === true) ctx.closePath();
          const fill = resolveOpFill(ctx, raw, box, theme);
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          if (strokeRaw || raw.color || !fill) {
            ctx.shadowBlur = 0;
            ctx.strokeStyle = resolveColor(strokeRaw ?? raw.color, primaryColor);
            ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.width, 2.5), 0.5, 48);
            ctx.lineJoin = 'round';
            ctx.stroke();
          }
          executed += 1;
        }
      }
    } else if (kind === 'path') {
      const d = toStr(raw.d ?? raw.path);
      if (d) {
        const path = new Path2D(d);
        const tx = toNum(raw.x, 0);
        const ty = toNum(raw.y, 0);
        const sc = clamp(toNum(raw.scale, 1), 0.05, 50);
        if (tx !== 0 || ty !== 0) ctx.translate(tx, ty);
        if (sc !== 1) ctx.scale(sc, sc);
        const fill = resolveOpFill(ctx, raw, { x: 0, y: 0, w: width, h: height }, theme);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill(path);
        }
        if (strokeRaw || raw.color || !fill) {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = resolveColor(strokeRaw ?? raw.color, primaryColor);
          ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.width, 2.5), 0.5, 48);
          ctx.stroke(path);
        }
        executed += 1;
      }
    } else if (kind === 'text') {
      const text = toStr(raw.text ?? raw.value ?? raw.label);
      if (text) {
        const size = clamp(toNum(raw.size ?? raw.fontSize, 18), 8, 180);
        const weight: 400 | 700 = raw.weight === 700 || raw.weight === 'bold' || raw.bold === true ? 700 : 400;
        const x = toNum(raw.x, 44);
        const explicitY = toOptNum(raw.y);
        const y = explicitY ?? autoY;
        const maxWidth = toNum(raw.maxWidth, Math.max(40, width - x - 36));
        const maxLines = clamp(Math.trunc(toNum(raw.maxLines, 6)), 1, 30);
        const lineHeight = size * clamp(toNum(raw.lineHeight, 1.35), 0.9, 2.5);
        setFont(ctx, size, weight, theme);
        ctx.fillStyle = resolveColor(raw.textColor ?? raw.color ?? raw.fill, theme.text);
        ctx.textAlign = raw.align === 'center' || raw.align === 'right' ? raw.align : 'left';
        ctx.textBaseline =
          raw.baseline === 'middle' || raw.baseline === 'bottom' || raw.baseline === 'alphabetic'
            ? raw.baseline
            : 'top';
        const lines = wrapText(ctx, text, maxWidth, maxLines);
        lines.forEach((line, idx) => {
          ctx.fillText(line, x, y + idx * lineHeight);
        });
        if (explicitY === undefined) {
          autoY = y + lines.length * lineHeight + 8;
        }
        executed += 1;
      }
    } else if (kind === 'badge') {
      const text = toStr(raw.text ?? raw.label ?? raw.value);
      if (text) {
        const size = clamp(toNum(raw.size ?? raw.fontSize, 13), 9, 48);
        const padX = clamp(toNum(raw.paddingX, 14), 6, 48);
        const h = Math.round(size * 1.9);
        setFont(ctx, size, 700, theme);
        const maxBadgeTextW = Math.max(40, width - 80 - padX * 2);
        const cleanText = wrapText(ctx, text, maxBadgeTextW, 1)[0] ?? text;
        const w = ctx.measureText(cleanText).width + padX * 2;
        const x = toNum(raw.x, 44);
        const explicitY = toOptNum(raw.y);
        const y = explicitY ?? autoY;
        const fill =
          resolveOpFill(ctx, { ...raw, color: undefined }, { x, y, w, h }, theme) ??
          withAlpha(primaryColor, 0.22);
        const textColor = resolveColor(raw.textColor ?? raw.color, theme.text);
        drawRoundedRectPath(ctx, x, y, w, h, toNum(raw.radius, h / 2));
        ctx.fillStyle = fill;
        ctx.fill();
        if (strokeRaw) {
          ctx.strokeStyle = resolveColor(strokeRaw, theme.border);
          ctx.lineWidth = clamp(toNum(raw.strokeWidth, 1.2), 0.5, 12);
          ctx.stroke();
        }
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cleanText, x + w / 2, y + h / 2);
        if (explicitY === undefined) autoY = y + h + 10;
        executed += 1;
      }
    } else if (kind === 'progress') {
      const x = toNum(raw.x, 44);
      const explicitY = toOptNum(raw.y);
      let y = explicitY ?? autoY;
      const w = Math.max(10, toNum(raw.width ?? raw.w, Math.min(360, width - x - 44)));
      const h = Math.max(4, toNum(raw.height ?? raw.h, 14));
      const val = toNum(raw.value, 50);
      const max = Math.max(0.0001, toNum(raw.max, 100));
      const pct = clamp(val / max, 0, 1);
      const r = toNum(raw.radius, h / 2);
      const label = toStr(raw.label);
      const showPercent = raw.showPercent === true;

      if (label || showPercent) {
        setFont(ctx, 13, 700, theme);
        ctx.textBaseline = 'top';
        if (label) {
          ctx.fillStyle = theme.text;
          ctx.textAlign = 'left';
          ctx.fillText(wrapText(ctx, label, w - 52, 1)[0] ?? label, x, y);
        }
        if (showPercent) {
          ctx.fillStyle = theme.muted;
          ctx.textAlign = 'right';
          ctx.fillText(`${Math.round(pct * 100)}%`, x + w, y);
        }
        y += 20;
      }

      drawRoundedRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = resolveColor(raw.background ?? raw.bg ?? raw.trackColor, theme.surfaceAlt);
      ctx.fill();
      if (pct > 0) {
        const fw = Math.max(h, w * pct);
        drawRoundedRectPath(ctx, x, y, fw, h, r);
        const fill =
          resolveOpFill(ctx, { ...raw, bg: undefined, backgroundColor: undefined }, { x, y, w: fw, h }, theme) ??
          primaryColor;
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (explicitY === undefined) autoY = y + h + 12;
      executed += 1;
    }

    ctx.restore();
  }

  return executed;
}

// ---------------------------------------------------------------------------
// PUBLIC TOOL DEFINITION
// ---------------------------------------------------------------------------

function resolveDimensions(
  mode: string,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): { width: number; height: number } {
  let defaultW = 960;
  let defaultH = 560;
  const hasExplicitHeight = toOptNum(args.height) !== undefined;

  if (mode === 'diagram') {
    defaultW = 1080;
    defaultH = 620;
  } else if (mode === 'table') {
    defaultW = 960;
    const width = clamp(Math.round(toNum(args.width, defaultW)), MIN_DIM, MAX_DIM);
    if (!hasExplicitHeight) {
      const { headers, rows } = extractTableData(args);
      if (headers.length > 0 || rows.length > 0) {
        const scratch = createCanvas(1, 1).getContext('2d');
        const layout = computeTableLayout(scratch, width, theme, headers, rows);
        const title = toStr(args.title);
        const subtitle = toStr(args.subtitle);
        let headerOffset = 36;
        if (title) {
          setFont(scratch, 25, 700, theme);
          headerOffset += wrapText(scratch, title, width - 88, 2).length * 32;
        }
        if (subtitle) {
          setFont(scratch, 14, 400, theme);
          headerOffset += wrapText(scratch, subtitle, width - 88, 2).length * 21;
        }
        if (title || subtitle) headerOffset += 18;
        defaultH = clamp(headerOffset + layout.tableH + 38, 320, MAX_DIM);
      } else {
        defaultH = 340;
      }
    } else {
      defaultH = 400;
    }
    return {
      width,
      height: clamp(Math.round(toNum(args.height, defaultH)), MIN_DIM, MAX_DIM),
    };
  } else if (mode === 'card') {
    defaultW = 860;
    const width = clamp(Math.round(toNum(args.width, defaultW)), MIN_DIM, MAX_DIM);
    if (!hasExplicitHeight) {
      const scratch = createCanvas(1, 1).getContext('2d');
      defaultH = estimateCardHeight(scratch, width, theme, args);
    } else {
      defaultH = 480;
    }
    return {
      width,
      height: clamp(Math.round(toNum(args.height, defaultH)), MIN_DIM, MAX_DIM),
    };
  } else if (mode === 'freeform') {
    defaultW = 800;
    defaultH = 600;
  }

  return {
    width: clamp(Math.round(toNum(args.width, defaultW)), MIN_DIM, MAX_DIM),
    height: clamp(Math.round(toNum(args.height, defaultH)), MIN_DIM, MAX_DIM),
  };
}

export async function renderCanvasImage(rawArgs: Record<string, unknown>): Promise<ToolResult> {
  ensureCanvasFonts();

  const { mode, args } = normalizeCanvasArgs(rawArgs);
  const theme = resolveTheme(args.theme);
  const { width, height } = resolveDimensions(mode, theme, args);

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  drawBackground(ctx, width, height, theme, args);

  let modeError: string | null = null;
  if (mode === 'chart') {
    modeError = renderChartMode(ctx, width, height, theme, args);
  } else if (mode === 'diagram') {
    modeError = renderDiagramMode(ctx, width, height, theme, args);
  } else if (mode === 'math_plot') {
    modeError = renderMathPlotMode(ctx, width, height, theme, args);
  } else if (mode === 'table') {
    modeError = renderTableMode(ctx, width, height, theme, args);
  } else if (mode === 'card') {
    modeError = renderCardMode(ctx, width, height, theme, args);
  } else if (mode === 'freeform') {
    const title = toStr(args.title);
    const subtitle = toStr(args.subtitle);
    const headerBottom = title || subtitle ? drawHeader(ctx, width, theme, title, subtitle) : 40;
    const ops = Array.isArray(args.ops) ? args.ops : [];
    const drawn = executeDrawOps(ctx, width, height, theme, ops, headerBottom);
    if (drawn === 0 && !title) {
      modeError =
        'Informe operações válidas em "ops" (rect, roundRect, circle, ellipse, triangle, star, heart, arc, line, arrow, curve, polyline, polygon, path, text, badge, progress_bar, grid).';
    }
  } else {
    return {
      ok: false,
      error: `Modo de canvas desconhecido: "${mode}". Use chart, diagram, math_plot, table, card ou freeform.`,
    };
  }

  if (modeError) {
    return { ok: false, error: modeError };
  }

  // Optional custom overlay ops on top of any preset mode
  if (mode !== 'freeform' && Array.isArray(args.ops) && args.ops.length > 0) {
    executeDrawOps(ctx, width, height, theme, args.ops, height - 92);
  }

  const png = new Uint8Array(await canvas.encode('png'));
  const filename = sanitizeFilename(args.filename ?? args.title, mode);

  return {
    ok: true,
    data: {
      rendered: true,
      mode,
      theme: theme.name,
      width,
      height,
      filename,
      bytes: png.byteLength,
    },
    files: [
      {
        name: filename,
        data: png,
        ...(toStr(args.title) ? { description: toStr(args.title) } : {}),
      },
    ],
  };
}

export const canvasTool: ToolDefinition = {
  name: 'render_canvas',
  schema: {
    type: 'function',
    function: {
      name: 'render_canvas',
      description:
        'Renderiza PNG via yuzuha/canvas: gráficos (chart: bar/horizontal_bar/line/area/pie/donut/radar/scatter), diagramas/timelines (diagram: LR/TD/radial/grid/timeline), plotagem y=f(x) (math_plot), tabelas (table), cards/KPIs (card) ou desenho 2D livre (freeform).',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            enum: ['chart', 'diagram', 'math_plot', 'table', 'card', 'freeform'],
            description: 'Modo (também inferido pelos dados).',
          },
          title: { type: 'string', description: 'Título.' },
          subtitle: { type: 'string', description: 'Subtítulo.' },
          theme: {
            type: 'string',
            enum: ['dark', 'light', 'midnight', 'neon', 'terminal'],
            description: 'Tema visual (padrão dark).',
          },
          width: { type: 'integer', description: 'Largura px (240-1600).' },
          height: { type: 'integer', description: 'Altura px (240-1600; auto em table/card).' },
          filename: { type: 'string', description: 'Nome do PNG.' },
          background: { type: 'string', description: 'Cor de fundo hex/css.' },
          chartType: {
            type: 'string',
            enum: ['bar', 'horizontal_bar', 'line', 'area', 'pie', 'donut', 'radar', 'scatter'],
            description: 'Tipo do gráfico (chart).',
          },
          data: {
            type: 'array',
            description: 'Pontos [{label, value, color?}] ou scatter [{x, y, label?}] (chart).',
            items: { type: 'object' },
          },
          labels: {
            type: 'array',
            description: 'Rótulos X para séries (chart).',
            items: { type: 'string' },
          },
          datasets: {
            type: 'array',
            description: 'Séries [{label, values: number[], color?}] (chart).',
            items: { type: 'object' },
          },
          unit: { type: 'string', description: 'Unidade (%, R$, ms, °C).' },
          xLabel: { type: 'string', description: 'Rótulo X.' },
          yLabel: { type: 'string', description: 'Rótulo Y.' },
          direction: {
            type: 'string',
            enum: ['LR', 'TD', 'radial', 'grid', 'timeline'],
            description: 'Layout do diagrama (diagram).',
          },
          nodes: {
            type: 'array',
            description: 'Nós [{id, label, sublabel?, date?, shape?, color?, x?, y?}] (diagram).',
            items: { type: 'object' },
          },
          edges: {
            type: 'array',
            description: 'Arestas [{from, to, label?, style?, bidirectional?, color?}] (diagram).',
            items: { type: 'object' },
          },
          functions: {
            type: 'array',
            description: 'Funções [{expr: "sin(x)", label?, color?}] (math_plot).',
            items: { type: 'object' },
          },
          xMin: { type: 'number', description: 'X mín (math_plot).' },
          xMax: { type: 'number', description: 'X máx (math_plot).' },
          yMin: { type: 'number', description: 'Y mín opcional (math_plot).' },
          yMax: { type: 'number', description: 'Y máx opcional (math_plot).' },
          headers: { type: 'array', description: 'Cabeçalhos (table).', items: { type: 'string' } },
          rows: { type: 'array', description: 'Linhas [[...]] (table).', items: { type: 'array' } },
          align: { type: 'array', description: 'Alinhamentos left|center|right (table).', items: { type: 'string' } },
          highlightRows: { type: 'array', description: 'Índices destacados (table).', items: { type: 'integer' } },
          badge: { type: 'string', description: 'Tag topo (card).' },
          accentColor: { type: 'string', description: 'Cor de destaque (card/table).' },
          stats: { type: 'array', description: 'KPIs [{label, value, delta?, color?}] (card).', items: { type: 'object' } },
          bars: { type: 'array', description: 'Barras [{label, value, max, color?}] (card).', items: { type: 'object' } },
          bullets: { type: 'array', description: 'Lista de pontos (card).', items: { type: 'string' } },
          pairs: { type: 'array', description: 'Pares [{label, value}] (card).', items: { type: 'object' } },
          body: { type: 'string', description: 'Texto principal (card).' },
          footer: { type: 'string', description: 'Rodapé (card).' },
          ops: {
            type: 'array',
            description:
              'Primitivas 2D (freeform): [{op: rect|roundRect|circle|ellipse|triangle|star|heart|arc|line|arrow|curve|polyline|polygon|path|text|badge|progress_bar|grid, fill?: string|[c1,c2], stroke?, ...}].',
            items: { type: 'object' },
          },
        },
        required: ['mode'],
      },
    },
  },
  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      return await renderCanvasImage(args);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao renderizar imagem no canvas.';
      return { ok: false, error: msg };
    }
  },
};
