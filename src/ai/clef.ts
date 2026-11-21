import type { AiPool } from './pool.js';
import type { AiConfig, AiProfile, AiToolName, RouteDecision } from './types.js';

export type ClefClassification = {
  readonly tier: 'ultra_fast' | 'fast' | 'deep';
  readonly tierConfidence: number;
  readonly canvasProb: number;
  readonly webProb: number;
  readonly embedProb: number;
  readonly latencyMs: number;
  readonly cached: boolean;
};

const CLEF_TIMEOUT_MS = 1_500;
const CLEF_CACHE_TTL_MS = 120_000;
const CLEF_CACHE_MAX = 256;
const CLEF_MAX_INPUT_CHARS = 800;

const CANVAS_THRESHOLD = 0.65;
const WEB_THRESHOLD = 0.72;
const EMBED_THRESHOLD = 0.75;
const TIER_MIN_CONFIDENCE = 0.45;
const DEEP_WITH_TOOLS_CONFIDENCE = 0.65;

const TRIVIAL_GREETING_RE =
  /^(?:oi+|ol[aá]+|e\s*ai|eai|salve|fala|opa|blz|beleza|bom\s+dia|boa\s+tarde|boa\s+noite|valeu|obrigad[oa]|tmj|suave|eae)[!?. ,\w]{0,14}$/i;

type CacheEntry = {
  readonly value: ClefClassification;
  readonly expiresAt: number;
};

const clefCache = new Map<string, CacheEntry>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toProb(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;
}

function clefSelectorFromModel(model: string): string {
  const lower = model.trim().toLowerCase();
  if (lower.endsWith('/clef')) return 'clef';
  return 'clef-flash';
}

export function shouldUseClef(prompt: string, baseDecision: RouteDecision): boolean {
  const trimmed = prompt.trim();
  if (trimmed.length === 0) return false;
  if (baseDecision.tools.length > 0 || baseDecision.profile === 'deep') {
    return false;
  }
  if (trimmed.length <= 24 && TRIVIAL_GREETING_RE.test(trimmed)) {
    return false;
  }
  return true;
}

export function parseClefEnvelope(raw: unknown, latencyMs: number): ClefClassification | null {
  if (!isRecord(raw)) return null;
  const container = isRecord(raw.result) ? raw.result : raw;
  const answers = container.answers;
  if (!isRecord(answers)) return null;

  const tierObj = isRecord(answers.tier) ? answers.tier : undefined;
  const rawChoice = typeof tierObj?.choice === 'string' ? tierObj.choice.trim() : '';
  const tier: ClefClassification['tier'] =
    rawChoice === 'ultra_fast' || rawChoice === 'fast' || rawChoice === 'deep'
      ? rawChoice
      : 'fast';
  const tierConfidence = toProb(tierObj?.confidence);

  const canvasObj = isRecord(answers.canvas) ? answers.canvas : undefined;
  const webObj = isRecord(answers.web) ? answers.web : undefined;
  const embedObj = isRecord(answers.embed) ? answers.embed : undefined;

  return {
    tier,
    tierConfidence,
    canvasProb: toProb(canvasObj?.noul),
    webProb: toProb(webObj?.noul),
    embedProb: toProb(embedObj?.noul),
    latencyMs,
    cached: false,
  };
}

export async function classifyWithClef(
  pool: AiPool,
  config: AiConfig,
  prompt: string,
  options?: { readonly now?: () => number; readonly timeoutMs?: number },
): Promise<ClefClassification | null> {
  if (!config.classifierEnabled || !config.classifierModel.trim()) {
    return null;
  }

  const trimmed = prompt.trim().slice(0, CLEF_MAX_INPUT_CHARS);
  if (!trimmed) return null;

  const nowMs = options?.now?.() ?? Date.now();
  const cacheKey = `${config.classifierModel}:${trimmed.toLowerCase()}`;
  const cached = clefCache.get(cacheKey);
  if (cached && nowMs < cached.expiresAt) {
    return { ...cached.value, latencyMs: 0, cached: true };
  }

  try {
    const res = await pool.runNative(
      config.classifierModel,
      {
        model: clefSelectorFromModel(config.classifierModel),
        state: trimmed,
        questions: {
          tier: {
            type: 'choice',
            instructions:
              'Classifique a complexidade e o tamanho ideal de resposta para a mensagem do usuário.',
            criteria: {
              ultra_fast:
                'saudação, reação, papo casual curtíssimo, zoeira rápida ou fato simples de 1 frase',
              fast: 'opinião, recomendação, comparação curta, dúvida técnica comum, explicação média ou conversa normal',
              deep: 'análise profunda, arquitetura complexa, comparação detalhada com tradeoffs, código extenso ou pesquisa aprofundada',
            },
          },
          canvas: {
            type: 'noul',
            instructions:
              'O usuário pediu para gerar, criar ou desenhar uma imagem, gráfico, diagrama, fluxograma, ilustração, mapa visual, plotagem matemática ou mostrar algo visualmente em imagem?',
          },
          web: {
            type: 'noul',
            instructions:
              'A mensagem exige pesquisa na web, notícias recentes, fatos atuais ou fontes externas?',
          },
          embed: {
            type: 'noul',
            instructions:
              'O usuário pediu explicitamente um embed ou cartão formatado do Fluxer/Discord?',
          },
        },
      },
      { timeoutMs: options?.timeoutMs ?? CLEF_TIMEOUT_MS },
    );

    const parsed = parseClefEnvelope(res.raw, res.latencyMs);
    if (!parsed) return null;

    if (clefCache.size >= CLEF_CACHE_MAX) {
      const oldest = clefCache.keys().next().value;
      if (oldest !== undefined) clefCache.delete(oldest);
    }
    clefCache.set(cacheKey, { value: parsed, expiresAt: nowMs + CLEF_CACHE_TTL_MS });
    return parsed;
  } catch {
    return null;
  }
}

export function mergeRouteWithClef(
  base: RouteDecision,
  clef: ClefClassification | null,
): RouteDecision {
  if (!clef) return base;

  const tools: AiToolName[] = [...base.tools];
  const hasSpecializedLiveTool =
    tools.includes('weather') || tools.includes('market_quote') || tools.includes('sports');

  if (clef.canvasProb >= CANVAS_THRESHOLD && !tools.includes('render_canvas')) {
    tools.push('render_canvas');
  }
  if (clef.embedProb >= EMBED_THRESHOLD && !tools.includes('create_embed')) {
    tools.push('create_embed');
  }
  if (
    clef.webProb >= WEB_THRESHOLD &&
    !hasSpecializedLiveTool &&
    !tools.includes('web_search') &&
    !tools.includes('calculate') &&
    !tools.includes('fetch_page')
  ) {
    tools.push('web_search');
  }

  let profile: AiProfile = base.profile;
  let disableThinking = base.disableThinking;

  if (tools.length > 0) {
    if (
      base.profile === 'deep' ||
      (clef.tier === 'deep' && clef.tierConfidence >= DEEP_WITH_TOOLS_CONFIDENCE && !tools.includes('render_canvas'))
    ) {
      profile = 'deep';
      disableThinking = false;
    } else {
      profile = 'agent';
      disableThinking = true;
    }
  } else if (clef.tierConfidence >= TIER_MIN_CONFIDENCE) {
    profile = clef.tier;
    disableThinking = clef.tier !== 'deep';
  }

  return {
    profile,
    tools,
    disableThinking,
    reason: `${base.reason}+clef:${clef.tier}(${clef.tierConfidence.toFixed(2)})`,
  };
}

export function resetClefCache(): void {
  clefCache.clear();
}
