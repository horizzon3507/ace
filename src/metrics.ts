import type { CommandContext, Middleware } from 'yuzuha';
import { emit } from './cli-util.js';

export type MetricsSinkFn = (label: string, detail: string) => void;

export type AiTurnLogStats = {
  readonly profile: string;
  readonly model: string;
  readonly accountIndex: number;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly neurons?: number;
  readonly inputChars: number;
  readonly outputChars: number;
  readonly ttftMs?: number;
  readonly genMs?: number;
  readonly totalMs: number;
  readonly tools?: readonly { readonly name: string; readonly ms: number; readonly ok: boolean }[];
  readonly author?: string;
  readonly streamed?: boolean;
};

export type AiToolLogStats = {
  readonly name: string;
  readonly ok: boolean;
  readonly ms: number;
  readonly inputBytes: number;
  readonly outputBytes: number;
};

export type InteractionLogStats = {
  readonly label: string;
  readonly name: string;
  readonly status: string;
  readonly ms: number;
  readonly inputBytes: number;
  readonly outputBytes: number;
  readonly inputChars?: number;
  readonly outputChars?: number;
  readonly author?: string;
};

type CommandMeasurement = {
  readonly startedAt: number;
  readonly inputBytes: number;
  readonly inputChars: number;
  outputBytes: number;
  outputChars: number;
};

const MAX_PENDING_MEASUREMENTS = 512;
const MAX_RECENT_TURNS = 50;
const commandMeasurements = new Map<string, CommandMeasurement>();

export type AiTurnMetricEntry = {
  readonly at: number;
  readonly profile: string;
  readonly model: string;
  readonly accountIndex: number;
  readonly ttftMs: number | null;
  readonly totalMs: number;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly neurons: number;
  readonly toolsCount: number;
  readonly streamed: boolean;
};

export type MetricsSnapshot = {
  readonly startedAt: number;
  readonly commandsTotal: number;
  readonly interactionsTotal: number;
  readonly turnsTotal: number;
  readonly profiles: {
    readonly ultra_fast: number;
    readonly fast: number;
    readonly agent: number;
    readonly deep: number;
    readonly other: number;
  };
  readonly avgTtftMs: number | null;
  readonly avgTurnMs: number | null;
  readonly neuronsTotal: number;
  readonly tools: {
    readonly total: number;
    readonly ok: number;
    readonly error: number;
  };
  readonly recentTurns: readonly AiTurnMetricEntry[];
};

let metricsStartedAt = Date.now();
let commandsTotal = 0;
let interactionsTotal = 0;
let turnsTotal = 0;
let profileCounts = {
  ultra_fast: 0,
  fast: 0,
  agent: 0,
  deep: 0,
  other: 0,
};
let ttftSumMs = 0;
let ttftCount = 0;
let turnMsSum = 0;
let neuronsTotal = 0;
let toolsTotal = 0;
let toolsOk = 0;
let toolsError = 0;
const recentTurns: AiTurnMetricEntry[] = [];

export function resetMetricsSnapshot(): void {
  metricsStartedAt = Date.now();
  commandsTotal = 0;
  interactionsTotal = 0;
  turnsTotal = 0;
  profileCounts = {
    ultra_fast: 0,
    fast: 0,
    agent: 0,
    deep: 0,
    other: 0,
  };
  ttftSumMs = 0;
  ttftCount = 0;
  turnMsSum = 0;
  neuronsTotal = 0;
  toolsTotal = 0;
  toolsOk = 0;
  toolsError = 0;
  recentTurns.length = 0;
}

export function getMetricsSnapshot(): MetricsSnapshot {
  return {
    startedAt: metricsStartedAt,
    commandsTotal,
    interactionsTotal,
    turnsTotal,
    profiles: { ...profileCounts },
    avgTtftMs: ttftCount > 0 ? Math.round(ttftSumMs / ttftCount) : null,
    avgTurnMs: turnsTotal > 0 ? Math.round(turnMsSum / turnsTotal) : null,
    neuronsTotal: Math.round(neuronsTotal * 100) / 100,
    tools: {
      total: toolsTotal,
      ok: toolsOk,
      error: toolsError,
    },
    recentTurns: recentTurns.slice(),
  };
}

let sinkOverride: MetricsSinkFn | null = null;

function isTestProcess(): boolean {
  return process.argv.some((arg) => arg === '--test' || arg.endsWith('.test.ts'));
}

function shouldLogMetrics(): boolean {
  if (sinkOverride !== null) return true;
  const flag = process.env.ACE_METRICS_LOG;
  if (flag === '0' || flag === 'false') return false;
  if (flag === '1' || flag === 'true') return true;
  return !isTestProcess();
}

export function setMetricsSink(sink: MetricsSinkFn | null): void {
  sinkOverride = sink;
}

export function emitMetric(label: string, detail: string): void {
  if (!shouldLogMetrics()) return;
  if (sinkOverride) {
    sinkOverride(label, detail);
    return;
  }
  emit(label, detail);
}

export function payloadByteSize(payload: unknown): { bytes: number; chars: number } {
  if (typeof payload === 'string') {
    return { bytes: Buffer.byteLength(payload, 'utf8'), chars: payload.length };
  }
  if (!payload || typeof payload !== 'object') {
    return { bytes: 0, chars: 0 };
  }
  const obj = payload as Record<string, unknown>;
  let text = '';
  if (typeof obj.content === 'string') text += obj.content;
  if (Array.isArray(obj.embeds) && obj.embeds.length > 0) {
    try {
      text += JSON.stringify(obj.embeds);
    } catch {
      // ignora estrutura não serializável
    }
  }
  let fileBytes = 0;
  if (Array.isArray(obj.files) && obj.files.length > 0) {
    for (const file of obj.files) {
      if (file && typeof file === 'object' && 'data' in file) {
        const data = (file as { data?: unknown }).data;
        if (Buffer.isBuffer(data) || data instanceof Uint8Array) {
          fileBytes += data.byteLength;
        }
      }
    }
  }
  return { bytes: Buffer.byteLength(text, 'utf8') + fileBytes, chars: text.length };
}

export function formatDuration(ms: number): string {
  const safe = Number.isFinite(ms) && ms >= 0 ? ms : 0;
  if (safe < 1_000) return `${Math.round(safe)}ms`;
  return `${(safe / 1_000).toFixed(2)}s`;
}

export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  if (safe < 1_024) return `${Math.round(safe)} B`;
  if (safe < 1_048_576) return `${(safe / 1_024).toFixed(1)} KB`;
  return `${(safe / 1_048_576).toFixed(2)} MB`;
}

export function formatTokenSpeed(tokens: number, ms: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0 || !Number.isFinite(ms) || ms <= 0) {
    return '0 tok/s';
  }
  const tps = tokens / (ms / 1_000);
  if (tps >= 100) return `${Math.round(tps)} tok/s`;
  return `${tps.toFixed(1)} tok/s`;
}

export function formatByteSpeed(bytes: number, ms: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0 || !Number.isFinite(ms) || ms <= 0) {
    return '0 B/s';
  }
  const bps = bytes / (ms / 1_000);
  if (bps < 1_024) return `${Math.round(bps)} B/s`;
  if (bps < 1_048_576) return `${(bps / 1_024).toFixed(1)} KB/s`;
  return `${(bps / 1_048_576).toFixed(2)} MB/s`;
}

export function shortModelName(model: string): string {
  const idx = model.lastIndexOf('/');
  const base = idx >= 0 ? model.slice(idx + 1) : model;
  return base.replace(/-instruct-fp8-fast$/i, '-fp8').replace(/-instruct-fast$/i, '-fast').replace(/-instruct$/i, '');
}

export function formatAiTurnMetrics(stats: AiTurnLogStats): string {
  const model = shortModelName(stats.model);
  const totalMs = Math.max(1, stats.totalMs);
  const ttftMs = stats.ttftMs !== undefined && stats.ttftMs > 0 ? stats.ttftMs : undefined;
  const genMs =
    stats.genMs !== undefined && stats.genMs > 0
      ? stats.genMs
      : ttftMs !== undefined
        ? Math.max(1, totalMs - ttftMs)
        : totalMs;

  const inPart =
    stats.inputTokens !== undefined && stats.inputTokens > 0
      ? `in ${stats.inputTokens} tok (${formatTokenSpeed(stats.inputTokens, ttftMs ?? totalMs)})`
      : `in ${stats.inputChars} ch (${formatByteSpeed(stats.inputChars, ttftMs ?? totalMs)})`;

  const outPart =
    stats.outputTokens !== undefined && stats.outputTokens > 0
      ? `out ${stats.outputTokens} tok (${formatTokenSpeed(stats.outputTokens, genMs)})`
      : `out ${stats.outputChars} ch (${formatByteSpeed(stats.outputChars, genMs)})`;

  const parts: string[] = [
    `${stats.profile} ${model} c#${stats.accountIndex}`,
    `${inPart} · ${outPart}`,
  ];

  if (ttftMs !== undefined) {
    parts.push(`ttft ${formatDuration(ttftMs)}`);
  }

  if (stats.tools && stats.tools.length > 0) {
    const toolMs = stats.tools.reduce((sum, item) => sum + item.ms, 0);
    const names = stats.tools.map((item) => (item.ok ? item.name : `${item.name}!`)).join(',');
    parts.push(`tools ${formatDuration(toolMs)} (${names})`);
  }

  if (stats.neurons !== undefined && stats.neurons > 0) {
    parts.push(`${stats.neurons.toFixed(1)}n`);
  }

  parts.push(`total ${formatDuration(totalMs)}`);
  if (stats.author) parts.push(stats.author);
  return parts.join('  ');
}

export function formatAiToolMetrics(stats: AiToolLogStats): string {
  const ms = Math.max(1, stats.ms);
  const state = stats.ok ? 'ok' : 'erro';
  return `${stats.name}  ${state}  ${formatDuration(ms)}  in ${formatBytes(stats.inputBytes)} · out ${formatBytes(stats.outputBytes)} (${formatByteSpeed(stats.outputBytes, ms)})`;
}

export function formatInteractionMetrics(stats: InteractionLogStats): string {
  const ms = Math.max(1, stats.ms);
  const inPart = `in ${formatBytes(stats.inputBytes)} (${formatByteSpeed(stats.inputBytes, ms)})`;
  const outPart =
    stats.outputBytes > 0
      ? `out ${formatBytes(stats.outputBytes)} (${formatByteSpeed(stats.outputBytes, ms)})`
      : 'out 0 B';
  const parts = [stats.name, stats.status, formatDuration(ms), `${inPart} · ${outPart}`];
  if (stats.author) parts.push(stats.author);
  return parts.join('  ');
}

export function logAiTurn(stats: AiTurnLogStats): void {
  turnsTotal += 1;
  if (
    stats.profile === 'ultra_fast' ||
    stats.profile === 'fast' ||
    stats.profile === 'agent' ||
    stats.profile === 'deep'
  ) {
    profileCounts[stats.profile] += 1;
  } else {
    profileCounts.other += 1;
  }

  const ttftMs =
    stats.ttftMs !== undefined && Number.isFinite(stats.ttftMs) && stats.ttftMs > 0
      ? Math.round(stats.ttftMs)
      : null;
  if (ttftMs !== null) {
    ttftSumMs += ttftMs;
    ttftCount += 1;
  }

  const totalMs = Number.isFinite(stats.totalMs) && stats.totalMs >= 0 ? Math.round(stats.totalMs) : 0;
  turnMsSum += totalMs;

  const neurons =
    stats.neurons !== undefined && Number.isFinite(stats.neurons) && stats.neurons > 0 ? stats.neurons : 0;
  neuronsTotal += neurons;

  if (recentTurns.length >= MAX_RECENT_TURNS) {
    recentTurns.shift();
  }
  recentTurns.push({
    at: Date.now(),
    profile: stats.profile,
    model: shortModelName(stats.model),
    accountIndex: stats.accountIndex,
    ttftMs,
    totalMs,
    inputTokens:
      stats.inputTokens !== undefined && Number.isFinite(stats.inputTokens) ? stats.inputTokens : null,
    outputTokens:
      stats.outputTokens !== undefined && Number.isFinite(stats.outputTokens) ? stats.outputTokens : null,
    neurons: Math.round(neurons * 100) / 100,
    toolsCount: stats.tools?.length ?? 0,
    streamed: Boolean(stats.streamed),
  });

  emitMetric('ia', formatAiTurnMetrics(stats));
}

export function logAiTool(stats: AiToolLogStats): void {
  toolsTotal += 1;
  if (stats.ok) toolsOk += 1;
  else toolsError += 1;
  emitMetric('ia:tool', formatAiToolMetrics(stats));
}

export function logAiWarn(detail: string): void {
  emitMetric('ia:warn', detail);
}

export function logInteraction(stats: InteractionLogStats): void {
  interactionsTotal += 1;
  if (stats.label === 'comando') {
    commandsTotal += 1;
  }
  emitMetric(stats.label, formatInteractionMetrics(stats));
}

function recordMeasurement(messageId: string, entry: CommandMeasurement): void {
  if (commandMeasurements.size >= MAX_PENDING_MEASUREMENTS) {
    const oldest = commandMeasurements.keys().next().value;
    if (oldest !== undefined) commandMeasurements.delete(oldest);
  }
  commandMeasurements.set(messageId, entry);
}

export function createCommandMetricsMiddleware(): Middleware {
  return async (ctx: CommandContext, next: () => Promise<void>) => {
    const content = ctx.message.content ?? '';
    const entry: CommandMeasurement = {
      startedAt: performance.now(),
      inputBytes: Buffer.byteLength(content, 'utf8'),
      inputChars: content.length,
      outputBytes: 0,
      outputChars: 0,
    };
    const key = ctx.message.id || `${ctx.channelID}:${Date.now()}`;
    recordMeasurement(key, entry);

    const origReply = ctx.reply.bind(ctx);
    const origSend = ctx.send.bind(ctx);
    const wrapped = ctx as unknown as {
      reply: (...args: unknown[]) => Promise<unknown>;
      send: (...args: unknown[]) => Promise<unknown>;
    };
    wrapped.reply = async (...args: unknown[]) => {
      const sized = payloadByteSize(args[0]);
      entry.outputBytes += sized.bytes;
      entry.outputChars += sized.chars;
      return origReply(...(args as Parameters<typeof origReply>));
    };
    wrapped.send = async (...args: unknown[]) => {
      const sized = payloadByteSize(args[0]);
      entry.outputBytes += sized.bytes;
      entry.outputChars += sized.chars;
      return origSend(...(args as Parameters<typeof origSend>));
    };

    try {
      await next();
    } finally {
      wrapped.reply = origReply as (...args: unknown[]) => Promise<unknown>;
      wrapped.send = origSend as (...args: unknown[]) => Promise<unknown>;
    }
  };
}

export function consumeCommandMeasurement(
  messageId: string,
  fallbackInput = '',
): { ms: number; inputBytes: number; outputBytes: number; inputChars: number; outputChars: number } {
  const found = commandMeasurements.get(messageId);
  if (found) {
    commandMeasurements.delete(messageId);
    return {
      ms: Math.max(0.1, performance.now() - found.startedAt),
      inputBytes: found.inputBytes,
      outputBytes: found.outputBytes,
      inputChars: found.inputChars,
      outputChars: found.outputChars,
    };
  }
  return {
    ms: 1,
    inputBytes: Buffer.byteLength(fallbackInput, 'utf8'),
    outputBytes: 0,
    inputChars: fallbackInput.length,
    outputChars: 0,
  };
}
