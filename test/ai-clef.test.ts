import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { SDK } from 'yuzuha';

import { handleAiMessage } from '../src/ai/agent.js';
import {
  classifyWithClef,
  mergeRouteWithClef,
  parseClefEnvelope,
  resetClefCache,
  shouldUseClef,
} from '../src/ai/clef.js';
import { loadAiConfig } from '../src/ai/config.js';
import { AiPool, buildWorkersAiRunUrl } from '../src/ai/pool.js';
import { routeRequest } from '../src/ai/router.js';
import { resetAiState } from '../src/ai/state.js';
import type { ChatCompletionPayload } from '../src/ai/types.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  resetAiState();
  resetClefCache();
});

afterEach(() => {
  resetAiState();
  resetClefCache();
});

for (const guildId of ['g-clef', 'g-skip', 'g-implicit']) setGuildBetaCache(guildId, true);

describe('clef-flash classifier & anti-hallucination routing', () => {
  it('buildWorkersAiRunUrl monta endpoint nativo direto e via AI Gateway', () => {
    assert.equal(
      buildWorkersAiRunUrl('acc-1', '@cf/cloudflare/clef-flash'),
      'https://api.cloudflare.com/client/v4/accounts/acc-1/ai/run/@cf/cloudflare/clef-flash',
    );
    assert.equal(
      buildWorkersAiRunUrl('acc-1', '@cf/cloudflare/clef-flash', 'meu-gw'),
      'https://gateway.ai.cloudflare.com/v1/acc-1/meu-gw/workers-ai/@cf/cloudflare/clef-flash',
    );
  });

  it('parseClefEnvelope, shouldUseClef e mergeRouteWithClef roteiam perfil, aplicam smart-skip e injetam render_canvas/web_search', () => {
    assert.equal(shouldUseClef('oi', routeRequest('oi')), false);
    assert.equal(shouldUseClef('eai tudo bem?', routeRequest('eai tudo bem?')), false);

    assert.equal(
      shouldUseClef('como está o clima em São Paulo?', routeRequest('como está o clima em São Paulo?')),
      false,
    );
    assert.equal(
      shouldUseClef('faz um gráfico de barras', routeRequest('faz um gráfico de barras')),
      false,
    );
    assert.equal(
      shouldUseClef('qual a cotação do dólar?', routeRequest('qual a cotação do dólar?')),
      false,
    );
    assert.equal(
      shouldUseClef('cria um embed com as regras', routeRequest('cria um embed com as regras')),
      false,
    );
    assert.equal(
      shouldUseClef(
        'qual a melhor arquitetura para um bot distribuído?',
        routeRequest('qual a melhor arquitetura para um bot distribuído?'),
      ),
      false,
    );

    assert.equal(
      shouldUseClef('me explica docker em poucas linhas', routeRequest('me explica docker em poucas linhas')),
      true,
    );
    assert.equal(
      shouldUseClef('me mostra uma árvore binária de busca', routeRequest('me mostra uma árvore binária de busca')),
      true,
    );

    const parsed = parseClefEnvelope(
      {
        result: {
          model: 'clef-flash',
          answers: {
            tier: { type: 'choice', choice: 'deep', confidence: 0.85, probabilities: { deep: 0.85 } },
            canvas: { type: 'noul', noul: 0.91 },
            web: { type: 'noul', noul: 0.12 },
            embed: { type: 'noul', noul: 0.03 },
          },
        },
      },
      280,
    );
    assert.ok(parsed);
    assert.equal(parsed.tier, 'deep');
    assert.equal(parsed.canvasProb, 0.91);

    const base = routeRequest('me mostra uma árvore binária de busca');
    assert.deepEqual(base.tools, []);
    const merged = mergeRouteWithClef(base, parsed);
    assert.ok(merged.tools.includes('render_canvas'));
    assert.equal(merged.profile, 'agent');

    const deepClef = parseClefEnvelope(
      {
        answers: {
          tier: { type: 'choice', choice: 'deep', confidence: 0.82 },
          canvas: { type: 'noul', noul: 0.02 },
          web: { type: 'noul', noul: 0.1 },
          embed: { type: 'noul', noul: 0.01 },
        },
      },
      210,
    );
    const mergedDeep = mergeRouteWithClef(routeRequest('me ajuda a planejar um sistema de filas'), deepClef);
    assert.equal(mergedDeep.profile, 'deep');
    assert.equal(mergedDeep.disableThinking, false);
  });

  it('classifyWithClef rotaciona contas via AiPool.runNative e cacheia resultado', async () => {
    const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'acc-0,acc-1', CF_API_TOKEN: 'tok-0,tok-1' });
    let calls = 0;
    const pool = new AiPool(cfg, {
      fetchImpl: async (input) => {
        calls += 1;
        const url = String(input);
        if (url.includes('/acc-0/')) {
          return jsonResponse({ errors: [{ code: 429, message: 'rate limit' }] }, 429);
        }
        assert.ok(url.includes('/ai/run/@cf/cloudflare/clef-flash'));
        return jsonResponse({
          result: {
            answers: {
              tier: { type: 'choice', choice: 'fast', confidence: 0.7 },
              canvas: { type: 'noul', noul: 0.05 },
              web: { type: 'noul', noul: 0.04 },
              embed: { type: 'noul', noul: 0.01 },
            },
          },
        });
      },
      now: () => 1_000,
    });

    const first = await classifyWithClef(pool, cfg, 'me explica o que é redis', { now: () => 1_000 });
    assert.equal(first?.tier, 'fast');
    assert.equal(first?.cached, false);
    assert.equal(calls, 2);

    const second = await classifyWithClef(pool, cfg, 'me explica o que é redis', { now: () => 2_000 });
    assert.equal(second?.tier, 'fast');
    assert.equal(second?.cached, true);
    assert.equal(calls, 2);
  });

  it('coalesce chamadas Clef concorrentes, não guarda erros e isola pools distintos', async () => {
    const config = loadAiConfig({ CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' });
    let calls = 0;
    const pool = new AiPool(config, { fetchImpl: async () => {
      calls++;
      return jsonResponse(calls === 1 ? {} : { answers: { tier: { choice: 'fast' } } });
    } });
    const prompt = 'como melhorar meu código?';
    const failed = await Promise.all([classifyWithClef(pool, config, prompt), classifyWithClef(pool, config, prompt)]);
    assert.deepEqual(failed, [null, null]);
    assert.equal(calls, 1);
    const [first, second] = await Promise.all([
      classifyWithClef(pool, config, prompt),
      classifyWithClef(pool, config, prompt),
    ]);
    assert.equal(calls, 2);
    assert.equal(first?.tier, 'fast');
    assert.equal(second?.cached, true);
    const other = new AiPool(config, {
      fetchImpl: async () => jsonResponse({ answers: { tier: { choice: 'deep' } } }),
    });
    assert.equal((await classifyWithClef(other, config, prompt))?.tier, 'deep');
  });

  it('handleAiMessage usa clef-flash + tool_choice forçado para render_canvas e bloqueia alucinação sem anexo', async () => {
    const capturedChoices: unknown[] = [];
    let llmCalls = 0;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('/ai/run/@cf/cloudflare/clef-flash')) {
        return jsonResponse({
          result: {
            answers: {
              tier: { type: 'choice', choice: 'fast', confidence: 0.6 },
              canvas: { type: 'noul', noul: 0.94 },
              web: { type: 'noul', noul: 0.05 },
              embed: { type: 'noul', noul: 0.02 },
            },
          },
        });
      }

      const body = JSON.parse(String(init?.body ?? '{}')) as ChatCompletionPayload;
      capturedChoices.push(body.tool_choice);
      llmCalls += 1;

      if (llmCalls === 1) {
        return jsonResponse({
          choices: [{ message: { role: 'assistant', content: 'tá na mão' } }],
        });
      }

      return jsonResponse({
        choices: [
          {
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'tc_retry_canvas',
                  type: 'function',
                  function: {
                    name: 'render_canvas',
                    arguments: JSON.stringify({
                      mode: 'diagram',
                      title: 'TCP vs UDP',
                      nodes: [
                        { id: 'tcp', label: 'TCP', sublabel: 'confiável' },
                        { id: 'udp', label: 'UDP', sublabel: 'rápido' },
                      ],
                      edges: [{ from: 'tcp', to: 'udp', label: 'vs' }],
                    }),
                  },
                },
              ],
            },
          },
        ],
      });
    };

    const replies: Array<unknown> = [];
    const handled = await handleAiMessage(
      {
        id: 'msg-clef-1',
        content: '<@bot-1> quero ver a diferença entre tcp e udp',
        channelId: 'ch-clef',
        guildId: 'g-clef',
        author: { id: 'u-clef', username: 'gabriel', globalName: 'Gabriel' },
        mentions: [{ id: 'bot-1' }],
        reply: async (p) => {
          replies.push(p);
          return { id: 'sent-clef-1' };
        },
      },
      { client: { user: { id: 'bot-1' } }, owners: ['u-clef'] },
      {
        commandPrefix: 'a.',
        env: {
          CF_ACCOUNT_ID: 'acc-1',
          CF_API_TOKEN: 'tok-1',
          ACE_AI_CLASSIFIER_ENABLED: '1',
        },
        fetchImpl,
      },
    );

    assert.equal(handled, true);
    assert.equal(llmCalls, 2);
    assert.deepEqual(capturedChoices[0], { type: 'function', function: { name: 'render_canvas' } });
    assert.deepEqual(capturedChoices[1], { type: 'function', function: { name: 'render_canvas' } });

    const reply = replies[0] as { content?: string; files?: SDK.AttachmentBuilder[] };
    assert.equal(reply.content, 'tá na mão');
    assert.equal(reply.files?.length, 1);
    assert.ok(reply.files![0] instanceof SDK.AttachmentBuilder);
  });

  it('handleAiMessage pula Clef quando regex já casou tool e aciona Clef em prompt visual implícito', async () => {
    let clefCalls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/ai/run/@cf/cloudflare/clef-flash')) {
        clefCalls += 1;
        return jsonResponse({
          result: {
            answers: {
              tier: { type: 'choice', choice: 'fast', confidence: 0.72 },
              canvas: { type: 'noul', noul: 0.89 },
              web: { type: 'noul', noul: 0.04 },
              embed: { type: 'noul', noul: 0.01 },
            },
          },
        });
      }

      return jsonResponse({
        choices: [
          {
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'tc_canvas_smart',
                  type: 'function',
                  function: {
                    name: 'render_canvas',
                    arguments: JSON.stringify({
                      mode: 'diagram',
                      title: 'BST',
                      nodes: [
                        { id: 'r', label: '10' },
                        { id: 'l', label: '5' },
                        { id: 'd', label: '15' },
                      ],
                      edges: [
                        { from: 'r', to: 'l' },
                        { from: 'r', to: 'd' },
                      ],
                    }),
                  },
                },
              ],
            },
          },
        ],
      });
    };

    const explicitReplies: Array<unknown> = [];
    await handleAiMessage(
      {
        id: 'msg-clef-skip-1',
        content: '<@bot-1> faz uma pixel art de um gato',
        channelId: 'ch-skip',
        guildId: 'g-skip',
        author: { id: 'u-skip-1', username: 'gabriel', globalName: 'Gabriel' },
        mentions: [{ id: 'bot-1' }],
        reply: async (p) => {
          explicitReplies.push(p);
          return { id: 'sent-skip-1' };
        },
      },
      { client: { user: { id: 'bot-1' } }, owners: ['u-skip-1'] },
      {
        commandPrefix: 'a.',
        env: { CF_ACCOUNT_ID: 'acc-1', CF_API_TOKEN: 'tok-1', ACE_AI_CLASSIFIER_ENABLED: '1' },
        fetchImpl,
      },
    );
    assert.equal(clefCalls, 0);
    assert.equal(explicitReplies.length, 1);

    const implicitReplies: Array<unknown> = [];
    await handleAiMessage(
      {
        id: 'msg-clef-implicit-1',
        content: '<@bot-1> me mostra uma árvore binária de busca',
        channelId: 'ch-implicit',
        guildId: 'g-implicit',
        author: { id: 'u-imp-1', username: 'gabriel', globalName: 'Gabriel' },
        mentions: [{ id: 'bot-1' }],
        reply: async (p) => {
          implicitReplies.push(p);
          return { id: 'sent-imp-1' };
        },
      },
      { client: { user: { id: 'bot-1' } }, owners: ['u-imp-1'] },
      {
        commandPrefix: 'a.',
        env: { CF_ACCOUNT_ID: 'acc-1', CF_API_TOKEN: 'tok-1', ACE_AI_CLASSIFIER_ENABLED: '1' },
        fetchImpl,
      },
    );
    assert.equal(clefCalls, 1);
    const impReply = implicitReplies[0] as { content?: string; files?: SDK.AttachmentBuilder[] };
    assert.equal(impReply.files?.length, 1);
    assert.ok(impReply.files![0] instanceof SDK.AttachmentBuilder);
  });
});
