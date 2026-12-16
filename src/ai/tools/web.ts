import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { parseRetryAfter } from '../pool.js';
import { cachedTool } from '../state.js';
import type { SourceLink, ToolDefinition, ToolExecutionContext, ToolResult } from '../types.js';

const CACHE_TTL_MS = 300_000;
const MAX_DOWNLOAD_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MiB
const MAX_REDIRECTS = 5;
const MAX_PAGE_TIMEOUT_MS = 6_000;
const FALLBACK_SEARCH_TIMEOUT_MS = 4_500;
const DEFAULT_MAX_CHARS = 4_500;
const MAX_TITLE_CHARS = 200;
const MAX_SNIPPET_CHARS = 420;
const MAX_QUERY_CHARS = 400;

const MIN_SEARCH_RESULTS = 1;
const MAX_SEARCH_RESULTS = 6;
const DEFAULT_SEARCH_RESULTS = 4;

const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const MAX_TAVILY_KEYS = 5;
const MAX_TAVILY_RETRY_AFTER_SEC = 5;

const DUCKDUCKGO_HTML_ENDPOINT = 'https://html.duckduckgo.com/html/';
const WIKIPEDIA_PT_API_ENDPOINT = 'https://pt.wikipedia.org/w/api.php';

const USER_AGENT = 'Ace/1.0 (public web research)';

const RESERVED_HOST_SUFFIXES = [
  'localhost',
  'local',
  'internal',
  'lan',
  'home',
  'arpa',
  'test',
  'invalid',
  'example',
] as const;

const ALLOWED_MEDIA_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'text/plain',
  'application/json',
  'application/xml',
]);

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const TRACKING_QUERY_PARAMS = new Set(['fbclid', 'gclid', 'msclkid']);

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  bull: '•',
  middot: '·',
  laquo: '«',
  raquo: '»',
};

export type LookupAddress = {
  readonly address: string;
  readonly family: number;
};

export type LookupFn = (hostname: string) => Promise<readonly LookupAddress[]>;

export type FetchPageOptions = {
  readonly fetchImpl?: typeof fetch;
  readonly lookupImpl?: LookupFn;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  readonly maxChars?: number;
};

export type FetchedPageResult = {
  readonly url: string;
  readonly title: string | null;
  readonly excerpt: string;
  readonly contentType: string;
};

export type WebSearchResultItem = {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
  readonly publishedDate?: string;
};

export type WebSearchToolData = {
  readonly query: string;
  readonly provider: 'tavily' | 'duckduckgo' | 'wikipedia' | 'duckduckgo+wikipedia';
  readonly results: readonly WebSearchResultItem[];
};

export type FetchPageToolData = {
  readonly url: string;
  readonly title: string | null;
  readonly excerpt: string;
};

type TavilyResultRaw = {
  readonly title?: unknown;
  readonly url?: unknown;
  readonly content?: unknown;
  readonly published_date?: unknown;
};

type TavilyResponseRaw = {
  readonly results?: readonly TavilyResultRaw[];
};

type WikipediaSearchItemRaw = {
  readonly title?: unknown;
  readonly snippet?: unknown;
};

type WikipediaResponseRaw = {
  readonly query?: {
    readonly search?: readonly WikipediaSearchItemRaw[];
  };
};

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    octets.push(value);
  }
  return [octets[0]!, octets[1]!, octets[2]!, octets[3]!];
}

function parseIpv6Segments(ip: string): number[] | null {
  if (ip.includes('%')) return null;

  let normalized = ip;
  const lastColon = normalized.lastIndexOf(':');
  if (lastColon !== -1 && normalized.slice(lastColon + 1).includes('.')) {
    const octets = parseIpv4Octets(normalized.slice(lastColon + 1));
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = normalized.split('::');
  if (doubleColonParts.length > 2) return null;

  let rawGroups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    rawGroups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    rawGroups = normalized.split(':');
    if (rawGroups.length !== 8) return null;
  }

  const segments: number[] = [];
  for (const group of rawGroups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    segments.push(Number.parseInt(group, 16));
  }
  return segments.length === 8 ? segments : null;
}

function normalizeHostCandidate(host: string): string {
  return host.trim().replace(/^\[/, '').replace(/\]$/, '').replace(/\.+$/, '').toLowerCase();
}

export function isPublicIp(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[/, '').replace(/\]$/, '');
  if (!trimmed || trimmed.includes('%')) return false;

  const family = isIP(trimmed);
  if (family === 4) {
    const octets = parseIpv4Octets(trimmed);
    if (!octets) return false;
    const [a, b, c, d] = octets;
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      (a === 168 && b === 63 && c === 129 && d === 16)
    );
  }

  if (family === 6) {
    const segments = parseIpv6Segments(trimmed);
    if (!segments) return false;
    const s0 = segments[0]!;
    const s1 = segments[1]!;
    // Apenas global unicast nativo (2000::/3), excluindo transições, protocolo e documentação.
    return (
      (s0 & 0xe000) === 0x2000 &&
      !(s0 === 0x2001 && (s1 <= 0x01ff || s1 === 0x0db8)) &&
      s0 !== 0x2002 &&
      !(s0 === 0x3fff && s1 < 0x1000)
    );
  }

  return false;
}

export function validatePublicUrl(raw: string): URL {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('O endereço da página está vazio.');
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('O endereço da página não é uma URL válida.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Só é permitido acessar páginas públicas http ou https.');
  }

  if (url.username !== '' || url.password !== '') {
    throw new Error('Não é permitido acessar URLs com credenciais.');
  }

  const host = normalizeHostCandidate(url.hostname);
  if (!host) {
    throw new Error('O endereço da página não tem um domínio válido.');
  }

  if (isIP(host) !== 0) {
    if (!isPublicIp(host)) {
      throw new Error('O endereço aponta para uma rede privada, local ou reservada.');
    }
  } else {
    const isReserved =
      !host.includes('.') ||
      RESERVED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
    if (isReserved) {
      throw new Error('Não é permitido acessar domínios locais ou reservados.');
    }
  }

  url.hash = '';
  return url;
}

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(?:#(\d+)|#x([0-9a-fA-F]+)|([a-zA-Z]+));/g,
    (match, dec: string | undefined, hex: string | undefined, named: string | undefined) => {
      if (dec !== undefined) {
        const code = Number.parseInt(dec, 10);
        if (code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
          return String.fromCodePoint(code);
        }
        return match;
      }
      if (hex !== undefined) {
        const code = Number.parseInt(hex, 16);
        if (code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
          return String.fromCodePoint(code);
        }
        return match;
      }
      if (named !== undefined) {
        const resolved = NAMED_HTML_ENTITIES[named.toLowerCase()];
        if (resolved !== undefined) return resolved;
      }
      return match;
    },
  );
}

function truncateSafe(text: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  if (text.length <= maxChars) return text;
  let end = maxChars;
  const lastCode = text.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    end -= 1;
  }
  return text.slice(0, end).trimEnd();
}

function stripTagsAndCollapse(raw: string): string {
  const withoutBlockTags = raw.replace(
    /<\/?(?:p|div|section|article|main|header|aside|h[1-6]|li|ul|ol|blockquote|pre|tr|td|th|dt|dd|br|hr|figcaption|figure|table|thead|tbody|tfoot)\b[^>]*>/gi,
    ' ',
  );
  const withoutTags = withoutBlockTags.replace(/<[^>]*>/g, '');
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

export function extractReadableText(
  html: string,
  maxChars = DEFAULT_MAX_CHARS,
): { title: string | null; text: string } {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  let title: string | null = null;
  if (titleMatch?.[1]) {
    const cleanedTitle = truncateSafe(stripTagsAndCollapse(titleMatch[1]), MAX_TITLE_CHARS);
    if (cleanedTitle) {
      title = cleanedTitle;
    }
  }

  let body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, ' ');

  const stripBlockPattern = /<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi;
  for (let pass = 0; pass < 5; pass += 1) {
    const next = body.replace(stripBlockPattern, ' ');
    if (next === body) break;
    body = next;
  }

  // Remove blocos potencialmente não fechados de script/style/svg/noscript.
  body = body.replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*$/gi, ' ');

  const text = truncateSafe(stripTagsAndCollapse(body), maxChars);
  return { title, text };
}

function normalizeDedupUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = '';
    const kept: Array<[string, string]> = [];
    for (const [key, value] of url.searchParams.entries()) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
        continue;
      }
      kept.push([key, value]);
    }
    url.search = '';
    for (const [key, value] of kept) {
      url.searchParams.append(key, value);
    }
    return url.toString();
  } catch {
    return raw;
  }
}

function defaultLookup(hostname: string): Promise<readonly LookupAddress[]> {
  return dnsLookup(hostname, { all: true });
}

async function readBodyLimited(
  response: Response,
  maxBytes: number,
  deadlineMs: number,
): Promise<Uint8Array> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader.trim());
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('A página excede o limite de download (1,5 MiB).');
    }
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new Error('A página excede o limite de download (1,5 MiB).');
    }
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      if (Date.now() > deadlineMs) {
        await reader.cancel().catch(() => undefined);
        throw new Error('A página demorou demais para responder.');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (totalBytes + value.byteLength > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('A página excede o limite de download (1,5 MiB).');
      }
      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function extractBodyByMediaType(
  mediaType: string,
  bytes: Uint8Array,
  maxChars: number,
): { title: string | null; excerpt: string } {
  const raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  if (mediaType === 'text/html' || mediaType === 'application/xhtml+xml') {
    const { title, text } = extractReadableText(raw, maxChars);
    if (!text) {
      throw new Error('A página não retornou texto legível.');
    }
    return { title, excerpt: text };
  }

  if (mediaType === 'application/xml') {
    const { title, text } = extractReadableText(raw, maxChars);
    if (!text) {
      throw new Error('O documento XML não contém texto legível.');
    }
    return { title, excerpt: text };
  }

  if (mediaType === 'application/json') {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new Error('A resposta JSON está vazia.');
    }
    let normalized = trimmed;
    try {
      normalized = JSON.stringify(JSON.parse(trimmed));
    } catch {
      normalized = trimmed.replace(/\s+/g, ' ');
    }
    return { title: null, excerpt: truncateSafe(normalized, maxChars) };
  }

  // text/plain
  if (raw.includes('\0')) {
    throw new Error('A página não contém texto legível.');
  }
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    throw new Error('A página não contém texto legível.');
  }
  return { title: null, excerpt: truncateSafe(normalized, maxChars) };
}

export async function fetchPage(
  rawUrl: string,
  options: FetchPageOptions = {},
): Promise<FetchedPageResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const lookupImpl = options.lookupImpl ?? defaultLookup;
  const timeoutMs = Math.max(1, Math.min(options.timeoutMs ?? MAX_PAGE_TIMEOUT_MS, MAX_PAGE_TIMEOUT_MS));
  const maxBytes = options.maxBytes ?? MAX_DOWNLOAD_BYTES;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;

  let currentUrl = validatePublicUrl(rawUrl);
  const deadlineMs = Date.now() + timeoutMs;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    currentUrl = validatePublicUrl(currentUrl.toString());
    const bareHost = normalizeHostCandidate(currentUrl.hostname);

    if (isIP(bareHost) === 0) {
      let resolved: readonly LookupAddress[];
      try {
        resolved = await lookupImpl(bareHost);
      } catch {
        throw new Error('Não consegui resolver o domínio da página.');
      }
      if (resolved.length === 0) {
        throw new Error('O domínio não retornou nenhum endereço de rede.');
      }
      for (const entry of resolved) {
        if (!isPublicIp(entry.address)) {
          throw new Error('O domínio resolve para uma rede privada, local ou reservada.');
        }
      }
    }

    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) {
      throw new Error('A página demorou demais para responder.');
    }

    let response: Response;
    try {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(remainingMs),
        headers: {
          'user-agent': USER_AGENT,
          accept:
            'text/html, application/xhtml+xml, text/plain, application/json, application/xml;q=0.9',
        },
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new Error('A página demorou demais para responder.');
      }
      throw new Error('Não consegui acessar a página.');
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel().catch(() => undefined);
      if (hop === maxRedirects) {
        throw new Error('A página redirecionou vezes demais.');
      }
      const location = response.headers.get('location')?.trim();
      if (!location) {
        throw new Error('A página retornou um redirecionamento sem endereço válido.');
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        throw new Error('O redirecionamento não contém uma URL válida.');
      }
      currentUrl = validatePublicUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`A página recusou a leitura (HTTP ${response.status}).`);
    }

    const contentTypeHeader = response.headers.get('content-type') ?? '';
    const mediaType = contentTypeHeader.split(';')[0]?.trim().toLowerCase() ?? '';
    if (!ALLOWED_MEDIA_TYPES.has(mediaType)) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(
        `Formato de página não suportado (${mediaType || 'sem content-type'}).`,
      );
    }

    const bytes = await readBodyLimited(response, maxBytes, deadlineMs);
    const { title, excerpt } = extractBodyByMediaType(mediaType, bytes, maxChars);

    return {
      url: currentUrl.toString(),
      title,
      excerpt,
      contentType: mediaType,
    };
  }

  throw new Error('A página redirecionou vezes demais.');
}

function isNewsQuery(query: string): boolean {
  const lower = query.toLowerCase();
  return ['notícia', 'noticia', 'notícias', 'noticias', 'news'].some((term) =>
    lower.includes(term),
  );
}

const NEWS_LOW_QUALITY_HOSTS = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'tiktok.com',
  'x.com',
  'twitter.com',
  'threads.net',
  'youtube.com',
  'youtu.be',
  'pinterest.com',
  'reddit.com',
  'linkedin.com',
] as const;

const LOGIN_INTERSTITIAL_RE =
  /(?:create an account or log in|log in or sign up|sign up or log in|fa(?:ç|c)a login para continuar|entre para continuar)/i;

function isHostOrSubdomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isLowQualityNewsResult(item: WebSearchResultItem): boolean {
  let host = '';
  try {
    host = normalizeHostCandidate(new URL(item.url).hostname);
  } catch {
    return true;
  }
  if (NEWS_LOW_QUALITY_HOSTS.some((domain) => isHostOrSubdomain(host, domain))) {
    return true;
  }
  return LOGIN_INTERSTITIAL_RE.test(`${item.title}
${item.snippet}`);
}

function normalizeTavilyKeys(rawKeys: readonly string[]): string[] {
  const unique: string[] = [];
  for (const key of rawKeys) {
    const trimmed = key.trim();
    if (!trimmed) continue;
    if (!unique.includes(trimmed)) {
      unique.push(trimmed);
      if (unique.length === MAX_TAVILY_KEYS) break;
    }
  }
  return unique;
}

function redactKeys(message: string, keys: readonly string[]): string {
  let sanitized = message;
  for (const key of keys) {
    if (key) {
      sanitized = sanitized.split(key).join('[redacted]');
    }
  }
  return sanitized;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SEARCH_STOPWORDS = new Set([
  'que', 'qual', 'quais', 'quem', 'onde', 'quando', 'como', 'porque', 'para', 'pra', 'com', 'sem',
  'por', 'sobre', 'mais', 'menos', 'muito', 'muita', 'esta', 'este', 'essa', 'esse', 'isso', 'aqui',
  'hoje', 'agora', 'ontem', 'amanha', 'ultimas', 'ultima', 'ultimo', 'ultimos', 'noticias', 'noticia',
  'pesquise', 'pesquisa', 'pesquisar', 'busque', 'busca', 'buscar', 'procure', 'procurar', 'fontes',
  'fonte', 'web', 'internet', 'melhor', 'melhores', 'novo', 'nova', 'novos', 'novas', 'atual', 'atuais',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'when', 'where', 'how', 'news', 'latest',
]);

function normalizeSearchToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractSubjectTerms(query: string): string[] {
  const normalized = normalizeSearchToken(query);
  const rawTokens = normalized.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  const unique: string[] = [];
  for (const token of rawTokens) {
    if (SEARCH_STOPWORDS.has(token) || unique.includes(token)) continue;
    unique.push(token);
  }
  return unique;
}

export function rankAndFilterSearchResults(
  query: string,
  items: readonly WebSearchResultItem[],
  limit: number,
): WebSearchResultItem[] {
  const newsQuery = isNewsQuery(query);
  const qualityFiltered = newsQuery ? items.filter((item) => !isLowQualityNewsResult(item)) : [...items];
  const deduped = deduplicateResults(qualityFiltered, Math.max(limit * 2, limit));
  const terms = extractSubjectTerms(query);
  if (terms.length === 0 || deduped.length <= 1) {
    if (!newsQuery) return deduped.slice(0, limit);
    return deduped
      .map((item, index) => ({ item, index, dated: item.publishedDate ? 1 : 0 }))
      .sort((a, b) => b.dated - a.dated || a.index - b.index)
      .slice(0, limit)
      .map((entry) => entry.item);
  }

  const scored = deduped.map((item, index) => {
    const haystack = normalizeSearchToken(`${item.title} ${item.snippet} ${item.url}`);
    let hits = 0;
    for (const term of terms) {
      if (haystack.includes(term)) hits += 1;
    }
    return { item, index, hits, dated: item.publishedDate ? 1 : 0 };
  });

  const relevant = scored.filter((entry) => entry.hits > 0);
  if (relevant.length === 0) {
    return deduped.slice(0, limit);
  }

  relevant.sort((a, b) => b.hits - a.hits || b.dated - a.dated || a.index - b.index);
  return relevant.slice(0, limit).map((entry) => entry.item);
}

function deduplicateResults(
  items: readonly WebSearchResultItem[],
  limit: number,
): WebSearchResultItem[] {
  const seen = new Set<string>();
  const deduped: WebSearchResultItem[] = [];

  for (const item of items) {
    const cleanUrl = normalizeDedupUrl(item.url);
    if (seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    deduped.push({
      ...item,
      url: cleanUrl,
    });
    if (deduped.length >= limit) break;
  }

  return deduped;
}

async function searchWithTavily(
  query: string,
  maxResults: number,
  apiKeys: readonly string[],
  fetchImpl: typeof fetch,
  timeoutMs: number,
  nowFn: () => number,
): Promise<WebSearchResultItem[]> {
  const isNews = isNewsQuery(query);
  const payload: Record<string, unknown> = {
    query,
    search_depth: 'basic',
    max_results: maxResults,
    topic: isNews ? 'news' : 'general',
    language: 'pt',
    include_answer: false,
    include_raw_content: false,
  };
  if (isNews) {
    payload.time_range = 'month';
    payload.include_published_date = true;
    payload.filter_by_published_date = true;
  } else {
    payload.country = 'Brazil';
  }

  let totalRetryWaitSec = 0;
  let lastKeyError: string | undefined;

  for (let index = 0; index < apiKeys.length; index += 1) {
    const apiKey = apiKeys[index]!;
    let response: Response;
    try {
      response = await fetchImpl(TAVILY_ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
          accept: 'application/json',
          'user-agent': USER_AGENT,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new Error('A busca Tavily demorou demais para responder.');
      }
      const detail = error instanceof Error ? redactKeys(error.message, apiKeys) : 'erro de rede';
      throw new Error(`Não consegui consultar Tavily Search (${detail}).`);
    }

    if (response.ok) {
      let data: TavilyResponseRaw;
      try {
        data = (await response.json()) as TavilyResponseRaw;
      } catch {
        throw new Error('Tavily Search retornou uma resposta inválida.');
      }

      const rawList = Array.isArray(data.results) ? data.results : [];
      const results: WebSearchResultItem[] = [];
      for (const item of rawList) {
        if (typeof item.url !== 'string' || typeof item.title !== 'string') continue;
        let validatedUrl: URL;
        try {
          validatedUrl = validatePublicUrl(item.url);
        } catch {
          continue;
        }
        const title = truncateSafe(stripTagsAndCollapse(item.title), MAX_TITLE_CHARS);
        if (!title) continue;
        const snippet =
          typeof item.content === 'string'
            ? truncateSafe(stripTagsAndCollapse(item.content), MAX_SNIPPET_CHARS)
            : '';
        const publishedDate =
          typeof item.published_date === 'string' && item.published_date.trim()
            ? item.published_date.trim()
            : undefined;
        results.push(
          publishedDate
            ? { title, url: validatedUrl.toString(), snippet, publishedDate }
            : { title, url: validatedUrl.toString(), snippet },
        );
      }

      return deduplicateResults(results, maxResults);
    }

    await response.body?.cancel().catch(() => undefined);

    if (response.status === 401) {
      if (index + 1 < apiKeys.length) {
        lastKeyError = 'Tavily Search rejeitou a chave (HTTP 401).';
        continue;
      }
      throw new Error('Tavily Search rejeitou todas as chaves configuradas (HTTP 401).');
    }

    if (response.status === 429) {
      const retryAfterSec = parseRetryAfter(response.headers.get('retry-after'), nowFn());
      if (retryAfterSec === undefined) {
        throw new Error(
          'Tavily Search limitou as requisições (HTTP 429) sem Retry-After válido.',
        );
      }
      const remainingBudget = MAX_TAVILY_RETRY_AFTER_SEC - totalRetryWaitSec;
      if (retryAfterSec > remainingBudget) {
        throw new Error(
          `Tavily Search limitou as requisições (HTTP 429); Retry-After excede o limite de espera (${MAX_TAVILY_RETRY_AFTER_SEC}s).`,
        );
      }
      if (index + 1 >= apiKeys.length) {
        throw new Error(
          'Tavily Search limitou as requisições (HTTP 429); aguarde antes de tentar novamente.',
        );
      }
      totalRetryWaitSec += retryAfterSec;
      if (retryAfterSec > 0) {
        await sleep(retryAfterSec * 1000);
      }
      lastKeyError = 'Tavily Search limitou a chave (HTTP 429).';
      continue;
    }

    if (response.status === 403 || response.status === 432 || response.status === 433) {
      throw new Error(
        `Tavily Search recusou a solicitação por acesso ou limite do plano (HTTP ${response.status}).`,
      );
    }

    throw new Error(`Tavily Search retornou HTTP ${response.status}.`);
  }

  throw new Error(lastKeyError ?? 'Tavily Search não encontrou uma chave utilizável.');
}

function unwrapDuckDuckGoUrl(rawHref: string): URL | null {
  const decoded = decodeHtmlEntities(rawHref).trim();
  if (!decoded) return null;

  let parsed: URL;
  try {
    parsed = new URL(decoded, DUCKDUCKGO_HTML_ENDPOINT);
  } catch {
    return null;
  }

  const uddg = parsed.searchParams.get('uddg');
  const target = uddg && uddg.trim() ? uddg.trim() : parsed.toString();

  try {
    return validatePublicUrl(target);
  } catch {
    return null;
  }
}

function parseDuckDuckGoHtml(html: string, limit: number): WebSearchResultItem[] {
  const anchorRegex =
    /<a\b([^>]*\bclass=["'][^"']*\b(?:result__a|result-link)\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const matches: Array<{ attrs: string; innerHtml: string; endIndex: number; startIndex: number }> =
    [];

  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    matches.push({
      attrs: match[1] ?? '',
      innerHtml: match[2] ?? '',
      startIndex: match.index,
      endIndex: anchorRegex.lastIndex,
    });
  }

  const results: WebSearchResultItem[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]!;
    const hrefMatch = /\bhref=(?:"([^"]*)"|'([^']*)')/i.exec(current.attrs);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? '';
    const url = unwrapDuckDuckGoUrl(rawHref);
    if (!url) continue;

    const title = truncateSafe(stripTagsAndCollapse(current.innerHtml), MAX_TITLE_CHARS);
    if (!title) continue;

    const nextStart = i + 1 < matches.length ? matches[i + 1]!.startIndex : html.length;
    const block = html.slice(current.endIndex, nextStart);
    const snippetMatch =
      /<(?:a|div|td|span)\b[^>]*\bclass=["'][^"']*\b(?:result__snippet|result-snippet)\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|td|span)>/i.exec(
        block,
      );
    const snippet = snippetMatch?.[1]
      ? truncateSafe(stripTagsAndCollapse(snippetMatch[1]), MAX_SNIPPET_CHARS)
      : '';

    results.push({ title, url: url.toString(), snippet });
    if (results.length >= limit * 2) break;
  }

  return results;
}

async function searchDuckDuckGo(
  query: string,
  maxResults: number,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<WebSearchResultItem[]> {
  const url = `${DUCKDUCKGO_HTML_ENDPOINT}?q=${encodeURIComponent(query)}`;
  const response = await fetchImpl(url, {
    method: 'GET',
    signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html, application/xhtml+xml;q=0.9',
      'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
    },
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`DuckDuckGo retornou HTTP ${response.status}.`);
  }

  const html = await response.text();
  return parseDuckDuckGoHtml(html, maxResults);
}

async function searchWikipediaPt(
  query: string,
  maxResults: number,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<WebSearchResultItem[]> {
  const params = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: query,
    srlimit: String(Math.min(maxResults, 5)),
    utf8: '1',
    format: 'json',
  });
  const response = await fetchImpl(`${WIKIPEDIA_PT_API_ENDPOINT}?${params.toString()}`, {
    method: 'GET',
    signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    headers: {
      'user-agent': USER_AGENT,
      accept: 'application/json',
    },
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`Wikipedia retornou HTTP ${response.status}.`);
  }

  const data = (await response.json()) as WikipediaResponseRaw;
  const items = Array.isArray(data.query?.search) ? data.query.search : [];
  const results: WebSearchResultItem[] = [];

  for (const item of items) {
    if (typeof item.title !== 'string') continue;
    const cleanTitle = truncateSafe(stripTagsAndCollapse(item.title), MAX_TITLE_CHARS);
    if (!cleanTitle) continue;
    const slug = encodeURIComponent(cleanTitle.replace(/ /g, '_'));
    let url: URL;
    try {
      url = validatePublicUrl(`https://pt.wikipedia.org/wiki/${slug}`);
    } catch {
      continue;
    }
    const snippet =
      typeof item.snippet === 'string'
        ? truncateSafe(stripTagsAndCollapse(item.snippet), MAX_SNIPPET_CHARS)
        : '';
    results.push({ title: cleanTitle, url: url.toString(), snippet });
  }

  return results;
}

function clampMaxResults(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_SEARCH_RESULTS;
  }
  const int = Math.trunc(raw);
  return Math.max(MIN_SEARCH_RESULTS, Math.min(MAX_SEARCH_RESULTS, int));
}

export const webSearchTool: ToolDefinition = {
  name: 'web_search',
  schema: {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Busca na web e retorna títulos, resumos e URLs.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Consulta de busca.',
          },
          max_results: {
            type: 'integer',
            description: 'Resultados (1-6, padrão 4).',
            minimum: MIN_SEARCH_RESULTS,
            maximum: MAX_SEARCH_RESULTS,
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
    },
  },
  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const rawQuery = typeof args.query === 'string' ? args.query.trim() : '';
    if (!rawQuery) {
      return { ok: false, error: 'Informe um termo de busca válido.' };
    }
    const query = truncateSafe(rawQuery, MAX_QUERY_CHARS);
    const maxResults = clampMaxResults(args.max_results);
    const nowFn = ctx.now ?? Date.now;
    const fetchImpl = ctx.fetchImpl ?? fetch;

    const tavilyKeys = normalizeTavilyKeys(ctx.config.tavilyApiKeys);
    const mode = tavilyKeys.length > 0 ? 'tavily' : 'fallback';
    const cacheKey = `web_search:${mode}:${maxResults}:${query.toLowerCase().replace(/\s+/g, ' ')}`;

    return cachedTool<ToolResult>(ctx, cacheKey, CACHE_TTL_MS, async () => {
      try {
        let provider: WebSearchToolData['provider'];
        let results: WebSearchResultItem[];

        if (tavilyKeys.length > 0) {
          provider = 'tavily';
          const rawResults = await searchWithTavily(
            query,
            maxResults,
            tavilyKeys,
            fetchImpl,
            ctx.config.toolTimeoutMs,
            nowFn,
          );
          results = rankAndFilterSearchResults(query, rawResults, maxResults);
        } else {
          const fallbackTimeoutMs = Math.min(ctx.config.toolTimeoutMs, FALLBACK_SEARCH_TIMEOUT_MS);
          const [ddgSettled, wikiSettled] = await Promise.allSettled([
            searchDuckDuckGo(query, maxResults, fetchImpl, fallbackTimeoutMs),
            searchWikipediaPt(query, maxResults, fetchImpl, fallbackTimeoutMs),
          ]);

          const ddgResults = ddgSettled.status === 'fulfilled' ? ddgSettled.value : [];
          const wikiResults = wikiSettled.status === 'fulfilled' ? wikiSettled.value : [];

          if (ddgResults.length > 0 && wikiResults.length > 0) {
            provider = 'duckduckgo+wikipedia';
          } else if (ddgResults.length > 0) {
            provider = 'duckduckgo';
          } else {
            provider = 'wikipedia';
          }

          results = rankAndFilterSearchResults(query, [...ddgResults, ...wikiResults], maxResults);
        }

        if (results.length === 0) {
          return {
            ok: false,
            error: 'Nenhum resultado público utilizável foi encontrado para a busca.',
          };
        }

        const sources: SourceLink[] = results.map((item) => ({
          title: item.title,
          url: item.url,
        }));
        const data: WebSearchToolData = { query, provider, results };
        const result: ToolResult = {
          ok: true,
          data,
          sources,
          externalData: true,
        };
        return result;
      } catch (error) {
        const message =
          error instanceof Error ? redactKeys(error.message, tavilyKeys) : 'Falha na busca web.';
        return { ok: false, error: message };
      }
    });
  },
};

export const fetchPageTool: ToolDefinition = {
  name: 'fetch_page',
  schema: {
    type: 'function',
    function: {
      name: 'fetch_page',
      description: 'Extrai texto principal de uma URL http(s).',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'URL http(s).',
          },
        },
        required: ['url'],
        additionalProperties: false,
      },
    },
  },
  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
    if (!rawUrl) {
      return { ok: false, error: 'Informe uma URL pública para leitura.' };
    }

    let validated: URL;
    try {
      validated = validatePublicUrl(rawUrl);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'URL inválida.',
      };
    }

    const cacheKey = `fetch_page:${validated.toString()}`;
    return cachedTool<ToolResult>(ctx, cacheKey, CACHE_TTL_MS, async () => {
      try {
        const page = await fetchPage(validated.toString(), {
          fetchImpl: ctx.fetchImpl,
          timeoutMs: Math.min(ctx.config.toolTimeoutMs, MAX_PAGE_TIMEOUT_MS),
        });

        const data: FetchPageToolData = {
          url: page.url,
          title: page.title,
          excerpt: page.excerpt,
        };
        const sourceTitle = page.title ?? new URL(page.url).hostname;
        const result: ToolResult = {
          ok: true,
          data,
          sources: [{ title: sourceTitle, url: page.url }],
          externalData: true,
        };
        return result;
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'Não consegui ler a página.',
        };
      }
    });
  },
};
