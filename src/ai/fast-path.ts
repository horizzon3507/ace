import { convertUnit, evaluateMath } from './tools/calc.js';

const HTTP_URL_RE = /^https?:\/\//i;
const EXTRACT_URL_RE = /\bhttps?:\/\/[a-z0-9.-]+[^\s<>]*/i;
const TRAILING_URL_PUNCT_RE = /[.,);!?]+$/;
const DIACRITICS_RE = /[\u0300-\u036f]/g;
const MAX_SPECULATIVE_PROMPT_CHARS = 100;

const WEATHER_SPECULATIVE_BLOCK_RE =
  /\b(?:compar\w*|versus|vs\.?|diferenca|grafico|chart|embed|imagem|png|tabela|card|desenh\w*)\b/;
const WEATHER_LOCATION_RE =
  /(?:clima|tempo|previs[aã]o(?:\s+do\s+tempo)?|temperatura|umidade|sensa[cç][aã]o\s+t[eé]rmica|weather|forecast|(?:vai\s+)?chov(?:er|endo)|chuva)\s+(?:em|no|na|para|pra|de|do|da)\s+([^?!.;\n]+)/i;
const WEATHER_TRAILING_MODIFIER_RE =
  /(?:\s+(?:hoje|amanh[aã]|agora|neste\s+momento|essa\s+semana|esta\s+semana|na\s+semana|nos\s+pr[oó]ximos\s+\d+\s+dias|por\s+favor|pfv|pls|a[ií]))+\s*$/i;
const WEATHER_MULTI_CITY_RE = /\b(?:e|ou|vs\.?|versus)\b/;
const WEATHER_COMMA_QUALIFIER_RE = /,\s*(?:br|brasil|brazil|pt|portugal|[a-z]{2})$/i;
const WEATHER_GENERIC_NON_CITY = new Set<string>([
  'hoje',
  'amanha',
  'agora',
  'aqui',
  'la',
  'casa',
  'brasil',
  'mundo',
  'semana',
  'manha',
  'tarde',
  'noite',
  'tempo',
  'clima',
]);

const MARKET_SPECULATIVE_BLOCK_RE =
  /\b(?:compar\w*|versus|vs\.?|diferenca|grafico|chart|embed|imagem|png|tabela|card|desenh\w*|noticias?|historico|explic\w*|por\s+que|porque|vale\s+a\s+pena|investir|comprar|vender)\b/;
const MARKET_FX_PAIR_RE =
  /\b(usd|eur|gbp|jpy|chf|cad|aud|cny|ars|btc|eth|sol)[/-](brl|usd|eur|gbp|usdt)\b/gi;
const MARKET_NAMED_ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bdolar(?:es)?\b|\busd\b/, 'USD-BRL'],
  [/\beuros?\b|\beur\b/, 'EUR-BRL'],
  [/\blibras?(?:\s+esterlinas?)?\b|\bgbp\b/, 'GBP-BRL'],
  [/\b(?:bitcoin|btc)\b/, 'BTC-BRL'],
  [/\b(?:ethereum|eth)\b/, 'ETH-BRL'],
  [/\b(?:ibovespa|ibov|bovespa)\b/, '^BVSP'],
  [/\b(?:s&p(?:\s*500)?|sp\s*500|sp500)\b/, '^GSPC'],
  [/\bnasdaq\b/, '^IXIC'],
];
const MARKET_B3_RAW_RE =
  /\b(?!(?:HTML5|HTTP3|IMAP4|MPEG4|RAID5|RAID6)\b)([A-Z]{4}(?:3|4|5|6|11))\b/g;
const MARKET_B3_KNOWN_RE =
  /\b(petr[34]|vale3|itub4|bbdc[34]|bbas3|wege3|mglu3|abev3|b3sa3|suzb3|rent3|elet[36]|mxrf11|hglg11|xplg11|knri11|ivvb11|bova11)\b/g;
const MARKET_US_RAW_RE =
  /\b(AAPL|NVDA|MSFT|GOOGL|GOOG|AMZN|TSLA|NFLX|META|PLTR|MELI|BABA|AVGO|QQQ|VOO|SPY)\b/g;
const MARKET_US_KNOWN_RE = /\b(aapl|nvda|msft|googl|amzn|tsla|nflx)\b/g;
const MARKET_CASHTAG_RE = /(?:^|[\s(,;:])\$([A-Z]{2,6})\b/g;
const MARKET_INDEX_RE = /(?:^|[\s(,;:])(\^[A-Z]{2,8})\b/g;

const FAST_CALC_PREFIX_RE =
  /^(?:quanto\s+(?:e|é|da|dá)|calcula|calcule|calcular|converta|converte|converter)\s+/i;
const FAST_CALC_TRAILING_RE = /[?.\s]+$/;
const FAST_CONVERT_RE =
  /^([+-]?\d+(?:[.,]\d+)?)\s*(?:graus?\s+)?(°?[a-zA-ZçÇáàâãéêíóôõúü]+)\s+(?:para|pra|em|to|in)\s+(?:graus?\s+)?(°?[a-zA-ZçÇáàâãéêíóôõúü]+)$/i;
const FAST_MATH_OPERATOR_RE =
  /[+\-*×÷/^%!]|(?:\b(?:sqrt|cbrt|abs|sin|cos|tan|asin|acos|atan|log|ln|log2|exp|pow|min|max|round|floor|ceil)\s*\()/i;

function formatFastNumberPtBr(value: number, formatted: string): string {
  if (
    Number.isInteger(value) ||
    Math.abs(value) >= 1e15 ||
    (value !== 0 && Math.abs(value) < 1e-6)
  ) {
    return formatted;
  }
  const rounded = Number(value.toFixed(6));
  return String(rounded).replace('.', ',');
}

export function tryFastCalculate(prompt: string): { readonly reply: string } | null {
  const cleaned = prompt
    .trim()
    .replace(FAST_CALC_PREFIX_RE, '')
    .replace(FAST_CALC_TRAILING_RE, '')
    .trim();
  if (!cleaned || cleaned.length > 160 || cleaned.includes('\n')) {
    return null;
  }

  const convMatch = FAST_CONVERT_RE.exec(cleaned.replace(/!+$/, '').trimEnd());
  if (convMatch) {
    const num = Number(convMatch[1]!.replace(',', '.'));
    if (Number.isFinite(num)) {
      try {
        const res = convertUnit(num, convMatch[2]!, convMatch[3]!);
        const spaceIdx = res.formatted.indexOf(' ');
        const unitLabel = spaceIdx !== -1 ? res.formatted.slice(spaceIdx) : '';
        const numberText = formatFastNumberPtBr(
          res.value,
          spaceIdx !== -1 ? res.formatted.slice(0, spaceIdx) : res.formatted,
        );
        return { reply: `dá ${numberText}${unitLabel}` };
      } catch {
        return null;
      }
    }
  }

  if (!FAST_MATH_OPERATOR_RE.test(cleaned)) {
    return null;
  }

  try {
    const res = evaluateMath(cleaned);
    return { reply: `dá ${formatFastNumberPtBr(res.value, res.formatted)}` };
  } catch {
    return null;
  }
}

export function extractFirstUrl(text: string): string | null {
  const match = EXTRACT_URL_RE.exec(text);
  if (!match?.[0]) return null;
  const cleaned = match[0].replace(TRAILING_URL_PUNCT_RE, '');
  return HTTP_URL_RE.test(cleaned) ? cleaned : null;
}

function normalizePrompt(text: string): string {
  return text.normalize('NFD').replace(DIACRITICS_RE, '').toLowerCase();
}

export function extractSimpleWeatherLocation(prompt: string): string | null {
  const trimmed = prompt.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_SPECULATIVE_PROMPT_CHARS ||
    trimmed.includes('\n')
  ) {
    return null;
  }

  const normalized = normalizePrompt(trimmed);
  if (WEATHER_SPECULATIVE_BLOCK_RE.test(normalized)) {
    return null;
  }

  const match = WEATHER_LOCATION_RE.exec(trimmed);
  if (!match?.[1]) {
    return null;
  }

  const candidate = match[1]
    .replace(WEATHER_TRAILING_MODIFIER_RE, '')
    .replace(/[?!.,:;\s]+$/, '')
    .trim();

  if (candidate.length < 2 || candidate.length > 40 || /\d/.test(candidate)) {
    return null;
  }

  if (candidate.includes(',') && !WEATHER_COMMA_QUALIFIER_RE.test(candidate)) {
    return null;
  }

  const normalizedCandidate = normalizePrompt(candidate);
  if (
    WEATHER_GENERIC_NON_CITY.has(normalizedCandidate) ||
    WEATHER_MULTI_CITY_RE.test(normalizedCandidate)
  ) {
    return null;
  }

  const words = normalizedCandidate.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 4) {
    return null;
  }

  return candidate;
}

export function extractSimpleMarketSymbol(prompt: string): string | null {
  const trimmed = prompt.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_SPECULATIVE_PROMPT_CHARS ||
    trimmed.includes('\n')
  ) {
    return null;
  }

  const normalized = normalizePrompt(trimmed);
  if (MARKET_SPECULATIVE_BLOCK_RE.test(normalized)) {
    return null;
  }

  const found = new Set<string>();

  const restRaw = trimmed.replace(MARKET_FX_PAIR_RE, (_full, base: string, quote: string) => {
    found.add(`${base.toUpperCase()}-${quote.toUpperCase()}`);
    return ' ';
  });
  const restNorm = normalizePrompt(restRaw);

  for (const [pattern, canonical] of MARKET_NAMED_ALIASES) {
    if (pattern.test(restNorm)) {
      found.add(canonical);
    }
  }

  for (const match of restRaw.matchAll(MARKET_B3_RAW_RE)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of restNorm.matchAll(MARKET_B3_KNOWN_RE)) {
    if (match[1]) found.add(match[1].toUpperCase());
  }
  for (const match of restRaw.matchAll(MARKET_US_RAW_RE)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of restNorm.matchAll(MARKET_US_KNOWN_RE)) {
    if (match[1]) found.add(match[1].toUpperCase());
  }
  for (const match of restRaw.matchAll(MARKET_CASHTAG_RE)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of restRaw.matchAll(MARKET_INDEX_RE)) {
    if (match[1]) found.add(match[1]);
  }

  if (found.size !== 1) {
    return null;
  }
  return found.values().next().value ?? null;
}
