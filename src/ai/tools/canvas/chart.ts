import type { SKRSContext2D } from 'yuzuha/canvas';
import {
  MAX_POINTS,
  isRecord,
  toNum,
  toOptNum,
  toStr,
  clamp,
  resolveColor,
  withAlpha,
  formatCompactNumber,
  computeNiceScale,
  setFont,
  wrapText,
  drawRoundedRectPath,
  drawHeader,
  drawLegend,
} from './shared.js';
import type { ThemeTokens } from './shared.js';
import { normalizeChartType } from './normalize.js';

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

export function renderChartMode(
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

