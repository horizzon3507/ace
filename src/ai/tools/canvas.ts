import { createCanvas } from 'yuzuha/canvas';

import type { ToolDefinition, ToolResult } from '../types.js';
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
import { computeTableLayout, extractTableData, renderTableMode } from './canvas/table.js';

export { ensureCanvasFonts } from './canvas/shared.js';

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
