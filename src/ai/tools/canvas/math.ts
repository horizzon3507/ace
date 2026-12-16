import type { SKRSContext2D } from 'yuzuha/canvas';
import {
  MAX_FUNCTIONS,
  isRecord,
  toNum,
  toOptNum,
  toStr,
  clamp,
  resolveColor,
  formatCompactNumber,
  computeNiceScale,
  setFont,
  drawHeader,
  drawLegend,
} from './shared.js';
import type { ThemeTokens } from './shared.js';
import { preparePlot } from '../calc.js';

export function renderMathPlotMode(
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
    let evaluate: (x: number) => number;
    try {
      evaluate = preparePlot(fn.expr);
    } catch {
      return { fn, pts };
    }
    for (let i = 0; i <= samples; i += 1) {
      const x = xMin + (i / samples) * (xMax - xMin);
      try {
        const y = evaluate(x);
        if (Number.isFinite(y) && Math.abs(y) < 1e7) {
          pts.push({ x, y });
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

