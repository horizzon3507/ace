import type { Embed } from 'yuzuha';

import { completeChat } from './client.js';
import type { AiPool } from './pool.js';
import { executeToolCalls, parseToolArguments } from './tools/index.js';
import type {
  AiAttachment,
  AiConfig,
  AiToolName,
  ChatCompletionResult,
  ChatMessage,
  RouteDecision,
  SourceLink,
  ToolChoice,
  ToolExecutionContext,
  ToolSchema,
} from './types.js';

export type ToolTiming = {
  readonly name: string;
  readonly ms: number;
  readonly ok: boolean;
};

export type StepToolChoiceContext = {
  readonly step: number;
  readonly activeToolNames: readonly AiToolName[];
  readonly canvasEnabled: boolean;
  readonly calledRenderCanvas: boolean;
  readonly calledCreateEmbed: boolean;
  readonly forcedCanvasRetry: boolean;
  readonly collectedFilesCount: number;
  readonly collectedEmbedsCount: number;
};

export type AgentLoopParams = {
  readonly signal?: AbortSignal;
  readonly report?: (name: string) => Promise<void>;
  readonly pool: AiPool;
  readonly config: AiConfig;
  readonly decision: RouteDecision;
  readonly messages: readonly ChatMessage[];
  readonly activeToolNames: readonly AiToolName[];
  readonly tools: readonly ToolSchema[];
  readonly toolCtx: ToolExecutionContext;
  readonly turnStartedAt: number;
  readonly initialSources?: readonly SourceLink[];
  readonly perfNow?: () => number;
};

export type AgentLoopResult = {
  readonly finalText: string;
  readonly lastModel: string;
  readonly lastAccountIndex: number;
  readonly totalInputTokens: number;
  readonly totalOutputTokens: number;
  readonly totalNeurons: number;
  readonly hasUsage: boolean;
  readonly firstTtftMs?: number;
  readonly totalGenMs: number;
  readonly hasStreamed: boolean;
  readonly hadToolExecution: boolean;
  readonly collectedEmbeds: readonly Embed[];
  readonly collectedFiles: readonly AiAttachment[];
  readonly collectedSources: readonly SourceLink[];
  readonly toolTimings: readonly ToolTiming[];
};

const MAX_EMBEDS_PER_REPLY = 4;
const MAX_FILES_PER_REPLY = 4;
const MIN_ELAPSED_CUTOFF_MS = 22_000;

const FORCE_SINGLE_STEP0_TOOLS = new Set<AiToolName>([
  'render_canvas',
  'create_embed',
  'weather',
  'market_quote',
  'calculate',
]);

const LEAKED_TOOL_CHATTER_START_RE =
  /^(?:\{|\[|```|<\/?tool_call\b|<function\b|(?:render_canvas|create_embed)\s*\()/i;
const LEAKED_TOOL_CHATTER_BODY_RE =
  /<\/?tool_call\b|"(?:tool_calls|arguments|mode|chartType|ops)"\s*:/i;

function isReasoningModel(model: string): boolean {
  return (
    model.startsWith('@cf/openai/gpt-oss-') ||
    model.startsWith('openai/gpt-oss-') ||
    model.startsWith('moonshotai/kimi-')
  );
}

export function maxTokensForProfile(profile: string, cap: number, model = ''): number {
  if (profile === 'ultra_fast') return Math.min(cap, 160);
  if (profile === 'fast') return Math.min(cap, 420);
  if (profile === 'agent') return Math.min(cap, 520);
  if (profile === 'deep') {
    // @external Modelos com reasoning interno contam esse raciocínio dentro de max_tokens.
    return isReasoningModel(model) ? Math.max(cap, 1_500) : Math.min(cap, 650);
  }
  return cap;
}

export function looksLikeLeakedToolChatter(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  if (LEAKED_TOOL_CHATTER_START_RE.test(trimmed)) return true;
  if (LEAKED_TOOL_CHATTER_BODY_RE.test(trimmed)) return true;
  return false;
}

export function resolveStepToolChoice(ctx: StepToolChoiceContext): ToolChoice {
  if (
    ctx.step === 0 &&
    ctx.activeToolNames.length === 1 &&
    FORCE_SINGLE_STEP0_TOOLS.has(ctx.activeToolNames[0]!)
  ) {
    return { type: 'function', function: { name: ctx.activeToolNames[0]! } };
  }
  if (
    (ctx.step > 0 || ctx.forcedCanvasRetry) &&
    ctx.canvasEnabled &&
    !ctx.calledRenderCanvas &&
    ctx.collectedFilesCount === 0
  ) {
    return { type: 'function', function: { name: 'render_canvas' } };
  }
  if (
    ctx.step > 0 &&
    ctx.activeToolNames.includes('create_embed') &&
    !ctx.calledCreateEmbed &&
    ctx.collectedEmbedsCount === 0
  ) {
    return { type: 'function', function: { name: 'create_embed' } };
  }
  return 'auto';
}

function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(record).sort()) {
      sorted[key] = canonicalizeJsonValue(record[key]);
    }
    return sorted;
  }
  return value;
}

export function buildToolCallSignature(name: string, args: string | Record<string, unknown>): string {
  const normalizedName = name.trim().toLowerCase();
  try {
    const parsed = typeof args === 'string' ? parseToolArguments(args) : args;
    return `${normalizedName}:${JSON.stringify(canonicalizeJsonValue(parsed))}`;
  } catch (error) {
    if (typeof args !== 'string') throw error;
    return `${normalizedName}:${args.trim()}`;
  }
}

export async function runAgentLoop(params: AgentLoopParams): Promise<AgentLoopResult> {
  const { pool, config, decision, activeToolNames, tools, toolCtx, turnStartedAt } = params;
  const perfNow = params.perfNow ?? (() => performance.now());

  const messages: ChatMessage[] = [...params.messages];
  const collectedEmbeds: Embed[] = [];
  const collectedFiles: AiAttachment[] = [];
  const collectedSources: SourceLink[] = [];
  const seenSourceUrls = new Set<string>();
  const toolTimings: ToolTiming[] = [];

  if (params.initialSources) {
    for (const source of params.initialSources) {
      const url = source.url.trim();
      if (url.length === 0 || seenSourceUrls.has(url)) continue;
      seenSourceUrls.add(url);
      collectedSources.push(source);
    }
  }

  const maxToolSteps = Math.max(0, Math.floor(config.maxToolSteps));
  const primaryModel = config.models[decision.profile];
  const stepMaxTokens = maxTokensForProfile(
    decision.profile,
    config.maxCompletionTokens,
    primaryModel,
  );
  const canvasEnabled = activeToolNames.includes('render_canvas');
  const isReasoning = isReasoningModel(primaryModel);
  const elapsedCutoffMs = Math.max(config.requestTimeoutMs * 1.4, MIN_ELAPSED_CUTOFF_MS);

  let finalText = '';
  let lastModel = primaryModel;
  let lastAccountIndex = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalNeurons = 0;
  let hasUsage = false;
  let firstTtftMs: number | undefined;
  let totalGenMs = 0;
  let hasStreamed = false;
  let hadToolExecution = false;

  let allowToolsNextStep = tools.length > 0;
  let calledCreateEmbed = false;
  let calledRenderCanvas = false;
  let forcedCanvasRetry = false;
  const toolHistory = { signature: buildToolCallSignature, succeeded: new Set<string>() };

  for (let step = 0; step <= maxToolSteps; step += 1) {
    params.signal?.throwIfAborted();
    const canUseTools = allowToolsNextStep && step < maxToolSteps;
    const stepTemperature = canUseTools && (step === 0 || forcedCanvasRetry) ? 0.3 : 0.72;
    const currentMaxTokens =
      canUseTools && canvasEnabled
        ? Math.max(stepMaxTokens, 1_300)
        : canUseTools && !canvasEnabled && step === 0 && !isReasoning
          ? Math.min(stepMaxTokens, 320)
          : stepMaxTokens;
    const currentTimeoutMs =
      canUseTools && canvasEnabled
        ? Math.max(config.requestTimeoutMs, 25_000)
        : decision.profile === 'deep'
          ? Math.max(config.requestTimeoutMs, 28_000)
          : config.requestTimeoutMs;
    const effectiveDisableThinking = primaryModel.startsWith('@cf/')
      ? true
      : decision.disableThinking;

    const stepToolChoice: ToolChoice | undefined = canUseTools
      ? resolveStepToolChoice({
          step,
          activeToolNames,
          canvasEnabled,
          calledRenderCanvas,
          calledCreateEmbed,
          forcedCanvasRetry,
          collectedFilesCount: collectedFiles.length,
          collectedEmbedsCount: collectedEmbeds.length,
        })
      : undefined;

    let result: ChatCompletionResult;
    try {
      result = await completeChat(pool, config, {
        profile: decision.profile,
        messages,
        ...(canUseTools ? { tools, toolChoice: stepToolChoice } : {}),
        disableThinking: effectiveDisableThinking,
        maxTokens: currentMaxTokens,
        temperature: stepTemperature,
        timeoutMs: currentTimeoutMs,
        firstByteTimeoutMs: config.firstByteTimeoutMs,
      });
    } catch (err) {
      if (
        hadToolExecution &&
        (collectedEmbeds.length > 0 || collectedFiles.length > 0 || collectedSources.length > 0)
      ) {
        finalText = collectedEmbeds.length > 0 || collectedFiles.length > 0 ? 'tá na mão' : '';
        break;
      }
      throw err;
    }

    params.signal?.throwIfAborted();
    lastModel = result.model;
    lastAccountIndex = result.accountIndex;
    if (result.usage?.promptTokens !== undefined) {
      totalInputTokens += result.usage.promptTokens;
      hasUsage = true;
    }
    if (result.usage?.completionTokens !== undefined) {
      totalOutputTokens += result.usage.completionTokens;
      hasUsage = true;
    }
    if (result.usage?.neurons !== undefined) {
      totalNeurons += result.usage.neurons;
    }
    if (result.ttftMs !== undefined && firstTtftMs === undefined) {
      firstTtftMs = result.ttftMs;
    }
    if (result.genMs !== undefined) {
      totalGenMs += result.genMs;
    }
    if (result.streamed) {
      hasStreamed = true;
    }

    if (result.toolCalls.length > 0 && canUseTools) {
      messages.push({
        role: 'assistant',
        content: result.content ?? '',
        tool_calls: result.toolCalls,
      });

      await params.report?.(result.toolCalls[0]!.function.name);
      params.signal?.throwIfAborted();
      const executed = await executeToolCalls(result.toolCalls, activeToolNames, toolCtx, toolHistory);
      messages.push(...executed.messages);
      if (!executed.timings.length) {
        allowToolsNextStep = false;
        continue;
      }
      hadToolExecution = true;
      toolTimings.push(...executed.timings);

      for (const item of executed.embeds) {
        if (collectedEmbeds.length >= MAX_EMBEDS_PER_REPLY) break;
        collectedEmbeds.push(item);
      }

      for (const file of executed.files) {
        if (collectedFiles.length >= MAX_FILES_PER_REPLY) break;
        collectedFiles.push(file);
      }

      for (const source of executed.sources) {
        const url = source.url.trim();
        if (url.length === 0 || seenSourceUrls.has(url)) continue;
        seenSourceUrls.add(url);
        collectedSources.push(source);
      }

      const executedNames = executed.timings.map((t) => t.name);
      const allOk = executed.timings.every((t) => t.ok);
      const onlyVisualTools =
        executedNames.length > 0 &&
        executedNames.every((name) => name === 'create_embed' || name === 'render_canvas');
      if (onlyVisualTools && allOk && (collectedEmbeds.length > 0 || collectedFiles.length > 0)) {
        const candidate = result.content?.trim() ?? '';
        finalText =
          candidate.length > 0 && !looksLikeLeakedToolChatter(candidate)
            ? candidate
            : 'tá na mão';
        break;
      }

      if (executedNames.includes('create_embed')) {
        calledCreateEmbed = true;
      }
      if (executedNames.includes('render_canvas')) {
        calledRenderCanvas = true;
      }
      const calledWebSearch = executedNames.includes('web_search');
      const calledSports = executedNames.includes('sports');
      const pendingEmbed = activeToolNames.includes('create_embed') && !calledCreateEmbed;
      const pendingCanvas = activeToolNames.includes('render_canvas') && !calledRenderCanvas;
      const canFollowUpWeb =
        (calledWebSearch && activeToolNames.includes('fetch_page')) ||
        (calledSports && activeToolNames.includes('web_search') && !calledWebSearch);

      const elapsedMs = perfNow() - turnStartedAt;
      const needsPendingVisual =
        (pendingCanvas && collectedFiles.length === 0) ||
        (pendingEmbed && collectedEmbeds.length === 0);

      if (elapsedMs > elapsedCutoffMs && !needsPendingVisual) {
        allowToolsNextStep = false;
      } else {
        allowToolsNextStep = !allOk || pendingEmbed || pendingCanvas || canFollowUpWeb;
      }
      continue;
    }

    if (
      canUseTools &&
      canvasEnabled &&
      !calledRenderCanvas &&
      collectedFiles.length === 0 &&
      !forcedCanvasRetry &&
      step + 1 < maxToolSteps
    ) {
      forcedCanvasRetry = true;
      messages.push({
        role: 'assistant',
        content: result.content ?? '',
      });
      messages.push({
        role: 'user',
        content:
          'chame a ferramenta render_canvas agora com os dados ou primitivas para gerar o PNG real. não responda só texto.',
      });
      continue;
    }

    const rawContent = result.content ?? '';
    if (rawContent.trim().length === 0 && hadToolExecution) {
      finalText = collectedEmbeds.length > 0 || collectedFiles.length > 0 ? 'tá na mão' : '';
    } else {
      finalText = rawContent;
    }
    break;
  }

  return {
    finalText,
    lastModel,
    lastAccountIndex,
    totalInputTokens,
    totalOutputTokens,
    totalNeurons,
    hasUsage,
    ...(firstTtftMs !== undefined ? { firstTtftMs } : {}),
    totalGenMs,
    hasStreamed,
    hadToolExecution,
    collectedEmbeds,
    collectedFiles,
    collectedSources,
    toolTimings,
  };
}
