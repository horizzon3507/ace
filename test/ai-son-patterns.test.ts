import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from 'yuzuha';
import { handleAiMessage } from '../src/ai/agent.js';
import { buildChatPayload } from '../src/ai/client.js';
import { DEFAULT_MODELS, loadAiConfig } from '../src/ai/config.js';
import {
  buildConversationMessages,
  parseMemos,
  readChannelSummary,
  readGuildMemos,
  readUserMemos,
  recordTurnAndMaybeCompact,
  saveParsedMemos,
} from '../src/ai/memory.js';
import { AiPool } from '../src/ai/pool.js';
import {
  buildSearchFallbackAnswer,
  buildSystemPrompt,
  claimsSearchUnavailable,
  polishAssistantVoice,
  sanitizeAssistantText,
} from '../src/ai/prompt.js';
import { bindAiStore, resetAiState } from '../src/ai/state.js';
import { formatAiTurnMetrics } from '../src/metrics.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

setGuildBetaCache('g-1', true);

test('DEFAULT_MODELS usa arquitetura multi-modelo sem Llama (GLM 4.7 Flash, Gemma 4, Qwen 3.8, GPT-OSS 120B) + clef-flash', () => {
  assert.equal(DEFAULT_MODELS.ultra_fast, '@cf/zai-org/glm-4.7-flash');
  assert.equal(DEFAULT_MODELS.fast, '@cf/google/gemma-4-26b-a4b-it');
  assert.equal(DEFAULT_MODELS.agent, '@cf/qwen/qwen3.8-27b');
  assert.equal(DEFAULT_MODELS.deep, '@cf/openai/gpt-oss-120b');
  assert.equal(DEFAULT_MODELS.fallback, '@cf/google/gemma-4-26b-a4b-it');

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' });
  assert.equal(cfg.classifierEnabled, true);
  assert.equal(cfg.classifierModel, '@cf/cloudflare/clef-flash');

  const agentPayload = buildChatPayload({
    model: DEFAULT_MODELS.agent,
    messages: [{ role: 'user', content: 'oi' }],
    tools: [
      {
        type: 'function',
        function: { name: 'calculate', description: 'calc', parameters: { type: 'object' } },
      },
    ],
    disableThinking: true,
  });
  assert.equal(agentPayload.parallel_tool_calls, true);
  assert.equal(agentPayload.chat_template_kwargs, undefined);
  assert.equal(agentPayload.reasoning_effort, 'low');

  const deepPayload = buildChatPayload({
    model: DEFAULT_MODELS.deep,
    messages: [{ role: 'user', content: 'analise arquitetura' }],
    disableThinking: true,
    reasoningEffort: 'low',
    maxTokens: 1100,
  });
  assert.equal(deepPayload.reasoning_effort, 'low');
  assert.equal(deepPayload.chat_template_kwargs, undefined);
  assert.equal(deepPayload.max_tokens, 1100);

  const deepPrompt = buildSystemPrompt({
    model: DEFAULT_MODELS.deep,
    hasTools: false,
    hasWebTools: false,
  });
  assert.match(deepPrompt, /calibração de voz \(deep\)/);
});

test('parseMemos extrai user e guild, limpa texto e bloqueia escopos inválidos ou segredos', () => {
  const res = parseMemos(
    'anotado mano! [[memo:user|prefere TypeScript]] [[memo:guild|server focado em bots]] [[memo:user|api_key=sk-123]] [[memo:invalido|x]] [[memo:quebrado',
  );
  assert.deepEqual(res.memos, [
    { scope: 'user', fact: 'prefere TypeScript' },
    { scope: 'guild', fact: 'server focado em bots' },
  ]);
  assert.equal(res.cleanText.includes('[[memo:user|'), false);
  assert.equal(res.cleanText.includes('[[memo:guild|'), false);
  assert.ok(res.cleanText.includes('anotado mano!'));
  assert.ok(res.cleanText.includes('[[memo:invalido|x]]'));
});

test('saveParsedMemos persiste por user e guild no MemoryStore, deduplica e injeta no prompt', async (t) => {
  resetAiState();
  const store = new MemoryStore();
  bindAiStore(store);
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  const saved1 = await saveParsedMemos('u-1', 'g-1', [
    { scope: 'user', fact: 'curte café preto' },
    { scope: 'user', fact: 'Curte café preto' },
    { scope: 'guild', fact: 'canal de dev' },
  ]);
  assert.equal(saved1, 2);
  assert.deepEqual(await readUserMemos('u-1'), ['curte café preto']);
  assert.deepEqual(await readGuildMemos('g-1'), ['canal de dev']);

  const prompt = buildSystemPrompt({
    hasTools: false,
    hasWebTools: false,
    userMemos: await readUserMemos('u-1'),
    guildMemos: await readGuildMemos('g-1'),
    authorName: 'Gabriel',
  });
  assert.match(prompt, /O que você lembra sobre quem tá falando \(Gabriel\): curte café preto/);
  assert.match(prompt, /O que você lembra sobre este servidor: canal de dev/);
});

test('histórico de conversa filtra turnos por authorId para não misturar usuários no mesmo canal', async (t) => {
  resetAiState();
  bindAiStore(new MemoryStore());
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  const cfg = loadAiConfig({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't' });
  const pool = new AiPool(cfg.credentials);

  recordTurnAndMaybeCompact({
    channelId: 'ch-shared',
    authorName: 'Alice',
    authorId: 'u-alice',
    userText: 'meu projeto é em Go',
    assistantText: 'massa, Go é rápido!',
    config: cfg,
    pool,
  });
  recordTurnAndMaybeCompact({
    channelId: 'ch-shared',
    authorName: 'Bob',
    authorId: 'u-bob',
    userText: 'eu uso Rust',
    assistantText: 'boa escolha!',
    config: cfg,
    pool,
  });

  const bobConv = await buildConversationMessages({
    channelId: 'ch-shared',
    authorName: 'Bob',
    userId: 'u-bob',
    guildId: 'g-1',
    prompt: 'qual linguagem eu falei?',
    config: cfg,
  });

  const serialized = bobConv.historyMessages.map((m) => m.content ?? '').join('\n');
  assert.ok(serialized.includes('eu uso Rust'));
  assert.equal(serialized.includes('meu projeto é em Go'), false);
});

test('anti-recusa de pesquisa substitui negação falsa pelas fontes coletadas e formata neurons', async (t) => {
  resetAiState();
  const store = new MemoryStore();
  bindAiStore(store);
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  assert.equal(claimsSearchUnavailable('Desculpe, não tenho acesso à internet.'), true);
  assert.equal(claimsSearchUnavailable('Aqui está o resultado da busca.'), false);
  assert.match(
    buildSearchFallbackAnswer([{ title: 'Open-Meteo', url: 'https://open-meteo.com/' }]),
    /\[Open-Meteo\]\(https:\/\/open-meteo\.com\/\)/,
  );

  let step = 0;
  const replies: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('geocoding-api.open-meteo.com')) {
      return jsonResponse({
        results: [{ name: 'Curitiba', country: 'Brasil', latitude: -25.43, longitude: -49.27, timezone: 'America/Sao_Paulo' }],
      });
    }
    if (url.includes('api.open-meteo.com')) {
      return jsonResponse({
        timezone: 'America/Sao_Paulo',
        current: { temperature_2m: 22, apparent_temperature: 22, relative_humidity_2m: 60, precipitation: 0, weather_code: 0, wind_speed_10m: 10 },
        daily: { time: ['2026-11-19'], weather_code: [0], temperature_2m_max: [25], temperature_2m_min: [15], precipitation_probability_max: [10] },
      });
    }
    step += 1;
    if (step === 1) {
      return jsonResponse({
        choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'weather', arguments: '{"location":"Curitiba"}' } }] } }],
        usage: { prompt_tokens: 100, completion_tokens: 20, neurons: 12.5 },
      });
    }
    return jsonResponse({
      choices: [{ message: { role: 'assistant', content: 'Desculpe, não consigo pesquisar nem acessar a internet. [[memo:user|mora em Curitiba]]' } }],
      usage: { prompt_tokens: 200, completion_tokens: 30, neurons: 18.0 },
    });
  };

  await handleAiMessage(
    {
      id: 'msg-fallback-1',
      content: '<@bot-1> como tá o clima em Curitiba?',
      channelId: 'ch-1',
      guildId: 'g-1',
      author: { id: 'u-1', username: 'Gabriel' },
      mentions: [{ id: 'bot-1' }],
      reply: async (p) => {
        replies.push(typeof p === 'string' ? p : p.content ?? '');
        return { id: 'r-1' };
      },
    },
    { client: { user: { id: 'bot-1' } }, owners: ['u-1'] },
    { commandPrefix: 'a.', env: { CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' }, fetchImpl },
  );

  assert.equal(replies.length, 1);
  assert.match(replies[0]!, /achei essas fontes sobre o assunto:/);
  assert.match(replies[0]!, /Open-Meteo/);
  assert.equal(replies[0]!.includes('[[memo:'), false);

  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(await readUserMemos('u-1'), ['mora em Curitiba']);

  const metricLine = formatAiTurnMetrics({
    profile: 'agent',
    model: '@cf/qwen/qwen3.8-27b',
    accountIndex: 0,
    inputTokens: 300,
    outputTokens: 50,
    neurons: 30.5,
    inputChars: 30,
    outputChars: 80,
    ttftMs: 400,
    genMs: 600,
    totalMs: 1_000,
  });
  assert.match(metricLine, /30\.5n/);
});

test('sanitizeAssistantText remove <think>, <thought> e tokens Harmony do GPT-OSS sem vazar raciocínio', () => {
  const fullHarmony =
    '<|start|>assistant<|channel|>analysis<|message|>preciso verificar o clima antes<|end|>' +
    '<|start|>assistant<|channel|>final<|message|>em curitiba tá 21°C<|return|>';
  assert.equal(sanitizeAssistantText(fullHarmony), 'em curitiba tá 21°C');

  const partialHarmony =
    '<|channel|>analysis pensando nos detalhes técnicos<|message|>usa postgres com índice btree<|end|>';
  assert.equal(sanitizeAssistantText(partialHarmony), 'usa postgres com índice btree');

  const commentaryLeak =
    '<|channel|>commentary to=functions.weather <|constrain|>json<|message|>{"location":"SP"}<|call|>em sp tá nublado';
  assert.equal(sanitizeAssistantText(commentaryLeak), 'em sp tá nublado');

  const thoughts =
    '<thought>raciocínio interno</thought>tudo certo por aqui<thought>bloco aberto sem fechar';
  assert.equal(sanitizeAssistantText(thoughts), 'tudo certo por aqui');

  const unclosedHarmony = 'resposta curta <|channel|>analysis pensando sem fechar';
  assert.equal(sanitizeAssistantText(unclosedHarmony), 'resposta curta');
});

test('sanitizeAssistantText remove openers de assistente, closers corporativos e normaliza espaços/hífens', () => {
  assert.equal(
    sanitizeAssistantText('Claro! Ótima pergunta! Aqui está:\no dólar tá R$\u00a05,93 no fechamento\u2011hoje.'),
    'o dólar tá R$ 5,93 no fechamento-hoje.',
  );

  for (const opener of [
    'Com certeza! ',
    'Certamente! ',
    'Excelente pergunta! ',
    'Boa pergunta! ',
    'Entendi! ',
    'Sem problemas! ',
    'Com prazer! ',
    'Aqui estão:\n',
  ]) {
    assert.equal(
      sanitizeAssistantText(`${opener}tá funcionando normal`),
      'tá funcionando normal',
      `falhou ao remover opener "${opener}"`,
    );
  }

  assert.equal(sanitizeAssistantText('claro que dá pra fazer isso'), 'claro que dá pra fazer isso');
  assert.equal(sanitizeAssistantText('aqui está frio pra caramba'), 'aqui está frio pra caramba');
  assert.equal(sanitizeAssistantText('Com certeza!'), 'Com certeza!');

  const withClosersAndFooter = [
    'em curitiba faz 22,3°C agora. Se precisar de mais alguma coisa, é só chamar!',
    '',
    'Espero ter ajudado! Qualquer dúvida, estou à disposição!',
    '',
    '-# Fontes: [Open-Meteo](https://open-meteo.com/)',
  ].join('\n');
  assert.equal(
    sanitizeAssistantText(withClosersAndFooter),
    'em curitiba faz 22,3°C agora.\n\n-# Fontes: [Open-Meteo](https://open-meteo.com/)',
  );

  assert.equal(
    sanitizeAssistantText('pode usar `npm test`. Qualquer coisa, é só perguntar! Fico à disposição!'),
    'pode usar `npm test`.',
  );
});

test('sanitizeAssistantText e polishAssistantVoice deformalizam markdown e ajustam minúsculas preservando código, URLs, siglas e camelCase', () => {
  const raw = [
    '### Resumo do clima',
    '**Curitiba:** O clima tá 22,3°C com vento leve. Sim, dá pra sair!',
    '- **Stack:** TypeScript, JavaScript, PostgreSQL, GitHub, iPhone e Node.js.',
    'API REST via HTTP retorna JSON e SQL roda na CPU com pouca RAM.',
    'R$ 5,93 por USD agora. BTC e BRL estáveis. F1, NBA, NFL e UFC hoje às 15h BRT ou UTC.',
    'Veja `const Msg = "Olá. Mundo"` e [Open-Meteo](https://open-meteo.com/Path) ou https://Example.com/Docs. Depois testa <@12345> <:AceHappy:999>.',
    '```ts',
    '# Comentário preservado',
    '**Bold:** O código NÃO pode mudar.',
    'const Foo = "Sim. Claro!";',
    '```',
    'Pronto! IA e AI com LLM em PNG/SVG usando TS/JS, CLI, SDK, HTML, CSS, TCP/UDP.',
    '',
    '-# Fontes: [Open-Meteo](https://open-meteo.com/)',
  ].join('\n');

  const polished = sanitizeAssistantText(raw, { lowercaseVoice: true });
  assert.equal(polished, polishAssistantVoice(sanitizeAssistantText(raw)));

  assert.ok(polished.startsWith('resumo do clima\n'));
  assert.ok(polished.includes('curitiba: o clima tá 22,3°C com vento leve. sim, dá pra sair!'));
  assert.ok(polished.includes('- stack: TypeScript, JavaScript, PostgreSQL, GitHub, iPhone e Node.js.'));
  assert.ok(polished.includes('API REST via HTTP retorna JSON e SQL roda na CPU com pouca RAM.'));
  assert.ok(polished.includes('R$ 5,93 por USD agora. BTC e BRL estáveis. F1, NBA, NFL e UFC hoje às 15h BRT ou UTC.'));
  assert.ok(
    polished.includes(
      'veja `const Msg = "Olá. Mundo"` e [Open-Meteo](https://open-meteo.com/Path) ou https://Example.com/Docs. depois testa <@12345> <:AceHappy:999>.',
    ),
  );
  assert.ok(polished.includes('```ts\n# Comentário preservado\n**Bold:** O código NÃO pode mudar.\nconst Foo = "Sim. Claro!";\n```'));
  assert.ok(polished.includes('pronto! IA e AI com LLM em PNG/SVG usando TS/JS, CLI, SDK, HTML, CSS, TCP/UDP.'));
  assert.ok(polished.endsWith('-# Fontes: [Open-Meteo](https://open-meteo.com/)'));

  const fluxerMarkdown = sanitizeAssistantText(
    'O evento começa <t:1794679200:R>. Fica ligado.\n> [!WARNING]\n> Começa uma hora depois.\n| Dia | Hora |\n| --- | --- |\n| Sábado | 18h |\nO final é ||Ele morre||.',
    { lowercaseVoice: true },
  );
  assert.equal(
    fluxerMarkdown,
    'o evento começa <t:1794679200:R>. fica ligado.\n> [!WARNING]\n> Começa uma hora depois.\n| Dia | Hora |\n| --- | --- |\n| Sábado | 18h |\no final é ||Ele morre||.',
  );
  assert.equal(polishAssistantVoice('Começa às. <t:1794679200:F>'), 'começa às. <t:1794679200:F>');

  const unclosedFence = 'O exemplo:\n```bash\n# Heading no shell\nEcho Olá';
  assert.equal(
    polishAssistantVoice(unclosedFence),
    'o exemplo:\n```bash\n# Heading no shell\nEcho Olá',
  );
});

test('buildSystemPrompt cobre calibração de voz por modelo, reforça pós-tool voice lock e mantém prompt enxuto', () => {
  const gemmaPrompt = buildSystemPrompt({
    model: '@cf/google/gemma-4-26b-a4b-it',
    hasTools: false,
    hasWebTools: false,
  });
  assert.match(gemmaPrompt, /calibração de voz \(gemma\)/);
  assert.match(gemmaPrompt, /mesmo depois de usar tool ou citar fonte/);
  assert.ok(
    gemmaPrompt.length < 2_950,
    `prompt enxuto esperado (<2950 chars), veio ${gemmaPrompt.length}`,
  );
  assert.match(gemmaPrompt, /markdown do fluxer/);
  for (const syntax of ['||spoiler||', '-# ', '```latex', '> [!TIP]', '<t:UNIX:R>']) {
    assert.ok(gemmaPrompt.includes(syntax), `prompt deveria ensinar ${syntax}`);
  }

  const glmPrompt = buildSystemPrompt({
    model: '@cf/zai-org/glm-4.7-flash',
    hasTools: true,
    hasWebTools: true,
  });
  assert.match(glmPrompt, /calibração de voz \(glm\)/);
  assert.match(glmPrompt, /espero ter ajudado/);

  const qwenPrompt = buildSystemPrompt({
    model: '@cf/qwen/qwen3.8-27b',
    hasTools: false,
    hasWebTools: false,
  });
  assert.match(qwenPrompt, /calibração de voz \(qwen\)/);

  const otherPrompt = buildSystemPrompt({
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    hasTools: false,
    hasWebTools: false,
  });
  assert.match(otherPrompt, /calibração de voz \(padrão\)/);

  const noModelPrompt = buildSystemPrompt({
    hasTools: false,
    hasWebTools: false,
  });
  assert.equal(noModelPrompt.includes('calibração de voz'), false);
});

test('parseMemos não duplica texto com marcador sem fechar e compactação usa prompt factual em minúscula', async (t) => {
  const unclosed = parseMemos('beleza mano [[memo:user|sem fechar');
  assert.equal(unclosed.cleanText, 'beleza mano');
  assert.deepEqual(unclosed.memos, []);

  resetAiState();
  bindAiStore(new MemoryStore());
  t.after(() => {
    resetAiState();
    bindAiStore(undefined);
  });

  const cfg = loadAiConfig({
    CF_ACCOUNT_ID: 'acc-c',
    CF_API_TOKEN: 'tok-c',
    ACE_AI_MAX_MEMORY_TURNS: '2',
  });

  let capturedSystemPrompt = '';
  let compactDone!: () => void;
  const compacted = new Promise<void>((resolve) => {
    compactDone = resolve;
  });

  const pool = new AiPool(cfg, {
    fetchImpl: async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      capturedSystemPrompt = body.messages?.[0]?.content ?? '';
      compactDone();
      return jsonResponse({
        choices: [
          {
            message: {
              role: 'assistant',
              content:
                '<|channel|>analysis interno<|message|>## Resumo\n- gabriel usa TypeScript no bot\n- pendência: testar voice lock\n\nEspero ter ajudado!',
            },
          },
        ],
      });
    },
  });

  for (let i = 1; i <= 4; i += 1) {
    recordTurnAndMaybeCompact({
      channelId: 'ch-compact-voice',
      authorName: 'Gabriel',
      userText: `msg ${i}`,
      assistantText: `resp ${i}`,
      config: cfg,
      pool,
      now: 1_700_000_000_000 + i * 1_000,
    });
  }

  await compacted;
  let stored = await readChannelSummary('ch-compact-voice');
  for (let attempt = 0; attempt < 25 && !stored; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    stored = await readChannelSummary('ch-compact-voice');
  }

  assert.match(capturedSystemPrompt, /minúscula/);
  assert.match(capturedSystemPrompt, /sem título/);
  assert.equal(
    stored?.summary,
    '- gabriel usa TypeScript no bot\n- pendência: testar voice lock',
  );
});
