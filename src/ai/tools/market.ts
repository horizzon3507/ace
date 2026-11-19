import { getCachedToolValue, setCachedToolValue } from '../state.js';
import type { SourceLink, ToolDefinition, ToolExecutionContext, ToolResult } from '../types.js';

const MARKET_CACHE_TTL_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 8_000;
const YAHOO_USER_AGENT = 'AceBot/1.0';
const AWESOME_API_SOURCE_URL = 'https://economia.awesomeapi.com.br/';

const B3_TICKER_RE = /^[A-Z]{4}(?:3|4|5|6|11)$/;
const FX_PAIR_RE = /^([A-Z]{3,5})[-/]([A-Z]{3,5})$/;
const VALID_STOCK_SYMBOL_RE = /^[A-Z0-9.^=-]{1,24}$/;

export type NormalizedMarketSymbol = {
  kind: 'fx' | 'stock';
  symbol: string;
  display: string;
};

export type FxQuoteData = {
  readonly kind: 'fx';
  readonly provider: 'awesomeapi';
  readonly symbol: string;
  readonly display: string;
  readonly name: string;
  readonly bid: number;
  readonly ask?: number;
  readonly high?: number;
  readonly low?: number;
  readonly pctChange?: number;
  readonly create_date?: string;
};

export type StockQuoteData = {
  readonly kind: 'stock';
  readonly provider: 'brapi' | 'yahoo';
  readonly symbol: string;
  readonly display: string;
  readonly shortName?: string;
  readonly price: number;
  readonly previousClose?: number;
  readonly change?: number;
  readonly changePercent?: number;
  readonly currency?: string;
  readonly exchangeName?: string;
  readonly regularMarketTime?: string;
};

const ALIAS_MAP: Readonly<Record<string, NormalizedMarketSymbol>> = {
  dolar: { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  'dolar americano': { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  usd: { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  'usd-brl': { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  'usd/brl': { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  'usd brl': { kind: 'fx', symbol: 'USD-BRL', display: 'USD/BRL' },
  euro: { kind: 'fx', symbol: 'EUR-BRL', display: 'EUR/BRL' },
  eur: { kind: 'fx', symbol: 'EUR-BRL', display: 'EUR/BRL' },
  'eur-brl': { kind: 'fx', symbol: 'EUR-BRL', display: 'EUR/BRL' },
  'eur/brl': { kind: 'fx', symbol: 'EUR-BRL', display: 'EUR/BRL' },
  libra: { kind: 'fx', symbol: 'GBP-BRL', display: 'GBP/BRL' },
  'libra esterlina': { kind: 'fx', symbol: 'GBP-BRL', display: 'GBP/BRL' },
  gbp: { kind: 'fx', symbol: 'GBP-BRL', display: 'GBP/BRL' },
  'gbp-brl': { kind: 'fx', symbol: 'GBP-BRL', display: 'GBP/BRL' },
  'gbp/brl': { kind: 'fx', symbol: 'GBP-BRL', display: 'GBP/BRL' },
  bitcoin: { kind: 'fx', symbol: 'BTC-BRL', display: 'BTC/BRL' },
  btc: { kind: 'fx', symbol: 'BTC-BRL', display: 'BTC/BRL' },
  'btc-brl': { kind: 'fx', symbol: 'BTC-BRL', display: 'BTC/BRL' },
  'btc/brl': { kind: 'fx', symbol: 'BTC-BRL', display: 'BTC/BRL' },
  ethereum: { kind: 'fx', symbol: 'ETH-BRL', display: 'ETH/BRL' },
  eth: { kind: 'fx', symbol: 'ETH-BRL', display: 'ETH/BRL' },
  'eth-brl': { kind: 'fx', symbol: 'ETH-BRL', display: 'ETH/BRL' },
  'eth/brl': { kind: 'fx', symbol: 'ETH-BRL', display: 'ETH/BRL' },
  ibovespa: { kind: 'stock', symbol: '^BVSP', display: 'Ibovespa (^BVSP)' },
  ibov: { kind: 'stock', symbol: '^BVSP', display: 'Ibovespa (^BVSP)' },
  bovespa: { kind: 'stock', symbol: '^BVSP', display: 'Ibovespa (^BVSP)' },
  sp500: { kind: 'stock', symbol: '^GSPC', display: 'S&P 500 (^GSPC)' },
  'sp 500': { kind: 'stock', symbol: '^GSPC', display: 'S&P 500 (^GSPC)' },
  's&p 500': { kind: 'stock', symbol: '^GSPC', display: 'S&P 500 (^GSPC)' },
  's&p500': { kind: 'stock', symbol: '^GSPC', display: 'S&P 500 (^GSPC)' },
  nasdaq: { kind: 'stock', symbol: '^IXIC', display: 'Nasdaq (^IXIC)' },
};

export function normalizeMarketSymbol(raw: string): NormalizedMarketSymbol {
  const stripped = raw.trim().replace(/^\$+/, '').trim();
  const normalizedKey = stripped
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

  const alias = ALIAS_MAP[normalizedKey];
  if (alias) {
    return { ...alias };
  }

  const upperCompact = stripped.toUpperCase().replace(/\s+/g, '');

  const fxMatch = FX_PAIR_RE.exec(upperCompact);
  if (fxMatch) {
    const base = fxMatch[1];
    const quote = fxMatch[2];
    if (base && quote) {
      return {
        kind: 'fx',
        symbol: `${base}-${quote}`,
        display: `${base}/${quote}`,
      };
    }
  }

  if (B3_TICKER_RE.test(upperCompact)) {
    const saSymbol = `${upperCompact}.SA`;
    return {
      kind: 'stock',
      symbol: saSymbol,
      display: saSymbol,
    };
  }

  return {
    kind: 'stock',
    symbol: upperCompact,
    display: upperCompact,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function toNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function formatMarketTime(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return toNonEmptyString(value);
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value > 1e12 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  return undefined;
}

function resolveTimeoutMs(ctx: ToolExecutionContext): number {
  const configured = ctx.config.toolTimeoutMs;
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS;
}

type ProviderFetchOutcome =
  | { readonly ok: true; readonly data: FxQuoteData | StockQuoteData; readonly sources: readonly SourceLink[] }
  | { readonly ok: false; readonly notFound?: boolean };

async function fetchAwesomeApiQuote(
  normalized: NormalizedMarketSymbol,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<ProviderFetchOutcome> {
  const url = `https://economia.awesomeapi.com.br/json/last/${encodeURIComponent(normalized.symbol)}`;
  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false };
  }

  if (response.status === 404) {
    return { ok: false, notFound: true };
  }
  if (!response.ok) {
    return { ok: false };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false };
  }

  if (!isRecord(body)) {
    return { ok: false };
  }

  const compactKey = normalized.symbol.replace('-', '');
  const candidate = isRecord(body[compactKey])
    ? body[compactKey]
    : Object.values(body).find((entry): entry is Record<string, unknown> => isRecord(entry) && 'bid' in entry);

  if (!candidate) {
    return { ok: false, notFound: true };
  }

  const bid = toFiniteNumber(candidate['bid']);
  if (bid === undefined) {
    return { ok: false };
  }

  const ask = toFiniteNumber(candidate['ask']);
  const high = toFiniteNumber(candidate['high']);
  const low = toFiniteNumber(candidate['low']);
  const pctChange = toFiniteNumber(candidate['pctChange']);
  const createDate = toNonEmptyString(candidate['create_date']);
  const name = toNonEmptyString(candidate['name']) ?? normalized.display;

  const data: FxQuoteData = {
    kind: 'fx',
    provider: 'awesomeapi',
    symbol: normalized.symbol,
    display: normalized.display,
    name,
    bid,
    ...(ask !== undefined ? { ask } : {}),
    ...(high !== undefined ? { high } : {}),
    ...(low !== undefined ? { low } : {}),
    ...(pctChange !== undefined ? { pctChange } : {}),
    ...(createDate !== undefined ? { create_date: createDate } : {}),
  };

  return {
    ok: true,
    data,
    sources: [
      {
        title: `AwesomeAPI (${normalized.display})`,
        url: AWESOME_API_SOURCE_URL,
      },
    ],
  };
}

async function fetchBrapiQuote(
  normalized: NormalizedMarketSymbol,
  brapiToken: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<ProviderFetchOutcome> {
  const ticker = normalized.symbol.replace(/\.SA$/i, '');
  const url = `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}?token=${encodeURIComponent(brapiToken)}`;

  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false };
  }

  if (!response.ok) {
    return { ok: false, notFound: response.status === 404 };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false };
  }

  if (!isRecord(body) || !Array.isArray(body['results']) || body['results'].length === 0) {
    return { ok: false, notFound: true };
  }

  const first = body['results'][0];
  if (!isRecord(first)) {
    return { ok: false };
  }

  const price = toFiniteNumber(first['regularMarketPrice']);
  if (price === undefined) {
    return { ok: false };
  }

  const previousClose =
    toFiniteNumber(first['regularMarketPreviousClose']) ?? toFiniteNumber(first['previousClose']);
  const rawChange = toFiniteNumber(first['regularMarketChange']);
  const rawChangePercent = toFiniteNumber(first['regularMarketChangePercent']);

  const change =
    rawChange !== undefined
      ? roundTo(rawChange, 4)
      : previousClose !== undefined
        ? roundTo(price - previousClose, 4)
        : undefined;
  const changePercent =
    rawChangePercent !== undefined
      ? roundTo(rawChangePercent, 2)
      : previousClose !== undefined && previousClose !== 0
        ? roundTo(((price - previousClose) / previousClose) * 100, 2)
        : undefined;

  const shortName = toNonEmptyString(first['shortName']) ?? toNonEmptyString(first['longName']);
  const currency = toNonEmptyString(first['currency']) ?? 'BRL';
  const exchangeName = toNonEmptyString(first['exchangeName']) ?? 'B3';
  const regularMarketTime = formatMarketTime(first['regularMarketTime']);

  const data: StockQuoteData = {
    kind: 'stock',
    provider: 'brapi',
    symbol: normalized.symbol,
    display: normalized.display,
    ...(shortName !== undefined ? { shortName } : {}),
    price,
    ...(previousClose !== undefined ? { previousClose } : {}),
    ...(change !== undefined ? { change } : {}),
    ...(changePercent !== undefined ? { changePercent } : {}),
    currency,
    exchangeName,
    ...(regularMarketTime !== undefined ? { regularMarketTime } : {}),
  };

  return {
    ok: true,
    data,
    sources: [
      {
        title: `Brapi (${ticker})`,
        url: `https://brapi.dev/quote/${encodeURIComponent(ticker)}`,
      },
    ],
  };
}

async function fetchYahooQuote(
  normalized: NormalizedMarketSymbol,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<ProviderFetchOutcome> {
  const encodedSymbol = encodeURIComponent(normalized.symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodedSymbol}?interval=1d&range=5d`;

  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': YAHOO_USER_AGENT,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false };
  }

  if (response.status === 404) {
    return { ok: false, notFound: true };
  }
  if (!response.ok) {
    return { ok: false };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false };
  }

  if (!isRecord(body) || !isRecord(body['chart'])) {
    return { ok: false };
  }

  const chart = body['chart'];
  if (chart['error']) {
    return { ok: false, notFound: true };
  }

  const results = chart['result'];
  if (!Array.isArray(results) || results.length === 0 || !isRecord(results[0])) {
    return { ok: false, notFound: true };
  }

  const meta = results[0]['meta'];
  if (!isRecord(meta)) {
    return { ok: false };
  }

  const price = toFiniteNumber(meta['regularMarketPrice']);
  if (price === undefined) {
    return { ok: false };
  }

  const previousClose =
    toFiniteNumber(meta['chartPreviousClose']) ?? toFiniteNumber(meta['previousClose']);
  const change = previousClose !== undefined ? roundTo(price - previousClose, 4) : undefined;
  const changePercent =
    previousClose !== undefined && previousClose !== 0
      ? roundTo(((price - previousClose) / previousClose) * 100, 2)
      : undefined;

  const currency = toNonEmptyString(meta['currency']);
  const exchangeName = toNonEmptyString(meta['exchangeName']);
  const regularMarketTime = formatMarketTime(meta['regularMarketTime']);
  const shortName = toNonEmptyString(meta['shortName']) ?? toNonEmptyString(meta['longName']);

  const data: StockQuoteData = {
    kind: 'stock',
    provider: 'yahoo',
    symbol: normalized.symbol,
    display: normalized.display,
    ...(shortName !== undefined ? { shortName } : {}),
    price,
    ...(previousClose !== undefined ? { previousClose } : {}),
    ...(change !== undefined ? { change } : {}),
    ...(changePercent !== undefined ? { changePercent } : {}),
    ...(currency !== undefined ? { currency } : {}),
    ...(exchangeName !== undefined ? { exchangeName } : {}),
    ...(regularMarketTime !== undefined ? { regularMarketTime } : {}),
  };

  return {
    ok: true,
    data,
    sources: [
      {
        title: `Yahoo Finance (${normalized.symbol})`,
        url: `https://finance.yahoo.com/quote/${encodedSymbol}`,
      },
    ],
  };
}

export const marketTool: ToolDefinition = {
  name: 'market_quote',
  schema: {
    type: 'function',
    function: {
      name: 'market_quote',
      description:
        'Consulta a cotação atual de ações (B3 e internacionais), índices (Ibovespa, S&P 500, Nasdaq), moedas (USD/BRL, EUR/BRL, GBP/BRL) e criptomoedas (BTC, ETH).',
      parameters: {
        type: 'object',
        properties: {
          symbol: {
            type: 'string',
            description:
              'Ticker, índice, moeda ou cripto (ex.: PETR4, VALE3, AAPL, NVDA, Ibovespa, S&P 500, Nasdaq, dolar, euro, bitcoin, USD-BRL).',
          },
        },
        required: ['symbol'],
        additionalProperties: false,
      },
    },
  },
  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const rawSymbol = typeof args['symbol'] === 'string' ? args['symbol'].trim() : '';
    if (!rawSymbol) {
      return {
        ok: false,
        error: 'Informe um ticker, índice, moeda ou cripto para consultar.',
      };
    }

    const normalized = normalizeMarketSymbol(rawSymbol);
    if (
      !normalized.symbol ||
      (normalized.kind === 'stock' && !VALID_STOCK_SYMBOL_RE.test(normalized.symbol))
    ) {
      return {
        ok: false,
        error: `Símbolo inválido: "${rawSymbol}".`,
      };
    }

    const brapiToken = ctx.config.brapiToken?.trim();
    const useBrapi =
      normalized.kind === 'stock' &&
      Boolean(brapiToken) &&
      normalized.symbol.endsWith('.SA');

    const now = ctx.now?.() ?? Date.now();
    const cacheKey = `market:${normalized.kind}:${normalized.symbol}:${useBrapi ? 'brapi' : 'default'}`;
    const cached = getCachedToolValue<ToolResult>(cacheKey, now);
    if (cached) {
      return cached;
    }

    const fetchFn = ctx.fetchImpl ?? fetch;
    const timeoutMs = resolveTimeoutMs(ctx);

    let outcome: ProviderFetchOutcome;
    if (normalized.kind === 'fx') {
      outcome = await fetchAwesomeApiQuote(normalized, fetchFn, timeoutMs);
    } else if (useBrapi && brapiToken) {
      const brapiOutcome = await fetchBrapiQuote(normalized, brapiToken, fetchFn, timeoutMs);
      outcome = brapiOutcome.ok
        ? brapiOutcome
        : await fetchYahooQuote(normalized, fetchFn, timeoutMs);
    } else {
      outcome = await fetchYahooQuote(normalized, fetchFn, timeoutMs);
    }

    if (!outcome.ok) {
      return {
        ok: false,
        error: outcome.notFound
          ? `Cotação não encontrada para ${normalized.display}.`
          : `Não foi possível consultar a cotação de ${normalized.display} agora.`,
      };
    }

    const result: ToolResult = {
      ok: true,
      data: outcome.data,
      sources: outcome.sources,
      externalData: true,
    };

    setCachedToolValue(cacheKey, result, MARKET_CACHE_TTL_MS, now);
    return result;
  },
};
