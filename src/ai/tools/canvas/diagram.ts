import type { SKRSContext2D } from 'yuzuha/canvas';
import {
  MAX_NODES,
  MAX_EDGES,
  isRecord,
  toNum,
  toOptNum,
  toStr,
  clamp,
  resolveColor,
  withAlpha,
  setFont,
  wrapText,
  drawRoundedRectPath,
  drawHeader,
  drawArrowhead,
} from './shared.js';
import type { ThemeTokens } from './shared.js';
import { normalizeDiagramDirection } from './normalize.js';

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

export function diagramLayers(
  ids: readonly string[],
  edges: readonly { from: string; to: string }[],
): Map<string, number> {
  const outgoing = new Map(ids.map((id) => [id, [] as string[]]));
  const degree = new Map(ids.map((id) => [id, 0]));
  const layers = new Map(ids.map((id) => [id, 0]));

  for (const { from, to } of edges) {
    if (from === to || !degree.has(from) || !degree.has(to)) continue;
    outgoing.get(from)!.push(to);
    degree.set(to, degree.get(to)! + 1);
  }

  const queue = ids.filter((id) => degree.get(id) === 0);
  for (let i = 0; i < ids.length; i += 1) {
    // Quebra deterministicamente um ciclo restante quando não há mais raízes.
    if (i === queue.length) queue.push(ids.find((id) => degree.get(id)! > 0)!);
    const from = queue[i]!;
    degree.set(from, -1);
    for (const to of outgoing.get(from)!) {
      if (degree.get(to)! <= 0) continue;
      layers.set(to, Math.max(layers.get(to)!, layers.get(from)! + 1));
      degree.set(to, degree.get(to)! - 1);
      if (!degree.get(to)) queue.push(to);
    }
  }
  return layers;
}

export function renderDiagramMode(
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
    const layerOf = diagramLayers([...nodeMap.keys()], edges);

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

