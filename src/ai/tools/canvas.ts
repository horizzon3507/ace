import { createCanvas } from 'yuzuha/canvas';

import type { ToolResult } from '../types.js';
import { renderCardMode, estimateCardHeight } from './canvas/card.js';
import { renderChartMode } from './canvas/chart.js';
import { renderDiagramMode } from './canvas/diagram.js';
import { renderMathPlotMode } from './canvas/math.js';
import { normalizeCanvasArgs } from './canvas/normalize.js';
import { executeDrawOps } from './canvas/ops.js';
import {
  clamp,
  drawBackground,
  drawHeader,
  MIN_DIM,
  MAX_DIM,
  resolveTheme,
  sanitizeFilename,
  setFont,
  toNum,
  toOptNum,
  toStr,
  wrapText,
  ensureCanvasFonts,
} from './canvas/shared.js';
import type { ThemeTokens } from './canvas/shared.js';
import { computeTableLayout, extractTableData, renderTableMode, type PreparedTable } from './canvas/table.js';

export { ensureCanvasFonts } from './canvas/shared.js';

function resolveDimensions(
  mode: string,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): { width: number; height: number; table?: PreparedTable } {
  let defaultW = 960;
  let defaultH = 560;
  const hasExplicitHeight = toOptNum(args.height) !== undefined;

  if (mode === 'diagram') {
    defaultW = 1080;
    defaultH = 620;
  } else if (mode === 'table') {
    let table: PreparedTable | undefined;
    const width = clamp(Math.round(toNum(args.width, defaultW)), MIN_DIM, MAX_DIM);
    if (!hasExplicitHeight) {
      const { headers, rows } = extractTableData(args);
      if (headers.length > 0 || rows.length > 0) {
        const scratch = createCanvas(1, 1).getContext('2d');
        const layout = computeTableLayout(scratch, width, theme, headers, rows);
        table = { headers, rows, layout };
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
      table,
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
  const { width, height, table } = resolveDimensions(mode, theme, args);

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
    modeError = renderTableMode(ctx, width, height, theme, args, table);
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

  if (mode !== 'freeform' && Array.isArray(args.ops) && args.ops.length > 0) {
    executeDrawOps(ctx, width, height, theme, args.ops, height - 92);
  }

  const png = await canvas.encode('png');
  const filename = sanitizeFilename(args.filename ?? args.title, mode);
  const description = toStr(args.title);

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
        ...(description ? { description } : {}),
      },
    ],
  };
}

