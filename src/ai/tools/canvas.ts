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

type ThemeTokens = {
  readonly bg: string;
  readonly bgAccent: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly grid: string;
  readonly axis: string;
  readonly text: string;
  readonly muted: string;
  readonly shadow: string;
};

const DARK_THEME: ThemeTokens = Object.freeze({
  bg: '#13151a',
  bgAccent: '#181c24',
  surface: '#1d222c',
  surfaceAlt: '#242a37',
  border: '#30384a',
  grid: 'rgba(255, 255, 255, 0.08)',
  axis: '#526079',
  text: '#f1f5f9',
  muted: '#94a3b8',
  shadow: 'rgba(0, 0, 0, 0.35)',
});

const LIGHT_THEME: ThemeTokens = Object.freeze({
  bg: '#f8fafc',
  bgAccent: '#f1f5f9',
  surface: '#ffffff',
  surfaceAlt: '#f1f5f9',
  border: '#cbd5e1',
  grid: 'rgba(15, 23, 42, 0.09)',
  axis: '#64748b',
  text: '#0f172a',
  muted: '#475569',
  shadow: 'rgba(15, 23, 42, 0.12)',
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

function toNum(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim().replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toOptNum(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim().replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function toStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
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
  amarelo: '#facc15',
  dourado: '#fbbf24',
  roxo: '#a855f7',
  rosa: '#ec4899',
  ciano: '#06b6d4',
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
    numStr = `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  } else if (abs >= 1_000_000) {
    numStr = `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (abs >= 10_000) {
    numStr = `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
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

function setFont(ctx: SKRSContext2D, size: number, weight: 400 | 700 = 400): void {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT_FAMILY}`;
}

function wrapText(
  ctx: SKRSContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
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
      if (ctx.measureText(candidate).width <= maxWidth) {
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
    if (ctx.measureText(line).width <= maxWidth) return line;
    let cut = line;
    while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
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

function drawBackground(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): void {
  const rawGrad = args.backgroundGradient;
  if (isRecord(rawGrad)) {
    const from = resolveColor(rawGrad.from, theme.bg);
    const to = resolveColor(rawGrad.to, theme.bgAccent);
    const angleDeg = toNum(rawGrad.angle, 135);
    const rad = (angleDeg * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const len = Math.hypot(width, height) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len,
    );
    grad.addColorStop(0, from);
    grad.addColorStop(1, to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const customBg = typeof args.background === 'string' && args.background.trim().length > 0
    ? resolveColor(args.background, theme.bg)
    : undefined;
  if (customBg) {
    ctx.fillStyle = customBg;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(1, theme.bgAccent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function drawHeader(
  ctx: SKRSContext2D,
  width: number,
  theme: ThemeTokens,
  title: string,
  subtitle: string,
  padX = 44,
  topY = 38,
): number {
  if (!title && !subtitle) return topY;
  let y = topY;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (title) {
    setFont(ctx, 26, 700);
    ctx.fillStyle = theme.text;
    const lines = wrapText(ctx, title, width - padX * 2, 2);
    for (const line of lines) {
      ctx.fillText(line, padX, y);
      y += 33;
    }
  }
  if (subtitle) {
    setFont(ctx, 15, 400);
    ctx.fillStyle = theme.muted;
    const lines = wrapText(ctx, subtitle, width - padX * 2, 2);
    for (const line of lines) {
      ctx.fillText(line, padX, y + 2);
      y += 22;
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
  setFont(ctx, 13, 400);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let curX = x;
  let curY = y + 8;
  const lineHeight = 24;

  for (const item of items) {
    const labelW = ctx.measureText(item.label).width;
    const itemW = 14 + 8 + labelW + 18;
    if (curX > x && curX + itemW > x + maxWidth) {
      curX = x;
      curY += lineHeight;
    }
    ctx.fillStyle = item.color;
    drawRoundedRectPath(ctx, curX, curY - 5, 10, 10, 3);
    ctx.fill();
    ctx.fillStyle = theme.muted;
    ctx.fillText(item.label, curX + 16, curY);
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
  ctx.lineTo(-size, -size * 0.52);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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

function parseChartInput(args: Record<string, unknown>): {
  chartType: string;
  labels: string[];
  datasets: ChartSeries[];
  pointColors: string[];
  scatterPoints: ScatterPoint[];
} {
  const chartType = toStr(args.chartType ?? args.type, 'bar').toLowerCase();
  const labels: string[] = [];
  const datasets: ChartSeries[] = [];
  const pointColors: string[] = [];
  const scatterPoints: ScatterPoint[] = [];

  if (Array.isArray(args.datasets) && args.datasets.length > 0) {
    if (Array.isArray(args.labels)) {
      for (const lbl of args.labels.slice(0, MAX_POINTS)) {
        labels.push(toStr(lbl, ''));
      }
    }
    args.datasets.slice(0, 8).forEach((rawDs, idx) => {
      if (!isRecord(rawDs) || !Array.isArray(rawDs.values)) return;
      const values = rawDs.values.slice(0, MAX_POINTS).map((v) => toNum(v, 0));
      const color = resolveColor(rawDs.color, DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!);
      datasets.push({
        label: toStr(rawDs.label, `Série ${idx + 1}`),
        values,
        color,
      });
    });
    const maxLen = Math.max(0, ...datasets.map((d) => d.values.length));
    while (labels.length < maxLen) labels.push(`${labels.length + 1}`);
  } else if (Array.isArray(args.data) && args.data.length > 0) {
    const values: number[] = [];
    args.data.slice(0, MAX_POINTS).forEach((entry, idx) => {
      if (typeof entry === 'number') {
        labels.push(`${idx + 1}`);
        values.push(entry);
        pointColors.push(DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!);
        return;
      }
      if (!isRecord(entry)) return;
      const fallbackColor = DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!;
      const color = resolveColor(entry.color, fallbackColor);
      if (chartType === 'scatter') {
        const px = toNum(entry.x, idx);
        const py = toNum(entry.y ?? entry.value, 0);
        const lbl = toStr(entry.label, '');
        scatterPoints.push({ x: px, y: py, ...(lbl ? { label: lbl } : {}), color });
        return;
      }
      labels.push(toStr(entry.label ?? entry.name ?? entry.x, `${idx + 1}`));
      values.push(toNum(entry.value ?? entry.y, 0));
      pointColors.push(color);
    });
    if (values.length > 0) {
      datasets.push({
        label: toStr(args.seriesLabel, ''),
        values,
        color: resolveColor(args.color, DEFAULT_PALETTE[0]!),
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
  const { chartType, labels, datasets, pointColors, scatterPoints } = parseChartInput(args);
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

  const padLeft = chartType === 'horizontal_bar' ? Math.min(200, Math.max(110, width * 0.22)) : 76;
  const padRight = 44;
  const padBottom = xLabel ? 72 : 52;
  const plotX = padLeft;
  const plotY = topY + 6;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = Math.max(120, height - plotY - padBottom);

  if (chartType === 'pie' || chartType === 'donut') {
    const values = datasets[0]!.values.map((v) => Math.max(0, v));
    const total = values.reduce((acc, v) => acc + v, 0);
    if (total <= 0) return 'Valores do gráfico de pizza precisam somar mais que zero.';

    const areaH = height - topY - 36;
    const radius = Math.min(areaH * 0.42, width * 0.23, 210);
    const cx = Math.max(44 + radius + 16, width * 0.34);
    const cy = topY + areaH / 2;
    const innerR = chartType === 'donut' ? radius * 0.56 : 0;

    let startAngle = -Math.PI / 2;
    for (let i = 0; i < values.length; i += 1) {
      const slice = (values[i]! / total) * Math.PI * 2;
      const endAngle = startAngle + slice;
      const color = pointColors[i] ?? DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]!;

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
      setFont(ctx, 13, 400);
      ctx.fillStyle = theme.muted;
      ctx.fillText('total', cx, cy - 14);
      setFont(ctx, 24, 700);
      ctx.fillStyle = theme.text;
      ctx.fillText(formatCompactNumber(total, unit), cx, cy + 12);
    }

    const legendX = cx + radius + 44;
    const legendMaxW = Math.max(120, width - legendX - 36);
    const rowH = Math.min(34, Math.max(24, areaH / Math.max(1, labels.length)));
    let ly = cy - (labels.length * rowH) / 2 + rowH / 2;
    ctx.textBaseline = 'middle';

    for (let i = 0; i < labels.length; i += 1) {
      const color = pointColors[i] ?? DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]!;
      const pct = ((values[i]! / total) * 100).toFixed(1).replace('.', ',');
      ctx.fillStyle = color;
      drawRoundedRectPath(ctx, legendX, ly - 6, 12, 12, 3);
      ctx.fill();

      setFont(ctx, 14, 700);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      const labelText = wrapText(ctx, labels[i]!, legendMaxW * 0.58, 1)[0] ?? labels[i]!;
      ctx.fillText(labelText, legendX + 20, ly);

      setFont(ctx, 13, 400);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(`${formatCompactNumber(values[i]!, unit)} (${pct}%)`, width - 36, ly);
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
    const radius = Math.min(areaH * 0.39, width * 0.34, 210);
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

    setFont(ctx, 13, 700);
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

      const lx = cx + Math.cos(ang) * (radius + 20);
      const ly = cy + Math.sin(ang) * (radius + 20);
      ctx.fillStyle = theme.text;
      ctx.textAlign = Math.cos(ang) > 0.2 ? 'left' : Math.cos(ang) < -0.2 ? 'right' : 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[i]!, lx, ly);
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

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    setFont(ctx, 12, 400);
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
      ctx.fillStyle = withAlpha(p.color, 0.85);
      ctx.fill();
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (p.label) {
        setFont(ctx, 11, 400);
        ctx.fillStyle = theme.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(p.label, px, py - 9);
      }
    }
    return null;
  }

  if (chartType === 'horizontal_bar') {
    const allValues = datasets.flatMap((d) => d.values);
    const scale = computeNiceScale(Math.min(0, ...allValues), Math.max(0, ...allValues), 5);
    const zeroX = plotX + ((0 - scale.min) / (scale.max - scale.min)) * plotW;

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    setFont(ctx, 12, 400);
    for (const tick of scale.ticks) {
      const px = plotX + ((tick - scale.min) / (scale.max - scale.min)) * plotW;
      ctx.beginPath();
      ctx.moveTo(px, plotY);
      ctx.lineTo(px, plotY + plotH);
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
      setFont(ctx, 13, 700);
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

        drawRoundedRectPath(ctx, bx, by, bw, barH, Math.min(6, barH / 2));
        ctx.fillStyle = color;
        ctx.fill();

        if (showValues && labels.length <= 16) {
          setFont(ctx, 12, 700);
          ctx.fillStyle = theme.text;
          ctx.textAlign = val >= 0 ? 'left' : 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatCompactNumber(val, unit), val >= 0 ? bx + bw + 8 : bx - 8, by + barH / 2);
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
  const yOf = (v: number): number =>
    plotY + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;

  // Grid & Y ticks
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  setFont(ctx, 12, 400);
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
    ctx.translate(20, plotY + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    setFont(ctx, 12, 700);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
  }
  if (xLabel) {
    setFont(ctx, 12, 700);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, plotX + plotW / 2, height - 12);
  }

  const slotW = plotW / labels.length;

  // X tick labels
  const skipStep = Math.max(1, Math.ceil(labels.length / Math.floor(plotW / 72)));
  setFont(ctx, 12, 400);
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i < labels.length; i += skipStep) {
    const cx = chartType === 'bar'
      ? plotX + i * slotW + slotW / 2
      : labels.length === 1
        ? plotX + plotW / 2
        : plotX + (i / (labels.length - 1)) * plotW;
    const lbl = wrapText(ctx, labels[i]!, Math.max(54, slotW * skipStep - 6), 1)[0] ?? labels[i]!;
    ctx.fillText(lbl, cx, plotY + plotH + 10);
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
            setFont(ctx, 11, 700);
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

  // Bar chart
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
        setFont(ctx, 12, 700);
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
// 2. DIAGRAM MODE (flowcharts, architectures, mindmaps, graphs)
// ---------------------------------------------------------------------------

type DiagramNode = {
  readonly id: string;
  readonly label: string;
  readonly sublabel: string;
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
  const direction = toStr(args.direction ?? args.layout, 'LR').toUpperCase();
  const topY = drawHeader(ctx, width, theme, title, subtitle);

  const nodes: DiagramNode[] = [];
  const nodeMap = new Map<string, DiagramNode>();

  args.nodes.slice(0, MAX_NODES).forEach((raw, idx) => {
    if (!isRecord(raw)) return;
    const id = toStr(raw.id, `n${idx + 1}`);
    const label = toStr(raw.label ?? raw.name ?? raw.text, id);
    const sublabel = toStr(raw.sublabel ?? raw.subtitle ?? raw.description);
    const rawShape = toStr(raw.shape, 'rounded').toLowerCase();
    const shape: DiagramNode['shape'] =
      rawShape === 'rect' ||
      rawShape === 'pill' ||
      rawShape === 'diamond' ||
      rawShape === 'circle' ||
      rawShape === 'cylinder'
        ? rawShape
        : 'rounded';
    const color = resolveColor(raw.color, DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!);

    setFont(ctx, 15, 700);
    const labelW = ctx.measureText(label).width;
    setFont(ctx, 12, 400);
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

  const edges: DiagramEdge[] = [];
  if (Array.isArray(args.edges)) {
    for (const raw of args.edges.slice(0, MAX_EDGES)) {
      if (!isRecord(raw)) continue;
      const from = toStr(raw.from ?? raw.source);
      const to = toStr(raw.to ?? raw.target);
      if (!from || !to || !nodeMap.has(from) || !nodeMap.has(to)) continue;
      const rawColor = typeof raw.color === 'string' && raw.color.trim() ? resolveColor(raw.color, theme.axis) : undefined;
      edges.push({
        from,
        to,
        label: toStr(raw.label),
        dashed: toStr(raw.style).toLowerCase() === 'dashed' || raw.dashed === true,
        bidirectional: raw.bidirectional === true,
        ...(rawColor ? { color: rawColor } : {}),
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

    // Shrink nodes proportionally if a layer is crowded
    const isTD = direction === 'TD' || direction === 'TB' || direction === 'VERTICAL';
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

    // Anchor on bounding box edge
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

    // Slight curve if reverse edge also exists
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
      setFont(ctx, 11, 700);
      const tw = ctx.measureText(edge.label).width;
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
      ctx.fillText(edge.label, lx, ly);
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

      // Subtle left accent bar on rounded/rect cards
      if (node.shape === 'rounded' || node.shape === 'rect') {
        ctx.fillStyle = withAlpha(node.color, 0.16);
        drawRoundedRectPath(ctx, left + 1, top + 1, node.w - 2, node.h - 2, Math.max(2, r - 1));
        ctx.fill();
      }
    }
    ctx.restore();

    // Node typography
    const textMaxW = node.shape === 'diamond' ? node.w * 0.62 : node.w - 22;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, 14, 700);
    ctx.fillStyle = theme.text;
    const labelLines = wrapText(ctx, node.label, textMaxW, 2);

    if (node.sublabel) {
      const baseY = node.y - (labelLines.length === 2 ? 12 : 9);
      labelLines.forEach((line, idx) => {
        ctx.fillText(line, node.x, baseY + idx * 17);
      });
      setFont(ctx, 11, 400);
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
  const numStr = `(${x < 0 ? x.toFixed(8) : x.toFixed(8)})`;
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
    if (typeof entry === 'string' && entry.trim()) {
      funcs.push({
        expr: entry.trim(),
        label: `f(x) = ${entry.trim()}`,
        color: DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!,
      });
      return;
    }
    if (!isRecord(entry)) return;
    const expr = toStr(entry.expr ?? entry.expression ?? entry.fn);
    if (!expr) return;
    funcs.push({
      expr,
      label: toStr(entry.label, `y = ${expr}`),
      color: resolveColor(entry.color, DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]!),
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

  const plotX = 72;
  const plotY = topY + 6;
  const plotW = Math.max(120, width - plotX - 40);
  const plotH = Math.max(120, height - plotY - 52);

  const xOf = (x: number): number => plotX + ((x - xMin) / (xMax - xMin)) * plotW;
  const yOf = (y: number): number => plotY + plotH - ((y - yScale.min) / (yScale.max - yScale.min)) * plotH;

  // Grid & axes
  setFont(ctx, 12, 400);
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

function renderTableMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const headers = Array.isArray(args.headers)
    ? args.headers.slice(0, MAX_TABLE_COLS).map((h) => toStr(h))
    : [];
  const rows = Array.isArray(args.rows)
    ? args.rows
        .slice(0, MAX_TABLE_ROWS)
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((r) => r.slice(0, MAX_TABLE_COLS).map((cell) => toStr(cell)))
    : [];

  if (headers.length === 0 && rows.length === 0) {
    return 'Informe "headers" e "rows" para gerar a tabela.';
  }

  const colCount = Math.max(headers.length, ...rows.map((r) => r.length));
  if (colCount === 0) return 'A tabela precisa ter pelo menos 1 coluna.';

  const aligns: ('left' | 'center' | 'right')[] = Array.isArray(args.align)
    ? args.align.map((a) => (a === 'center' || a === 'right' ? a : 'left'))
    : [];
  const highlightSet = new Set<number>(
    Array.isArray(args.highlightRows)
      ? args.highlightRows.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
      : [],
  );

  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const accent = resolveColor(args.accentColor ?? args.color, DEFAULT_PALETTE[0]!);
  const topY = drawHeader(ctx, width, theme, title, subtitle);

  const padX = 44;
  const tableW = width - padX * 2;
  const headerH = headers.length > 0 ? 44 : 0;
  const availH = Math.max(60, height - topY - 36 - headerH);
  const rowH = clamp(Math.floor(availH / Math.max(1, rows.length)), 32, 48);
  const tableH = headerH + rows.length * rowH;

  // Compute proportional column widths
  setFont(ctx, 14, 700);
  const weights = new Array<number>(colCount).fill(60);
  for (let c = 0; c < colCount; c += 1) {
    if (headers[c]) weights[c] = Math.max(weights[c]!, ctx.measureText(headers[c]!).width + 28);
  }
  setFont(ctx, 14, 400);
  for (const row of rows) {
    for (let c = 0; c < colCount; c += 1) {
      if (row[c]) weights[c] = Math.max(weights[c]!, Math.min(340, ctx.measureText(row[c]!).width + 28));
    }
  }
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const colWidths = weights.map((w) => (w / weightSum) * tableW);

  // Outer card
  ctx.save();
  drawRoundedRectPath(ctx, padX, topY, tableW, tableH, 12);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.clip();

  if (headerH > 0) {
    ctx.fillStyle = withAlpha(accent, 0.22);
    ctx.fillRect(padX, topY, tableW, headerH);
    setFont(ctx, 14, 700);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'middle';
    let cx = padX;
    for (let c = 0; c < colCount; c += 1) {
      const cw = colWidths[c]!;
      const align = aligns[c] ?? 'left';
      ctx.textAlign = align;
      const tx = align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 14 : cx + 14;
      const text = wrapText(ctx, headers[c] ?? '', cw - 24, 1)[0] ?? '';
      ctx.fillText(text, tx, topY + headerH / 2);
      cx += cw;
    }
  }

  for (let r = 0; r < rows.length; r += 1) {
    const ry = topY + headerH + r * rowH;
    if (highlightSet.has(r)) {
      ctx.fillStyle = withAlpha(accent, 0.16);
      ctx.fillRect(padX, ry, tableW, rowH);
    } else if (r % 2 === 1) {
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fillRect(padX, ry, tableW, rowH);
    }

    ctx.beginPath();
    ctx.moveTo(padX, ry);
    ctx.lineTo(padX + tableW, ry);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    setFont(ctx, 14, highlightSet.has(r) ? 700 : 400);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'middle';
    let cx = padX;
    for (let c = 0; c < colCount; c += 1) {
      const cw = colWidths[c]!;
      const align = aligns[c] ?? 'left';
      ctx.textAlign = align;
      const tx = align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 14 : cx + 14;
      const text = wrapText(ctx, rows[r]![c] ?? '', cw - 24, 1)[0] ?? '';
      ctx.fillText(text, tx, ry + rowH / 2);
      cx += cw;
    }
  }
  ctx.restore();

  drawRoundedRectPath(ctx, padX, topY, tableW, tableH, 12);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  return null;
}

// ---------------------------------------------------------------------------
// 5. CARD / INFOGRAPHIC MODE
// ---------------------------------------------------------------------------

function renderCardMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const badge = toStr(args.badge);
  const body = toStr(args.body ?? args.description);
  const footer = toStr(args.footer);
  const accent = resolveColor(args.accentColor ?? args.color, DEFAULT_PALETTE[0]!);
  const stats = Array.isArray(args.stats) ? args.stats.filter(isRecord).slice(0, 8) : [];
  const bars = Array.isArray(args.bars) ? args.bars.filter(isRecord).slice(0, 8) : [];

  if (!title && !body && stats.length === 0 && bars.length === 0) {
    return 'Informe pelo menos title, body, stats ou bars para gerar o card.';
  }

  const pad = 36;
  drawRoundedRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, 18);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top accent strip
  drawRoundedRectPath(ctx, pad + 24, pad, width - pad * 2 - 48, 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  let y = pad + 26;
  const innerX = pad + 32;
  const innerW = width - (pad + 32) * 2;

  if (badge) {
    setFont(ctx, 12, 700);
    const bw = ctx.measureText(badge).width + 22;
    drawRoundedRectPath(ctx, innerX, y, bw, 26, 13);
    ctx.fillStyle = withAlpha(accent, 0.2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, innerX + 11, y + 13);
    y += 38;
  }

  if (title) {
    setFont(ctx, 28, 700);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, title, innerW, 2)) {
      ctx.fillText(line, innerX, y);
      y += 35;
    }
  }
  if (subtitle) {
    setFont(ctx, 15, 400);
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
    const cols = Math.min(stats.length, stats.length <= 4 ? stats.length : 4);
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

      setFont(ctx, 12, 400);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(wrapText(ctx, toStr(s.label), tileW - 24, 1)[0] ?? '', tx + 14, ty + 14);

      setFont(ctx, 24, 700);
      ctx.fillStyle = sColor;
      ctx.fillText(wrapText(ctx, toStr(s.value), tileW - 24, 1)[0] ?? '', tx + 14, ty + 36);

      const delta = toStr(s.delta);
      if (delta) {
        setFont(ctx, 12, 700);
        ctx.fillStyle = delta.startsWith('-') ? '#e53e3e' : '#34b878';
        ctx.fillText(delta, tx + 14, ty + 66);
      }
    }
    y += rows * (tileH + gap) + 6;
  }

  if (bars.length > 0) {
    for (let i = 0; i < bars.length; i += 1) {
      const b = bars[i]!;
      const bLabel = toStr(b.label, `Item ${i + 1}`);
      const val = toNum(b.value, 0);
      const max = Math.max(0.0001, toNum(b.max, 100));
      const pct = clamp(val / max, 0, 1);
      const bColor = resolveColor(b.color, DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]!);

      setFont(ctx, 13, 700);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(bLabel, innerX, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.muted;
      ctx.fillText(`${formatCompactNumber(val)} / ${formatCompactNumber(max)}`, innerX + innerW, y);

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

  if (body) {
    setFont(ctx, 15, 400);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, body, innerW, 8)) {
      if (y > height - pad - 42) break;
      ctx.fillText(line, innerX, y);
      y += 22;
    }
  }

  if (footer) {
    setFont(ctx, 12, 400);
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
): string | ReturnType<SKRSContext2D['createLinearGradient']> | undefined {
  if (isRecord(op.gradient)) {
    const g = op.gradient;
    const x0 = toNum(g.x0, fallbackBox.x);
    const y0 = toNum(g.y0, fallbackBox.y);
    const x1 = toNum(g.x1, fallbackBox.x + fallbackBox.w);
    const y1 = toNum(g.y1, fallbackBox.y + fallbackBox.h);
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    if (Array.isArray(g.stops) && g.stops.length >= 2) {
      for (const stop of g.stops) {
        if (!isRecord(stop)) continue;
        grad.addColorStop(clamp(toNum(stop.offset, 0), 0, 1), resolveColor(stop.color, '#648de5'));
      }
    } else {
      grad.addColorStop(0, resolveColor(g.from, '#648de5'));
      grad.addColorStop(1, resolveColor(g.to, '#34b878'));
    }
    return grad;
  }
  if (op.fill !== undefined && op.fill !== null && op.fill !== '') {
    return resolveColor(op.fill, '#648de5');
  }
  if (!op.stroke && op.color !== undefined && op.color !== null && op.color !== '') {
    return resolveColor(op.color, '#648de5');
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

  for (const raw of rawOps.slice(0, MAX_OPS)) {
    if (!isRecord(raw)) continue;
    const kind = toStr(raw.op ?? raw.type).toLowerCase();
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

    if (kind === 'grid') {
      const spacing = clamp(toNum(raw.spacing, 32), 8, 256);
      const gx = toNum(raw.x, 0);
      const gy = toNum(raw.y, 0);
      const gw = toNum(raw.width, width);
      const gh = toNum(raw.height, height);
      const color = resolveColor(raw.color, theme.grid);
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
        ctx.lineWidth = 1;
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
    } else if (kind === 'rect') {
      const x = toNum(raw.x, 0);
      const y = toNum(raw.y, 0);
      const w = Math.max(1, toNum(raw.width ?? raw.w, 100));
      const h = Math.max(1, toNum(raw.height ?? raw.h, 60));
      const radius = toNum(raw.radius ?? raw.r, 0);
      drawRoundedRectPath(ctx, x, y, w, h, radius);
      const fill = resolveOpFill(ctx, raw, { x, y, w, h });
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (raw.stroke) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(raw.stroke, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth, 2), 0.5, 48);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'circle') {
      const x = toNum(raw.x ?? raw.cx, width / 2);
      const y = toNum(raw.y ?? raw.cy, height / 2);
      const r = Math.max(1, toNum(raw.radius ?? raw.r, 40));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      const fill = resolveOpFill(ctx, raw, { x: x - r, y: y - r, w: r * 2, h: r * 2 });
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (raw.stroke) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(raw.stroke, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth, 2), 0.5, 48);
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
      const fill = resolveOpFill(ctx, raw, { x: x - outerR, y: y - outerR, w: outerR * 2, h: outerR * 2 }) ?? '#facc15';
      ctx.fillStyle = fill;
      ctx.fill();
      if (raw.stroke) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(raw.stroke, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth, 1.5), 0.5, 24);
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
      const fill = resolveOpFill(ctx, raw, { x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 });
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (raw.stroke) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = resolveColor(raw.stroke, theme.border);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth, 2), 0.5, 48);
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'arc') {
      const x = toNum(raw.x, width / 2);
      const y = toNum(raw.y, height / 2);
      const r = Math.max(1, toNum(raw.radius ?? raw.r, 40));
      const isDeg = raw.degrees === true;
      const factor = isDeg ? Math.PI / 180 : 1;
      const start = toNum(raw.startAngle, 0) * factor;
      const end = toNum(raw.endAngle, isDeg ? 180 : Math.PI) * factor;
      ctx.beginPath();
      ctx.arc(x, y, r, start, end, raw.counterclockwise === true);
      const fill = resolveOpFill(ctx, raw, { x: x - r, y: y - r, w: r * 2, h: r * 2 });
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (raw.stroke || !fill) {
        ctx.strokeStyle = resolveColor(raw.stroke ?? raw.color, DEFAULT_PALETTE[0]!);
        ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.width, 3), 0.5, 48);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      executed += 1;
    } else if (kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(toNum(raw.x1, 0), toNum(raw.y1, 0));
      ctx.lineTo(toNum(raw.x2, 100), toNum(raw.y2, 100));
      ctx.strokeStyle = resolveColor(raw.color ?? raw.stroke, theme.text);
      ctx.lineWidth = clamp(toNum(raw.width ?? raw.strokeWidth, 2.5), 0.5, 48);
      ctx.lineCap = raw.cap === 'butt' || raw.cap === 'square' ? raw.cap : 'round';
      ctx.stroke();
      executed += 1;
    } else if (kind === 'arrow') {
      const x1 = toNum(raw.x1, 0);
      const y1 = toNum(raw.y1, 0);
      const x2 = toNum(raw.x2, 100);
      const y2 = toNum(raw.y2, 100);
      const color = resolveColor(raw.color ?? raw.stroke, DEFAULT_PALETTE[0]!);
      const lw = clamp(toNum(raw.width ?? raw.strokeWidth, 2.5), 0.5, 32);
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

      const label = toStr(raw.label);
      if (label) {
        const lx = curve !== 0 ? 0.25 * x1 + 0.5 * ctrlX + 0.25 * x2 : (x1 + x2) / 2;
        const ly = curve !== 0 ? 0.25 * y1 + 0.5 * ctrlY + 0.25 * y2 : (y1 + y2) / 2;
        setFont(ctx, 12, 700);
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
          if (Array.isArray(pt) && pt.length >= 2) {
            pts.push([toNum(pt[0], 0), toNum(pt[1], 0)]);
          } else if (isRecord(pt)) {
            pts.push([toNum(pt.x, 0), toNum(pt.y, 0)]);
          }
        }
        if (pts.length >= 2) {
          ctx.beginPath();
          pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          if (kind === 'polygon' || raw.closed === true) ctx.closePath();
          const fill = resolveOpFill(ctx, raw, { x: 0, y: 0, w: width, h: height });
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          if (raw.stroke || raw.color || !fill) {
            ctx.shadowBlur = 0;
            ctx.strokeStyle = resolveColor(raw.stroke ?? raw.color, DEFAULT_PALETTE[0]!);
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
        const fill = resolveOpFill(ctx, raw, { x: 0, y: 0, w: width, h: height });
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill(path);
        }
        if (raw.stroke || raw.color || !fill) {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = resolveColor(raw.stroke ?? raw.color, DEFAULT_PALETTE[0]!);
          ctx.lineWidth = clamp(toNum(raw.strokeWidth ?? raw.width, 2.5), 0.5, 48);
          ctx.stroke(path);
        }
        executed += 1;
      }
    } else if (kind === 'text') {
      const text = toStr(raw.text ?? raw.value);
      if (text) {
        const size = clamp(toNum(raw.size ?? raw.fontSize, 18), 8, 180);
        const weight: 400 | 700 = raw.weight === 700 || raw.weight === 'bold' || raw.bold === true ? 700 : 400;
        const x = toNum(raw.x, 44);
        const explicitY = toOptNum(raw.y);
        const y = explicitY ?? autoY;
        const maxWidth = toNum(raw.maxWidth, Math.max(40, width - x - 36));
        const maxLines = clamp(Math.trunc(toNum(raw.maxLines, 6)), 1, 30);
        const lineHeight = size * clamp(toNum(raw.lineHeight, 1.35), 0.9, 2.5);
        setFont(ctx, size, weight);
        ctx.fillStyle = resolveColor(raw.color ?? raw.fill, theme.text);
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
      const text = toStr(raw.text ?? raw.label);
      if (text) {
        const size = clamp(toNum(raw.size ?? raw.fontSize, 13), 9, 48);
        const padX = clamp(toNum(raw.paddingX, 14), 6, 48);
        const h = Math.round(size * 1.9);
        setFont(ctx, size, 700);
        const w = ctx.measureText(text).width + padX * 2;
        const x = toNum(raw.x, 40);
        const y = toNum(raw.y, 40);
        const fill = resolveColor(raw.fill, withAlpha(DEFAULT_PALETTE[0]!, 0.22));
        const color = resolveColor(raw.color, theme.text);
        drawRoundedRectPath(ctx, x, y, w, h, toNum(raw.radius, h / 2));
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + w / 2, y + h / 2);
        executed += 1;
      }
    } else if (kind === 'progress') {
      const x = toNum(raw.x, 40);
      const y = toNum(raw.y, 40);
      const w = Math.max(10, toNum(raw.width ?? raw.w, 260));
      const h = Math.max(4, toNum(raw.height ?? raw.h, 14));
      const val = toNum(raw.value, 50);
      const max = Math.max(0.0001, toNum(raw.max, 100));
      const pct = clamp(val / max, 0, 1);
      const r = toNum(raw.radius, h / 2);
      drawRoundedRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = resolveColor(raw.background, theme.surfaceAlt);
      ctx.fill();
      if (pct > 0) {
        drawRoundedRectPath(ctx, x, y, Math.max(h, w * pct), h, r);
        ctx.fillStyle = resolveColor(raw.fill, DEFAULT_PALETTE[0]!);
        ctx.fill();
      }
      executed += 1;
    }

    ctx.restore();
  }

  return executed;
}

// ---------------------------------------------------------------------------
// PUBLIC TOOL DEFINITION
// ---------------------------------------------------------------------------

function resolveDimensions(mode: string, args: Record<string, unknown>): { width: number; height: number } {
  let defaultW = 960;
  let defaultH = 560;
  if (mode === 'diagram') {
    defaultW = 1080;
    defaultH = 620;
  } else if (mode === 'table') {
    const rowCount = Array.isArray(args.rows) ? Math.min(args.rows.length, MAX_TABLE_ROWS) : 4;
    defaultW = 960;
    defaultH = clamp(160 + rowCount * 42, 320, 1100);
  } else if (mode === 'card') {
    defaultW = 860;
    defaultH = 480;
  } else if (mode === 'freeform') {
    defaultW = 800;
    defaultH = 600;
  }
  return {
    width: clamp(Math.round(toNum(args.width, defaultW)), MIN_DIM, MAX_DIM),
    height: clamp(Math.round(toNum(args.height, defaultH)), MIN_DIM, MAX_DIM),
  };
}

export async function renderCanvasImage(args: Record<string, unknown>): Promise<ToolResult> {
  ensureCanvasFonts();

  const rawMode = toStr(args.mode, '').toLowerCase();
  const mode =
    rawMode ||
    (Array.isArray(args.ops) && args.ops.length > 0 && !args.data && !args.datasets && !args.nodes
      ? 'freeform'
      : Array.isArray(args.nodes)
        ? 'diagram'
        : Array.isArray(args.functions) || Array.isArray(args.expressions) || typeof args.expression === 'string'
          ? 'math_plot'
          : Array.isArray(args.headers) || Array.isArray(args.rows)
            ? 'table'
            : Array.isArray(args.stats) || Array.isArray(args.bars)
              ? 'card'
              : 'chart');

  const theme = toStr(args.theme, 'dark').toLowerCase() === 'light' ? LIGHT_THEME : DARK_THEME;
  const { width, height } = resolveDimensions(mode, args);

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
      modeError = 'Informe operações válidas em "ops" (rect, circle, line, arrow, polygon, path, text, badge, progress, grid).';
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

  // Optional custom overlay ops on top of any preset mode (auto-stacked below title if y omitted)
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
        'Gera imagem PNG via yuzuha/canvas: gráficos (bar, horizontal_bar, line, area, pie, donut, radar, scatter), diagramas/fluxogramas/arquitetura/mindmap (diagram), plotagem matemática y=f(x) (math_plot), tabelas visuais (table), cards/infográficos (card) ou desenho livre completo (freeform com rect, circle, ellipse, arc, line, arrow, polyline, polygon, path SVG, text, badge, progress, grid).',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            enum: ['chart', 'diagram', 'math_plot', 'table', 'card', 'freeform'],
            description: 'Modo de renderização.',
          },
          title: { type: 'string', description: 'Título da imagem.' },
          subtitle: { type: 'string', description: 'Subtítulo opcional.' },
          theme: { type: 'string', enum: ['dark', 'light'], description: 'Tema (padrão dark).' },
          width: { type: 'integer', description: 'Largura px (240-1600).' },
          height: { type: 'integer', description: 'Altura px (240-1600).' },
          filename: { type: 'string', description: 'Nome do arquivo PNG (opcional).' },
          background: { type: 'string', description: 'Cor de fundo hex/css opcional.' },
          chartType: {
            type: 'string',
            enum: ['bar', 'horizontal_bar', 'line', 'area', 'pie', 'donut', 'radar', 'scatter'],
            description: 'Tipo de gráfico (mode=chart).',
          },
          data: {
            type: 'array',
            description: 'Pontos [{label, value, color?}] ou scatter [{x, y, label?, color?}] (mode=chart).',
            items: { type: 'object' },
          },
          labels: {
            type: 'array',
            description: 'Rótulos do eixo X para múltiplas séries (mode=chart).',
            items: { type: 'string' },
          },
          datasets: {
            type: 'array',
            description: 'Séries [{label, values: number[], color?}] (mode=chart).',
            items: { type: 'object' },
          },
          unit: { type: 'string', description: 'Unidade (ex: "%", "R$", "ms", "°C").' },
          xLabel: { type: 'string', description: 'Rótulo eixo X.' },
          yLabel: { type: 'string', description: 'Rótulo eixo Y.' },
          direction: {
            type: 'string',
            enum: ['LR', 'TD', 'radial', 'grid'],
            description: 'Layout do diagrama (mode=diagram).',
          },
          nodes: {
            type: 'array',
            description: 'Nós [{id, label, sublabel?, shape?: rounded|rect|pill|diamond|circle|cylinder, color?, x?, y?}] (mode=diagram).',
            items: { type: 'object' },
          },
          edges: {
            type: 'array',
            description: 'Arestas [{from, to, label?, style?: solid|dashed, bidirectional?, color?}] (mode=diagram).',
            items: { type: 'object' },
          },
          functions: {
            type: 'array',
            description: 'Funções [{expr: "sin(x)", label?, color?}] (mode=math_plot).',
            items: { type: 'object' },
          },
          xMin: { type: 'number', description: 'X mínimo (mode=math_plot).' },
          xMax: { type: 'number', description: 'X máximo (mode=math_plot).' },
          yMin: { type: 'number', description: 'Y mínimo opcional (mode=math_plot).' },
          yMax: { type: 'number', description: 'Y máximo opcional (mode=math_plot).' },
          headers: { type: 'array', description: 'Cabeçalhos (mode=table).', items: { type: 'string' } },
          rows: { type: 'array', description: 'Linhas [[...]] (mode=table).', items: { type: 'array' } },
          align: { type: 'array', description: 'Alinhamento por coluna: left|center|right (mode=table).', items: { type: 'string' } },
          highlightRows: { type: 'array', description: 'Índices de linhas destacadas (mode=table).', items: { type: 'integer' } },
          badge: { type: 'string', description: 'Tag no topo (mode=card).' },
          accentColor: { type: 'string', description: 'Cor de destaque hex ou token (mode=card/table).' },
          stats: { type: 'array', description: 'Métricas [{label, value, delta?, color?}] (mode=card).', items: { type: 'object' } },
          bars: { type: 'array', description: 'Barras de progresso [{label, value, max, color?}] (mode=card).', items: { type: 'object' } },
          body: { type: 'string', description: 'Texto principal (mode=card).' },
          footer: { type: 'string', description: 'Rodapé (mode=card).' },
          ops: {
            type: 'array',
            description:
              'Primitivas livres concisas (prefira 6-25 ops limpas): [{op: rect|circle|star|ellipse|arc|line|arrow|polyline|polygon|path|text|badge|progress|grid, fill?, stroke?, ...}].',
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
