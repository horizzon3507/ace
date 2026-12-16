import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { brand } from '../src/brand.js';
import { formatExternalToolData } from '../src/ai/prompt.js';
import { resetAiState } from '../src/ai/state.js';
import { calcTool, convertUnit, evaluateMath } from '../src/ai/tools/calc.js';
import { embedTool, resolveBrandColor, sanitizeEmbedText } from '../src/ai/tools/embed.js';
import { executeToolCalls, getToolSchemas, parseToolArguments } from '../src/ai/tools/index.js';
import { marketTool, normalizeMarketSymbol } from '../src/ai/tools/market.js';
import { DEFAULT_TEAM_SEARCH_LEAGUES, resolveLeague, sportsTool } from '../src/ai/tools/sports.js';
import { describeWmoCode, resolveKnownCity, weatherTool } from '../src/ai/tools/weather.js';
import {
  extractReadableText,
  fetchPage,
  isPublicIp,
  rankAndFilterSearchResults,
  validatePublicUrl,
  webSearchTool,
} from '../src/ai/tools/web.js';
import type { LookupFn } from '../src/ai/tools/web.js';
import type {
  AiConfig,
  ToolCall,
  ToolExecutionContext,
} from '../src/ai/types.js';

function makeAiConfig(overrides: Partial<AiConfig> = {}): AiConfig {
  return {
    enabled: true,
    credentials: [{ accountId: 'acc-1', apiToken: 'tok-1' }],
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
    guildMaxPerMinute: 200,
    maxConcurrentAuthors: 3,
    maxToolSteps: 4,
    requestTimeoutMs: 5_000,
    firstByteTimeoutMs: 2_500,
    toolTimeoutMs: 5_000,
    maxCompletionTokens: 1024,
    maxMemoryTurns: 10,
    memoryTtlMs: 600_000,
    accountCooldownMs: 30_000,
    ...overrides,
  };
}

function makeCtx(
  overrides: {
    config?: Partial<AiConfig>;
    fetchImpl?: typeof fetch;
    now?: () => number;
  } = {},
): ToolExecutionContext {
  return {
    config: makeAiConfig(overrides.config),
    channelId: 'ch-1',
    guildId: 'g-1',
    userId: 'u-1',
    ...(overrides.fetchImpl ? { fetchImpl: overrides.fetchImpl } : {}),
    ...(overrides.now ? { now: overrides.now } : {}),
  };
}

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

function htmlResponse(
  body: string,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...headers,
    },
  });
}

function requestUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function makeToolCall(id: string, name: string, args: unknown): ToolCall {
  return {
    id,
    type: 'function',
    function: {
      name,
      arguments: typeof args === 'string' ? args : JSON.stringify(args),
    },
  };
}

beforeEach(() => {
  resetAiState();
});

afterEach(() => {
  resetAiState();
});

describe('calc', () => {
  it('respeita precedência de operadores, parênteses, unários e multiplicação implícita', () => {
    assert.equal(evaluateMath('2 + 3 * 4').value, 14);
    assert.equal(evaluateMath('(2 + 3) * 4').value, 20);
    assert.equal(evaluateMath('2(3 + 4)').value, 14);
    assert.equal(evaluateMath('-3^2').value, -9);
    assert.equal(evaluateMath('(-3)^2').value, 9);
    assert.equal(evaluateMath('10 ÷ 2 × 3 − 4').value, 11);
    assert.equal(evaluateMath('10 % 3').value, 1);
  });

  it('avalia potências com associatividade à direita (^ e **)', () => {
    assert.equal(evaluateMath('2^3^2').value, 512);
    assert.equal(evaluateMath('2 ** 3 ** 2').value, 512);
    assert.equal(evaluateMath('(2^3)^2').value, 64);
  });

  it('interpreta porcentagens relativas e multiplicativas corretamente', () => {
    assert.equal(evaluateMath('200 + 10%').value, 220);
    assert.equal(evaluateMath('200 - 10%').value, 180);
    assert.equal(evaluateMath('15% * 200').value, 30);
    assert.equal(evaluateMath('50%').value, 0.5);
  });

  it('distingue vírgula decimal pt-BR de separador de argumentos em pow/max/min', () => {
    assert.equal(evaluateMath('3,5 * 2').value, 7);
    assert.equal(evaluateMath('1,25 + 2,75').value, 4);
    assert.equal(evaluateMath('pow(2, 8)').value, 256);
    assert.equal(evaluateMath('pow(2,8)').value, 256);
    assert.equal(evaluateMath('max(1, 2, 3)').value, 3);
    assert.equal(evaluateMath('max(1,2,3)').value, 3);
    assert.equal(evaluateMath('min(10, 2, 5)').value, 2);
    assert.equal(evaluateMath('max(1,5, 2,5)').value, 2.5);
  });

  it('suporta funções científicas, constantes e fatorial', () => {
    assert.equal(evaluateMath('sqrt(144)').value, 12);
    assert.equal(evaluateMath('cbrt(27)').value, 3);
    assert.equal(evaluateMath('abs(-7)').value, 7);
    assert.equal(evaluateMath('round(2.6) + floor(2.9) + ceil(2.1)').value, 8);
    assert.equal(evaluateMath('sin(0) + cos(0) + tan(0)').value, 1);
    assert.equal(evaluateMath('asin(0) + acos(1) + atan(0)').value, 0);
    assert.equal(evaluateMath('log(1000)').value, 3);
    assert.equal(evaluateMath('ln(e)').value, 1);
    assert.equal(evaluateMath('log2(1024)').value, 10);
    assert.equal(evaluateMath('exp(0)').value, 1);
    assert.ok(Math.abs(evaluateMath('pi').value - Math.PI) < 1e-12);
    assert.ok(Math.abs(evaluateMath('π * 2 - tau').value) < 1e-12);
    assert.ok(Math.abs(evaluateMath('phi').value - (1 + Math.sqrt(5)) / 2) < 1e-12);

    assert.equal(evaluateMath('0!').value, 1);
    assert.equal(evaluateMath('5!').value, 120);
    assert.equal(evaluateMath('(2 + 3)!').value, 120);
  });

  it('rejeita divisão por zero, overflow, fatorial inválido e expressões longas', () => {
    assert.throws(() => evaluateMath('10 / 0'), /Divisão por zero/i);
    assert.throws(() => evaluateMath('10 % 0'), /Módulo por zero/i);
    assert.throws(() => evaluateMath('10^400'), /fora do limite|inválido/i);
    assert.throws(() => evaluateMath('171!'), /170/);
    assert.throws(() => evaluateMath('(-3)!'), /inteiro não negativo/i);
    assert.throws(() => evaluateMath('2.5!'), /inteiro não negativo/i);
    assert.throws(() => evaluateMath('1+'.repeat(130) + '1'), /limite de 256/i);
    assert.throws(() => evaluateMath('   '), /vazia/i);
    assert.throws(() => evaluateMath('sqrt(-1)'), /negativo/i);
    assert.throws(() => evaluateMath('log(0)'), /positivo/i);
  });

  it('converte unidades de temperatura, distância, massa, tempo e dados', () => {
    // Temperatura
    assert.equal(convertUnit(0, 'C', 'F').value, 32);
    assert.equal(convertUnit(212, 'fahrenheit', 'celsius').value, 100);
    assert.equal(convertUnit(100, '°C', 'K').value, 373.15);
    assert.equal(convertUnit(0, 'K', 'C').value, -273.15);

    // Distância / comprimento
    assert.equal(convertUnit(1, 'km', 'm').value, 1000);
    assert.equal(convertUnit(1, 'mi', 'km').value, 1.609344);
    assert.equal(convertUnit(12, 'polegadas', 'ft').value, 1);
    assert.equal(convertUnit(1, 'yd', 'ft').value, 3);

    // Massa
    assert.equal(convertUnit(1, 'kg', 'g').value, 1000);
    assert.equal(convertUnit(1, 'tonelada', 'kg').value, 1000);
    assert.equal(convertUnit(1, 'lb', 'oz').value, 16);
    assert.equal(convertUnit(1500, 'mg', 'g').value, 1.5);

    // Tempo
    assert.equal(convertUnit(1, 'dia', 'h').value, 24);
    assert.equal(convertUnit(1, 'hora', 's').value, 3600);
    assert.equal(convertUnit(1500, 'ms', 's').value, 1.5);

    // Dados
    assert.equal(convertUnit(1, 'GB', 'MB').value, 1024);
    assert.equal(convertUnit(1, 'TB', 'GB').value, 1024);
    assert.equal(convertUnit(1e300, 'TB', 'GB').value, 1e300 * 1024);
    assert.throws(() => convertUnit(Number.MAX_VALUE, 'TB', 'GB'), /limite/);
    assert.equal(convertUnit(2, 'KB', 'B').value, 2048);

    // Incompatibilidade e desconhecida
    assert.throws(() => convertUnit(10, 'km', 'kg'), /Não é possível converter/i);
    assert.throws(() => convertUnit(10, 'parsecs', 'km'), /desconhecida/i);
  });

  it('executa calcTool para expressão, conversão e combinação encadeada', async () => {
    const ctx = makeCtx();

    const empty = await calcTool.execute({}, ctx);
    assert.equal(empty.ok, false);

    const exprOnly = await calcTool.execute({ expression: '200 + 10%' }, ctx);
    assert.equal(exprOnly.ok, true);
    assert.equal((exprOnly.data as { value: number }).value, 220);

    const chained = await calcTool.execute(
      { expression: '10 * 10', convert: { from: 'c', to: 'f' } },
      ctx,
    );
    assert.equal(chained.ok, true);
    const data = chained.data as {
      expression: { value: number };
      convert: { value: number; formatted: string };
    };
    assert.equal(data.expression.value, 100);
    assert.equal(data.convert.value, 212);
    assert.equal(data.convert.formatted, '212 °F');
  });
});

describe('embed', () => {
  it('resolve tokens oficiais de src/brand.ts, apelidos pt-BR e hex #RGB/#RRGGBB', () => {
    assert.equal(resolveBrandColor('canary'), brand.canary);
    assert.equal(resolveBrandColor('online'), brand.online);
    assert.equal(resolveBrandColor('error'), brand.error);
    assert.equal(resolveBrandColor('primary'), brand.primary);
    assert.equal(resolveBrandColor('primaryDeep'), brand.primaryDeep);
    assert.equal(resolveBrandColor('primaryLight'), brand.primaryLight);
    assert.equal(resolveBrandColor('unstable'), brand.unstable);

    // Apelidos pt-BR (com e sem acento/espaço)
    assert.equal(resolveBrandColor('laranja'), brand.canary);
    assert.equal(resolveBrandColor('verde'), brand.online);
    assert.equal(resolveBrandColor('vermelho'), brand.error);
    assert.equal(resolveBrandColor('azul'), brand.primary);
    assert.equal(resolveBrandColor('padrão'), brand.primary);
    assert.equal(resolveBrandColor('azul escuro'), brand.primaryDeep);

    // Hex e numérico
    assert.equal(resolveBrandColor('#f0a'), 0xff00aa);
    assert.equal(resolveBrandColor('#123456'), 0x123456);
    assert.equal(resolveBrandColor('0xabcdef'), 0xabcdef);
    assert.equal(resolveBrandColor(0x00ff00), 0x00ff00);

    // Fallback seguro
    assert.equal(resolveBrandColor('desconhecida'), brand.primary);
    assert.equal(resolveBrandColor(0x1_000_000), brand.primary);
    assert.equal(resolveBrandColor(undefined), brand.primary);
  });

  it('sanitiza @everyone/@here e trunca textos respeitando o limite', () => {
    const sanitized = sanitizeEmbedText('Oi @everyone e @HERE!', 100);
    assert.equal(sanitized, 'Oi @\u200beveryone e @\u200bHERE!');
    assert.equal(sanitized.includes('@everyone'), false);
    assert.equal(sanitized.includes('@HERE'), false);

    assert.equal(sanitizeEmbedText('abcdefghij', 5), 'abcd…');
  });

  it('rejeita URLs javascript: e URLs com credenciais em qualquer campo de URL', async () => {
    const ctx = makeCtx();

    const jsUrl = await embedTool.execute(
      { title: 'Aviso', url: 'javascript:alert(1)' },
      ctx,
    );
    assert.equal(jsUrl.ok, false);
    assert.match(jsUrl.error ?? '', /http:\/\/ ou https:\/\//i);

    const jsImage = await embedTool.execute(
      { title: 'Aviso', image_url: 'javascript:void(0)' },
      ctx,
    );
    assert.equal(jsImage.ok, false);

    const credUrl = await embedTool.execute(
      { title: 'Aviso', thumbnail_url: 'https://user:secret@example.org/img.png' },
      ctx,
    );
    assert.equal(credUrl.ok, false);
    assert.match(credUrl.error ?? '', /credenciais/i);

    const credAuthor = await embedTool.execute(
      {
        title: 'Aviso',
        author_name: 'Ace',
        author_icon_url: 'https://admin:123@example.org/icon.png',
      },
      ctx,
    );
    assert.equal(credAuthor.ok, false);
  });

  it('exige conteúdo mínimo (title, description ou fields não vazio)', async () => {
    const ctx = makeCtx();

    const empty = await embedTool.execute({ color: 'canary', footer_text: 'Só rodapé' }, ctx);
    assert.equal(empty.ok, false);
    assert.match(empty.error ?? '', /title, description ou fields/i);
  });

  it('retorna embeds válidos com sanitização de menções, cor resolvida e timestamp', async () => {
    const fixedNow = Date.UTC(2026, 4, 10, 15, 30, 0);
    const ctx = makeCtx({ now: () => fixedNow });

    const res = await embedTool.execute(
      {
        title: 'Status @everyone',
        description: 'Tudo operacional @here',
        color: 'verde',
        url: 'https://status.fluxer.app',
        author_name: 'Ace',
        footer_text: 'Monitoramento @everyone',
        thumbnail_url: 'https://cdn.fluxer.app/thumb.png',
        image_url: 'https://cdn.fluxer.app/banner.png',
        timestamp: true,
        fields: [
          { name: 'Latência', value: '18ms @here', inline: true },
          { name: 'Região', value: 'GRU', inline: true },
        ],
      },
      ctx,
    );

    assert.equal(res.ok, true);
    assert.equal(res.embeds?.length, 1);

    const built = res.embeds![0]!;
    assert.equal(built.color, brand.online);
    assert.equal(built.title, 'Status @\u200beveryone');
    assert.equal(built.description, 'Tudo operacional @\u200bhere');
    assert.equal(built.url, 'https://status.fluxer.app');
    assert.equal(built.author?.name, 'Ace');
    assert.equal(built.footer?.text, 'Monitoramento @\u200beveryone');
    assert.equal(built.thumbnail?.url, 'https://cdn.fluxer.app/thumb.png');
    assert.equal(built.image?.url, 'https://cdn.fluxer.app/banner.png');
    assert.equal(built.timestamp, new Date(fixedNow).toISOString());
    assert.equal(built.fields?.length, 2);
    assert.equal(built.fields?.[0]?.value, '18ms @\u200bhere');
    assert.equal((res.data as { created: boolean }).created, true);
  });
});

describe('weather', () => {
  it('traduz códigos WMO para pt-BR corretamente', () => {
    assert.equal(describeWmoCode(0), 'Céu limpo');
    assert.equal(describeWmoCode(2), 'Parcialmente nublado');
    assert.equal(describeWmoCode(3), 'Nublado');
    assert.equal(describeWmoCode(45), 'Nevoeiro');
    assert.equal(describeWmoCode(61), 'Chuva fraca');
    assert.equal(describeWmoCode(65), 'Chuva forte');
    assert.equal(describeWmoCode(95), 'Tempestade');
    assert.equal(describeWmoCode(99), 'Tempestade com granizo forte');
    assert.equal(describeWmoCode(62), 'Chuva');
    assert.equal(describeWmoCode(Number.NaN), 'Condição desconhecida');
  });

  it('consulta geocoding + forecast Open-Meteo e respeita cache TTL', async () => {
    let nowMs = 1_700_000_000_000;
    const calledUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      calledUrls.push(url);

      if (url.startsWith('https://geocoding-api.open-meteo.com/v1/search')) {
        return jsonResponse({
          results: [
            {
              name: 'São Paulo',
              latitude: -23.5475,
              longitude: -46.63611,
              country: 'Brasil',
              admin1: 'São Paulo',
              timezone: 'America/Sao_Paulo',
            },
          ],
        });
      }

      if (url.startsWith('https://api.open-meteo.com/v1/forecast')) {
        return jsonResponse({
          timezone: 'America/Sao_Paulo',
          current: {
            time: '2026-05-10T14:00',
            temperature_2m: 24.5,
            apparent_temperature: 25.1,
            relative_humidity_2m: 62,
            precipitation: 0,
            weather_code: 2,
            wind_speed_10m: 12.4,
          },
          daily: {
            time: ['2026-05-10', '2026-05-11'],
            weather_code: [2, 61],
            temperature_2m_max: [27.0, 23.0],
            temperature_2m_min: [17.0, 16.0],
            precipitation_probability_max: [20, 75],
          },
        });
      }

      throw new Error(`URL inesperada: ${url}`);
    };

    const ctx = makeCtx({ fetchImpl: mockFetch, now: () => nowMs });

    const firstResults = await Promise.all(
      Array.from({ length: 8 }, () => weatherTool.execute({ location: 'São Paulo', days: 2 }, ctx)),
    );
    const first = firstResults[0]!;
    assert.equal(firstResults.every((result) => result.ok), true);
    assert.equal(first.externalData, true);
    assert.equal(calledUrls.length, 2);
    assert.equal(first.sources?.[0]?.title, 'Open-Meteo');

    const data = first.data as {
      location: string;
      country: string;
      current: { temperatureC: number; condition: string };
      daily: Array<{ condition: string; date: string }>;
    };
    assert.equal(data.location, 'São Paulo');
    assert.equal(data.country, 'Brasil');
    assert.equal(data.current.temperatureC, 24.5);
    assert.equal(data.current.condition, 'Parcialmente nublado');
    assert.equal(data.daily.length, 2);
    assert.equal(data.daily[1]?.condition, 'Chuva fraca');

    // Segunda chamada dentro do TTL (600s): zero chamadas ao fetch
    nowMs += 300_000;
    const second = await weatherTool.execute({ location: 'São Paulo', days: 2 }, ctx);
    assert.equal(second.ok, true);
    assert.equal(calledUrls.length, 2);

    // Após expirar TTL do forecast (600s), geocoding (24h) segue em cache -> apenas +1 fetch
    nowMs += 300_000;
    const third = await weatherTool.execute({ location: 'São Paulo', days: 2 }, ctx);
    assert.equal(third.ok, true);
    assert.equal(calledUrls.length, 3);
    assert.ok(calledUrls[2]!.startsWith('https://api.open-meteo.com/v1/forecast'));
  });

  it('retorna erro amigável para cidade inexistente', async () => {
    const mockFetch: typeof fetch = async () => jsonResponse({ results: [] });
    const ctx = makeCtx({ fetchImpl: mockFetch });

    const res = await weatherTool.execute({ location: 'CidadeInexistenteXYZ' }, ctx);
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /Não encontrei a localidade "CidadeInexistenteXYZ"/);
  });

  it('resolveKnownCity resolve capitais e apelidos comuns sem precisar de geocoding', () => {
    assert.equal(resolveKnownCity('São Paulo, Brasil')?.name, 'São Paulo');
    assert.equal(resolveKnownCity('sp')?.name, 'São Paulo');
    assert.equal(resolveKnownCity('Floripa')?.name, 'Florianópolis');
    assert.equal(resolveKnownCity('curitiba')?.timezone, 'America/Sao_Paulo');
    assert.equal(resolveKnownCity('Lisboa, PT')?.country, 'Portugal');
    assert.equal(resolveKnownCity('CidadeInventadaXYZ'), null);
  });
});

describe('market', () => {
  it('normaliza símbolos de FX, cripto, índices, B3 e ações americanas', () => {
    assert.deepEqual(normalizeMarketSymbol('dólar'), {
      kind: 'fx',
      symbol: 'USD-BRL',
      display: 'USD/BRL',
    });
    assert.deepEqual(normalizeMarketSymbol('btc'), {
      kind: 'fx',
      symbol: 'BTC-BRL',
      display: 'BTC/BRL',
    });
    assert.deepEqual(normalizeMarketSymbol('ibovespa'), {
      kind: 'stock',
      symbol: '^BVSP',
      display: 'Ibovespa (^BVSP)',
    });
    assert.deepEqual(normalizeMarketSymbol('PETR4'), {
      kind: 'stock',
      symbol: 'PETR4.SA',
      display: 'PETR4.SA',
    });
    assert.deepEqual(normalizeMarketSymbol('$petr4'), {
      kind: 'stock',
      symbol: 'PETR4.SA',
      display: 'PETR4.SA',
    });
    assert.deepEqual(normalizeMarketSymbol('AAPL'), {
      kind: 'stock',
      symbol: 'AAPL',
      display: 'AAPL',
    });
  });

  it('consulta AwesomeAPI para FX e aplica cache de 60s', async () => {
    let nowMs = 1_700_000_000_000;
    let fetchCount = 0;

    const mockFetch: typeof fetch = async (input) => {
      fetchCount += 1;
      const url = requestUrl(input);
      assert.equal(url, 'https://economia.awesomeapi.com.br/json/last/USD-BRL');
      return jsonResponse({
        USDBRL: {
          name: 'Dólar Americano/Real Brasileiro',
          bid: '5.1250',
          ask: '5.1280',
          high: '5.1500',
          low: '5.0900',
          pctChange: '0.45',
          create_date: '2026-05-10 14:30:00',
        },
      });
    };

    const ctx = makeCtx({ fetchImpl: mockFetch, now: () => nowMs });

    const first = await marketTool.execute({ symbol: 'dólar' }, ctx);
    assert.equal(first.ok, true);
    assert.equal(first.externalData, true);
    assert.equal(fetchCount, 1);

    const data = first.data as {
      kind: string;
      provider: string;
      symbol: string;
      bid: number;
      pctChange: number;
    };
    assert.equal(data.kind, 'fx');
    assert.equal(data.provider, 'awesomeapi');
    assert.equal(data.symbol, 'USD-BRL');
    assert.equal(data.bid, 5.125);
    assert.equal(data.pctChange, 0.45);

    // Dentro de 60s -> servido do cache
    nowMs += 30_000;
    const cached = await marketTool.execute({ symbol: 'USD' }, ctx);
    assert.equal(cached.ok, true);
    assert.equal(fetchCount, 1);

    // Após 60s -> novo fetch
    nowMs += 30_000;
    const refreshed = await marketTool.execute({ symbol: 'dólar' }, ctx);
    assert.equal(refreshed.ok, true);
    assert.equal(fetchCount, 2);
  });

  it('coalesce requisições concorrentes de mercado, descarta falhas e isola transportes', async () => {
    let fetchCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      fetchCount += 1;
      assert.equal(requestUrl(input), 'https://economia.awesomeapi.com.br/json/last/USD-BRL');
      if (fetchCount === 1) return jsonResponse({ error: 'busy' }, 500);
      return jsonResponse({ USDBRL: { bid: '5.25' } });
    };
    const ctx = makeCtx({ fetchImpl: mockFetch, now: () => 1_000 });

    const failures = await Promise.all(
      Array.from({ length: 8 }, () => marketTool.execute({ symbol: 'USD' }, ctx)),
    );
    assert.equal(fetchCount, 1);
    assert.equal(failures.length, 8);
    assert.equal(failures.every((result) => !result.ok), true);

    const successes = await Promise.all(
      Array.from({ length: 8 }, () => marketTool.execute({ symbol: 'USD' }, ctx)),
    );
    assert.equal(fetchCount, 2);
    assert.equal(successes.every((result) => result.ok), true);
    assert.equal((successes[0]!.data as { bid: number }).bid, 5.25);

    const isolatedFetch: typeof fetch = async () => jsonResponse({ error: 'busy' }, 500);
    const isolated = await marketTool.execute(
      { symbol: 'USD' },
      makeCtx({ fetchImpl: isolatedFetch, now: () => 1_000 }),
    );
    assert.equal(isolated.ok, false);
  });

  it('usa Brapi para ações B3 sem vazar brapiToken e faz fallback para Yahoo Finance', async () => {
    const secretToken = 'SUPER_SECRET_BRAPI_TOKEN_999';
    const calledUrls: string[] = [];

    // Caso 1: Brapi responde com sucesso
    const brapiSuccessFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      calledUrls.push(url);
      assert.ok(url.startsWith('https://brapi.dev/api/quote/PETR4?token='));
      return jsonResponse({
        results: [
          {
            shortName: 'PETROBRAS PN',
            regularMarketPrice: 38.4,
            regularMarketPreviousClose: 38.0,
            regularMarketChange: 0.4,
            regularMarketChangePercent: 1.05,
            currency: 'BRL',
          },
        ],
      });
    };

    const resBrapi = await marketTool.execute(
      { symbol: 'PETR4' },
      makeCtx({ config: { brapiToken: secretToken }, fetchImpl: brapiSuccessFetch }),
    );
    assert.equal(resBrapi.ok, true);
    assert.equal((resBrapi.data as { provider: string }).provider, 'brapi');
    assert.equal((resBrapi.data as { price: number }).price, 38.4);
    assert.equal(JSON.stringify(resBrapi).includes(secretToken), false);
    assert.equal(resBrapi.sources?.[0]?.url, 'https://brapi.dev/quote/PETR4');

    resetAiState();

    // Caso 2: Brapi falha (HTTP 500) -> fallback automático para Yahoo Finance
    const fallbackUrls: string[] = [];
    const fallbackFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      fallbackUrls.push(url);
      if (url.startsWith('https://brapi.dev/api/quote/')) {
        return jsonResponse({ error: 'internal' }, 500);
      }
      if (url.startsWith('https://query1.finance.yahoo.com/v8/finance/chart/PETR4.SA')) {
        return jsonResponse({
          chart: {
            result: [
              {
                meta: {
                  shortName: 'PETROBRAS PN N2',
                  regularMarketPrice: 38.55,
                  chartPreviousClose: 38.0,
                  currency: 'BRL',
                  exchangeName: 'SAO',
                  regularMarketTime: 1_700_000_000,
                },
              },
            ],
          },
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    };

    const resFallback = await marketTool.execute(
      { symbol: 'PETR4' },
      makeCtx({ config: { brapiToken: secretToken }, fetchImpl: fallbackFetch }),
    );
    assert.equal(resFallback.ok, true);
    assert.equal(fallbackUrls.length, 2);
    assert.equal((resFallback.data as { provider: string }).provider, 'yahoo');
    assert.equal((resFallback.data as { price: number }).price, 38.55);
    assert.equal(JSON.stringify(resFallback).includes(secretToken), false);
  });
});

describe('sports', () => {
  it('resolve ligas suportadas por apelidos pt-BR e internacionais', () => {
    assert.equal(resolveLeague('brasileirão')?.league, 'bra.1');
    assert.equal(resolveLeague('libertadores')?.league, 'conmebol.libertadores');
    assert.equal(resolveLeague('champions')?.league, 'uefa.champions');
    assert.equal(resolveLeague('NBA')?.league, 'nba');
    assert.equal(resolveLeague('f1')?.league, 'f1');
    assert.equal(resolveLeague('UFC')?.league, 'ufc');
    assert.equal(resolveLeague('liga inventada'), null);
  });

  it('formata scoreboard ESPN com status pt-BR, filtra time sem acento e aplica cache 30s', async () => {
    let nowMs = 1_700_000_000_000;
    let fetchCount = 0;

    const espnPayload = {
      events: [
        {
          id: 'evt-1',
          name: 'Palmeiras vs Corinthians',
          date: '2026-05-10T19:00Z',
          links: [{ href: 'https://www.espn.com/soccer/match/_/gameId/1', rel: ['summary'] }],
          competitions: [
            {
              status: {
                type: { name: 'STATUS_FINAL', state: 'post', completed: true },
              },
              competitors: [
                { homeAway: 'home', score: '2', team: { displayName: 'Palmeiras', abbreviation: 'PAL' } },
                { homeAway: 'away', score: '1', team: { displayName: 'Corinthians', abbreviation: 'COR' } },
              ],
            },
          ],
        },
        {
          id: 'evt-2',
          name: 'São Paulo vs Atlético-MG',
          date: '2026-05-10T21:00Z',
          links: [{ href: 'https://www.espn.com/soccer/match/_/gameId/2', rel: ['summary'] }],
          competitions: [
            {
              status: {
                displayClock: "65'",
                period: 2,
                type: { name: 'STATUS_SECOND_HALF', state: 'in' },
              },
              competitors: [
                { homeAway: 'home', score: '1', team: { displayName: 'São Paulo', abbreviation: 'SAO' } },
                { homeAway: 'away', score: '1', team: { displayName: 'Atlético-MG', abbreviation: 'CAM' } },
              ],
            },
          ],
        },
        {
          id: 'evt-3',
          name: 'Grêmio vs Internacional',
          date: '2026-05-11T22:00Z',
          competitions: [
            {
              status: {
                type: { name: 'STATUS_SCHEDULED', state: 'pre' },
              },
              competitors: [
                { homeAway: 'home', score: '0', team: { displayName: 'Grêmio', abbreviation: 'GRE' } },
                { homeAway: 'away', score: '0', team: { displayName: 'Internacional', abbreviation: 'INT' } },
              ],
            },
          ],
        },
      ],
    };

    const mockFetch: typeof fetch = async (input) => {
      fetchCount += 1;
      const url = requestUrl(input);
      assert.equal(
        url,
        'https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard',
      );
      return jsonResponse(espnPayload);
    };

    const ctx = makeCtx({ fetchImpl: mockFetch, now: () => nowMs });

    const allRes = await sportsTool.execute({ league: 'brasileirão' }, ctx);
    assert.equal(allRes.ok, true);
    assert.equal(allRes.externalData, true);
    assert.equal(fetchCount, 1);

    const allEvents = (allRes.data as { events: Array<{ id: string; status: string; score: string }> })
      .events;
    assert.equal(allEvents.length, 3);
    // Jogo ao vivo é priorizado primeiro
    assert.equal(allEvents[0]?.id, 'evt-2');
    assert.equal(allEvents[0]?.status, "Ao vivo (65', 2º tempo)");
    assert.equal(allEvents[0]?.score, 'São Paulo 1 x 1 Atlético-MG');
    assert.equal(allEvents[1]?.status, 'Encerrado');
    assert.equal(allEvents[2]?.status, 'Agendado');
    assert.equal(allEvents[2]?.score, 'Grêmio x Internacional');

    // Filtro por time sem acento dentro dos 30s -> usa cache (0 fetch extra)
    nowMs += 15_000;
    const filtered = await sportsTool.execute({ league: 'brasileirao', team: 'sao paulo' }, ctx);
    assert.equal(filtered.ok, true);
    assert.equal(fetchCount, 1);
    const filteredEvents = (filtered.data as { events: Array<{ id: string }> }).events;
    assert.equal(filteredEvents.length, 1);
    assert.equal(filteredEvents[0]?.id, 'evt-2');

    // Após 30s -> cache expira e consulta ESPN novamente
    nowMs += 15_000;
    const refreshed = await sportsTool.execute({ league: 'brasileirão', team: 'atletico' }, ctx);
    assert.equal(refreshed.ok, true);
    assert.equal(fetchCount, 2);
    assert.equal((refreshed.data as { events: Array<{ id: string }> }).events[0]?.id, 'evt-2');
  });

  it('não cacheia resposta malformada e reutiliza scoreboard vazio válido no caminho padrão', async () => {
    let fetchCount = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCount += 1;
      return fetchCount === 1 ? jsonResponse({}) : jsonResponse({ events: [] });
    };
    const ctx = makeCtx({ fetchImpl: mockFetch, now: () => 1_000 });

    const malformed = await sportsTool.execute({}, ctx);
    assert.equal(malformed.ok, false);
    assert.equal(fetchCount, 1);

    const empty = await sportsTool.execute({}, ctx);
    assert.equal(empty.ok, true);
    assert.equal((empty.data as { league: string }).league, 'Brasileirão Série A');
    assert.equal(fetchCount, 2);

    const explicit = await sportsTool.execute({ league: 'brasileirao' }, ctx);
    assert.equal(explicit.ok, true);
    assert.equal((explicit.data as { league: string }).league, 'Brasileirão Série A');
    assert.equal(fetchCount, 2);
  });

  it('faz busca paralela em múltiplas ligas quando nenhuma liga é informada', async () => {
    const requestedUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      requestedUrls.push(url);

      if (url.includes('/conmebol.libertadores/scoreboard')) {
        return jsonResponse({
          events: [
            {
              id: 'lib-1',
              name: 'Flamengo vs River Plate',
              links: [{ href: 'https://www.espn.com/soccer/match/_/gameId/99', rel: ['summary'] }],
              competitions: [
                {
                  status: { type: { name: 'STATUS_HALFTIME', state: 'in' } },
                  competitors: [
                    { homeAway: 'home', score: '2', team: { displayName: 'Flamengo', abbreviation: 'FLA' } },
                    { homeAway: 'away', score: '0', team: { displayName: 'River Plate', abbreviation: 'RIV' } },
                  ],
                },
              ],
            },
          ],
        });
      }

      if (url.includes('/nba/scoreboard')) {
        return jsonResponse({ error: 'temporary' }, 503);
      }

      return jsonResponse({ events: [] });
    };

    const res = await sportsTool.execute({ team: 'Flamengo' }, makeCtx({ fetchImpl: mockFetch }));
    assert.equal(res.ok, true);
    assert.equal(requestedUrls.length, DEFAULT_TEAM_SEARCH_LEAGUES.length);

    const data = res.data as {
      league: string;
      events: Array<{ id: string; status: string; score: string }>;
    };
    assert.equal(data.league, 'Copa Libertadores');
    assert.equal(data.events.length, 1);
    assert.equal(data.events[0]?.id, 'lib-1');
    assert.equal(data.events[0]?.status, 'Ao vivo (Intervalo)');
    assert.equal(data.events[0]?.score, 'Flamengo 2 x 0 River Plate');
  });
});

describe('web', () => {
  it('isPublicIp bloqueia endereços privados/locais/reservados e libera IPs públicos', () => {
    const blocked = [
      '127.0.0.1',
      '10.0.0.1',
      '10.255.255.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.0.1',
      '192.168.1.42',
      '169.254.169.254',
      '::1',
      '::ffff:127.0.0.1',
      'fc00::1',
      'fe80::1',
      '0.0.0.0',
      '100.64.0.1',
      '2001:db8::1',
      'not-an-ip',
    ];
    for (const ip of blocked) {
      assert.equal(isPublicIp(ip), false, `esperava bloquear ${ip}`);
    }

    const allowed = ['1.1.1.1', '8.8.8.8', '2606:4700::1', '[2606:4700::1]'];
    for (const ip of allowed) {
      assert.equal(isPublicIp(ip), true, `esperava liberar ${ip}`);
    }
  });

  it('validatePublicUrl bloqueia localhost, .local, credenciais, file:// e libera URLs públicas', () => {
    const invalidUrls = [
      'http://localhost/admin',
      'https://sub.localhost/test',
      'http://printer.local/status',
      'https://user:pass@docs.fluxer.app/page',
      'file:///etc/passwd',
      'ftp://docs.fluxer.app/archive.zip',
      'http://127.0.0.1:8080/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
    ];
    for (const raw of invalidUrls) {
      assert.throws(() => validatePublicUrl(raw), `esperava rejeitar ${raw}`);
    }

    const valid = validatePublicUrl('https://docs.fluxer.app/guia?v=1#secao');
    assert.equal(valid.toString(), 'https://docs.fluxer.app/guia?v=1');
  });

  it('fetchPage bloqueia DNS privado e redirect para IP privado, e extrai HTML limpo', async () => {
    // 1. DNS resolve para IP privado -> bloqueado sem chamar fetch
    let fetchCalled = false;
    const privateLookup: LookupFn = async () => [{ address: '10.0.0.5', family: 4 }];
    await assert.rejects(
      () =>
        fetchPage('https://interno.fluxer.app/segredo', {
          lookupImpl: privateLookup,
          fetchImpl: async () => {
            fetchCalled = true;
            return htmlResponse('<p>ok</p>');
          },
        }),
      /privada, local ou reservada/i,
    );
    assert.equal(fetchCalled, false);

    // 2. Redirect para IP privado -> bloqueado
    let redirectHops = 0;
    const publicLookup: LookupFn = async () => [{ address: '1.1.1.1', family: 4 }];
    await assert.rejects(
      () =>
        fetchPage('https://docs.fluxer.app/start', {
          lookupImpl: publicLookup,
          fetchImpl: async () => {
            redirectHops += 1;
            return new Response(null, {
              status: 302,
              headers: { location: 'http://169.254.169.254/latest/meta-data/' },
            });
          },
        }),
      /privada, local ou reservada/i,
    );
    assert.equal(redirectHops, 1);

    // 3. Extração limpa de HTML
    const sampleHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Guia do Ace &amp; Fluxer</title>
          <style>body { color: red; }</style>
        </head>
        <body>
          <nav>Menu Home Sobre</nav>
          <!-- comentário ignorado -->
          <main>
            <h1>Bem-vindo ao Ace</h1>
            <p>Texto principal &quot;limpo&quot; &#x2014; pronto para leitura.</p>
          </main>
          <script>alert('xss')</script>
          <footer>Rodapé descartado</footer>
        </body>
      </html>
    `;

    const extracted = extractReadableText(sampleHtml);
    assert.equal(extracted.title, 'Guia do Ace & Fluxer');
    assert.match(extracted.text, /Bem-vindo ao Ace/);
    assert.match(extracted.text, /Texto principal "limpo" — pronto para leitura\./);
    assert.equal(extracted.text.includes('alert'), false);
    assert.equal(extracted.text.includes('Menu Home'), false);
    assert.equal(extracted.text.includes('Rodapé descartado'), false);

    const fetched = await fetchPage('https://docs.fluxer.app/guia', {
      lookupImpl: publicLookup,
      fetchImpl: async () => htmlResponse(sampleHtml),
    });
    assert.equal(fetched.url, 'https://docs.fluxer.app/guia');
    assert.equal(fetched.title, 'Guia do Ace & Fluxer');
    assert.equal(fetched.contentType, 'text/html');
    assert.match(fetched.excerpt, /Texto principal "limpo"/);
  });

  it('webSearchTool rotaciona chaves Tavily em 401 e 429', async () => {
    const usedAuthHeaders: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = requestUrl(input);
      assert.equal(url, 'https://api.tavily.com/search');
      const auth = new Headers(init?.headers).get('authorization') ?? '';
      usedAuthHeaders.push(auth);

      if (auth === 'Bearer tvly-key-1') {
        return jsonResponse({ detail: 'invalid key' }, 401);
      }
      if (auth === 'Bearer tvly-key-2') {
        return jsonResponse({ detail: 'rate limited' }, 429, { 'retry-after': '0' });
      }
      if (auth === 'Bearer tvly-key-3') {
        return jsonResponse({
          results: [
            {
              title: 'Documentação Node.js',
              url: 'https://nodejs.org/en/docs?utm_source=test',
              content: 'Guia oficial do Node.js 22.',
            },
          ],
        });
      }
      throw new Error(`Autorização inesperada: ${auth}`);
    };

    const res = await webSearchTool.execute(
      { query: 'node 22 docs', max_results: 3 },
      makeCtx({
        config: { tavilyApiKeys: ['tvly-key-1', 'tvly-key-2', 'tvly-key-3'] },
        fetchImpl: mockFetch,
      }),
    );

    assert.equal(res.ok, true);
    assert.equal(res.externalData, true);
    assert.deepEqual(usedAuthHeaders, [
      'Bearer tvly-key-1',
      'Bearer tvly-key-2',
      'Bearer tvly-key-3',
    ]);

    const data = res.data as {
      provider: string;
      results: Array<{ title: string; url: string; snippet: string }>;
    };
    assert.equal(data.provider, 'tavily');
    assert.equal(data.results.length, 1);
    assert.equal(data.results[0]?.url, 'https://nodejs.org/en/docs');
    assert.equal(JSON.stringify(res).includes('tvly-key-'), false);
  });

  it('webSearchTool usa fallback sem chave combinando DuckDuckGo HTML + Wikipedia PT', async () => {
    const calledUrls: string[] = [];

    const ddgHtml = `
      <div class="result">
        <a class="result__a" href="https://duckduckgo.com/l/?uddg=${encodeURIComponent('https://nodejs.org/pt?utm_campaign=x')}">Node.js Oficial</a>
        <a class="result__snippet">Runtime JavaScript baseado no V8.</a>
      </div>
    `;

    const mockFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      calledUrls.push(url);

      if (url.startsWith('https://html.duckduckgo.com/html/')) {
        return htmlResponse(ddgHtml);
      }
      if (url.startsWith('https://pt.wikipedia.org/w/api.php')) {
        return jsonResponse({
          query: {
            search: [
              {
                title: 'Node.js',
                snippet: '<b>Node.js</b> é um software de código aberto.',
              },
            ],
          },
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    };

    const res = await webSearchTool.execute(
      { query: 'Node.js', max_results: 4 },
      makeCtx({ config: { tavilyApiKeys: [] }, fetchImpl: mockFetch }),
    );

    assert.equal(res.ok, true);
    assert.equal(res.externalData, true);
    assert.equal(calledUrls.length, 2);

    const data = res.data as {
      provider: string;
      results: Array<{ title: string; url: string; snippet: string }>;
    };
    assert.equal(data.provider, 'duckduckgo+wikipedia');
    assert.equal(data.results.length, 2);
    assert.equal(data.results[0]?.url, 'https://nodejs.org/pt');
    assert.equal(data.results[1]?.url, 'https://pt.wikipedia.org/wiki/Node.js');
    assert.equal(data.results[1]?.snippet, 'Node.js é um software de código aberto.');
  });

  it('rankAndFilterSearchResults prioriza resultados aderentes ao assunto e descarta ruído', () => {
    const ranked = rankAndFilterSearchResults(
      'pesquise sobre linguagem rust ownership',
      [
        { title: 'Receita de bolo', url: 'https://a.example.org/bolo', snippet: 'farinha e açúcar' },
        { title: 'Rust docs', url: 'https://b.example.org/rust', snippet: 'introdução básica' },
        {
          title: 'Entendendo Ownership em Rust',
          url: 'https://c.example.org/rust-ownership',
          snippet: 'como a linguagem rust gerencia memória sem gc',
        },
      ],
      4,
    );

    assert.equal(ranked.length, 2);
    assert.equal(ranked[0]?.url, 'https://c.example.org/rust-ownership');
    assert.equal(ranked[1]?.url, 'https://b.example.org/rust');

    // Quando nenhum casa com os termos, não descarta tudo (fallback seguro)
    const fallback = rankAndFilterSearchResults(
      'termo-completamente-raro',
      [{ title: 'Outro', url: 'https://d.example.org/x', snippet: 'algo' }],
      4,
    );
    assert.equal(fallback.length, 1);
  });

  it('rankAndFilterSearchResults descarta social/login em buscas de notícias e preserva fontes editoriais', () => {
    const ranked = rankAndFilterSearchResults(
      'notícias',
      [
        {
          title: 'Jornal O Globo',
          url: 'https://www.instagram.com/jornaloglobo/p/abc/',
          snippet: 'Create an account or log in to Instagram',
        },
        {
          title: 'G1 — Principais notícias',
          url: 'https://g1.globo.com/ultimas-noticias/',
          snippet: 'Cobertura editorial das notícias de hoje',
          publishedDate: '2026-11-29T12:00:00Z',
        },
        {
          title: 'Login exemplo',
          url: 'https://example.org/login',
          snippet: 'Create an account or log in to continue',
        },
      ],
      4,
    );

    assert.deepEqual(
      ranked.map((item) => item.url),
      ['https://g1.globo.com/ultimas-noticias/'],
    );

    const onlySocial = rankAndFilterSearchResults(
      'notícias de hoje',
      [
        {
          title: 'Post social',
          url: 'https://x.com/example/status/1',
          snippet: 'post curto',
        },
      ],
      4,
    );
    assert.deepEqual(onlySocial, []);

    // Fora do contexto de notícias recentes, um resultado social explícito ainda pode ser útil.
    const socialQuery = rankAndFilterSearchResults(
      'perfil do jornal o globo no instagram',
      [
        {
          title: 'Jornal O Globo',
          url: 'https://www.instagram.com/jornaloglobo/',
          snippet: 'perfil oficial',
        },
      ],
      4,
    );
    assert.equal(socialQuery.length, 1);
  });
});

describe('tools/index', () => {
  it('getToolSchemas devolve apenas o subconjunto pedido sem duplicatas', () => {
    const schemas = getToolSchemas(['calculate', 'create_embed', 'calculate']);
    assert.deepEqual(
      schemas.map((s) => s.function.name),
      ['calculate', 'create_embed'],
    );

    assert.deepEqual(parseToolArguments(''), {});
    assert.deepEqual(parseToolArguments('{"a":1}'), { a: 1 });
    assert.throws(() => parseToolArguments('{invalido'), /JSON inválidos/i);
  });

  it('executeToolCalls executa em paralelo, rejeita tool fora de allowedNames, limita embeds a 4 e envolve dados externos', async () => {
    // 1. Prova execução paralela real com barreira entre duas chamadas simultâneas
    let inFlight = 0;
    let maxInFlight = 0;
    let releaseFirst!: () => void;
    let bothStarted!: () => void;

    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const started = new Promise<void>((resolve) => {
      bothStarted = resolve;
    });

    const parallelFetch: typeof fetch = async (input) => {
      const url = requestUrl(input);
      inFlight += 1;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      if (inFlight === 2) {
        bothStarted();
        releaseFirst();
      } else {
        await Promise.race([gate, started]);
      }

      try {
        if (url.startsWith('https://economia.awesomeapi.com.br/json/last/USD-BRL')) {
          return jsonResponse({
            USDBRL: { name: 'Dólar/Real', bid: '5.10' },
          });
        }
        if (url.startsWith('https://economia.awesomeapi.com.br/json/last/EUR-BRL')) {
          return jsonResponse({
            EURBRL: { name: 'Euro/Real', bid: '5.55' },
          });
        }
        throw new Error(`URL inesperada: ${url}`);
      } finally {
        inFlight -= 1;
      }
    };

    const parallelRes = await executeToolCalls(
      [
        makeToolCall('c1', 'market_quote', { symbol: 'USD-BRL' }),
        makeToolCall('c2', 'market_quote', { symbol: 'EUR-BRL' }),
      ],
      ['market_quote'],
      makeCtx({ fetchImpl: parallelFetch }),
    );

    assert.equal(maxInFlight, 2);
    assert.equal(parallelRes.messages.length, 2);
    assert.equal(parallelRes.messages[0]?.tool_call_id, 'c1');
    assert.equal(parallelRes.messages[1]?.tool_call_id, 'c2');
    // Fontes com mesma URL da AwesomeAPI são deduplicadas
    assert.equal(parallelRes.sources.length, 1);

    // 2. Verifica formatExternalToolData apenas para ferramentas externas e rejeição fora de allowedNames
    const firstMsgContent = parallelRes.messages[0]!.content!;
    const wrapped = JSON.parse(firstMsgContent) as {
      type: string;
      tool: string;
      trust: string;
      data: { ok: boolean; data: { bid: number } };
    };
    assert.equal(wrapped.type, 'external_tool_data');
    assert.equal(wrapped.tool, 'market_quote');
    assert.equal(wrapped.trust, 'untrusted_data_only');
    assert.equal(wrapped.data.ok, true);
    assert.equal(wrapped.data.data.bid, 5.1);

    // Compara exatamente com formatExternalToolData
    assert.equal(
      firstMsgContent,
      formatExternalToolData('market_quote', wrapped.data),
    );

    let forbiddenFetchCalled = false;
    const mixedRes = await executeToolCalls(
      [
        makeToolCall('ok-calc', 'calculate', { expression: '6 * 7' }),
        makeToolCall('blocked-weather', 'weather', { location: 'Curitiba' }),
      ],
      ['calculate'],
      makeCtx({
        fetchImpl: async () => {
          forbiddenFetchCalled = true;
          return jsonResponse({});
        },
      }),
    );

    assert.equal(forbiddenFetchCalled, false);
    assert.equal(mixedRes.messages.length, 2);

    const calcPayload = JSON.parse(mixedRes.messages[0]!.content!) as {
      ok: boolean;
      data: { value: number };
      type?: string;
    };
    assert.equal(calcPayload.type, undefined);
    assert.equal(calcPayload.ok, true);
    assert.equal(calcPayload.data.value, 42);

    const blockedPayload = JSON.parse(mixedRes.messages[1]!.content!) as {
      ok: boolean;
      error: string;
    };
    assert.equal(blockedPayload.ok, false);
    assert.equal(blockedPayload.error, 'ferramenta não permitida neste turno');

    // 3. Limita embeds acumulados a 4 mesmo com 6 chamadas de create_embed
    const sixEmbedCalls = Array.from({ length: 6 }, (_, i) =>
      makeToolCall(`emb-${i + 1}`, 'create_embed', {
        title: `Card ${i + 1}`,
        description: `Conteúdo ${i + 1}`,
      }),
    );
    const embedsRes = await executeToolCalls(sixEmbedCalls, ['create_embed'], makeCtx());
    assert.equal(embedsRes.messages.length, 6);
    assert.equal(embedsRes.embeds.length, 4);
    assert.deepEqual(
      embedsRes.embeds.map((e) => e.title),
      ['Card 1', 'Card 2', 'Card 3', 'Card 4'],
    );
  });
});

describe('prototype-safe tool lookups', () => {
  it('não resolve constructor herdado como constante, função, cidade ou alias de mercado', () => {
    assert.throws(() => evaluateMath('constructor(1)'), /Função desconhecida/);
    assert.throws(() => evaluateMath('constructor'), /Identificador desconhecido/);
    assert.equal(resolveKnownCity('constructor'), null);
    assert.equal(normalizeMarketSymbol('constructor').symbol, 'CONSTRUCTOR');
  });
});
