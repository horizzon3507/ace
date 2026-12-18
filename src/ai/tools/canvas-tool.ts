import type { ToolDefinition, ToolResult } from '../types.js';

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
      const { renderCanvasImage } = await import('./canvas.js');
      return await renderCanvasImage(args);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao renderizar imagem no canvas.';
      return { ok: false, error: msg };
    }
  },
};
