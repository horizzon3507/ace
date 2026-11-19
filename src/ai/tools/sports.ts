import { getCachedToolValue, setCachedToolValue } from '../state.js';
import type { SourceLink, ToolDefinition, ToolExecutionContext, ToolResult } from '../types.js';

export type SportsLeague = {
  readonly sport: string;
  readonly league: string;
  readonly label: string;
};

export type SportsCompetitor = {
  readonly name: string;
  readonly abbreviation?: string;
  readonly homeAway?: 'home' | 'away';
  readonly score?: string;
  readonly winner?: boolean;
};

export type SportsEventSummary = {
  readonly id?: string;
  readonly name: string;
  readonly shortName?: string;
  readonly date?: string;
  readonly status: string;
  readonly state?: string;
  readonly league?: string;
  readonly score?: string;
  readonly home?: SportsCompetitor;
  readonly away?: SportsCompetitor;
  readonly competitors: readonly SportsCompetitor[];
  readonly venue?: string;
  readonly link?: string;
};

type LeagueCatalogEntry = {
  readonly league: SportsLeague;
  readonly aliases: readonly string[];
};

const LEAGUES = {
  brasileirao: { sport: 'soccer', league: 'bra.1', label: 'Brasileirão Série A' },
  copaDoBrasil: { sport: 'soccer', league: 'bra.copa_do_brazil', label: 'Copa do Brasil' },
  libertadores: { sport: 'soccer', league: 'conmebol.libertadores', label: 'Copa Libertadores' },
  sulAmericana: { sport: 'soccer', league: 'conmebol.sudamericana', label: 'Copa Sul-Americana' },
  champions: { sport: 'soccer', league: 'uefa.champions', label: 'UEFA Champions League' },
  premier: { sport: 'soccer', league: 'eng.1', label: 'Premier League' },
  laLiga: { sport: 'soccer', league: 'esp.1', label: 'La Liga' },
  nba: { sport: 'basketball', league: 'nba', label: 'NBA' },
  nfl: { sport: 'football', league: 'nfl', label: 'NFL' },
  f1: { sport: 'racing', league: 'f1', label: 'Fórmula 1' },
  ufc: { sport: 'mma', league: 'ufc', label: 'UFC' },
} as const satisfies Record<string, SportsLeague>;

const LEAGUE_CATALOG: readonly LeagueCatalogEntry[] = [
  {
    league: LEAGUES.brasileirao,
    aliases: [
      'brasileirao',
      'brasileirao serie a',
      'campeonato brasileiro',
      'serie a',
      'futebol brasileiro',
      'bra.1',
    ],
  },
  {
    league: LEAGUES.copaDoBrasil,
    aliases: ['copa do brasil', 'bra.copa_do_brazil'],
  },
  {
    league: LEAGUES.libertadores,
    aliases: ['libertadores', 'copa libertadores', 'conmebol.libertadores'],
  },
  {
    league: LEAGUES.sulAmericana,
    aliases: ['sul americana', 'sulamericana', 'copa sul americana', 'conmebol.sudamericana'],
  },
  {
    league: LEAGUES.champions,
    aliases: ['champions', 'champions league', 'uefa champions league', 'ucl', 'uefa.champions'],
  },
  {
    league: LEAGUES.premier,
    aliases: ['premier', 'premier league', 'ingles', 'campeonato ingles', 'epl', 'eng.1'],
  },
  {
    league: LEAGUES.laLiga,
    aliases: ['la liga', 'laliga', 'espanhol', 'campeonato espanhol', 'esp.1'],
  },
  {
    league: LEAGUES.nba,
    aliases: ['nba', 'basquete'],
  },
  {
    league: LEAGUES.nfl,
    aliases: ['nfl', 'futebol americano'],
  },
  {
    league: LEAGUES.f1,
    aliases: ['f1', 'formula 1'],
  },
  {
    league: LEAGUES.ufc,
    aliases: ['ufc', 'mma'],
  },
];

export const DEFAULT_TEAM_SEARCH_LEAGUES: readonly SportsLeague[] = [
  LEAGUES.brasileirao,
  LEAGUES.copaDoBrasil,
  LEAGUES.libertadores,
  LEAGUES.sulAmericana,
  LEAGUES.champions,
  LEAGUES.premier,
  LEAGUES.laLiga,
  LEAGUES.nba,
  LEAGUES.nfl,
];

const SCOREBOARD_CACHE_TTL_MS = 30_000;
const MAX_EVENTS = 10;
const MAX_SOURCES = 6;
const MAX_RACING_COMPETITORS = 5;

const EXACT_ALIAS_MAP = new Map<string, SportsLeague>();
const SORTED_ALIASES: { readonly alias: string; readonly league: SportsLeague }[] = [];

for (const entry of LEAGUE_CATALOG) {
  for (const rawAlias of entry.aliases) {
    const normalized = normalizeText(rawAlias);
    EXACT_ALIAS_MAP.set(normalized, entry.league);
    SORTED_ALIASES.push({ alias: normalized, league: entry.league });
  }
}

SORTED_ALIASES.sort((a, b) => b.alias.length - a.alias.length);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resolveLeague(input?: string): SportsLeague | null {
  if (!input) return null;
  const normalized = normalizeText(input);
  if (!normalized) return null;

  const exact = EXACT_ALIAS_MAP.get(normalized);
  if (exact) return exact;

  for (const candidate of SORTED_ALIASES) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegExp(candidate.alias)}(?:$|\\s)`);
    if (pattern.test(normalized)) {
      return candidate.league;
    }
  }

  return null;
}

type DateParseResult =
  | { readonly ok: true; readonly value?: string }
  | { readonly ok: false; readonly error: string };

function formatDateYyyymmdd(timestampMs: number): string {
  const d = new Date(timestampMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function parseDateArg(raw: string | undefined, nowMs: number): DateParseResult {
  if (!raw) return { ok: true };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true };

  const lowered = normalizeText(trimmed);
  if (lowered === 'hoje' || lowered === 'today') {
    return { ok: true };
  }
  if (lowered === 'ontem' || lowered === 'yesterday') {
    return { ok: true, value: formatDateYyyymmdd(nowMs - 86_400_000) };
  }
  if (lowered === 'amanha' || lowered === 'tomorrow') {
    return { ok: true, value: formatDateYyyymmdd(nowMs + 86_400_000) };
  }

  let year: number;
  let month: number;
  let day: number;

  const compactMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);

  if (compactMatch) {
    year = Number(compactMatch[1]);
    month = Number(compactMatch[2]);
    day = Number(compactMatch[3]);
  } else if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (brMatch) {
    day = Number(brMatch[1]);
    month = Number(brMatch[2]);
    year = Number(brMatch[3]);
  } else {
    return { ok: false, error: 'Data inválida. Use YYYY-MM-DD ou YYYYMMDD.' };
  }

  if (!isValidCalendarDate(year, month, day)) {
    return { ok: false, error: 'Data inválida. Use YYYY-MM-DD ou YYYYMMDD.' };
  }

  return {
    ok: true,
    value: `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`,
  };
}

type EspnLink = {
  readonly href?: string;
  readonly rel?: readonly string[];
  readonly text?: string;
};

type EspnStatusType = {
  readonly name?: string;
  readonly state?: string;
  readonly completed?: boolean;
  readonly description?: string;
  readonly detail?: string;
  readonly shortDetail?: string;
};

type EspnStatus = {
  readonly clock?: number;
  readonly displayClock?: string;
  readonly period?: number;
  readonly type?: EspnStatusType;
};

type EspnTeam = {
  readonly displayName?: string;
  readonly shortDisplayName?: string;
  readonly name?: string;
  readonly location?: string;
  readonly abbreviation?: string;
};

type EspnAthlete = {
  readonly fullName?: string;
  readonly displayName?: string;
  readonly shortName?: string;
};

type EspnCompetitor = {
  readonly homeAway?: string;
  readonly winner?: boolean;
  readonly score?: unknown;
  readonly team?: EspnTeam;
  readonly athlete?: EspnAthlete;
};

type EspnCompetition = {
  readonly date?: string;
  readonly type?: {
    readonly abbreviation?: string;
    readonly text?: string;
  };
  readonly venue?: {
    readonly fullName?: string;
  };
  readonly competitors?: readonly EspnCompetitor[];
  readonly status?: EspnStatus;
};

type EspnEvent = {
  readonly id?: string;
  readonly date?: string;
  readonly name?: string;
  readonly shortName?: string;
  readonly links?: readonly EspnLink[];
  readonly status?: EspnStatus;
  readonly competitions?: readonly EspnCompetition[];
};

type EspnScoreboardResponse = {
  readonly events?: readonly EspnEvent[];
};

type ParsedEventWithIndex = {
  readonly summary: SportsEventSummary;
  readonly searchTerms: readonly string[];
  readonly abbreviations: readonly string[];
};

type CachedScoreboard = {
  readonly league: SportsLeague;
  readonly events: readonly EspnEvent[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readScore(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return String(raw);
  }
  if (isRecord(raw)) {
    const displayValue = readNonEmptyString(raw['displayValue']);
    if (displayValue) return displayValue;
    const value = raw['value'];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

function isHttpUrl(value: string | undefined): value is string {
  if (!value) return false;
  return value.startsWith('https://') || value.startsWith('http://');
}

function extractEventLink(links: readonly EspnLink[] | undefined): string | undefined {
  if (!links || links.length === 0) return undefined;

  const preferredRels = ['summary', 'gamecast', 'boxscore', 'desktop', 'event'];
  for (const rel of preferredRels) {
    for (const link of links) {
      if (isHttpUrl(link.href) && Array.isArray(link.rel) && link.rel.includes(rel)) {
        return link.href;
      }
    }
  }

  for (const link of links) {
    if (isHttpUrl(link.href)) return link.href;
  }

  return undefined;
}

function buildFallbackLeagueUrl(league: SportsLeague): string {
  if (league.sport === 'soccer') {
    return `https://www.espn.com/soccer/scoreboard/_/league/${encodeURIComponent(league.league)}`;
  }
  return `https://www.espn.com/${encodeURIComponent(league.sport)}/scoreboard`;
}

function formatPeriodLabel(sport: string, period: number): string {
  if (sport === 'soccer') {
    if (period === 1) return '1º tempo';
    if (period === 2) return '2º tempo';
    return 'Prorrogação';
  }
  if (sport === 'basketball' || sport === 'football') {
    if (period >= 1 && period <= 4) return `${period}º quarto`;
    const ot = period - 4;
    return ot === 1 ? 'Prorrogação' : `${ot}ª prorrogação`;
  }
  if (sport === 'mma') {
    return `Round ${period}`;
  }
  return `Período ${period}`;
}

function formatEventStatus(status: EspnStatus | undefined, sport: string): {
  readonly label: string;
  readonly state?: string;
} {
  const type = status?.type;
  const state = readNonEmptyString(type?.state)?.toLowerCase();
  const statusName = readNonEmptyString(type?.name)?.toUpperCase();
  const displayClock = readNonEmptyString(status?.displayClock);
  const period = typeof status?.period === 'number' && status.period > 0 ? status.period : undefined;
  const shortDetail = readNonEmptyString(type?.shortDetail) ?? readNonEmptyString(type?.detail);

  if (statusName === 'STATUS_POSTPONED') {
    return { label: 'Adiado', ...(state ? { state } : {}) };
  }
  if (statusName === 'STATUS_CANCELED' || statusName === 'STATUS_CANCELLED') {
    return { label: 'Cancelado', ...(state ? { state } : {}) };
  }
  if (statusName === 'STATUS_SUSPENDED') {
    return { label: 'Suspenso', ...(state ? { state } : {}) };
  }

  if (state === 'in') {
    if (statusName === 'STATUS_HALFTIME') {
      return { label: 'Ao vivo (Intervalo)', state };
    }
    if (statusName === 'STATUS_END_PERIOD' && period !== undefined) {
      return { label: `Ao vivo (Fim do ${formatPeriodLabel(sport, period)})`, state };
    }

    const parts: string[] = [];
    if (displayClock && displayClock !== '0:00') {
      parts.push(displayClock);
    }
    if (period !== undefined) {
      parts.push(formatPeriodLabel(sport, period));
    }

    if (parts.length > 0) {
      return { label: `Ao vivo (${parts.join(', ')})`, state };
    }
    if (shortDetail) {
      return { label: `Ao vivo (${shortDetail})`, state };
    }
    return { label: 'Ao vivo', state };
  }

  if (state === 'post' || type?.completed === true) {
    if (statusName === 'STATUS_FINAL_PEN') {
      return { label: 'Encerrado (Pênaltis)', state: state ?? 'post' };
    }
    if (statusName === 'STATUS_FINAL_AET') {
      return { label: 'Encerrado (Prorrogação)', state: state ?? 'post' };
    }
    return { label: 'Encerrado', state: state ?? 'post' };
  }

  if (statusName === 'STATUS_DELAYED') {
    return { label: 'Atrasado', state: state ?? 'pre' };
  }

  return { label: 'Agendado', state: state ?? 'pre' };
}

function extractCompetitor(raw: EspnCompetitor): SportsCompetitor | null {
  const name =
    readNonEmptyString(raw.team?.displayName) ??
    readNonEmptyString(raw.team?.shortDisplayName) ??
    readNonEmptyString(raw.team?.name) ??
    readNonEmptyString(raw.athlete?.displayName) ??
    readNonEmptyString(raw.athlete?.fullName) ??
    readNonEmptyString(raw.athlete?.shortName);

  if (!name) return null;

  const abbreviation = readNonEmptyString(raw.team?.abbreviation);
  const homeAway =
    raw.homeAway === 'home' || raw.homeAway === 'away' ? raw.homeAway : undefined;
  const score = readScore(raw.score);
  const winner = typeof raw.winner === 'boolean' ? raw.winner : undefined;

  return {
    name,
    ...(abbreviation ? { abbreviation } : {}),
    ...(homeAway ? { homeAway } : {}),
    ...(score !== undefined ? { score } : {}),
    ...(winner !== undefined ? { winner } : {}),
  };
}

function collectCompetitorTerms(comp: EspnCompetitor): {
  readonly terms: readonly string[];
  readonly abbrev?: string;
} {
  const terms: string[] = [];
  const rawNames = [
    comp.team?.displayName,
    comp.team?.shortDisplayName,
    comp.team?.name,
    comp.team?.location,
    comp.athlete?.displayName,
    comp.athlete?.fullName,
    comp.athlete?.shortName,
  ];
  for (const candidate of rawNames) {
    const clean = readNonEmptyString(candidate);
    if (clean) terms.push(normalizeText(clean));
  }
  const abbrev = readNonEmptyString(comp.team?.abbreviation);
  return {
    terms,
    ...(abbrev ? { abbrev: normalizeText(abbrev) } : {}),
  };
}

function selectCompetition(
  event: EspnEvent,
  sport: string,
  normalizedTeam?: string,
): EspnCompetition | undefined {
  const competitions = event.competitions;
  if (!competitions || competitions.length === 0) return undefined;
  if (competitions.length === 1) return competitions[0];

  if (normalizedTeam) {
    for (const comp of competitions) {
      if (competitionMatchesTeam(comp, normalizedTeam)) {
        return comp;
      }
    }
  }

  if (sport === 'racing') {
    const race = competitions.find((comp) => {
      const abbr = readNonEmptyString(comp.type?.abbreviation)?.toLowerCase();
      const text = readNonEmptyString(comp.type?.text)?.toLowerCase();
      return abbr === 'race' || text === 'race';
    });
    if (race) return race;
    return competitions[competitions.length - 1];
  }

  return competitions[0];
}

function competitionMatchesTeam(competition: EspnCompetition, normalizedTeam: string): boolean {
  for (const comp of competition.competitors ?? []) {
    const { terms, abbrev } = collectCompetitorTerms(comp);
    if (abbrev && abbrev === normalizedTeam) return true;
    if (terms.some((term) => term.includes(normalizedTeam))) return true;
  }
  return false;
}

function parseEvent(
  event: EspnEvent,
  league: SportsLeague,
  normalizedTeam?: string,
): ParsedEventWithIndex {
  const competition = selectCompetition(event, league.sport, normalizedTeam);
  const statusObj = competition?.status ?? event.status;
  const { label: status, state } = formatEventStatus(statusObj, league.sport);

  const rawCompetitors = competition?.competitors ?? [];
  const extractedAll = rawCompetitors
    .map(extractCompetitor)
    .filter((item): item is SportsCompetitor => item !== null);

  const competitors =
    league.sport === 'racing'
      ? extractedAll.slice(0, MAX_RACING_COMPETITORS)
      : extractedAll;

  const home = competitors.find((c) => c.homeAway === 'home');
  const away = competitors.find((c) => c.homeAway === 'away');

  let score: string | undefined;
  if (home && away) {
    if (state !== 'pre' && home.score !== undefined && away.score !== undefined) {
      score = `${home.name} ${home.score} x ${away.score} ${away.name}`;
    } else {
      score = `${home.name} x ${away.name}`;
    }
  } else if (competitors.length === 2) {
    const first = competitors[0]!;
    const second = competitors[1]!;
    if (first.score !== undefined && second.score !== undefined && state !== 'pre') {
      score = `${first.name} ${first.score} x ${second.score} ${second.name}`;
    } else {
      score = `${first.name} vs ${second.name}`;
    }
  }

  const name =
    readNonEmptyString(event.name) ??
    (home && away ? `${home.name} x ${away.name}` : readNonEmptyString(event.shortName) ?? league.label);
  const shortName = readNonEmptyString(event.shortName);
  const date = readNonEmptyString(competition?.date) ?? readNonEmptyString(event.date);
  const venue = readNonEmptyString(competition?.venue?.fullName);
  const link = extractEventLink(event.links);
  const id = readNonEmptyString(event.id);

  const searchTerms: string[] = [normalizeText(name)];
  if (shortName) searchTerms.push(normalizeText(shortName));
  const abbreviations: string[] = [];

  for (const comp of event.competitions ?? []) {
    for (const participant of comp.competitors ?? []) {
      const { terms, abbrev } = collectCompetitorTerms(participant);
      searchTerms.push(...terms);
      if (abbrev) abbreviations.push(abbrev);
    }
  }

  const summary: SportsEventSummary = {
    ...(id ? { id } : {}),
    name,
    ...(shortName ? { shortName } : {}),
    ...(date ? { date } : {}),
    status,
    ...(state ? { state } : {}),
    league: league.label,
    ...(score ? { score } : {}),
    ...(home ? { home } : {}),
    ...(away ? { away } : {}),
    competitors,
    ...(venue ? { venue } : {}),
    ...(link ? { link } : {}),
  };

  return {
    summary,
    searchTerms,
    abbreviations,
  };
}

function matchesTeam(parsed: ParsedEventWithIndex, normalizedTeam: string): boolean {
  if (parsed.abbreviations.includes(normalizedTeam)) return true;
  if (parsed.searchTerms.some((term) => term.includes(normalizedTeam))) return true;
  return false;
}

function prioritizeEvents(events: readonly SportsEventSummary[]): SportsEventSummary[] {
  const indexed = events.map((event, index) => ({ event, index }));
  indexed.sort((a, b) => {
    const aLive = a.event.state === 'in' ? 0 : 1;
    const bLive = b.event.state === 'in' ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return a.index - b.index;
  });
  return indexed.slice(0, MAX_EVENTS).map((entry) => entry.event);
}

function buildSources(
  events: readonly SportsEventSummary[],
  fallbackLeagues: readonly SportsLeague[],
): SourceLink[] {
  const seen = new Set<string>();
  const sources: SourceLink[] = [];

  for (const event of events) {
    if (sources.length >= MAX_SOURCES) break;
    if (isHttpUrl(event.link) && !seen.has(event.link)) {
      seen.add(event.link);
      sources.push({
        title: `ESPN — ${event.name}`,
        url: event.link,
      });
    }
  }

  if (sources.length === 0) {
    for (const league of fallbackLeagues) {
      if (sources.length >= MAX_SOURCES) break;
      const url = buildFallbackLeagueUrl(league);
      if (!seen.has(url)) {
        seen.add(url);
        sources.push({
          title: `ESPN — ${league.label}`,
          url,
        });
      }
    }
  }

  return sources;
}

function buildScoreboardUrl(league: SportsLeague, date?: string): string {
  const base = `https://site.api.espn.com/apis/site/v2/sports/${encodeURIComponent(league.sport)}/${encodeURIComponent(league.league)}/scoreboard`;
  return date ? `${base}?dates=${encodeURIComponent(date)}` : base;
}

async function fetchLeagueScoreboard(
  league: SportsLeague,
  date: string | undefined,
  ctx: ToolExecutionContext,
  nowMs: number,
): Promise<CachedScoreboard> {
  const url = buildScoreboardUrl(league, date);
  const cacheKey = `sports:${url}`;

  const cached = getCachedToolValue<CachedScoreboard>(cacheKey, nowMs);
  if (cached) return cached;

  const fetchImpl = ctx.fetchImpl ?? fetch;
  const timeoutMs = ctx.config.toolTimeoutMs > 0 ? ctx.config.toolTimeoutMs : 8_000;

  const response = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'ace-bot/1.0',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`ESPN respondeu HTTP ${response.status} para ${league.label}.`);
  }

  const body = (await response.json()) as unknown;
  const events: readonly EspnEvent[] =
    isRecord(body) && Array.isArray((body as EspnScoreboardResponse).events)
      ? ((body as EspnScoreboardResponse).events as readonly EspnEvent[])
      : [];

  const result: CachedScoreboard = {
    league,
    events,
  };

  setCachedToolValue(cacheKey, result, SCOREBOARD_CACHE_TTL_MS, nowMs);
  return result;
}

function formatFetchError(err: unknown): string {
  if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return 'Tempo esgotado ao consultar placares na ESPN.';
  }
  return 'Não foi possível consultar os placares na ESPN no momento.';
}

async function executeSports(
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
): Promise<ToolResult> {
  const nowMs = ctx.now?.() ?? Date.now();
  const leagueInput = readNonEmptyString(args['league']);
  const teamInput = readNonEmptyString(args['team']);
  const dateInput = readNonEmptyString(args['date']);

  const parsedDate = parseDateArg(dateInput, nowMs);
  if (!parsedDate.ok) {
    return {
      ok: false,
      error: parsedDate.error,
      externalData: true,
    };
  }
  const normalizedDate = parsedDate.value;
  const normalizedTeam = teamInput ? normalizeText(teamInput) : undefined;

  if (leagueInput) {
    const resolved = resolveLeague(leagueInput);
    if (!resolved) {
      return {
        ok: false,
        error:
          'Liga não reconhecida. Ligas suportadas: Brasileirão, Copa do Brasil, Libertadores, Sul-Americana, Champions League, Premier League, La Liga, NBA, NFL, F1 e UFC.',
        externalData: true,
      };
    }

    try {
      const scoreboard = await fetchLeagueScoreboard(resolved, normalizedDate, ctx, nowMs);
      const parsedEvents = scoreboard.events.map((event) =>
        parseEvent(event, resolved, normalizedTeam),
      );
      const filtered = normalizedTeam
        ? parsedEvents.filter((entry) => matchesTeam(entry, normalizedTeam))
        : parsedEvents;
      const finalEvents = prioritizeEvents(filtered.map((entry) => entry.summary));
      const sources = buildSources(finalEvents, [resolved]);

      return {
        ok: true,
        data: {
          league: resolved.label,
          ...(teamInput ? { team: teamInput } : {}),
          ...(normalizedDate ? { date: normalizedDate } : {}),
          events: finalEvents,
        },
        sources,
        externalData: true,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatFetchError(err),
        externalData: true,
      };
    }
  }

  if (normalizedTeam) {
    const settled = await Promise.allSettled(
      DEFAULT_TEAM_SEARCH_LEAGUES.map((league) =>
        fetchLeagueScoreboard(league, normalizedDate, ctx, nowMs),
      ),
    );

    const fulfilled: CachedScoreboard[] = [];
    let firstError: unknown;
    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        fulfilled.push(outcome.value);
      } else if (firstError === undefined) {
        firstError = outcome.reason;
      }
    }

    if (fulfilled.length === 0) {
      return {
        ok: false,
        error: formatFetchError(firstError),
        externalData: true,
      };
    }

    const seenEventKeys = new Set<string>();
    const matchedEvents: SportsEventSummary[] = [];
    const matchedLeagueLabels = new Set<string>();

    for (const scoreboard of fulfilled) {
      for (const rawEvent of scoreboard.events) {
        const parsed = parseEvent(rawEvent, scoreboard.league, normalizedTeam);
        if (!matchesTeam(parsed, normalizedTeam)) continue;
        const dedupeKey = parsed.summary.id
          ? `${scoreboard.league.sport}:${scoreboard.league.league}:${parsed.summary.id}`
          : `${scoreboard.league.league}:${parsed.summary.name}:${parsed.summary.date ?? ''}`;
        if (seenEventKeys.has(dedupeKey)) continue;
        seenEventKeys.add(dedupeKey);
        matchedEvents.push(parsed.summary);
        matchedLeagueLabels.add(scoreboard.league.label);
      }
    }

    const finalEvents = prioritizeEvents(matchedEvents);
    const matchedLeagueObjects = fulfilled
      .map((item) => item.league)
      .filter((league) => matchedLeagueLabels.has(league.label));
    const sources = buildSources(
      finalEvents,
      matchedLeagueObjects.length > 0 ? matchedLeagueObjects : [LEAGUES.brasileirao],
    );
    const leagueLabel =
      matchedLeagueLabels.size > 0
        ? Array.from(matchedLeagueLabels).join(', ')
        : 'Múltiplas ligas';

    return {
      ok: true,
      data: {
        league: leagueLabel,
        team: teamInput,
        ...(normalizedDate ? { date: normalizedDate } : {}),
        events: finalEvents,
      },
      sources,
      externalData: true,
    };
  }

  // Sem liga e sem time: padrão para Brasileirão Série A.
  const defaultLeague = LEAGUES.brasileirao;
  try {
    const scoreboard = await fetchLeagueScoreboard(defaultLeague, normalizedDate, ctx, nowMs);
    const parsedEvents = scoreboard.events.map((event) => parseEvent(event, defaultLeague));
    const finalEvents = prioritizeEvents(parsedEvents.map((entry) => entry.summary));
    const sources = buildSources(finalEvents, [defaultLeague]);

    return {
      ok: true,
      data: {
        league: defaultLeague.label,
        ...(normalizedDate ? { date: normalizedDate } : {}),
        events: finalEvents,
      },
      sources,
      externalData: true,
    };
  } catch (err) {
    return {
      ok: false,
      error: formatFetchError(err),
      externalData: true,
    };
  }
}

export const sportsTool: ToolDefinition = {
  name: 'sports',
  schema: {
    type: 'function',
    function: {
      name: 'sports',
      description:
        'Consulta placares, jogos ao vivo, resultados e agenda de esportes na ESPN (Brasileirão, Copa do Brasil, Libertadores, Sul-Americana, Champions League, Premier League, La Liga, NBA, NFL, F1 e UFC).',
      parameters: {
        type: 'object',
        properties: {
          league: {
            type: 'string',
            description:
              'Liga ou campeonato (ex.: "brasileirao", "copa do brasil", "libertadores", "sul-americana", "champions", "premier league", "la liga", "nba", "nfl", "f1", "ufc"). Opcional se team for informado.',
          },
          team: {
            type: 'string',
            description:
              'Nome do time, piloto ou lutador para filtrar os eventos (ex.: "Flamengo", "Lakers", "Real Madrid"). Opcional.',
          },
          date: {
            type: 'string',
            description:
              'Data opcional no formato YYYY-MM-DD ou YYYYMMDD (ex.: "2026-05-01"). Omita para buscar a rodada ou jogos atuais.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  execute: executeSports,
};
