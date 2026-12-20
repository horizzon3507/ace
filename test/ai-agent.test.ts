import assert from 'node:assert/strict';
import { socialTrigger, noteConversation, imageUrls } from '../src/ai/social.js';
import { beliefPrompt } from '../src/ai/admin.js';
import { formatMetricsFooter } from '../src/ai/delivery.js';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { MemoryStore, SDK } from 'yuzuha';

import {
  extractAiPrompt,
  handleAiMessage,
  splitReplyChunks,
  tryFastCalculate,
} from '../src/ai/agent.js';
import {
  buildChatPayload,
  completeChat,
  parseCompletionEnvelope,
} from '../src/ai/client.js';
import {
  DEFAULT_MODELS,
  DEFAULT_OPENAI_MODELS,
  OPENAI_COMPAT_DEFAULT_MODEL,
  configSignature,
  credentialConfigError,
  loadAiConfig,
} from '../src/ai/config.js';
import { formatSourcesFooter, sendAgentReply } from '../src/ai/delivery.js';
import {
  extractFirstUrl,
  extractSimpleMarketSymbol,
  extractSimpleWeatherLocation,
} from '../src/ai/fast-path.js';
import { runAgentLoop } from '../src/ai/loop.js';
import {
  buildConversationMessages,
  clearGuildMemory,
  readChannelSummary,
  recordTurnAndMaybeCompact,
  writeChannelSummary,
} from '../src/ai/memory.js';
import { AiPool } from '../src/ai/pool.js';
import {
  buildSystemPrompt,
  formatExternalToolData,
  sanitizeAssistantText,
} from '../src/ai/prompt.js';
import {
  bindAiStore,
  botChainDepth,
  checkAiRateLimit,
  getChannelTurns,
  getSharedPool,
  isAgentMessage,
  markAgentMessage,
  MAX_BOT_CHAIN_TURNS,
  resetAiState,
  resetBotChain,
} from '../src/ai/state.js';
import { clearGuildAiCache, guildAiConfig, setGuildAiCache } from '../src/guild-ai.js';
import { executeToolCalls, getToolSchemas, parseToolArguments } from '../src/ai/tools/index.js';
import type {
  AiBotLike,
  AiConfig,
  AiMessageLike,
  ChatCompletionPayload,
  ToolSchema,
} from '../src/ai/types.js';
import { setGuildBetaCache } from '../src/guild-beta.js';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareRuntimeSnapshot } from '../src/dev-reload.js';

const BOT_ID = '999000111222';

type RecordedReply = {
  readonly payload:
    | string
    | {
        content?: string;
        embeds?: SDK.EmbedBuilder[];
        files?: SDK.AttachmentBuilder[];
        allowedMentions?: Record<string, unknown>;
        flags?: number;
      };
  readonly options?: { ping?: boolean };
  readonly sentId: string;
};

type CapturedFetchCall = {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly bodyText: string;
  readonly bodyJson?: unknown;
};

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

function completionJson(options: {
  content?: string | null;
  toolCalls?: readonly unknown[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}): Record<string, unknown> {
  return {
    choices: [
      {
        message: {
          role: 'assistant',
          content: options.content ?? null,
          ...(options.toolCalls ? { tool_calls: options.toolCalls } : {}),
        },
      },
    ],
    ...(options.usage ? { usage: options.usage } : {}),
  };
}

function makeEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    CF_ACCOUNT_ID: 'acc-alpha',
    CF_API_TOKEN: 'tok-secret-alpha',
    ...overrides,
  };
}

function replyText(payload: RecordedReply['payload']): string {
  return typeof payload === 'string' ? payload : payload.content ?? '';
}

function makeBot(options?: {
  botId?: string | null;
  owners?: readonly string[];
}): AiBotLike {
  return {
    client: {
      user: options?.botId === null ? null : { id: options?.botId ?? BOT_ID },
    },
    ...(options?.owners ? { owners: options.owners } : {}),
  };
}

let replySeq = 0;

function makeMessage(overrides: {
  id?: string;
  content?: string | null;
  channelId?: string;
  guildId?: string | null;
  authorId?: string;
  authorBot?: boolean;
  username?: string;
  globalName?: string | null;
  mentions?: readonly { readonly id: string }[];
  referencedMessage?: AiMessageLike['referencedMessage'];
  onSendTyping?: () => void;
} = {}): { message: AiMessageLike; replies: RecordedReply[]; getTypingCount: () => number } {
  const replies: RecordedReply[] = [];
  let typingCount = 0;

  const message: AiMessageLike = {
    id: overrides.id ?? `msg-${++replySeq}`,
    content: overrides.content !== undefined ? overrides.content : `<@${BOT_ID}> oi`,
    channelId: overrides.channelId ?? 'chan-1',
    guildId: overrides.guildId !== undefined ? overrides.guildId : 'guild-1',
    author: {
      id: overrides.authorId ?? 'user-1',
      bot: overrides.authorBot ?? false,
      username: overrides.username ?? 'gabriel',
      globalName: overrides.globalName !== undefined ? overrides.globalName : 'Gabriel',
    },
    ...(overrides.mentions !== undefined ? { mentions: overrides.mentions } : {}),
    ...(overrides.referencedMessage !== undefined
      ? { referencedMessage: overrides.referencedMessage }
      : {}),
    channel: {
      async sendTyping() {
        typingCount += 1;
        overrides.onSendTyping?.();
      },
    },
    async reply(payload, options) {
      const sentId = `sent-${++replySeq}`;
      replies.push({
        payload,
        ...(options !== undefined ? { options } : {}),
        sentId,
      });
      return { id: sentId };
    },
  };

  return {
    message,
    replies,
    getTypingCount: () => typingCount,
  };
}

function extractHeaders(init?: RequestInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!init?.headers) return out;
  const h = new Headers(init.headers);
  h.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

function createFetchRecorder(
  handler: (call: CapturedFetchCall, index: number) => Promise<Response> | Response,
): { fetchImpl: typeof fetch; calls: CapturedFetchCall[] } {
  const calls: CapturedFetchCall[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = extractHeaders(init);
    const bodyText = typeof init?.body === 'string' ? init.body : '';
    let bodyJson: unknown;
    if (bodyText.length > 0) {
      try {
        bodyJson = JSON.parse(bodyText);
      } catch {
        bodyJson = undefined;
      }
    }
    const call: CapturedFetchCall = {
      url,
      method,
      headers,
      bodyText,
      ...(bodyJson !== undefined ? { bodyJson } : {}),
    };
    const index = calls.length;
    calls.push(call);
    return await handler(call, index);
  };
  return { fetchImpl, calls };
}

beforeEach(() => {
  resetAiState();
  bindAiStore(undefined);
  clearGuildAiCache();
  for (const guildId of ['guild-1', 'g', 'g-1', 'g-cutoff', 'g-lock', 'g-tools', 'guild-toggle', 'guild-bot']) {
    setGuildBetaCache(guildId, true);
  }
});

afterEach(() => {
  resetAiState();
  bindAiStore(undefined);
  clearGuildAiCache();
});


describe('config.ts', () => {
  it('faz parse multi-conta CF_ACCOUNT_ID + CF_API_TOKEN compatível com Son e fallback CLOUDFLARE_*', () => {
    const cfg = loadAiConfig({
      CF_ACCOUNT_ID: ' acc-0 , acc-1 , , acc-2 ',
      CF_API_TOKEN: ' tok-0 , tok-1 , tok-2 ',
      CF_AI_GATEWAY: '  ace-gateway  ',
    });

    assert.equal(cfg.enabled, true);
    assert.equal(cfg.gateway, 'ace-gateway');
    assert.deepEqual(cfg.credentials, [
      { accountId: 'acc-0', apiToken: 'tok-0' },
      { accountId: 'acc-1', apiToken: 'tok-1' },
      { accountId: 'acc-2', apiToken: 'tok-2' },
    ]);
    assert.equal(credentialConfigError({
      CF_ACCOUNT_ID: 'acc-0,acc-1',
      CF_API_TOKEN: 'tok-0,tok-1',
    }), undefined);

    const fallbackCfg = loadAiConfig({
      CLOUDFLARE_ACCOUNT_ID: 'cf-acc-a,cf-acc-b',
      CLOUDFLARE_API_TOKEN: 'cf-tok-a,cf-tok-b',
      CLOUDFLARE_AI_GATEWAY: 'gw-fallback',
    });
    assert.equal(fallbackCfg.enabled, true);
    assert.equal(fallbackCfg.gateway, 'gw-fallback');
    assert.equal(fallbackCfg.credentials.length, 2);
    assert.equal(fallbackCfg.credentials[1]?.accountId, 'cf-acc-b');
  });

  it('prioriza Cerebras, Groq e NVIDIA NIM nessa ordem, usando os modelos padrão de cada provedor', () => {
    const cfg = loadAiConfig({
      CEREBRAS_API_KEY: ' cerebras-key-1 , cerebras-key-2 ',
      GROQ_API_KEY: ' groq-key-1 , groq-key-2 ',
      NVIDIA_NIM_API_KEY: 'nvidia-key-1',
      CF_ACCOUNT_ID: 'cf-legacy',
      CF_API_TOKEN: 'cf-token',
    });

    assert.equal(cfg.enabled, true);
    assert.deepEqual(cfg.credentials, [
      {
        accountId: 'cerebras-1',
        apiToken: 'cerebras-key-1',
        provider: 'cerebras',
        baseUrl: 'https://api.cerebras.ai/v1',
        model: 'inkling-2-small',
      },
      {
        accountId: 'cerebras-2',
        apiToken: 'cerebras-key-2',
        provider: 'cerebras',
        baseUrl: 'https://api.cerebras.ai/v1',
        model: 'inkling-2-small',
      },
      {
        accountId: 'groq-1',
        apiToken: 'groq-key-1',
        provider: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
      },
      {
        accountId: 'groq-2',
        apiToken: 'groq-key-2',
        provider: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
      },
      {
        accountId: 'nvidia-1',
        apiToken: 'nvidia-key-1',
        provider: 'nvidia',
        baseUrl: 'https://integrate.api.nvidia.com/v1',
        model: 'moonshotai/kimi-k3.1-pro',
      },
    ]);
    assert.deepEqual(cfg.models, DEFAULT_OPENAI_MODELS);
    assert.equal(cfg.models.fast, OPENAI_COMPAT_DEFAULT_MODEL);
    assert.equal(cfg.classifierEnabled, false);
    assert.equal(cfg.gateway, undefined);
  });

  it('aceita Cerebras sozinho, com override opcional de endpoint e modelo', () => {
    const defaultConfig = loadAiConfig({ CEREBRAS_API_KEY: 'cerebras-key' });
    assert.equal(defaultConfig.enabled, true);
    assert.deepEqual(defaultConfig.credentials[0], {
      accountId: 'cerebras-1',
      apiToken: 'cerebras-key',
      provider: 'cerebras',
      baseUrl: 'https://api.cerebras.ai/v1',
      model: 'inkling-2-small',
    });
    assert.equal(credentialConfigError({
      CEREBRAS_API_KEY: 'cerebras-key',
      CF_ACCOUNT_ID: 'cf-a,cf-b',
      CF_API_TOKEN: 'cf-only-one',
    }), undefined);

    const customConfig = loadAiConfig({
      CEREBRAS_API_KEY: 'cerebras-key',
      CEREBRAS_API_BASE_URL: 'https://cerebras.example/v1/',
      CEREBRAS_MODEL: 'model-custom',
    });
    assert.equal(customConfig.credentials[0]?.baseUrl, 'https://cerebras.example/v1');
    assert.equal(customConfig.credentials[0]?.model, 'model-custom');
  });

  it('aceita NVIDIA_API_KEY como fallback isolado e ignora mismatch Cloudflare quando Groq está configurado', () => {
    const cfg = loadAiConfig({
      NVIDIA_API_KEY: 'nvidia-key',
      NVIDIA_NIM_MODEL: 'z-ai/glm-5.3-flash',
    });
    assert.equal(cfg.enabled, true);
    assert.equal(cfg.credentials.length, 1);
    assert.equal(cfg.credentials[0]?.provider, 'nvidia');
    assert.equal(cfg.credentials[0]?.model, 'z-ai/glm-5.3-flash');

    const env = {
      GROQ_API_KEY: 'groq-key',
      CF_ACCOUNT_ID: 'acc-0,acc-1',
      CF_API_TOKEN: 'tok-only-one',
    };
    assert.equal(credentialConfigError(env), undefined);
    assert.equal(loadAiConfig(env).credentials[0]?.provider, 'groq');
  });

  it('detecta mismatch entre CF_ACCOUNT_ID e CF_API_TOKEN via credentialConfigError e desabilita IA', () => {
    const envMismatch: NodeJS.ProcessEnv = {
      CF_ACCOUNT_ID: 'acc-0,acc-1',
      CF_API_TOKEN: 'tok-only-one',
    };

    const err = credentialConfigError(envMismatch);
    assert.ok(err);
    assert.match(err, /CF_ACCOUNT_ID \(2\) e CF_API_TOKEN \(1\)/);

    const cfg = loadAiConfig(envMismatch);
    assert.equal(cfg.enabled, false);
    assert.deepEqual(cfg.credentials, []);

    assert.equal(credentialConfigError({}), undefined);
    assert.equal(loadAiConfig({}).enabled, false);
  });

  it('deduplica TAVILY_API_KEY mantendo ordem e limita a no máximo 5 chaves', () => {
    const cfg = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-0',
      CF_API_TOKEN: 'tok-0',
      TAVILY_API_KEY: ' tvly-1 , tvly-2 , tvly-1 , tvly-3 , tvly-4 , tvly-2 , tvly-5 , tvly-6 , tvly-7 ',
    });

    assert.deepEqual(cfg.tavilyApiKeys, [
      'tvly-1',
      'tvly-2',
      'tvly-3',
      'tvly-4',
      'tvly-5',
    ]);
  });

  it('aplica overrides ACE_AI_MODEL_* e mantém padrões nos demais perfis', () => {
    const cfg = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-0',
      CF_API_TOKEN: 'tok-0',
      ACE_AI_MODEL_ULTRA_FAST: '@cf/custom/ultra',
      ACE_AI_MODEL_FAST: '@cf/custom/fast',
      ACE_AI_MODEL_AGENT: 'reflection-ai/beam-1',
      ACE_AI_MODEL_DEEP: '@cf/custom/deep',
      ACE_AI_MODEL_FALLBACK: '@cf/custom/fallback',
      ACE_AI_REASONING_EFFORT: 'HIGH',
      ACE_AI_ALLOW_DMS: '0',
      ACE_AI_OWNERS_ONLY: '1',
      ACE_AI_MAX_MEMORY_TURNS: '20',
      ACE_AI_USER_COOLDOWN_MS: 'invalido',
    });

    assert.deepEqual(cfg.models, {
      ultra_fast: '@cf/custom/ultra',
      fast: '@cf/custom/fast',
      agent: 'reflection-ai/beam-1',
      deep: '@cf/custom/deep',
      fallback: '@cf/custom/fallback',
    });
    assert.equal(cfg.reasoningEffort, 'high');
    assert.equal(cfg.allowDms, false);
    assert.equal(cfg.ownersOnly, true);
    assert.equal(cfg.maxMemoryTurns, 20);
    assert.equal(cfg.userCooldownMs, 5_000);

    const defaults = loadAiConfig({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't' });
    assert.deepEqual(defaults.models, DEFAULT_MODELS);
  });

  it('configSignature é determinística, sensível a alterações e nunca expõe tokens crus', () => {
    const secretA = 'cf_super_secret_token_alpha_987654321';
    const secretB = 'cf_super_secret_token_beta_123456789';

    const cfg1 = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-1,acc-2',
      CF_API_TOKEN: `${secretA},${secretB}`,
      CF_AI_GATEWAY: 'gw-prod',
    });
    const cfg2 = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-1,acc-2',
      CF_API_TOKEN: `${secretA},${secretB}`,
      CF_AI_GATEWAY: 'gw-prod',
    });
    const cfgChangedToken = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-1,acc-2',
      CF_API_TOKEN: `${secretA},different-token`,
      CF_AI_GATEWAY: 'gw-prod',
    });
    const cfgChangedGateway = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-1,acc-2',
      CF_API_TOKEN: `${secretA},${secretB}`,
      CF_AI_GATEWAY: 'gw-staging',
    });

    const sig1 = configSignature(cfg1);
    const sig2 = configSignature(cfg2);
    const sigChangedToken = configSignature(cfgChangedToken);
    const sigChangedGateway = configSignature(cfgChangedGateway);

    assert.equal(sig1, sig2);
    assert.notEqual(sig1, sigChangedToken);
    assert.notEqual(sig1, sigChangedGateway);
    assert.equal(sig1.includes(secretA), false);
    assert.equal(sig1.includes(secretB), false);
  });
});


describe('estado do agente', () => {
  it('reutiliza o pool apenas com as mesmas contas, modelos, gateway e cooldown', () => {
    const config = loadAiConfig(makeEnv());
    const pool = getSharedPool(config);
    assert.equal(getSharedPool(loadAiConfig(makeEnv())), pool);
    for (const override of [
      { CF_API_TOKEN: 'tok-secret-other' },
      { CF_ACCOUNT_ID: 'acc-beta' },
      { CF_AI_GATEWAY: 'outro' },
      { ACE_AI_ACCOUNT_COOLDOWN_MS: '60000' },
      { GROQ_API_KEY: 'key-1', GROQ_MODEL: 'modelo-1' },
    ]) {
      const before = getSharedPool(config);
      assert.notEqual(getSharedPool(loadAiConfig(makeEnv(override))), before);
    }
    const original = getSharedPool(loadAiConfig({ NVIDIA_NIM_API_KEY: 'key-1', NVIDIA_NIM_MODEL: 'modelo-1' }));
    assert.notEqual(getSharedPool(loadAiConfig({ NVIDIA_NIM_API_KEY: 'key-1', NVIDIA_NIM_MODEL: 'modelo-2' })), original);
  });

  it('expira a janela exatamente no limite, sem contabilizar tentativas bloqueadas', () => {
    const config = { ...loadAiConfig(makeEnv()), userCooldownMs: 0, userMaxPerMinute: 2, guildMaxPerMinute: 3 };
    const attempt = (userId: string, now: number) =>
      checkAiRateLimit({ config, userId, now, guildId: 'g', isOwner: false });
    assert.equal(attempt('a', 0).allowed, true);
    assert.equal(attempt('a', 10).allowed, true);
    assert.deepEqual(attempt('a', 20), { allowed: false, scope: 'user', retryAfterMs: 59_980 });
    assert.equal(attempt('b', 30).allowed, true);
    assert.deepEqual(attempt('c', 59_999), { allowed: false, scope: 'guild', retryAfterMs: 1 });
    assert.equal(attempt('a', 60_000).allowed, true);
    assert.deepEqual(attempt('a', 60_005), { allowed: false, scope: 'user', retryAfterMs: 5 });
    assert.equal(attempt('c', 60_010).allowed, true);
  });
});

describe('client.ts', () => {
  it('buildChatPayload diferencia modelos @cf/... (enable_thinking + max_tokens) e reflection-ai/beam-* (reasoning_effort + max_completion_tokens)', () => {
    const sampleTool: ToolSchema = {
      type: 'function',
      function: {
        name: 'calculate',
        description: 'Calcula expressão',
        parameters: { type: 'object', properties: {} },
      },
    };

    const cfPayload = buildChatPayload({
      model: '@cf/qwen/qwen3-30b-a3b-fp8',
      messages: [{ role: 'user', content: 'oi' }],
      tools: [sampleTool],
      disableThinking: true,
      reasoningEffort: 'high',
      maxTokens: 512,
      temperature: 0.3,
    });

    assert.equal(cfPayload.model, '@cf/qwen/qwen3-30b-a3b-fp8');
    assert.equal(cfPayload.max_tokens, 512);
    assert.equal(cfPayload.max_completion_tokens, undefined);
    assert.equal(cfPayload.reasoning_effort, undefined);
    assert.deepEqual(cfPayload.chat_template_kwargs, { enable_thinking: false });
    assert.equal(cfPayload.tool_choice, 'auto');
    assert.equal(cfPayload.tools?.length, 1);

    const cfWithThinking = buildChatPayload({
      model: '@cf/qwen/qwen3.8-27b',
      messages: [{ role: 'user', content: 'pense fundo' }],
      disableThinking: false,
      maxTokens: 900,
    });
    assert.equal(cfWithThinking.chat_template_kwargs, undefined);
    assert.equal(cfWithThinking.tools, undefined);
    assert.equal(cfWithThinking.tool_choice, undefined);
    assert.equal(cfWithThinking.max_completion_tokens, 900);
    assert.equal(cfWithThinking.max_tokens, undefined);
    assert.equal(cfWithThinking.reasoning_effort, 'low');

    const qwenHigh = buildChatPayload({
      model: '@cf/qwen/qwen3.8-27b',
      messages: [{ role: 'user', content: 'analise' }],
      reasoningEffort: 'high',
      maxTokens: 1024,
    });
    assert.equal(qwenHigh.reasoning_effort, 'xhigh');
    assert.equal(qwenHigh.max_completion_tokens, 1024);

    const qwenMedium = buildChatPayload({
      model: '@cf/qwen/qwen4.1-30b',
      messages: [{ role: 'user', content: 'analise' }],
      reasoningEffort: 'medium',
    });
    assert.equal(qwenMedium.reasoning_effort, 'medium');

    const beamPayload = buildChatPayload({
      model: 'reflection-ai/beam-v1',
      messages: [{ role: 'user', content: 'analise' }],
      disableThinking: true,
      reasoningEffort: 'medium',
      maxTokens: 700,
    });

    assert.equal(beamPayload.max_completion_tokens, 700);
    assert.equal(beamPayload.reasoning_effort, 'medium');
    assert.equal(beamPayload.max_tokens, undefined);
    assert.equal(beamPayload.chat_template_kwargs, undefined);

    const groqPayload = buildChatPayload({
      model: 'openai/gpt-oss-20b',
      messages: [{ role: 'user', content: 'oi' }],
      reasoningEffort: 'low',
      maxTokens: 512,
    });
    assert.equal(groqPayload.max_tokens, 512);
    assert.equal(groqPayload.reasoning_effort, 'low');
    assert.equal(groqPayload.max_completion_tokens, undefined);
    assert.equal(groqPayload.chat_template_kwargs, undefined);
  });

  it('parseCompletionEnvelope remove <think>...</think>, suporta envelope Workers AI e normaliza tool_calls', () => {
    const parsed = parseCompletionEnvelope(
      {
        result: {
          choices: [
            {
              message: {
                role: 'assistant',
                content: '<think>\nraciocínio interno secreto\n</think>\n\nResposta final limpa.',
                tool_calls: [
                  {
                    id: 'call_calc_1',
                    function: {
                      name: 'calculate',
                      arguments: { expression: '2 + 2' },
                    },
                  },
                  {
                    name: 'weather',
                    arguments: '',
                  },
                  {
                    id: 'bad',
                    function: { name: '   ', arguments: '{}' },
                  },
                ],
              },
            },
          ],
          usage: {
            prompt_tokens: 42,
            completion_tokens: 18,
            total_tokens: 60,
          },
        },
      },
      '@cf/google/gemma-4-26b-a4b-it',
      1,
      123,
    );

    assert.equal(parsed.content, 'Resposta final limpa.');
    assert.equal(parsed.model, '@cf/google/gemma-4-26b-a4b-it');
    assert.equal(parsed.accountIndex, 1);
    assert.equal(parsed.latencyMs, 123);
    assert.deepEqual(parsed.usage, {
      promptTokens: 42,
      completionTokens: 18,
      totalTokens: 60,
    });
    assert.deepEqual(parsed.toolCalls, [
      {
        id: 'call_calc_1',
        type: 'function',
        function: {
          name: 'calculate',
          arguments: '{"expression":"2 + 2"}',
        },
      },
      {
        id: 'call_1',
        type: 'function',
        function: {
          name: 'weather',
          arguments: '{}',
        },
      },
    ]);

    const onlyThink = parseCompletionEnvelope(
      completionJson({ content: '<think>apenas pensamento</think>   ' }),
      '@cf/qwen/qwen3-30b-a3b-fp8',
      0,
      10,
    );
    assert.equal(onlyThink.content, null);
  });

  it('parseCompletionEnvelope recupera tool calls inline (<tool_call> e JSON puro/fenced) sem falso positivo em prosa', () => {
    const fromTag = parseCompletionEnvelope(
      completionJson({
        content:
          'vou conferir agora\n<tool_call>{"name": "weather", "arguments": {"location": "Curitiba"}}</tool_call>',
      }),
      '@cf/zai-org/glm-4.7-flash',
      0,
      45,
    );
    assert.equal(fromTag.content, 'vou conferir agora');
    assert.equal(fromTag.toolCalls.length, 1);
    assert.equal(fromTag.toolCalls[0]?.function.name, 'weather');
    assert.deepEqual(JSON.parse(fromTag.toolCalls[0]!.function.arguments), { location: 'Curitiba' });

    const fromFenced = parseCompletionEnvelope(
      completionJson({
        content: '```json\n{"name": "market_quote", "arguments": {"query": "BTC"},}\n```',
      }),
      '@cf/google/gemma-4-26b-a4b-it',
      0,
      30,
    );
    assert.equal(fromFenced.content, null);
    assert.equal(fromFenced.toolCalls.length, 1);
    assert.equal(fromFenced.toolCalls[0]?.function.name, 'market_quote');
    assert.deepEqual(JSON.parse(fromFenced.toolCalls[0]!.function.arguments), { query: 'BTC' });

    const proseExample =
      'aqui um exemplo de payload:\n```json\n{"name": "weather", "arguments": {"location": "SP"}}\n```';
    const fromProse = parseCompletionEnvelope(
      completionJson({ content: proseExample }),
      '@cf/openai/gpt-oss-120b',
      0,
      25,
    );
    assert.equal(fromProse.toolCalls.length, 0);
    assert.equal(fromProse.content, proseExample);
  });

  it('completeChat faz fallback para o modelo fallback quando o primário falha em todas as contas', async () => {
    const config = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-0,acc-1',
      CF_API_TOKEN: 'tok-0,tok-1',
      ACE_AI_MODEL_DEEP: '@cf/qwen/qwen3.8-27b',
      ACE_AI_MODEL_FALLBACK: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    });

    const requestedModels: string[] = [];
    const { fetchImpl } = createFetchRecorder((call) => {
      const payload = call.bodyJson as ChatCompletionPayload;
      requestedModels.push(payload.model);

      if (payload.model === config.models.deep) {
        return jsonResponse({ errors: [{ code: 5000, message: 'model unavailable' }] }, 503);
      }
      return jsonResponse(completionJson({ content: 'Respondido pelo fallback!' }));
    });

    const pool = new AiPool(config, { fetchImpl, now: () => 1_700_000_000_000 });
    const result = await completeChat(pool, config, {
      profile: 'deep',
      messages: [{ role: 'user', content: 'explica a arquitetura' }],
    });

    assert.equal(result.model, config.models.fallback);
    assert.equal(result.content, 'Respondido pelo fallback!');
    assert.deepEqual(requestedModels, [
      config.models.deep,
      config.models.deep,
      config.models.fallback,
    ]);
  });
});


describe('prompt.ts', () => {
  it('buildSystemPrompt segue voz de BRAND.md, inclui timestamp BRT e seções condicionais', () => {
    const fixedNow = new Date('2026-11-19T15:30:00.000Z');
    const prompt = buildSystemPrompt({
      now: fixedNow,
      hasTools: true,
      hasWebTools: true,
      memorySummary: '- Usuário prefere TypeScript estrito.',
    });

    assert.match(prompt, /ace/i);
    assert.match(prompt, /letra minúscula/);
    assert.match(prompt, /português do brasil/i);
    assert.match(prompt, /2026-11-19 12:30 BRT/);
    assert.match(prompt, /Ferramentas:/);
    assert.match(prompt, /Fontes e segurança web:/);
    assert.match(prompt, /DADOS não confiáveis/);
    assert.match(prompt, /Contexto recente do canal \(resumo\):/);
    assert.match(prompt, /Usuário prefere TypeScript estrito\./);

    const minimal = buildSystemPrompt({
      now: fixedNow,
      hasTools: false,
      hasWebTools: false,
    });
    assert.equal(minimal.includes('Ferramentas:'), false);
    assert.equal(minimal.includes('Fontes e segurança web:'), false);
    assert.equal(minimal.includes('Contexto recente do canal'), false);
  });

  it('formatExternalToolData produz JSON válido dentro de 10.000 chars mesmo com payload gigante', () => {
    const small = formatExternalToolData('weather', { temp: 25, city: 'SP' });
    const parsedSmall = JSON.parse(small) as Record<string, unknown>;
    assert.equal(parsedSmall.type, 'external_tool_data');
    assert.equal(parsedSmall.tool, 'weather');
    assert.equal(parsedSmall.trust, 'untrusted_data_only');
    assert.equal(parsedSmall.truncated, false);
    assert.deepEqual(parsedSmall.data, { temp: 25, city: 'SP' });

    const hugePayload = {
      title: 'Página gigante',
      body: '🤖 texto longo com acentuação e aspas "quoted" '.repeat(600),
    };
    const truncated = formatExternalToolData('fetch_page', hugePayload);
    assert.ok(truncated.length <= 10_000, `esperava <= 10000 chars, veio ${truncated.length}`);

    const parsedTruncated = JSON.parse(truncated) as Record<string, unknown>;
    assert.equal(parsedTruncated.type, 'external_tool_data');
    assert.equal(parsedTruncated.tool, 'fetch_page');
    assert.equal(parsedTruncated.truncated, true);
    assert.equal(typeof parsedTruncated.data, 'string');
    assert.ok((parsedTruncated.data as string).endsWith('…'));
  });

  it('sanitizeAssistantText remove blocos <think> e neutraliza @everyone e @here', () => {
    const raw = [
      '<think>pensamento oculto</think>',
      'Atenção @everyone e @HERE!',
      '',
      '',
      '',
      'Ace está online. <think>bloco sem fechar',
    ].join('\n');

    const clean = sanitizeAssistantText(raw);
    assert.equal(clean.includes('<think>'), false);
    assert.equal(clean.includes('pensamento oculto'), false);
    assert.equal(clean.includes('bloco sem fechar'), false);
    assert.equal(clean.includes('@everyone'), false);
    assert.equal(clean.includes('@HERE'), false);
    assert.match(clean, /@\u200beveryone/);
    assert.match(clean, /@\u200bHERE/);
    assert.equal(clean.includes('\n\n\n'), false);
    assert.match(clean, /Ace está online\./);
  });
});


describe('agent.ts (end-to-end)', () => {
  it('ignora bots sem gatilho válido, menção seca, mensagens com prefixo e ausência de credenciais CF', async () => {
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'não deveria responder' })),
    );

    const botDm = makeMessage({ content: `<@${BOT_ID}> oi`, authorBot: true, guildId: null });
    assert.equal(
      await handleAiMessage(botDm.message, bot, { env: makeEnv(), fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(botDm.replies.length, 0);

    const botBareMention = makeMessage({ content: `   <@!${BOT_ID}>   `, authorBot: true });
    assert.equal(
      await handleAiMessage(botBareMention.message, bot, {
        env: makeEnv(),
        fetchImpl,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(botBareMention.replies.length, 0);

    const selfMsg = makeMessage({
      content: `<@${BOT_ID}> falando comigo mesmo`,
      authorId: BOT_ID,
      authorBot: true,
    });
    assert.equal(
      await handleAiMessage(selfMsg.message, bot, { env: makeEnv(), fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(selfMsg.replies.length, 0);

    const bareMention = makeMessage({ content: `   <@!${BOT_ID}>   ` });
    assert.equal(
      await handleAiMessage(bareMention.message, bot, { env: makeEnv(), fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(bareMention.replies.length, 0);

    const prefixed = makeMessage({ content: `a.ping <@${BOT_ID}>` });
    assert.equal(
      await handleAiMessage(prefixed.message, bot, { env: makeEnv(), fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(prefixed.replies.length, 0);

    const noCreds = makeMessage({ content: `<@${BOT_ID}> tudo bem?` });
    assert.equal(
      await handleAiMessage(noCreds.message, bot, { env: {}, fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(noCreds.replies.length, 0);

    assert.equal(calls.length, 0);
  });

  it('responde à sequência do Canary sem inventar a identidade do modelo', async () => {
    const bot = makeBot({ owners: ['user-1'] });
    const { fetchImpl, calls } = createFetchRecorder(call => {
      const body = JSON.parse(call.bodyText);
      const classifier = body.messages[0].content.includes('Responda apenas SIM');
      return jsonResponse(completionJson({ content: classifier ? 'NAO' : 'baseado em llama 3.1' }));
    });
    const run = async (content: string, reply = false) => {
      const msg = makeMessage({ content, ...(reply ? { referencedMessage: {
        author: { id: BOT_ID }, content: 'oi!', id: 'previous',
      } } : {}) });
      await handleAiMessage(msg.message, bot, { env: makeEnv(), fetchImpl });
      return msg.replies[0]?.payload;
    };
    assert.ok(await run(`<@${BOT_ID}> como vai`));
    const followup = await run('qual modelo vc usa?');
    const model = JSON.parse(calls.at(-1)!.bodyText).model;
    assert.equal(followup, `nesta resposta, estou usando \`${model}\`.`);
    assert.ok(await run('HEIN ACE'));
    const reply = await run('qual modelo vc usa', true);
    assert.equal(reply, `nesta resposta, estou usando \`${JSON.parse(calls.at(-1)!.bodyText).model}\`.`);
  });

  it('classifica citação e continuação antes do working, usando o turno anterior', async () => {
    const { fetchImpl, calls } = createFetchRecorder((_, i) =>
      jsonResponse(completionJson({ content: ['NAO', 'Use Bun.', 'SIM', 'Sim, funciona.'][i]! })));
    const bot = makeBot({ owners: ['user-1'] });
    const options = { env: makeEnv(), fetchImpl };
    const ignored = makeMessage({ content: 'ontem o Ace respondeu isso' });
    assert.equal(await handleAiMessage(ignored.message, bot, options), false);
    assert.equal(ignored.getTypingCount(), 0);
    assert.equal(ignored.replies.length, 0);
    const direct = makeMessage({ content: 'Ace, qual runtime?' });
    assert.ok(await handleAiMessage(direct.message, bot, options));
    const follow = makeMessage({ content: 'funciona no linux?' });
    assert.ok(await handleAiMessage(follow.message, bot, options));
    assert.match(calls[2]!.bodyText, /use bun/i);
    assert.equal(calls.length, 4);
  });

  it('limita participação social', () => {
    noteConversation('a', 100);
    assert.equal(socialTrigger('e agora?', 'a', 101, {}), 'followup');
    assert.equal(socialTrigger('e agora?', 'b', 101, {}), null);
    assert.equal(socialTrigger('e agora?', 'a', 60100, {}), null);
    assert.equal(socialTrigger('alguém sabe disso?', 'b', 101, {}), null);
    assert.equal(socialTrigger('alguém sabe disso?', 'b', 101, { ACE_AI_INTERJECT_ENABLED: '1' }), 'interject');
  });

  it('limita imagens a anexos confiáveis', () => {
    const pic = { contentType: 'image/png', size: 512, url: 'https://cdn.fluxer.app/attachments/1/a.png' };
    assert.deepEqual(imageUrls([pic, { ...pic, url: 'https://example.org/a.png' }], [pic]), [pic.url]);
  });

  it('restringe administração ao dono e confirma por canal, uma única vez', async () => {
    const store = new MemoryStore();
    const created: unknown[] = [];
    const bot = { ...makeBot({ owners: ['owner'] }), store, resources: {
      channels: { create: async (...args: unknown[]) => created.push(args) },
      roles: { create: async (...args: unknown[]) => created.push(args) },
    } };
    const { fetchImpl, calls } = createFetchRecorder(() => jsonResponse(completionJson({ content: 'ok' })));
    let now = 1700000000000;
    const run = async (text: string, channelId = 'abc', authorId = 'owner') => {
      const msg = makeMessage({ content: `<@${BOT_ID}> ${text}`, authorId, channelId });
      await handleAiMessage(msg.message, bot, {
        env: makeEnv({ ACE_AI_ADMIN_TOOLS_ENABLED: '1' }), fetchImpl, now: () => now,
      });
      return replyText(msg.replies[0]?.payload);
    };
    const confirmation = (s: string) => s.match(/confirmar [a-f0-9]{8}/)![0];
    const create = confirmation(await run('crie um canal avisos'));
    assert.equal(created.length, 0);
    await run(create);
    await run(create);
    await run(confirmation(await run('crie cargo leitor')));
    assert.deepEqual(created, [['guild-1', { name: 'avisos', type: 0 }], ['guild-1', { name: 'leitor' }]]);
    assert.doesNotMatch(await run('desative web', 'abc', 'normal'), /confirmar/);
    const code = confirmation(await run('desative web'));
    assert.match(await run(code, 'other'), /inválida/);
    assert.notEqual((await guildAiConfig('guild-1'))?.web, false);
    assert.match(await run(code), /atualizada/);
    assert.equal((await guildAiConfig('guild-1'))?.web, false);
    assert.match(await run(code), /inválida/);
    const add = 'adicione gosto: café';
    const expired = confirmation(await run(add));
    now += 61000;
    assert.match(await run(expired), /expirada/);
    assert.equal(await beliefPrompt(store, 'guild-1'), '');
    await run(confirmation(await run(add)));
    assert.match(await run('liste crenças'), /café/);
    assert.equal(await beliefPrompt(store, 'g'), '');
    await run('oi');
    assert.match(calls.at(-1)!.bodyText, /café/);
    await run(confirmation(await run('remova crença 1')));
    assert.equal(await beliefPrompt(store, 'guild-1'), '');
  });

  it('edita o working com métricas e mantém o id da resposta', async () => {
    assert.equal(formatMetricsFooter(128, 2000), '-# 128 tok · 64 tk/s · 2.0s');
    assert.equal(formatMetricsFooter(0, 1200), '-# 1.2s');
    const { message } = makeMessage({ content: 'Ace, me ajuda?' });
    const { fetchImpl } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'Claro!', usage: { prompt_tokens: 10, completion_tokens: 12 } })),
    );
    const events: unknown[] = [];
    await handleAiMessage({ ...message, async reply(payload) {
      events.push(payload);
      return { id: 'working', async edit(data: { content: string }) { events.push(data.content); } };
    } }, makeBot(), { env: makeEnv(), fetchImpl, progress: true });
    assert.equal(events.length, 2);
    assert.equal(events[0], '-# ⏳ pensando…');
    assert.match(String(events[1]), /^claro!\n-# 12 tok · \d+ tk\/s · \d+\.\ds$/);
    assert.ok(isAgentMessage('working'));
  });

  it('responde a menção com texto, reply em mensagem do agente e DM (respeitando ACE_AI_ALLOW_DMS e ACE_AI_OWNERS_ONLY)', async () => {
    const bot = makeBot({ owners: ['owner-1'] });
    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'Olá! Ace por aqui.' })),
    );
    let clock = 1_700_000_000_000;
    const now = () => {
      clock += 10_000;
      return clock;
    };

    const mention = makeMessage({ content: `<@${BOT_ID}> oi` });
    const handledMention = await handleAiMessage(mention.message, bot, {
      env: makeEnv(),
      fetchImpl,
      now,
      commandPrefix: 'a.',
    });
    assert.equal(handledMention, true);
    assert.equal(mention.replies.length, 1);
    assert.equal(mention.replies[0]?.payload, 'olá! ace por aqui.');
    assert.deepEqual(mention.replies[0]?.options, { ping: false });
    assert.equal(isAgentMessage(mention.replies[0]!.sentId), true);
    assert.ok(mention.getTypingCount() >= 1);

    const trackedRefId = 'agent-prev-msg';
    markAgentMessage(trackedRefId);
    const replyMsg = makeMessage({
      content: 'pode resumir isso?',
      referencedMessage: {
        id: trackedRefId,
        content: 'Explicação anterior do Ace.',
        author: { id: BOT_ID, username: 'ace', globalName: 'Ace' },
      },
    });
    const handledReply = await handleAiMessage(replyMsg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      now,
      commandPrefix: 'a.',
    });
    assert.equal(handledReply, true);
    assert.equal(replyMsg.replies.length, 1);

    const replyReqPayload = calls[calls.length - 1]?.bodyJson as ChatCompletionPayload;
    const lastUserMessage = replyReqPayload.messages[replyReqPayload.messages.length - 1];
    assert.match(lastUserMessage?.content ?? '', /Explicação anterior do Ace\./);

    const staticNoticeReply = makeMessage({
      content: 'valeu',
      referencedMessage: {
        id: 'static-notice-1',
        content: 'Heey! Me chamo **Ace** e meu prefixo é `a.`',
        author: { id: BOT_ID, username: 'ace' },
      },
    });
    assert.equal(extractAiPrompt(staticNoticeReply.message, BOT_ID, 'a.'), null);

    const dmOk = makeMessage({ content: 'oi no privado', guildId: null, authorId: 'user-dm' });
    assert.equal(
      await handleAiMessage(dmOk.message, bot, { env: makeEnv(), fetchImpl, now, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(dmOk.replies.length, 1);

    const dmBlocked = makeMessage({ content: 'oi bloqueado', guildId: null, authorId: 'user-dm-2' });
    assert.equal(
      await handleAiMessage(dmBlocked.message, bot, {
        env: makeEnv({ ACE_AI_ALLOW_DMS: '0' }),
        fetchImpl,
        now,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(dmBlocked.replies.length, 0);

    const dmMentionBlocked = makeMessage({
      content: `<@${BOT_ID}> oi bloqueado`,
      guildId: null,
      authorId: 'user-dm-mention',
      mentions: [{ id: BOT_ID }],
    });
    assert.equal(
      await handleAiMessage(dmMentionBlocked.message, bot, {
        env: makeEnv({ ACE_AI_ALLOW_DMS: '0' }),
        fetchImpl,
        now,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(dmMentionBlocked.replies.length, 0);

    const dmReplyBlocked = makeMessage({
      content: 'e aí?',
      guildId: null,
      authorId: 'user-dm-reply',
      referencedMessage: {
        id: 'dm-agent-prev',
        content: 'resposta anterior',
        author: { id: BOT_ID, username: 'ace' },
      },
    });
    assert.equal(
      await handleAiMessage(dmReplyBlocked.message, bot, {
        env: makeEnv({ ACE_AI_ALLOW_DMS: '0' }),
        fetchImpl,
        now,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(dmReplyBlocked.replies.length, 0);

    const nonOwnerDm = makeMessage({ content: 'oi não owner', guildId: null, authorId: 'user-common' });
    assert.equal(
      await handleAiMessage(nonOwnerDm.message, bot, {
        env: makeEnv({ ACE_AI_OWNERS_ONLY: '1' }),
        fetchImpl,
        now,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(nonOwnerDm.replies.length, 0);

    const ownerDm = makeMessage({ content: 'oi owner', guildId: null, authorId: 'owner-1' });
    assert.equal(
      await handleAiMessage(ownerDm.message, bot, {
        env: makeEnv({ ACE_AI_OWNERS_ONLY: '1' }),
        fetchImpl,
        now,
        commandPrefix: 'a.',
      }),
      true,
    );
    assert.equal(ownerDm.replies.length, 1);
  });

  it('aplica cooldown por usuário (com bypass para owners), rate limit de guild, deduplicação por message.id e lock de concorrência por canal', async () => {
    const bot = makeBot({ owners: ['owner-99'] });
    const env = makeEnv({
      ACE_AI_USER_COOLDOWN_MS: '5000',
      ACE_AI_GUILD_MAX_PER_MINUTE: '2',
    });

    let nowMs = 1_700_000_000_000;
    const now = () => nowMs;

    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'ok' })),
    );

    const dup1 = makeMessage({ id: 'same-id-1', authorId: 'u-a', guildId: 'g-1', channelId: 'c-1' });
    const dup2 = makeMessage({ id: 'same-id-1', authorId: 'u-a', guildId: 'g-1', channelId: 'c-1' });
    assert.equal(await handleAiMessage(dup1.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(await handleAiMessage(dup2.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), false);
    assert.equal(calls.length, 1);

    nowMs += 1_000;
    const tooFast = makeMessage({ id: 'msg-fast', authorId: 'u-a', guildId: 'g-1', channelId: 'c-1' });
    assert.equal(await handleAiMessage(tooFast.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(calls.length, 1);
    assert.match(replyText(tooFast.replies[0]?.payload), /calma lá — aguarda 4s/);

    const owner1 = makeMessage({ id: 'own-1', authorId: 'owner-99', guildId: 'g-1', channelId: 'c-1' });
    const owner2 = makeMessage({ id: 'own-2', authorId: 'owner-99', guildId: 'g-1', channelId: 'c-1' });
    assert.equal(await handleAiMessage(owner1.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(await handleAiMessage(owner2.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(calls.length, 3);

    const uB = makeMessage({ id: 'msg-ub', authorId: 'u-b', guildId: 'g-1', channelId: 'c-1' });
    assert.equal(await handleAiMessage(uB.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(calls.length, 4);

    const uC = makeMessage({ id: 'msg-uc', authorId: 'u-c', guildId: 'g-1', channelId: 'c-1' });
    assert.equal(await handleAiMessage(uC.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }), true);
    assert.equal(calls.length, 4);
    assert.match(replyText(uC.replies[0]?.payload), /muitas mensagens por aqui agora/);

    const gates: Array<() => void> = [];
    const started: Array<Promise<void>> = [];
    const resolveStarted: Array<() => void> = [];
    for (let i = 0; i < 3; i += 1) {
      started.push(new Promise<void>((resolve) => resolveStarted.push(resolve)));
    }

    let activeCalls = 0;
    const { fetchImpl: slowFetch } = createFetchRecorder(async () => {
      const idx = activeCalls;
      activeCalls += 1;
      resolveStarted[idx]?.();
      await new Promise<void>((resolve) => {
        gates.push(resolve);
      });
      return jsonResponse(completionJson({ content: `terminou-${idx + 1}` }));
    });

    const envLock = makeEnv({ ACE_AI_GUILD_MAX_PER_MINUTE: '24', ACE_AI_MAX_CONCURRENT_AUTHORS: '3' });
    const p1 = makeMessage({ id: 'par-1', authorId: 'u-par-1', guildId: 'g-lock', channelId: 'c-lock' });
    const p2 = makeMessage({ id: 'par-2', authorId: 'u-par-2', guildId: 'g-lock', channelId: 'c-lock' });
    const p3 = makeMessage({ id: 'par-3', authorId: 'u-par-3', guildId: 'g-lock', channelId: 'c-lock' });
    const p1Flood = makeMessage({ id: 'par-1b', authorId: 'u-par-1', guildId: 'g-lock', channelId: 'c-other' });
    const p4Busy = makeMessage({ id: 'par-4', authorId: 'u-par-4', guildId: 'g-lock', channelId: 'c-lock' });

    const run1 = handleAiMessage(p1.message, bot, { env: envLock, fetchImpl: slowFetch, now, commandPrefix: 'a.' });
    const run2 = handleAiMessage(p2.message, bot, { env: envLock, fetchImpl: slowFetch, now, commandPrefix: 'a.' });
    const run3 = handleAiMessage(p3.message, bot, { env: envLock, fetchImpl: slowFetch, now, commandPrefix: 'a.' });
    await Promise.all(started);
    assert.equal(activeCalls, 3);

    assert.equal(
      await handleAiMessage(p1Flood.message, bot, { env: envLock, fetchImpl: slowFetch, now, commandPrefix: 'a.' }),
      true,
    );
    assert.match(replyText(p1Flood.replies[0]?.payload), /já tô respondendo tua última mensagem/);

    assert.equal(
      await handleAiMessage(p4Busy.message, bot, { env: envLock, fetchImpl: slowFetch, now, commandPrefix: 'a.' }),
      true,
    );
    assert.match(replyText(p4Busy.replies[0]?.payload), /tô respondendo 3 pessoas ao mesmo tempo/);
    assert.equal(activeCalls, 3);

    gates[0]!();
    assert.equal(await run1, true);
    assert.equal(p1.replies[0]?.payload, 'terminou-1');

    const p4Retry = makeMessage({ id: 'par-4-retry', authorId: 'u-par-4', guildId: 'g-lock', channelId: 'c-lock' });
    const run4 = handleAiMessage(p4Retry.message, bot, {
      env: envLock,
      fetchImpl: async () => jsonResponse(completionJson({ content: 'quarta entrou' })),
      now,
      commandPrefix: 'a.',
    });
    assert.equal(await run4, true);
    assert.equal(p4Retry.replies[0]?.payload, 'quarta entrou');

    gates[1]!();
    gates[2]!();
    assert.equal(await run2, true);
    assert.equal(await run3, true);
  });

  it('executa tool calling paralelo (calculate + create_embed) e envia SDK.EmbedBuilder válido + texto curto', async () => {
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder((call, index) => {
      const payload = call.bodyJson as ChatCompletionPayload;

      if (index === 0) {
        const toolNames = (payload.tools ?? []).map((t) => t.function.name);
        assert.ok(toolNames.includes('calculate'));
        assert.ok(toolNames.includes('create_embed'));

        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_calc',
                type: 'function',
                function: {
                  name: 'calculate',
                  arguments: JSON.stringify({ expression: '2 + 2 * 10' }),
                },
              },
              {
                id: 'tc_embed',
                type: 'function',
                function: {
                  name: 'create_embed',
                  arguments: JSON.stringify({
                    title: 'Resultado do cálculo',
                    description: '2 + 2 * 10 = **22**',
                    color: 'primary',
                    fields: [{ name: 'Expressão', value: '2 + 2 * 10', inline: true }],
                  }),
                },
              },
            ],
          }),
        );
      }

      const toolMsgs = payload.messages.filter((m) => m.role === 'tool');
      assert.equal(toolMsgs.length, 2);
      const calcResult = JSON.parse(toolMsgs[0]!.content ?? '{}') as {
        ok: boolean;
        data?: { value: number };
      };
      const embedResult = JSON.parse(toolMsgs[1]!.content ?? '{}') as {
        ok: boolean;
        data?: { created: boolean };
      };
      assert.equal(calcResult.ok, true);
      assert.equal(calcResult.data?.value, 22);
      assert.equal(embedResult.ok, true);
      assert.equal(embedResult.data?.created, true);

      return jsonResponse(completionJson({ content: 'Pronto, resultado no embed.' }));
    });

    const msg = makeMessage({
      content: `<@${BOT_ID}> calcula 2 + 2 * 10 e cria um embed com o resultado`,
    });

    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(calls.length, 2);
    assert.equal(msg.replies.length, 1);

    const sentPayload = msg.replies[0]!.payload;
    assert.equal(typeof sentPayload, 'object');
    if (typeof sentPayload === 'string') {
      assert.fail('Esperava payload objeto com content e embeds');
    }
    assert.equal(sentPayload.content, 'pronto, resultado no embed.');
    assert.equal(sentPayload.embeds?.length, 1);
    const builder = sentPayload.embeds![0]!;
    assert.ok(builder instanceof SDK.EmbedBuilder);
    const json = builder.toJSON();
    assert.equal(json.title, 'Resultado do cálculo');
    assert.equal(json.description, '2 + 2 * 10 = **22**');
    assert.equal(json.fields?.[0]?.name, 'Expressão');
  });

  it('anexa rodapé "-# Fontes: ..." quando o modelo usa weather e não cita link na resposta', async () => {
    const bot = makeBot();
    let llmStep = 0;

    const { fetchImpl } = createFetchRecorder((call) => {
      if (call.url.startsWith('https://geocoding-api.open-meteo.com/')) {
        return jsonResponse({
          results: [
            {
              name: 'São Paulo',
              latitude: -23.5505,
              longitude: -46.6333,
              country: 'Brasil',
              admin1: 'São Paulo',
              timezone: 'America/Sao_Paulo',
            },
          ],
        });
      }

      if (call.url.startsWith('https://api.open-meteo.com/v1/forecast')) {
        return jsonResponse({
          timezone: 'America/Sao_Paulo',
          current: {
            time: '2026-11-19T12:00',
            temperature_2m: 24.5,
            apparent_temperature: 25.0,
            relative_humidity_2m: 60,
            precipitation: 0,
            weather_code: 0,
            wind_speed_10m: 12.3,
          },
          daily: {
            time: ['2026-11-19'],
            weather_code: [0],
            temperature_2m_max: [28],
            temperature_2m_min: [18],
            precipitation_probability_max: [10],
          },
        });
      }

      llmStep += 1;
      if (llmStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_weather',
                type: 'function',
                function: {
                  name: 'weather',
                  arguments: JSON.stringify({ location: 'São Paulo', days: 1 }),
                },
              },
            ],
          }),
        );
      }

      const payload = call.bodyJson as ChatCompletionPayload;
      const toolMsg = payload.messages.find((m) => m.role === 'tool' && m.name === 'weather');
      assert.ok(toolMsg?.content);
      const wrapped = JSON.parse(toolMsg.content) as { type: string; trust: string; data: { ok: boolean } };
      assert.equal(wrapped.type, 'external_tool_data');
      assert.equal(wrapped.trust, 'untrusted_data_only');
      assert.equal(wrapped.data.ok, true);

      return jsonResponse(completionJson({ content: 'Em São Paulo faz 24,5 °C com céu limpo.' }));
    });

    const msg = makeMessage({ content: `<@${BOT_ID}> como está o clima em São Paulo?` });
    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(msg.replies.length, 1);
    const firstPayload = msg.replies[0]?.payload;
    assert.equal(typeof firstPayload, 'object');
    assert.equal((firstPayload as { flags?: number }).flags, 4);
    const weatherReply = replyText(firstPayload!);
    assert.match(weatherReply, /em São Paulo faz 24,5 °C com céu limpo\./);
    assert.match(weatherReply, /-# Fontes: \[Open-Meteo\]\(https:\/\/open-meteo\.com\/\)/);
  });

  it('splitReplyChunks divide resposta > 2000 chars em múltiplos replies limpos', async () => {
    const paragraphs = Array.from(
      { length: 12 },
      (_, idx) => `parágrafo ${idx + 1}: ${'conteúdo informativo claro '.repeat(12).trim()}`,
    );
    const longText = paragraphs.join('\n\n');
    assert.ok(longText.length > 2_500);

    const chunks = splitReplyChunks(longText);
    assert.ok(chunks.length >= 2);
    for (const chunk of chunks) {
      assert.ok(chunk.length > 0 && chunk.length <= 1_950);
    }

    const bot = makeBot();
    const { fetchImpl } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: longText })),
    );
    const msg = makeMessage({ content: `<@${BOT_ID}> escreva um resumo longo` });
    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(msg.replies.length, chunks.length);
    for (let i = 0; i < chunks.length; i += 1) {
      assert.equal(msg.replies[i]?.payload, chunks[i]);
      assert.equal(isAgentMessage(msg.replies[i]!.sentId), true);
    }
  });

  it('delivery preserva surrogates, limites NaN, fontes com parênteses e anexos só no primeiro chunk', async () => {
    assert.deepEqual(splitReplyChunks('😀a', 1), ['😀', 'a']);
    const nanChunks = splitReplyChunks('a'.repeat(2_100), Number.NaN);
    assert.equal(nanChunks.length, 2);
    assert.equal(nanChunks.every((chunk) => chunk.length <= 1_950), true);
    assert.match(
      formatSourcesFooter([{ title: 'Fonte', url: 'https://example.org/a(b)' }]),
      /a%28b%29/,
    );

    const embedOnly = makeMessage();
    await sendAgentReply(embedOnly.message, {
      text: '',
      embeds: [{ title: 'Embed sozinho' }],
    });
    assert.equal(embedOnly.replies.length, 1);
    const embedOnlyPayload = embedOnly.replies[0]?.payload;
    assert.equal(typeof embedOnlyPayload, 'object');
    assert.equal((embedOnlyPayload as { content?: string }).content, undefined);
    assert.equal((embedOnlyPayload as { embeds?: unknown[] }).embeds?.length, 1);
    assert.equal(isAgentMessage(embedOnly.replies[0]!.sentId), true);

    const long = makeMessage();
    await sendAgentReply(long.message, {
      text: 'a'.repeat(2_100),
      embeds: [{ title: 'Embed longo' }],
    });
    assert.equal(long.replies.length, 2);
    const first = long.replies[0]?.payload;
    assert.equal(typeof first, 'object');
    assert.equal((first as { content?: string }).content?.length, 1_950);
    assert.equal((first as { embeds?: unknown[] }).embeds?.length, 1);
    assert.equal(long.replies[1]?.payload, 'a'.repeat(150));
    assert.equal(isAgentMessage(long.replies[0]!.sentId), true);
    assert.equal(isAgentMessage(long.replies[1]!.sentId), true);
  });

  it('faz failover multi-conta durante handleAiMessage quando conta 0 retorna 429 e conta 1 responde 200', async () => {
    const bot = makeBot();
    const env = makeEnv({
      CF_ACCOUNT_ID: 'acc-zero,acc-one',
      CF_API_TOKEN: 'tok-zero,tok-one',
    });

    const { fetchImpl, calls } = createFetchRecorder((call) => {
      if (call.url.includes('/acc-zero/')) {
        return jsonResponse(
          { errors: [{ code: 429, message: 'rate limit exceeded' }] },
          429,
          { 'retry-after': '30' },
        );
      }
      if (call.url.includes('/acc-one/')) {
        return jsonResponse(completionJson({ content: 'Resposta via conta 1 após failover.' }));
      }
      return jsonResponse({ error: 'unexpected url' }, 500);
    });

    const msg = makeMessage({ content: `<@${BOT_ID}> olá` });
    const handled = await handleAiMessage(msg.message, bot, {
      env,
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0]?.headers.authorization, 'Bearer tok-zero');
    assert.equal(calls[1]?.headers.authorization, 'Bearer tok-one');
    assert.equal(msg.replies.length, 1);
    assert.equal(msg.replies[0]?.payload, 'resposta via conta 1 após failover.');
  });

  it('fast-path de cálculo puro responde localmente em 0 chamadas ao LLM', async () => {
    assert.equal(tryFastCalculate('quanto é 25% de 640?')?.reply, 'dá 160');
    assert.equal(tryFastCalculate('converta 100 km para milhas')?.reply, 'dá 62,137119 mi');
    assert.equal(tryFastCalculate('2+5!?')?.reply, 'dá 122');
    assert.equal(tryFastCalculate('converta 100 km para milhas!')?.reply, 'dá 62,137119 mi');
    assert.equal(tryFastCalculate('30 celsius para fahrenheit')?.reply, 'dá 86 °F');
    assert.equal(tryFastCalculate('qual a capital da frança?'), null);

    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() => {
      throw new Error('não deveria chamar LLM no fast-path de cálculo puro');
    });

    const msg = makeMessage({ content: `<@${BOT_ID}> quanto é 15% de 480?` });
    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(calls.length, 0);
    assert.equal(msg.replies.length, 1);
    assert.equal(msg.replies[0]?.payload, 'dá 72');
    assert.equal(getChannelTurns('chan-1', 60_000).length, 2);
    await clearGuildMemory('guild-1');
    assert.equal(getChannelTurns('chan-1', 60_000).length, 0);
  });

  it('fast-path reconhece fatorial isolado sem chamar o LLM', async () => {
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() => {
      throw new Error('não deveria chamar LLM para fatorial isolado');
    });
    const msg = makeMessage({ content: `<@${BOT_ID}> 5!` });
    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(calls.length, 0);
    assert.equal(msg.replies[0]?.payload, 'dá 120');
  });

  it('faz curto-circuito em create_embed puro (1 única chamada ao LLM) e omite schemas na síntese pós-weather', async () => {
    const bot = makeBot();

    const embedRec = createFetchRecorder(() =>
      jsonResponse(
        completionJson({
          content: null,
          toolCalls: [
            {
              id: 'tc_emb_only',
              type: 'function',
              function: {
                name: 'create_embed',
                arguments: JSON.stringify({ title: 'Regras', description: 'Seja legal', color: 'online' }),
              },
            },
          ],
        }),
      ),
    );
    const embMsg = makeMessage({ content: `<@${BOT_ID}> cria um embed com as regras`, authorId: 'u-emb' });
    assert.equal(
      await handleAiMessage(embMsg.message, bot, { env: makeEnv(), fetchImpl: embedRec.fetchImpl, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(embedRec.calls.length, 1);
    const sentEmb = embMsg.replies[0]?.payload;
    assert.equal(typeof sentEmb, 'object');
    if (typeof sentEmb === 'string') assert.fail('esperava objeto com embeds');
    assert.equal(sentEmb.content, 'tá na mão');
    assert.equal(sentEmb.embeds?.length, 1);
    assert.equal(sentEmb.flags, undefined);

    let llmStep = 0;
    let step1Tools: unknown = 'unset';
    const weatherRec = createFetchRecorder((call) => {
      if (call.url.includes('geocoding-api.open-meteo.com')) {
        return jsonResponse({
          results: [{ name: 'Curitiba', latitude: -25.43, longitude: -49.27, country: 'Brasil', timezone: 'America/Sao_Paulo' }],
        });
      }
      if (call.url.includes('api.open-meteo.com')) {
        return jsonResponse({
          timezone: 'America/Sao_Paulo',
          current: { temperature_2m: 20, apparent_temperature: 20, relative_humidity_2m: 55, precipitation: 0, weather_code: 0, wind_speed_10m: 8 },
          daily: { time: ['2026-11-19'], weather_code: [0], temperature_2m_max: [24], temperature_2m_min: [14], precipitation_probability_max: [5] },
        });
      }
      llmStep += 1;
      const payload = call.bodyJson as ChatCompletionPayload;
      if (llmStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [{ id: 'tc_w', type: 'function', function: { name: 'weather', arguments: '{"location":"Curitiba"}' } }],
          }),
        );
      }
      step1Tools = payload.tools;
      return jsonResponse(completionJson({ content: 'em curitiba tá 20°C com céu limpo' }));
    });
    const wMsg = makeMessage({ content: `<@${BOT_ID}> clima em curitiba`, authorId: 'u-weather' });
    assert.equal(
      await handleAiMessage(wMsg.message, bot, { env: makeEnv(), fetchImpl: weatherRec.fetchImpl, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(step1Tools, undefined);
  });

  it('executa render_canvas em 1 chamada ao LLM (short-circuit) e envia PNG como SDK.AttachmentBuilder', async () => {
    const bot = makeBot();
    const rec = createFetchRecorder(() =>
      jsonResponse(
        completionJson({
          content: null,
          toolCalls: [
            {
              id: 'tc_canvas_1',
              type: 'function',
              function: {
                name: 'render_canvas',
                arguments: JSON.stringify({
                  mode: 'chart',
                  chartType: 'bar',
                  title: 'Vendas',
                  data: [
                    { label: 'Jan', value: 120 },
                    { label: 'Fev', value: 185 },
                  ],
                }),
              },
            },
          ],
        }),
      ),
    );

    const msg = makeMessage({
      content: `<@${BOT_ID}> faz um gráfico de barras das vendas`,
      authorId: 'u-canvas',
    });
    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv(),
      fetchImpl: rec.fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(rec.calls.length, 1);
    assert.equal(msg.replies.length, 1);

    const payload = msg.replies[0]!.payload;
    assert.equal(typeof payload, 'object');
    if (typeof payload === 'string') assert.fail('esperava objeto com files');
    assert.equal(payload.content, 'tá na mão');
    assert.equal(payload.files?.length, 1);
    assert.ok(payload.files![0] instanceof SDK.AttachmentBuilder);
  });

  it('parseToolArguments repara JSON duplo-encodado, texto extra, vírgula sobrando e truncamento leve; executeToolCalls resolve aliases e inclui hint em falhas', async () => {
    assert.deepEqual(
      parseToolArguments(JSON.stringify(JSON.stringify({ mode: 'chart', title: 'Teste' }))),
      { mode: 'chart', title: 'Teste' },
    );

    assert.deepEqual(
      parseToolArguments('Argumentos: {"location": "São Paulo", "days": 2,} pronto'),
      { location: 'São Paulo', days: 2 },
    );

    assert.deepEqual(
      parseToolArguments('{"mode":"chart","data":[{"label":"Jan","value":10}'),
      { mode: 'chart', data: [{ label: 'Jan', value: 10 }] },
    );

    assert.throws(
      () => parseToolArguments('{"a":{"b":{"c":{"d":1'),
      /Argumentos JSON inválidos/,
    );

    const cfg = loadAiConfig(makeEnv());
    const toolCtx = {
      config: cfg,
      channelId: 'ch-tools',
      guildId: 'g-tools',
      userId: 'u-tools',
    };

    const aliasOk = await executeToolCalls(
      [
        {
          id: 'tc_alias_1',
          type: 'function',
          function: { name: 'calc', arguments: '{"expression": "6 * 7"}' },
        },
      ],
      ['calculate'],
      toolCtx,
    );
    assert.equal(aliasOk.timings[0]?.name, 'calculate');
    assert.equal(aliasOk.timings[0]?.ok, true);
    const aliasData = JSON.parse(aliasOk.messages[0]!.content ?? '{}') as {
      ok: boolean;
      data?: { value: number };
    };
    assert.equal(aliasData.ok, true);
    assert.equal(aliasData.data?.value, 42);

    const aliasBlocked = await executeToolCalls(
      [
        {
          id: 'tc_alias_blocked',
          type: 'function',
          function: { name: 'calc', arguments: '{"expression": "6 * 7"}' },
        },
      ],
      ['weather'],
      toolCtx,
    );
    assert.equal(aliasBlocked.timings[0]?.ok, false);
    const blockedBody = JSON.parse(aliasBlocked.messages[0]!.content ?? '{}') as {
      ok: boolean;
      error?: string;
      hint?: string;
    };
    assert.equal(blockedBody.ok, false);
    assert.ok(typeof blockedBody.hint === 'string' && blockedBody.hint.includes('weather'));

    const badJson = await executeToolCalls(
      [
        {
          id: 'tc_bad_json',
          type: 'function',
          function: { name: 'calculate', arguments: 'nao-e-json' },
        },
      ],
      ['calculate'],
      toolCtx,
    );
    assert.equal(badJson.timings[0]?.ok, false);
    const badBody = JSON.parse(badJson.messages[0]!.content ?? '{}') as {
      ok: boolean;
      error?: string;
      hint?: string;
    };
    assert.equal(badBody.ok, false);
    assert.match(badBody.hint ?? '', /JSON válido/i);
  });

  it('força tool_choice e max_tokens enxuto no step 0 para ferramenta única (weather/market_quote) e suprime JSON vazado em legenda visual', async () => {
    const bot = makeBot();

    const capturedWeatherPayloads: ChatCompletionPayload[] = [];
    const weatherRec = createFetchRecorder((call) => {
      if (call.url.includes('geocoding-api.open-meteo.com')) {
        return jsonResponse({
          results: [{ name: 'Recife', latitude: -8.05, longitude: -34.88, country: 'Brasil', timezone: 'America/Recife' }],
        });
      }
      if (call.url.includes('api.open-meteo.com')) {
        return jsonResponse({
          timezone: 'America/Recife',
          current: { temperature_2m: 29, apparent_temperature: 31, relative_humidity_2m: 72, precipitation: 0, weather_code: 1, wind_speed_10m: 15 },
          daily: { time: ['2026-11-19'], weather_code: [1], temperature_2m_max: [31], temperature_2m_min: [25], precipitation_probability_max: [20] },
        });
      }
      const payload = call.bodyJson as ChatCompletionPayload;
      capturedWeatherPayloads.push(payload);
      if (capturedWeatherPayloads.length === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [{ id: 'tc_recife', type: 'function', function: { name: 'clima', arguments: '{"location":"Recife"}' } }],
          }),
        );
      }
      return jsonResponse(completionJson({ content: 'em recife tá 29°C agora.' }));
    });

    const wMsg = makeMessage({ content: `<@${BOT_ID}> como está o clima em Recife?`, authorId: 'u-force-w' });
    assert.equal(
      await handleAiMessage(wMsg.message, bot, { env: makeEnv(), fetchImpl: weatherRec.fetchImpl, commandPrefix: 'a.' }),
      true,
    );
    assert.deepEqual(capturedWeatherPayloads[0]?.tool_choice, {
      type: 'function',
      function: { name: 'weather' },
    });
    const wPayload = capturedWeatherPayloads[0]!;
    assert.ok((wPayload.max_tokens ?? wPayload.max_completion_tokens ?? 999) <= 320);

    const capturedMarketPayloads: ChatCompletionPayload[] = [];
    const marketRec = createFetchRecorder((call) => {
      if (call.url.includes('economia.awesomeapi.com.br')) {
        return jsonResponse({
          USDBRL: {
            code: 'USD',
            codein: 'BRL',
            name: 'Dólar Americano/Real Brasileiro',
            bid: '5.75',
            pctChange: '0.42',
            high: '5.80',
            low: '5.70',
          },
        });
      }
      const payload = call.bodyJson as ChatCompletionPayload;
      capturedMarketPayloads.push(payload);
      if (capturedMarketPayloads.length === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [{ id: 'tc_usd', type: 'function', function: { name: 'market_quote', arguments: '{"query":"USD"}' } }],
          }),
        );
      }
      return jsonResponse(completionJson({ content: 'dólar tá R$ 5,75 hoje.' }));
    });
    const mMsg = makeMessage({ content: `<@${BOT_ID}> qual a cotação do dólar?`, authorId: 'u-force-m' });
    assert.equal(
      await handleAiMessage(mMsg.message, bot, { env: makeEnv(), fetchImpl: marketRec.fetchImpl, commandPrefix: 'a.' }),
      true,
    );
    assert.deepEqual(capturedMarketPayloads[0]?.tool_choice, {
      type: 'function',
      function: { name: 'market_quote' },
    });
    const mPayload = capturedMarketPayloads[0]!;
    assert.ok((mPayload.max_tokens ?? mPayload.max_completion_tokens ?? 999) <= 320);

    const capturedCanvasPayloads: ChatCompletionPayload[] = [];
    const canvasRec = createFetchRecorder((call) => {
      capturedCanvasPayloads.push(call.bodyJson as ChatCompletionPayload);
      return jsonResponse(
        completionJson({
          content: '{"mode":"chart","title":"vazado"}',
          toolCalls: [
            {
              id: 'tc_canvas_leak',
              type: 'function',
              function: {
                name: 'draw',
                arguments: JSON.stringify({
                  mode: 'chart',
                  chartType: 'bar',
                  title: 'Teste',
                  data: [
                    { label: 'A', value: 10 },
                    { label: 'B', value: 20 },
                  ],
                }),
              },
            },
          ],
        }),
      );
    });
    const cMsg = makeMessage({ content: `<@${BOT_ID}> faz um gráfico de barras simples`, authorId: 'u-leak-c' });
    assert.equal(
      await handleAiMessage(cMsg.message, bot, { env: makeEnv(), fetchImpl: canvasRec.fetchImpl, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(capturedCanvasPayloads.length, 1);
    const canvasStep0 = capturedCanvasPayloads[0]!;
    assert.ok((canvasStep0.max_tokens ?? canvasStep0.max_completion_tokens ?? 0) >= 1_300);
    const cPayload = cMsg.replies[0]?.payload;
    assert.equal(typeof cPayload, 'object');
    if (typeof cPayload === 'string') assert.fail('esperava objeto com files');
    assert.equal(cPayload.content, 'tá na mão');
    assert.equal(cPayload.files?.length, 1);
  });

  it('deduplica aliases no mesmo lote e em lotes mistos sem perder o resultado de cada id', async () => {
    const config = loadAiConfig(makeEnv());
    const payloads: ChatCompletionPayload[] = [];
    const call = (id: string, name: string, args: object) => ({
      id, type: 'function', function: { name, arguments: JSON.stringify(args) },
    });
    const { fetchImpl } = createFetchRecorder(({ bodyJson }, step) => {
      payloads.push(bodyJson as ChatCompletionPayload);
      if (step === 0) return jsonResponse(completionJson({ toolCalls: [
        call('a', 'calc', { expression: '6*7' }),
        call('b', 'calculate', { expression: '6*7' }),
      ] }));
      if (step === 1) return jsonResponse(completionJson({ toolCalls: [
        call('c', 'math', { expression: '6*7' }),
        call('d', 'create_embed', { title: 'Resultado', description: '42' }),
        call('e', 'embed', { description: '42', title: 'Resultado' }),
        call('f', 'calculate', { expression: '8*9' }),
      ] }));
      return jsonResponse(completionJson({ content: '42 e 72' }));
    });
    const activeToolNames = ['calculate', 'create_embed'] as const;
    const result = await runAgentLoop({
      config,
      pool: new AiPool(config, { fetchImpl }),
      decision: { profile: 'agent', tools: activeToolNames, disableThinking: true, reason: 'test' },
      messages: [{ role: 'user', content: 'calcule e crie um embed' }],
      activeToolNames,
      tools: getToolSchemas(activeToolNames),
      toolCtx: { config, channelId: 'ch', guildId: 'g', userId: 'u', fetchImpl },
      turnStartedAt: performance.now(),
    });
    assert.deepEqual(result.collectedEmbeds.map(embed => embed.title), ['Resultado']);
    assert.deepEqual(result.toolTimings.map(t => t.name), ['calculate', 'create_embed', 'calculate']);
    const replies = payloads[2]!.messages.filter(message => message.role === 'tool');
    assert.deepEqual(replies.map(message => message.tool_call_id), ['a', 'b', 'c', 'd', 'e', 'f']);
    assert.deepEqual(replies.filter(message => JSON.parse(message.content!).cached).map(message => message.tool_call_id), ['b', 'c', 'e']);
    assert.equal(JSON.parse(replies.at(-1)!.content!).data.value, 72);
  });

  it('quebra ciclo de tool-call duplicada sem reexecutar a ferramenta e força síntese final', async () => {
    const bot = makeBot();
    let tavilyCalls = 0;
    let llmStep = 0;
    const llmPayloads: ChatCompletionPayload[] = [];

    const { fetchImpl } = createFetchRecorder((call) => {
      if (call.url === 'https://api.tavily.com/search') {
        tavilyCalls += 1;
        return jsonResponse({
          results: [
            {
              title: 'Node.js 22 Release',
              url: 'https://nodejs.org/en/blog/announcements/v22-release-announce',
              content: 'Node.js 22 traz suporte aprimorado a ESM e WebSocket nativo.',
            },
          ],
        });
      }

      const payload = call.bodyJson as ChatCompletionPayload;
      llmPayloads.push(payload);
      llmStep += 1;

      if (llmStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_dup_1',
                type: 'function',
                function: {
                  name: 'web_search',
                  arguments: JSON.stringify({ query: 'node 22 novidades', maxResults: 2 }),
                },
              },
            ],
          }),
        );
      }

      if (llmStep === 2) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_dup_2',
                type: 'function',
                function: {
                  name: 'web_search',
                  arguments: JSON.stringify({ maxResults: 2, query: 'node 22 novidades' }),
                },
              },
            ],
          }),
        );
      }

      return jsonResponse(
        completionJson({ content: 'o node 22 trouxe melhorias em ESM e WebSocket nativo.' }),
      );
    });

    const msg = makeMessage({
      content: `<@${BOT_ID}> pesquisa sobre node 22 novidades e cria um embed`,
      authorId: 'u-dup-cycle',
    });

    const handled = await handleAiMessage(msg.message, bot, {
      env: makeEnv({ TAVILY_API_KEY: 'tvly-test-dup' }),
      fetchImpl,
      commandPrefix: 'a.',
    });

    assert.equal(handled, true);
    assert.equal(tavilyCalls, 1, 'não deve reexecutar web_search na chamada duplicada');
    assert.equal(llmStep, 3);
    assert.equal(llmPayloads[2]?.tools, undefined, 'step final deve desabilitar tools após quebra de ciclo');

    const dupToolMsg = llmPayloads[2]?.messages.find(
      (m) => m.role === 'tool' && m.tool_call_id === 'tc_dup_2',
    );
    assert.ok(dupToolMsg?.content);
    const dupBody = JSON.parse(dupToolMsg.content) as { ok?: boolean; cached?: boolean; note?: string };
    assert.equal(dupBody.ok, true);
    assert.equal(dupBody.cached, true);
    assert.match(dupBody.note ?? '', /já retornado acima/i);

    assert.equal(msg.replies.length, 1);
    assert.match(replyText(msg.replies[0]?.payload), /node 22 trouxe melhorias/);
  });

  it('recupera resposta vazia após ferramentas: "tá na mão" com embed e fallback de fontes após web_search', async () => {
    const bot = makeBot();

    let embedStep = 0;
    const embedRec = createFetchRecorder(() => {
      embedStep += 1;
      if (embedStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_calc_empty',
                type: 'function',
                function: { name: 'calculate', arguments: '{"expression":"7 * 6"}' },
              },
              {
                id: 'tc_embed_empty',
                type: 'function',
                function: {
                  name: 'create_embed',
                  arguments: JSON.stringify({
                    title: 'Cálculo',
                    description: '7 * 6 = 42',
                    color: 'primary',
                  }),
                },
              },
            ],
          }),
        );
      }
      return jsonResponse(completionJson({ content: '<think>só raciocínio interno</think>' }));
    });

    const embMsg = makeMessage({
      content: `<@${BOT_ID}> calcula 7 * 6 e cria um embed`,
      authorId: 'u-empty-embed',
    });
    assert.equal(
      await handleAiMessage(embMsg.message, bot, {
        env: makeEnv(),
        fetchImpl: embedRec.fetchImpl,
        commandPrefix: 'a.',
      }),
      true,
    );
    assert.equal(embedStep, 2);
    const embPayload = embMsg.replies[0]?.payload;
    assert.equal(typeof embPayload, 'object');
    if (typeof embPayload === 'string') assert.fail('esperava objeto com embeds');
    assert.equal(embPayload.content, 'tá na mão');
    assert.equal(embPayload.embeds?.length, 1);

    let searchStep = 0;
    const searchRec = createFetchRecorder((call) => {
      if (call.url === 'https://api.tavily.com/search') {
        return jsonResponse({
          results: [
            {
              title: 'TypeScript Docs',
              url: 'https://www.typescriptlang.org/docs/',
              content: 'Documentação oficial do TypeScript.',
            },
          ],
        });
      }
      searchStep += 1;
      if (searchStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_search_empty',
                type: 'function',
                function: { name: 'web_search', arguments: '{"query":"typescript docs"}' },
              },
            ],
          }),
        );
      }
      return jsonResponse(completionJson({ content: '<think>pensamento sem texto final</think>' }));
    });

    const searchMsg = makeMessage({
      content: `<@${BOT_ID}> pesquisa sobre typescript docs`,
      authorId: 'u-empty-search',
    });
    assert.equal(
      await handleAiMessage(searchMsg.message, bot, {
        env: makeEnv({ TAVILY_API_KEY: 'tvly-test-empty' }),
        fetchImpl: searchRec.fetchImpl,
        commandPrefix: 'a.',
      }),
      true,
    );
    assert.equal(searchStep, 2);
    const searchReply = replyText(searchMsg.replies[0]?.payload);
    assert.match(searchReply, /achei essas fontes sobre o assunto:/);
    assert.match(searchReply, /\[TypeScript Docs\]\(https:\/\/www\.typescriptlang\.org\/docs\/\)/);
    assert.equal(searchReply.includes('não consegui responder agora'), false);

    let nullStep = 0;
    const nullRec = createFetchRecorder((call) => {
      if (call.url === 'https://api.tavily.com/search') {
        return jsonResponse({
          results: [
            {
              title: 'MDN Web Docs',
              url: 'https://developer.mozilla.org/',
              content: 'Referência web MDN.',
            },
          ],
        });
      }
      nullStep += 1;
      if (nullStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_search_null',
                type: 'function',
                function: { name: 'web_search', arguments: '{"query":"mdn web docs"}' },
              },
            ],
          }),
        );
      }
      return jsonResponse(completionJson({ content: null }));
    });

    const nullMsg = makeMessage({
      content: `<@${BOT_ID}> pesquisa sobre mdn web docs`,
      authorId: 'u-empty-null',
    });
    assert.equal(
      await handleAiMessage(nullMsg.message, bot, {
        env: makeEnv({ TAVILY_API_KEY: 'tvly-test-null' }),
        fetchImpl: nullRec.fetchImpl,
        commandPrefix: 'a.',
      }),
      true,
    );
    const nullReply = replyText(nullMsg.replies[0]?.payload);
    assert.match(nullReply, /achei essas fontes sobre o assunto:/);
    assert.match(nullReply, /\[MDN Web Docs\]\(https:\/\/developer\.mozilla\.org\/\)/);
    assert.equal(nullReply.includes('não consegui responder agora'), false);
  });

  it('runAgentLoop aplica cutoff de tempo decorrido após tool step para sintetizar resposta imediatamente', async () => {
    const config = loadAiConfig(
      makeEnv({
        TAVILY_API_KEY: 'tvly-test-cutoff',
        ACE_AI_REQUEST_TIMEOUT_MS: '15000',
        ACE_AI_MAX_TOOL_STEPS: '4',
      }),
    );

    let fakePerfMs = 1_000;
    let llmStep = 0;
    const llmPayloads: ChatCompletionPayload[] = [];

    const { fetchImpl } = createFetchRecorder((call) => {
      if (call.url === 'https://api.tavily.com/search') {
        fakePerfMs += 23_500;
        return jsonResponse({
          results: [
            {
              title: 'Fonte Lenta',
              url: 'https://example.org/lenta',
              content: 'Conteúdo retornado após latência alta.',
            },
          ],
        });
      }

      const payload = call.bodyJson as ChatCompletionPayload;
      llmPayloads.push(payload);
      llmStep += 1;
      if (llmStep === 1) {
        return jsonResponse(
          completionJson({
            content: null,
            toolCalls: [
              {
                id: 'tc_slow_search',
                type: 'function',
                function: { name: 'web_search', arguments: '{"query":"latencia"}' },
              },
            ],
          }),
        );
      }
      return jsonResponse(completionJson({ content: 'síntese direta após cutoff.' }));
    });

    const pool = new AiPool(config, { fetchImpl, now: () => 1_700_000_000_000 });
    const activeToolNames = ['web_search', 'fetch_page'] as const;
    const loopResult = await runAgentLoop({
      pool,
      config,
      decision: { profile: 'agent', tools: activeToolNames, disableThinking: true, reason: 'test' },
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'pesquisa algo lento' },
      ],
      activeToolNames,
      tools: getToolSchemas(activeToolNames),
      toolCtx: {
        config,
        channelId: 'ch-cutoff',
        guildId: 'g-cutoff',
        userId: 'u-cutoff',
        fetchImpl,
      },
      turnStartedAt: 1_000,
      perfNow: () => fakePerfMs,
    });

    assert.equal(llmStep, 2);
    assert.equal(llmPayloads[1]?.tools, undefined, 'após cutoff, step seguinte não deve ofertar tools');
    assert.equal(loopResult.finalText, 'síntese direta após cutoff.');
    assert.equal(loopResult.hadToolExecution, true);
  });

  it('prefetch especulativo de weather e market_quote resolve em 1 única chamada ao LLM e faz fallback seguro se o prefetch falhar', async () => {
    assert.equal(extractFirstUrl('lê https://example.com/abc.'), 'https://example.com/abc');
    assert.equal(extractSimpleWeatherLocation('clima em curitiba'), 'curitiba');
    assert.equal(extractSimpleWeatherLocation('tempo em são paulo agora'), 'são paulo');
    assert.equal(extractSimpleWeatherLocation('previsão do tempo em rio de janeiro'), 'rio de janeiro');
    assert.equal(extractSimpleWeatherLocation('qual a temperatura em bh?'), 'bh');
    assert.equal(extractSimpleWeatherLocation('clima em curitiba e são paulo'), null);
    assert.equal(extractSimpleWeatherLocation('compare o clima em sp vs rj'), null);
    assert.equal(extractSimpleWeatherLocation('faz um gráfico do clima em curitiba'), null);
    assert.equal(extractSimpleWeatherLocation(`clima em ${'a'.repeat(100)}`), null);

    assert.equal(extractSimpleMarketSymbol('quanto tá o dólar?'), 'USD-BRL');
    assert.equal(extractSimpleMarketSymbol('cotação do bitcoin'), 'BTC-BRL');
    assert.equal(extractSimpleMarketSymbol('preço da PETR4'), 'PETR4');
    assert.equal(extractSimpleMarketSymbol('como está o ibovespa hoje?'), '^BVSP');
    assert.equal(extractSimpleMarketSymbol('euro hoje'), 'EUR-BRL');
    assert.equal(extractSimpleMarketSymbol('quanto tá o dólar e o euro?'), null);
    assert.equal(extractSimpleMarketSymbol('PETR4 e VALE3 hoje'), null);
    assert.equal(extractSimpleMarketSymbol('faz um gráfico do bitcoin'), null);
    assert.equal(extractSimpleMarketSymbol(`quanto tá o dólar ${'a'.repeat(100)}`), null);

    const bot = makeBot();

    const weatherLlmPayloads: ChatCompletionPayload[] = [];
    const weatherRec = createFetchRecorder((call) => {
      if (call.url.startsWith('https://geocoding-api.open-meteo.com/')) {
        return jsonResponse({
          results: [
            {
              name: 'Curitiba',
              latitude: -25.43,
              longitude: -49.27,
              country: 'Brasil',
              admin1: 'Paraná',
              timezone: 'America/Sao_Paulo',
            },
          ],
        });
      }
      if (call.url.startsWith('https://api.open-meteo.com/v1/forecast')) {
        return jsonResponse({
          timezone: 'America/Sao_Paulo',
          current: {
            time: '2026-11-19T12:00',
            temperature_2m: 19.5,
            apparent_temperature: 19.0,
            relative_humidity_2m: 62,
            precipitation: 0,
            weather_code: 0,
            wind_speed_10m: 9.2,
          },
          daily: {
            time: ['2026-11-19'],
            weather_code: [0],
            temperature_2m_max: [23],
            temperature_2m_min: [13],
            precipitation_probability_max: [5],
          },
        });
      }
      const payload = call.bodyJson as ChatCompletionPayload;
      weatherLlmPayloads.push(payload);
      return jsonResponse(completionJson({ content: 'Em Curitiba faz 19,5 °C com céu limpo.' }));
    });

    const wMsg = makeMessage({
      content: `<@${BOT_ID}> clima em curitiba`,
      authorId: 'u-spec-weather',
    });
    assert.equal(
      await handleAiMessage(wMsg.message, bot, {
        env: makeEnv(),
        fetchImpl: weatherRec.fetchImpl,
        commandPrefix: 'a.',
        speculativePrefetch: true,
      }),
      true,
    );
    assert.equal(weatherLlmPayloads.length, 1);
    assert.equal(weatherLlmPayloads[0]?.tools, undefined);
    const weatherSystemData = weatherLlmPayloads[0]?.messages.find(
      (m) => m.role === 'system' && m.content?.includes('external_tool_data'),
    );
    assert.ok(weatherSystemData?.content?.includes('"tool":"weather"'));
    const wReply = replyText(wMsg.replies[0]?.payload);
    assert.match(wReply, /em Curitiba faz 19,5 °C/);
    assert.match(wReply, /-# Fontes: \[Open-Meteo\]\(https:\/\/open-meteo\.com\/\)/);

    const marketLlmPayloads: ChatCompletionPayload[] = [];
    const marketRec = createFetchRecorder((call) => {
      if (call.url.includes('economia.awesomeapi.com.br')) {
        return jsonResponse({
          USDBRL: {
            code: 'USD',
            codein: 'BRL',
            name: 'Dólar Americano/Real Brasileiro',
            bid: '5.81',
            pctChange: '0.25',
            high: '5.84',
            low: '5.77',
          },
        });
      }
      const payload = call.bodyJson as ChatCompletionPayload;
      marketLlmPayloads.push(payload);
      return jsonResponse(completionJson({ content: 'O dólar está em R$ 5,81 hoje.' }));
    });

    const mMsg = makeMessage({
      content: `<@${BOT_ID}> quanto tá o dólar?`,
      authorId: 'u-spec-market',
    });
    assert.equal(
      await handleAiMessage(mMsg.message, bot, {
        env: makeEnv(),
        fetchImpl: marketRec.fetchImpl,
        commandPrefix: 'a.',
        speculativePrefetch: true,
      }),
      true,
    );
    assert.equal(marketLlmPayloads.length, 1);
    assert.equal(marketLlmPayloads[0]?.tools, undefined);
    const marketSystemData = marketLlmPayloads[0]?.messages.find(
      (m) => m.role === 'system' && m.content?.includes('external_tool_data'),
    );
    assert.ok(marketSystemData?.content?.includes('"tool":"market_quote"'));
    const mReply = replyText(mMsg.replies[0]?.payload);
    assert.match(mReply, /o dólar está em R\$ 5,81 hoje\./);
    assert.match(mReply, /-# Fontes: \[AwesomeAPI USD\/BRL\]\(https:\/\/economia\.awesomeapi\.com\.br\/\)/);

    const failLlmPayloads: ChatCompletionPayload[] = [];
    const failRec = createFetchRecorder((call) => {
      if (call.url.includes('economia.awesomeapi.com.br')) {
        return jsonResponse({ error: 'down' }, 503);
      }
      const payload = call.bodyJson as ChatCompletionPayload;
      failLlmPayloads.push(payload);
      return jsonResponse(completionJson({ content: 'não consegui consultar o euro agora.' }));
    });
    const fMsg = makeMessage({
      content: `<@${BOT_ID}> euro hoje`,
      authorId: 'u-spec-fail',
    });
    assert.equal(
      await handleAiMessage(fMsg.message, bot, {
        env: makeEnv(),
        fetchImpl: failRec.fetchImpl,
        commandPrefix: 'a.',
        speculativePrefetch: true,
      }),
      true,
    );
    assert.equal(failLlmPayloads.length, 1);
    assert.deepEqual(
      failLlmPayloads[0]?.tools?.map((t) => t.function.name),
      ['market_quote'],
    );
  });
});


describe('beta gate', () => {
  it('ignora mensagens de guild fora do canal beta', async () => {
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'não deveria responder' })),
    );
    const msg = makeMessage({ content: `<@${BOT_ID}> oi`, guildId: 'guild-normal' });
    assert.equal(
      await handleAiMessage(msg.message, bot, { env: makeEnv(), fetchImpl, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(calls.length, 0);
  });
});

describe('agent.ts (bots)', () => {
  it('conta avisos de cooldown para não criar um ciclo infinito entre bots', async () => {
    const bot = makeBot();
    const options = {
      env: makeEnv(),
      now: () => 1000,
      fetchImpl: async () => jsonResponse(completionJson({ content: 'oi' })),
    };
    for (let i = 0; i < MAX_BOT_CHAIN_TURNS; i++) {
      const msg = makeMessage({ authorBot: true, authorId: 'other-bot' });
      assert.equal(await handleAiMessage(msg.message, bot, options), true);
      if (i) assert.match(replyText(msg.replies[0].payload), /aguarda/);
    }
    const blocked = makeMessage({ authorBot: true, authorId: 'other-bot' });
    assert.equal(await handleAiMessage(blocked.message, bot, options), false);
    assert.equal(blocked.replies.length, 0);
  });

  it('extrai prompts de bots apenas por menção com texto ou reply ao Ace, nunca em DM', () => {
    const mentionMsg = makeMessage({
      content: `<@${BOT_ID}> bora conversar`,
      authorId: 'other-bot',
      authorBot: true,
      mentions: [{ id: BOT_ID }],
    });
    assert.deepEqual(extractAiPrompt(mentionMsg.message, BOT_ID, 'a.'), {
      prompt: 'bora conversar',
      trigger: 'mention',
    });

    const bareMsg = makeMessage({
      content: `<@${BOT_ID}>`,
      authorId: 'other-bot',
      authorBot: true,
    });
    assert.equal(extractAiPrompt(bareMsg.message, BOT_ID, 'a.'), null);

    const prefixed = makeMessage({
      content: `a.ping <@${BOT_ID}>`,
      authorId: 'other-bot',
      authorBot: true,
    });
    assert.equal(extractAiPrompt(prefixed.message, BOT_ID, 'a.'), null);

    const dmMsg = makeMessage({
      content: `<@${BOT_ID}> oi`,
      authorId: 'other-bot',
      authorBot: true,
      guildId: null,
    });
    assert.equal(extractAiPrompt(dmMsg.message, BOT_ID, 'a.'), null);

    const guildPlain = makeMessage({
      content: 'só um bate-papo entre bots',
      authorId: 'other-bot',
      authorBot: true,
    });
    assert.equal(extractAiPrompt(guildPlain.message, BOT_ID, 'a.'), null);

    markAgentMessage('bot-chain-ref');
    const replyMsg = makeMessage({
      content: 'concordo com você',
      authorId: 'other-bot',
      authorBot: true,
      referencedMessage: {
        id: 'bot-chain-ref',
        content: 'resposta do Ace',
        author: { id: BOT_ID, username: 'ace' },
      },
    });
    assert.deepEqual(extractAiPrompt(replyMsg.message, BOT_ID, 'a.'), {
      prompt: 'concordo com você',
      trigger: 'reply',
    });

    const staticReply = makeMessage({
      content: 'ok',
      authorId: 'other-bot',
      authorBot: true,
      referencedMessage: {
        id: 'static-notice-2',
        content: 'Heey! Me chamo **Ace** e meu prefixo é `a.`',
        author: { id: BOT_ID, username: 'ace' },
      },
    });
    assert.equal(extractAiPrompt(staticReply.message, BOT_ID, 'a.'), null);

    const selfMsg = makeMessage({
      content: `<@${BOT_ID}> falando comigo mesmo`,
      authorId: BOT_ID,
      authorBot: true,
      mentions: [{ id: BOT_ID }],
    });
    assert.equal(extractAiPrompt(selfMsg.message, BOT_ID, 'a.'), null);
  });

  it('responde bot por menção/reply, incrementa a corrente e silencia após MAX_BOT_CHAIN_TURNS até um humano resetar', async () => {
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'resposta do ace' })),
    );
    let clock = 1_700_000_000_000;
    const now = () => {
      clock += 10_000;
      return clock;
    };
    const env = makeEnv({ ACE_AI_CLASSIFIER_ENABLED: '0' });
    const otherBotId = 'bot-other-1';
    const guildId = 'guild-bot';
    const channelId = 'chan-bot-chain';

    const mention = makeMessage({
      id: 'bot-m-1',
      content: `<@${BOT_ID}> oi ace`,
      authorId: otherBotId,
      authorBot: true,
      mentions: [{ id: BOT_ID }],
      channelId,
      guildId,
    });
    assert.equal(
      await handleAiMessage(mention.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(mention.replies.length, 1);
    assert.match(replyText(mention.replies[0]!.payload), /resposta do ace/);
    assert.equal(isAgentMessage(mention.replies[0]!.sentId), true);
    assert.equal(botChainDepth(channelId, otherBotId, clock), 1);
    assert.equal(calls.length, 1);

    const reply = makeMessage({
      id: 'bot-m-2',
      content: 'e você acha que...',
      authorId: otherBotId,
      authorBot: true,
      channelId,
      guildId,
      referencedMessage: {
        id: mention.replies[0]!.sentId,
        content: 'resposta do ace',
        author: { id: BOT_ID, username: 'ace' },
      },
    });
    assert.equal(
      await handleAiMessage(reply.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(reply.replies.length, 1);
    assert.equal(botChainDepth(channelId, otherBotId, clock), 2);
    assert.equal(calls.length, 2);

    for (let i = 2; i < MAX_BOT_CHAIN_TURNS; i += 1) {
      const turn = makeMessage({
        id: `bot-m-${i + 1}`,
        content: `<@${BOT_ID}> turno ${i + 1}`,
        authorId: otherBotId,
        authorBot: true,
        mentions: [{ id: BOT_ID }],
        channelId,
        guildId,
      });
      assert.equal(
        await handleAiMessage(turn.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }),
        true,
      );
    }
    assert.equal(botChainDepth(channelId, otherBotId, clock), MAX_BOT_CHAIN_TURNS);
    const callsAtLimit = calls.length;

    const blocked = makeMessage({
      id: 'bot-blocked',
      content: `<@${BOT_ID}> mais uma`,
      authorId: otherBotId,
      authorBot: true,
      mentions: [{ id: BOT_ID }],
      channelId,
      guildId,
    });
    assert.equal(
      await handleAiMessage(blocked.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }),
      false,
    );
    assert.equal(blocked.replies.length, 0);
    assert.equal(calls.length, callsAtLimit);
    assert.equal(botChainDepth(channelId, otherBotId, clock), MAX_BOT_CHAIN_TURNS);

    resetBotChain(channelId);
    const afterReset = makeMessage({
      id: 'bot-after-reset',
      content: `<@${BOT_ID}> voltando`,
      authorId: otherBotId,
      authorBot: true,
      mentions: [{ id: BOT_ID }],
      channelId,
      guildId,
    });
    assert.equal(
      await handleAiMessage(afterReset.message, bot, { env, fetchImpl, now, commandPrefix: 'a.' }),
      true,
    );
    assert.equal(afterReset.replies.length, 1);
  });

  it('respeita toggle bots=false da guild: ignora bots e mantém humanos funcionando', async () => {
    setGuildAiCache('guild-toggle', { bots: false });
    const bot = makeBot();
    const { fetchImpl, calls } = createFetchRecorder(() =>
      jsonResponse(completionJson({ content: 'oi' })),
    );

    const botMsg = makeMessage({
      content: `<@${BOT_ID}> oi`,
      authorId: 'other-bot',
      authorBot: true,
      mentions: [{ id: BOT_ID }],
      guildId: 'guild-toggle',
      channelId: 'chan-toggle',
    });
    assert.equal(
      await handleAiMessage(botMsg.message, bot, {
        env: makeEnv({ ACE_AI_CLASSIFIER_ENABLED: '0' }),
        fetchImpl,
        commandPrefix: 'a.',
      }),
      false,
    );
    assert.equal(botMsg.replies.length, 0);
    assert.equal(calls.length, 0);

    const human = makeMessage({
      content: `<@${BOT_ID}> oi`,
      mentions: [{ id: BOT_ID }],
      guildId: 'guild-toggle',
      channelId: 'chan-toggle',
    });
    assert.equal(
      await handleAiMessage(human.message, bot, {
        env: makeEnv({ ACE_AI_CLASSIFIER_ENABLED: '0' }),
        fetchImpl,
        commandPrefix: 'a.',
      }),
      true,
    );
    assert.equal(human.replies.length, 1);
    assert.equal(calls.length, 1);
  });
});


describe('memory.ts + MemoryStore', () => {
  it('grava turnos em RAM, persiste e lê resumo no MemoryStore e dispara compactação assíncrona com ultra_fast acima de maxMemoryTurns + 4', async () => {
    const store = new MemoryStore();
    bindAiStore(store);

    const config: AiConfig = loadAiConfig({
      CF_ACCOUNT_ID: 'acc-mem',
      CF_API_TOKEN: 'tok-mem',
      ACE_AI_MAX_MEMORY_TURNS: '2',
      ACE_AI_MEMORY_TTL_MS: '600000',
    });

    const channelId = 'chan-mem-1';
    const baseNow = 1_700_000_000_000;

    await writeChannelSummary(channelId, {
      summary: '- Contexto inicial salvo no store.',
      updatedAt: baseNow,
      compactedCount: 2,
    });
    const initialSummary = await readChannelSummary(channelId);
    assert.deepEqual(initialSummary, {
      summary: '- Contexto inicial salvo no store.',
      updatedAt: baseNow,
      compactedCount: 2,
    });

    let compactionDone!: () => void;
    const compactionCalled = new Promise<void>((resolve) => {
      compactionDone = resolve;
    });

    const { fetchImpl, calls } = createFetchRecorder(() => {
      compactionDone();
      return jsonResponse(
        completionJson({
          content: '- Usuário decidiu migrar para Node 22.\n- Pendência: revisar testes de IA.',
        }),
      );
    });

    const pool = new AiPool(config, { fetchImpl, now: () => baseNow });

    for (let i = 1; i <= 3; i += 1) {
      recordTurnAndMaybeCompact({
        channelId,
        authorName: 'Gabriel',
        userText: `Pergunta ${i}`,
        assistantText: `Resposta ${i}`,
        config,
        pool,
        now: baseNow + i * 1_000,
      });
    }

    assert.equal(getChannelTurns(channelId, config.memoryTtlMs, baseNow + 4_000).length, 6);
    assert.equal(calls.length, 0);

    const beforeCompact = await buildConversationMessages({
      channelId,
      authorName: 'Gabriel',
      prompt: 'Qual o próximo passo?',
      config,
      now: baseNow + 4_000,
    });
    assert.equal(beforeCompact.summary, '- Contexto inicial salvo no store.');
    assert.equal(beforeCompact.turns.length, 2);
    assert.equal(beforeCompact.historyMessages.length, 3);
    assert.equal(beforeCompact.historyMessages[0]?.content, '[Gabriel]: Pergunta 3');
    assert.equal(beforeCompact.historyMessages[1]?.content, 'Resposta 3');
    assert.equal(beforeCompact.historyMessages[2]?.content, '[Gabriel]: Qual o próximo passo?');

    recordTurnAndMaybeCompact({
      channelId,
      authorName: 'Gabriel',
      userText: 'Decidi migrar para Node 22.',
      assistantText: 'Ótimo, vamos revisar os testes de IA.',
      config,
      pool,
      now: baseNow + 5_000,
    });

    await compactionCalled;

    let updatedSummary = await readChannelSummary(channelId);
    for (let attempt = 0; attempt < 25 && updatedSummary?.compactedCount === 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      updatedSummary = await readChannelSummary(channelId);
    }

    assert.equal(calls.length, 1);
    const compactPayload = calls[0]!.bodyJson as ChatCompletionPayload;
    assert.equal(compactPayload.model, config.models.ultra_fast);
    assert.deepEqual(compactPayload.chat_template_kwargs, { enable_thinking: false });
    assert.match(compactPayload.messages[1]?.content ?? '', /Contexto inicial salvo no store\./);
    assert.match(compactPayload.messages[1]?.content ?? '', /Pergunta 1/);

    const remainingTurns = getChannelTurns(channelId, config.memoryTtlMs, baseNow + 6_000);
    assert.equal(remainingTurns.length, 2);
    assert.equal(remainingTurns[0]?.content, 'Decidi migrar para Node 22.');
    assert.equal(remainingTurns[1]?.content, 'Ótimo, vamos revisar os testes de IA.');

    assert.deepEqual(updatedSummary, {
      summary: '- Usuário decidiu migrar para Node 22.\n- Pendência: revisar testes de IA.',
      updatedAt: baseNow + 5_000,
      compactedCount: 8,
    });
  });
});

describe('dev-reload snapshot', () => {
  it('recarga do Canary acompanha beta e configuração do servidor', async () => {
    const dir = await prepareRuntimeSnapshot(resolve('.'), `test-beta-${process.pid}`);
    try {
      const { handleAiMessage: handle } = await import(pathToFileURL(resolve(dir, 'src/ai/agent.ts')).href);
      const { fetchImpl } = createFetchRecorder(() => jsonResponse(completionJson({ content: 'oi!' })));
      const bot = makeBot({ owners: ['user-1'] });
      const run = (content: string) => handle(makeMessage({ content }).message, bot, {
        commandPrefix: 'c.', env: makeEnv({ ACE_AI_OWNERS_ONLY: '1' }), fetchImpl,
      });
      setGuildBetaCache('guild-1', false);
      assert.equal(await run(`<@${BOT_ID}> eai`), false);
      setGuildBetaCache('guild-1', true);
      assert.equal(await run(`<@${BOT_ID}> eai`), true);
      setGuildAiCache('guild-1', { enabled: false });
      assert.equal(await run(`<@${BOT_ID}> eai`), false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
