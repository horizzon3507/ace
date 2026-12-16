import {
  isRecord,
  stripAccents,
  toOptNum,
  toStr,
  CHART_TYPE_ALIASES,
  MODE_ALIASES,
} from './shared.js';

export function normalizeChartType(raw: unknown): string | undefined {
  const key = stripAccents(toStr(raw)).toLowerCase().replace(/[\s-]+/g, '_');
  if (!key) return undefined;
  return CHART_TYPE_ALIASES[key];
}

export function normalizeDiagramDirection(raw: unknown): string {
  const key = stripAccents(toStr(raw, 'LR')).toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'timeline' || key === 'linha_do_tempo' || key === 'cronologia' || key === 'roadmap' || key === 'milestones') {
    return 'TIMELINE';
  }
  if (key === 'radial' || key === 'mindmap' || key === 'circle' || key === 'star') return 'RADIAL';
  if (key === 'grid' || key === 'grade' || key === 'matrix') return 'GRID';
  if (key === 'td' || key === 'tb' || key === 'vertical' || key === 'top_down' || key === 'down') return 'TD';
  return 'LR';
}

export function normalizeCanvasArgs(rawArgs: Record<string, unknown>): {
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

