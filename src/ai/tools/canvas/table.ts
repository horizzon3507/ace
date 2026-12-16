import type { SKRSContext2D } from 'yuzuha/canvas';
import {
  MAX_TABLE_ROWS,
  MAX_TABLE_COLS,
  isRecord,
  toOptNum,
  toStr,
  resolveColor,
  withAlpha,
  setFont,
  wrapText,
  drawRoundedRectPath,
  drawHeader,
} from './shared.js';
import type { ThemeTokens } from './shared.js';

export function extractTableData(args: Record<string, unknown>): {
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

export function computeTableLayout(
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

export function renderTableMode(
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

