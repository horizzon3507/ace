import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canvasTool, renderCanvasImage } from '../src/ai/tools/canvas.js';
import type { AiConfig, ToolExecutionContext } from '../src/ai/types.js';

function assertValidPng(bytes: Uint8Array, expectedWidth?: number, expectedHeight?: number): void {
  assert.ok(bytes.byteLength > 100, `PNG muito pequeno: ${bytes.byteLength} bytes`);
  // Assinatura PNG: 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual([...bytes.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint32(16, false);
  const h = view.getUint32(20, false);
  if (expectedWidth !== undefined) assert.equal(w, expectedWidth);
  if (expectedHeight !== undefined) assert.equal(h, expectedHeight);
}

const dummyCtx: ToolExecutionContext = {
  config: {
    enabled: true,
    credentials: [],
    models: {
      ultra_fast: '@cf/google/gemma-4-26b-a4b-it',
      fast: '@cf/zai-org/glm-4.7-flash',
      agent: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      deep: '@cf/qwen/qwen3.8-27b',
      fallback: '@cf/google/gemma-4-26b-a4b-it',
    },
    classifierEnabled: false,
    classifierModel: '@cf/cloudflare/clef-flash',
    reasoningEffort: 'low',
    tavilyApiKeys: [],
    allowDms: true,
    ownersOnly: false,
    userCooldownMs: 0,
    userMaxPerMinute: 100,
    guildMaxPerMinute: 100,
    maxConcurrentAuthors: 3,
    maxToolSteps: 4,
    requestTimeoutMs: 5_000,
    firstByteTimeoutMs: 2_500,
    toolTimeoutMs: 5_000,
    maxCompletionTokens: 900,
    maxMemoryTurns: 12,
    memoryTtlMs: 600_000,
    accountCooldownMs: 30_000,
  } as AiConfig,
  channelId: 'ch-canvas',
  guildId: 'g-canvas',
  userId: 'u-canvas',
};

describe('render_canvas (yuzuha/canvas)', () => {
  it('renderiza todos os tipos de gráfico (bar, horizontal_bar, line, area, pie, donut, radar, scatter)', async () => {
    const types = ['bar', 'horizontal_bar', 'line', 'area', 'pie', 'donut', 'radar'] as const;
    for (const chartType of types) {
      const res = await renderCanvasImage({
        mode: 'chart',
        chartType,
        title: `Gráfico ${chartType}`,
        subtitle: 'Teste automatizado',
        unit: '%',
        width: 720,
        height: 440,
        data: [
          { label: 'TypeScript', value: 45 },
          { label: 'Rust', value: 28 },
          { label: 'Python', value: 19 },
          { label: 'Go', value: 8 },
        ],
      });
      assert.equal(res.ok, true, `falhou em ${chartType}: ${res.error}`);
      assert.equal(res.files?.length, 1);
      assertValidPng(res.files![0]!.data, 720, 440);
      assert.ok(res.files![0]!.name.endsWith('.png'));
    }

    const multiSeries = await renderCanvasImage({
      mode: 'chart',
      chartType: 'line',
      title: 'Latência por região',
      theme: 'light',
      labels: ['Jan', 'Fev', 'Mar', 'Abr'],
      datasets: [
        { label: 'GRU', values: [18, 16, 15, 14], color: 'primary' },
        { label: 'IAD', values: [110, 105, 98, 95], color: 'canary' },
      ],
      unit: 'ms',
    });
    assert.equal(multiSeries.ok, true);
    assertValidPng(multiSeries.files![0]!.data);

    const scatter = await renderCanvasImage({
      mode: 'chart',
      chartType: 'scatter',
      title: 'Dispersão',
      data: [
        { x: 1, y: 2.5, label: 'A' },
        { x: 2, y: 4.1, label: 'B' },
        { x: 3.5, y: 6.8, label: 'C' },
      ],
    });
    assert.equal(scatter.ok, true);
    assertValidPng(scatter.files![0]!.data);
  });

  it('renderiza diagramas (LR, TD, radial, grid) com formas e setas', async () => {
    for (const direction of ['LR', 'TD', 'radial', 'grid'] as const) {
      const res = await renderCanvasImage({
        mode: 'diagram',
        direction,
        title: `Fluxo ${direction}`,
        nodes: [
          { id: 'user', label: 'Usuário', shape: 'pill', color: 'primary' },
          { id: 'api', label: 'API Gateway', sublabel: 'Cloudflare', shape: 'rounded', color: 'canary' },
          { id: 'check', label: 'Cache hit?', shape: 'diamond', color: 'online' },
          { id: 'db', label: 'PostgreSQL', shape: 'cylinder', color: '#a78bfa' },
          { id: 'done', label: 'OK', shape: 'circle', color: 'online' },
        ],
        edges: [
          { from: 'user', to: 'api', label: 'HTTPS' },
          { from: 'api', to: 'check' },
          { from: 'check', to: 'db', label: 'miss', style: 'dashed' },
          { from: 'db', to: 'api', label: 'dados', bidirectional: false },
          { from: 'check', to: 'done', label: 'hit' },
        ],
      });
      assert.equal(res.ok, true, `falhou em ${direction}: ${res.error}`);
      assertValidPng(res.files![0]!.data, 1080, 620);
    }
  });

  it('renderiza plotagem matemática segura (math_plot) com múltiplas funções e assíntotas', async () => {
    const res = await renderCanvasImage({
      mode: 'math_plot',
      title: 'Funções trigonométricas e recíproca',
      xMin: -6.28,
      xMax: 6.28,
      yMin: -4,
      yMax: 4,
      functions: [
        { expr: 'sin(x)', label: 'sen(x)', color: '#648de5' },
        { expr: 'cos(x)', label: 'cos(x)', color: '#34b878' },
        { expr: '1 / x', label: '1/x', color: '#f5841f' },
      ],
    });
    assert.equal(res.ok, true, res.error);
    assertValidPng(res.files![0]!.data, 960, 560);
  });

  it('renderiza tabelas estilizadas (table) e cards/infográficos (card)', async () => {
    const tableRes = await renderCanvasImage({
      mode: 'table',
      title: 'Comparativo de modelos',
      headers: ['Modelo', 'TTFT', 'Qualidade'],
      rows: [
        ['qwen3.8-27b', '520ms', 'Alta'],
        ['gemma-4-26b', '640ms', 'Boa'],
      ],
      align: ['left', 'right', 'center'],
      highlightRows: [0],
    });
    assert.equal(tableRes.ok, true, tableRes.error);
    assertValidPng(tableRes.files![0]!.data);

    const cardRes = await renderCanvasImage({
      mode: 'card',
      badge: 'CANARY 1.0',
      title: 'Status do Ace',
      subtitle: 'Resumo operacional',
      accentColor: 'online',
      stats: [
        { label: 'Contas CF', value: '8', delta: '+100%' },
        { label: 'TTFT médio', value: '480ms', delta: '-42%' },
      ],
      bars: [
        { label: 'Cota diária', value: 3200, max: 10000, color: 'primary' },
      ],
      body: 'Todos os serviços operando normalmente.',
      footer: 'Ace Canary · Fluxer',
    });
    assert.equal(cardRes.ok, true, cardRes.error);
    assertValidPng(cardRes.files![0]!.data, 860, 480);
  });

  it('renderiza modo freeform com primitivas 2D e Path2D SVG + valida erros de entrada', async () => {
    const res = await canvasTool.execute(
      {
        mode: 'freeform',
        title: 'Desenho livre',
        width: 640,
        height: 480,
        filename: 'meu desenho incrível!!.png',
        backgroundGradient: { from: '#0f172a', to: '#1e293b', angle: 120 },
        ops: [
          { op: 'grid', spacing: 32, style: 'dots' },
          { op: 'rect', x: 40, y: 100, width: 200, height: 120, radius: 14, fill: '#648de5', shadow: { blur: 12 } },
          { op: 'circle', x: 420, y: 200, radius: 70, fill: '#34b878', opacity: 0.7 },
          { op: 'ellipse', x: 470, y: 200, rx: 70, ry: 55, fill: '#f5841f', opacity: 0.55 },
          { op: 'arc', x: 140, y: 340, radius: 40, startAngle: 0, endAngle: 270, degrees: true, stroke: '#38bdf8', width: 6 },
          { op: 'arrow', x1: 245, y1: 160, x2: 345, y2: 190, curve: -20, label: 'fluxo', color: '#f1f5f9' },
          { op: 'polygon', points: [[300, 320], [360, 400], [240, 400]], fill: '#a78bfa' },
          { op: 'path', d: 'M 10 80 C 40 10, 65 10, 95 80 S 150 150, 180 80', x: 410, y: 300, stroke: '#eab308', width: 4 },
          { op: 'badge', text: 'LIVE', x: 520, y: 40, fill: '#34b878', color: '#0f172a' },
          { op: 'progress', x: 40, y: 430, width: 560, height: 14, value: 78, max: 100 },
          { op: 'text', text: 'Canvas 2D completo', x: 60, y: 145, size: 18, bold: true, color: '#ffffff' },
        ],
      },
      dummyCtx,
    );

    assert.equal(res.ok, true, res.error);
    assert.equal(res.files?.[0]?.name, 'meu-desenho-incrivel.png');
    assertValidPng(res.files![0]!.data, 640, 480);

    const invalid = await canvasTool.execute({ mode: 'chart' }, dummyCtx);
    assert.equal(invalid.ok, false);
    assert.match(invalid.error ?? '', /data/i);
  });
});
