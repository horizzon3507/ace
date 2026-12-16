import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canvasTool, renderCanvasImage } from '../src/ai/tools/canvas.js';
import { evaluateMath, preparePlot } from '../src/ai/tools/calc.js';
import { diagramLayers } from '../src/ai/tools/canvas/diagram.js';
import { wrapText } from '../src/ai/tools/canvas/shared.js';
import type { AiConfig, ToolExecutionContext } from '../src/ai/types.js';

function readPngDimensions(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}

function assertValidPng(bytes: Uint8Array, expectedWidth?: number, expectedHeight?: number): void {
  assert.ok(bytes.byteLength > 100, `PNG muito pequeno: ${bytes.byteLength} bytes`);
  // Assinatura PNG: 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual([...bytes.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { width: w, height: h } = readPngDimensions(bytes);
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
      agent: '@cf/zai-org/glm-4.7-flash',
      deep: '@cf/openai/gpt-oss-120b',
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

  it('renderiza diagramas (LR, TD, radial, grid, timeline) com formas e setas', async () => {
    for (const direction of ['LR', 'TD', 'radial', 'grid', 'timeline'] as const) {
      const res = await renderCanvasImage({
        mode: 'diagram',
        direction,
        title: `Fluxo ${direction}`,
        nodes: [
          { id: 'user', label: 'Usuário', date: 'Q1 2025', shape: 'pill', color: 'primary' },
          { id: 'api', label: 'API Gateway', sublabel: 'Cloudflare', date: 'Q2 2025', shape: 'rounded', color: 'canary' },
          { id: 'check', label: 'Cache hit?', date: 'Q3 2025', shape: 'diamond', color: 'online' },
          { id: 'db', label: 'PostgreSQL', date: 'Q4 2025', shape: 'cylinder', color: '#a78bfa' },
          { id: 'done', label: 'OK', date: 'Q1 2026', shape: 'circle', color: 'online' },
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

    // Timeline via layout alias + steps com muitos marcos
    const timelineRes = await renderCanvasImage({
      layout: 'timeline',
      title: 'História da Web',
      steps: [
        { title: 'HTML 1.0', date: '1991', description: 'Primeira especificação publicada por Tim Berners-Lee' },
        { title: 'CSS & JS', date: '1996', description: 'Estilização separada e interatividade no navegador' },
        { title: 'HTML5', date: '2014', description: 'Canvas, vídeo nativo e APIs web modernas' },
        { title: 'ESModules', date: '2017', description: 'Módulos nativos em navegadores e Node' },
        { title: 'WebGPU', date: '2023', description: 'Gráficos e computação de alta performance' },
        { title: 'Web AI', date: '2026', description: 'Inferência assistida e ferramentas visuais' },
      ],
    });
    assert.equal(timelineRes.ok, true, timelineRes.error);
    assert.equal((timelineRes.data as { mode: string }).mode, 'diagram');
    assertValidPng(timelineRes.files![0]!.data, 1080, 620);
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

  it('renderiza tabelas estilizadas (table) e cards/infográficos (card) com auto-altura', async () => {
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

    // Card grande com metrics + pairs + bullets + sections deve auto-expandir acima de 480px
    const tallCard = await renderCanvasImage({
      title: 'Relatório Trimestral de Infraestrutura',
      subtitle: 'Resumo completo sem corte vertical',
      metrics: [
        { label: 'Requisições', value: 3_500_000, delta: '+24%' },
        { label: 'Usuários ativos', value: 12_400, delta: '+11%' },
        { label: 'Uptime', value: '99,98%', delta: '+0,03%' },
        { label: 'Erros', value: '0,02%', delta: '-60%' },
      ],
      bars: [
        { label: 'CPU Cluster A', value: 64, max: 100 },
        { label: 'Memória Cache', value: 78, max: 100 },
      ],
      pairs: [
        { label: 'Região principal', value: 'GRU-1' },
        { label: 'Versão runtime', value: 'Node 22.21' },
        { label: 'Banco de dados', value: 'PostgreSQL 17' },
        { label: 'CDN', value: 'Cloudflare Edge' },
      ],
      bullets: [
        'Latência p95 caiu 42% após otimização do pipeline de ferramentas.',
        'Novos temas visuais e layouts de timeline liberados em produção.',
      ],
      sections: [
        { title: 'Próximos passos', text: 'Expandir cache distribuído e habilitar telemetria por região.' },
      ],
      footer: 'Gerado automaticamente',
    });
    assert.equal(tallCard.ok, true, tallCard.error);
    assert.equal((tallCard.data as { mode: string }).mode, 'card');
    const tallDims = readPngDimensions(tallCard.files![0]!.data);
    assert.equal(tallDims.width, 860);
    assert.ok(tallDims.height > 480, `esperava auto-expansão > 480, recebeu ${tallDims.height}`);

    // Tabela com muitas linhas deve auto-expandir
    const manyRows = Array.from({ length: 18 }, (_, i) => [
      `Serviço ${i + 1}`,
      `Descrição detalhada do componente ${i + 1} operando em alta disponibilidade`,
      `${(i + 1) * 125}ms`,
    ]);
    const tallTable = await renderCanvasImage({
      columns: ['Serviço', 'Descrição', 'Latência'],
      rows: manyRows,
    });
    assert.equal(tallTable.ok, true, tallTable.error);
    assert.equal((tallTable.data as { mode: string }).mode, 'table');
    const tallTableDims = readPngDimensions(tallTable.files![0]!.data);
    assert.ok(tallTableDims.height > 650, `esperava tabela expandida > 650, recebeu ${tallTableDims.height}`);
  });

  it('normaliza aliases top-level, {label, value}, strings numéricas e infere mode automaticamente', async () => {
    // 1. Chart inferido com labels + values + aliases pt-BR e strings numéricas
    const chartPtBr = await renderCanvasImage({
      type: 'barras',
      title: 'Receita Mensal',
      bg: '#10141e',
      labels: ['Jan', 'Fev', 'Mar', 'Abr'],
      values: ['1200', '3500000', '2450,5', '18900'],
      unit: 'R$',
    });
    assert.equal(chartPtBr.ok, true, chartPtBr.error);
    assert.equal((chartPtBr.data as { mode: string }).mode, 'chart');
    assertValidPng(chartPtBr.files![0]!.data);

    // 2. Chart pizza/rosca/linha/dispersao/horizontal/area aliases + {name, value}
    for (const alias of ['pizza', 'rosca', 'linha', 'linhas', 'area', 'horizontal'] as const) {
      const res = await renderCanvasImage({
        type: alias,
        title: `Alias ${alias}`,
        data: [
          { name: 'Alpha', value: '120' },
          { name: 'Beta', value: '85' },
          { name: 'Gamma', value: '45' },
        ],
      });
      assert.equal(res.ok, true, `falhou no alias ${alias}: ${res.error}`);
      assert.equal((res.data as { mode: string }).mode, 'chart');
      assertValidPng(res.files![0]!.data);
    }

    const scatterAlias = await renderCanvasImage({
      type: 'dispersao',
      data: [
        { x: '1', y: '2,5', label: 'P1' },
        { x: '4', y: '9', label: 'P2' },
      ],
    });
    assert.equal(scatterAlias.ok, true, scatterAlias.error);
    assertValidPng(scatterAlias.files![0]!.data);

    // 3. Chart via labels + series (com data interno ao invés de values)
    const seriesChart = await renderCanvasImage({
      labels: ['S1', 'S2', 'S3'],
      series: [
        { name: '2025', data: ['100', '150', '210'], borderColor: '#38bdf8' },
        { name: '2026', data: ['140', '220', '310'], borderColor: '#34b878' },
      ],
    });
    assert.equal(seriesChart.ok, true, seriesChart.error);
    assert.equal((seriesChart.data as { mode: string }).mode, 'chart');
    assertValidPng(seriesChart.files![0]!.data);

    // 4. Chart via nested container { chart: { ... } } e mapa objeto { A: 10, B: 20 }
    const nestedChart = await renderCanvasImage({
      chart: {
        chartType: 'rosca',
        title: 'Distribuição',
        data: { Frontend: 55, Backend: 30, Infra: 15 },
      },
    });
    assert.equal(nestedChart.ok, true, nestedChart.error);
    assertValidPng(nestedChart.files![0]!.data);

    // 5. Diagram inferido com steps em string simples
    const diagramSteps = await renderCanvasImage({
      title: 'Pipeline CI',
      steps: ['Lint', 'Build', 'Tests', 'Deploy'],
    });
    assert.equal(diagramSteps.ok, true, diagramSteps.error);
    assert.equal((diagramSteps.data as { mode: string }).mode, 'diagram');
    assertValidPng(diagramSteps.files![0]!.data);

    // 6. Table inferida via columns + object rows
    const tableObjRows = await renderCanvasImage({
      columns: ['Linguagem', 'Nota'],
      rows: [
        { Linguagem: 'TypeScript', Nota: '10' },
        { Linguagem: 'Rust', Nota: '9.5' },
      ],
    });
    assert.equal(tableObjRows.ok, true, tableObjRows.error);
    assert.equal((tableObjRows.data as { mode: string }).mode, 'table');
    assertValidPng(tableObjRows.files![0]!.data);

    // 7. Math plot inferido via fn string + snake_case bounds
    const mathFn = await renderCanvasImage({
      fn: 'x^2 - 2*x + 1',
      x_min: '-4',
      x_max: '6',
    });
    assert.equal(mathFn.ok, true, mathFn.error);
    assert.equal((mathFn.data as { mode: string }).mode, 'math_plot');
    assertValidPng(mathFn.files![0]!.data);

    // 8. Freeform inferido via shapes/commands/elements/draw
    const freeformAlias = await renderCanvasImage({
      shapes: [
        { type: 'roundRect', x: 40, y: 40, width: 200, height: 100, fill: ['#6366f1', '#ec4899'] },
        { type: 'text', text: 'Inferido!', x: 70, y: 75, textColor: '#ffffff', bold: true },
      ],
    });
    assert.equal(freeformAlias.ok, true, freeformAlias.error);
    assert.equal((freeformAlias.data as { mode: string }).mode, 'freeform');
    assertValidPng(freeformAlias.files![0]!.data);
  });

  it('suporta todos os temas (dark, light, midnight, neon, terminal)', async () => {
    for (const theme of ['dark', 'light', 'midnight', 'neon', 'terminal'] as const) {
      const res = await renderCanvasImage({
        mode: 'chart',
        chartType: 'bar',
        theme,
        title: `Tema ${theme}`,
        data: [
          { label: 'Norte', value: 1400 },
          { label: 'Sul', value: 2800 },
          { label: 'Leste', value: 3900 },
        ],
      });
      assert.equal(res.ok, true, `falhou no tema ${theme}: ${res.error}`);
      assert.equal((res.data as { theme: string }).theme, theme);
      assertValidPng(res.files![0]!.data);
    }
  });

  it('renderiza modo freeform com primitivas novas (triangle, arrow, arc, curve, heart, badge/pill, progress_bar, gradient fill) + valida erros', async () => {
    const res = await canvasTool.execute(
      {
        mode: 'freeform',
        title: 'Desenho livre avançado',
        theme: 'midnight',
        width: 720,
        height: 540,
        filename: 'meu desenho incrível!!.png',
        background: ['#0b1021', '#1a1438'],
        ops: [
          { op: 'grid', spacing: 32, style: 'dots' },
          { op: 'roundRect', x: 36, y: 100, width: 200, height: 110, fill: ['#648de5', '#a78bfa'], shadow: { blur: 12 } },
          { op: 'circle', x: 420, y: 165, radius: 55, fill: { gradient: ['#34b878', '#38bdf8'], angle: 90 }, opacity: 0.85 },
          { op: 'ellipse', x: 470, y: 165, rx: 60, ry: 45, fill: '#f5841f', opacity: 0.5 },
          { op: 'triangle', x: 590, y: 165, size: 80, direction: 'up', fill: ['#f43f5e', '#f5841f'], borderColor: '#ffffff' },
          { op: 'heart', x: 136, y: 300, size: 76, fill: ['#f43f5e', '#ec4899'], shadow: { blur: 14 } },
          { op: 'star', x: 260, y: 300, radius: 36, fill: '#facc15' },
          { op: 'arc', x: 380, y: 300, radius: 38, startAngle: 0, endAngle: 270, degrees: true, stroke: '#38bdf8', width: 6 },
          { op: 'curve', x1: 450, y1: 330, cx: 540, cy: 230, x2: 660, y2: 320, stroke: '#2dd4bf', width: 4, arrow: true },
          { op: 'curve', points: [[450, 380], [520, 340], [590, 400], [660, 360]], stroke: '#a78bfa', width: 3 },
          { op: 'arrow', from: [240, 155], to: [355, 165], curve: -18, label: 'fluxo', color: '#f1f5f9', bidirectional: true },
          { op: 'polygon', points: [[280, 380], [340, 440], [220, 440]], fill: ['#818cf8', '#38bdf8'] },
          { op: 'path', d: 'M 10 80 C 40 10, 65 10, 95 80 S 150 150, 180 80', x: 40, y: 360, stroke: '#eab308', width: 4 },
          { op: 'pill', text: 'NOVO', x: 590, y: 40, fill: ['#34b878', '#2dd4bf'], textColor: '#0f172a' },
          { op: 'progress_bar', x: 40, y: 470, width: 640, height: 14, value: 82, max: 100, label: 'Progresso geral', showPercent: true, fill: ['#648de5', '#34b878'] },
          { op: 'text', text: 'Canvas 2D completo', x: 56, y: 142, size: 17, bold: true, textColor: '#ffffff' },
          { op: 'text', text: 'Auto-stacking sem y explícito funciona normalmente.' },
        ],
      },
      dummyCtx,
    );

    assert.equal(res.ok, true, res.error);
    assert.equal(res.files?.[0]?.name, 'meu-desenho-incrivel.png');
    assertValidPng(res.files![0]!.data, 720, 540);

    const invalid = await canvasTool.execute({ mode: 'chart' }, dummyCtx);
    assert.equal(invalid.ok, false);
    assert.match(invalid.error ?? '', /data/i);
  });

  it('lida com rótulos, títulos e células extremamente longas sem lançar exceção', async () => {
    const veryLongWord = 'SupercalifragilisticexpialidociousIdentificadorExtremamenteLongoSemEspacosParaTestarTruncamento';
    const longChart = await renderCanvasImage({
      mode: 'chart',
      chartType: 'bar',
      title: `Título gigantesco de relatório consolidado para verificar quebra de linha automática sem sobreposição ${veryLongWord}`,
      subtitle: 'Subtítulo igualmente longo descrevendo métricas financeiras, operacionais e de desempenho em múltiplos trimestres consecutivos',
      unit: 'R$',
      xLabel: 'Categorias com nomes muito extensos no eixo horizontal',
      yLabel: 'Volume financeiro consolidado em reais',
      data: [
        { label: `Categoria Extremamente Longa Número Um ${veryLongWord}`, value: 3_500_000 },
        { label: 'Segunda Categoria Bem Extensa Com Várias Palavras', value: 1_250_000 },
        { label: 'Terceira Categoria Também Muito Comprida', value: 4_820_000 },
        { label: 'Quarta Categoria Gigante', value: 980_000 },
      ],
    });
    assert.equal(longChart.ok, true, longChart.error);
    assertValidPng(longChart.files![0]!.data);

    const longPie = await renderCanvasImage({
      mode: 'chart',
      chartType: 'donut',
      title: 'Donut com legendas extensas',
      unit: 'R$',
      data: [
        { label: veryLongWord, value: 1_500_000 },
        { label: 'Outra fatia com descrição muito longa para testar limite da legenda', value: 2_300_000 },
      ],
    });
    assert.equal(longPie.ok, true, longPie.error);
    assertValidPng(longPie.files![0]!.data);

    const longTable = await renderCanvasImage({
      mode: 'table',
      title: 'Tabela com células gigantes',
      headers: ['Identificador Muito Comprido', 'Descrição Completa', 'Status'],
      rows: [
        [veryLongWord, 'Texto muito longo dentro da célula que deve quebrar em duas linhas ou truncar com reticências limpas.', 'Ativo'],
      ],
    });
    assert.equal(longTable.ok, true, longTable.error);
    assertValidPng(longTable.files![0]!.data);
  });
});

describe('wrapText', () => {
  it('trunca strings longas por busca binária sem cortar grafemas', () => {
    let measurements = 0;
    const ctx = {
      measureText(text: string) {
        measurements += 1;
        return { width: [...text].length * 10 };
      },
    } as unknown as Parameters<typeof wrapText>[0];

    const [truncated] = wrapText(ctx, 'W'.repeat(1024), 160, 1);
    assert.equal(truncated, `${'W'.repeat(15)}…`);
    assert.ok(measurements < 20, `measurements=${measurements}`);

    const graphemeMeasurementsCtx = {
      measureText(text: string) {
        return { width: [...text].length * 10 };
      },
    } as unknown as Parameters<typeof wrapText>[0];
    const [graphemeTruncated] = wrapText(graphemeMeasurementsCtx, '👩‍💻'.repeat(20), 50, 1);
    assert.equal(graphemeTruncated, '👩‍💻…');
  });
});

describe('diagramLayers', () => {
  it('calcula camadas pelo caminho mais longo e quebra ciclos deterministicamente', () => {
    const layers = diagramLayers(
      ['A', 'B', 'C', 'D', 'E'],
      [
        { from: 'A', to: 'C' },
        { from: 'A', to: 'B' },
        { from: 'B', to: 'C' },
        { from: 'D', to: 'E' },
        { from: 'E', to: 'D' },
        { from: 'C', to: 'C' },
      ],
    );
    assert.deepEqual(
      ['A', 'B', 'C', 'D', 'E'].map((id) => layers.get(id)),
      [0, 1, 2, 0, 1],
    );
  });
});

describe('preparePlot', () => {
  it('reutiliza tokens e avalia x sem expor a variável em evaluateMath', () => {
    const plot = preparePlot('1/x');
    assert.throws(() => plot(0));
    assert.equal(plot(1e-10), 1e10);
    assert.equal(preparePlot('x^2')(-3), 9);
    assert.throws(() => evaluateMath('x'));
  });
});
