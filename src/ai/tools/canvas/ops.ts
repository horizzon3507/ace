import type { SKRSContext2D } from 'yuzuha/canvas';
import { Path2D } from 'yuzuha/canvas';

import {
  MAX_OPS,
  isRecord,
  stripAccents,
  toNum,
  toOptNum,
  toStr,
  clamp,
  resolveColor,
  withAlpha,
  setFont,
  wrapText,
  drawRoundedRectPath,
  createLinearGradientFromColors,
  drawArrowhead,
} from './shared.js';
import type { ThemeTokens } from './shared.js';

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

export function executeDrawOps(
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

