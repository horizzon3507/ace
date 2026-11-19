import { getCachedToolValue, setCachedToolValue } from '../state.js';
import type { ToolDefinition, ToolExecutionContext, ToolResult } from '../types.js';

const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_SOURCE = {
  title: 'Open-Meteo',
  url: 'https://open-meteo.com/',
} as const;

const GEOCODING_CACHE_TTL_MS = 86_400_000;
const FORECAST_CACHE_TTL_MS = 600_000;
const MIN_FORECAST_DAYS = 1;
const MAX_FORECAST_DAYS = 7;
const DEFAULT_FORECAST_DAYS = 3;

const DIACRITICS_RE = /[\u0300-\u036f]/g;

type KnownCityEntry = {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly country: string;
  readonly admin1: string;
  readonly timezone: string;
};

const KNOWN_CITIES: Readonly<Record<string, KnownCityEntry>> = Object.freeze({
  'sao paulo': { name: 'São Paulo', latitude: -23.5505, longitude: -46.6333, country: 'Brasil', admin1: 'São Paulo', timezone: 'America/Sao_Paulo' },
  sp: { name: 'São Paulo', latitude: -23.5505, longitude: -46.6333, country: 'Brasil', admin1: 'São Paulo', timezone: 'America/Sao_Paulo' },
  'rio de janeiro': { name: 'Rio de Janeiro', latitude: -22.9068, longitude: -43.1729, country: 'Brasil', admin1: 'Rio de Janeiro', timezone: 'America/Sao_Paulo' },
  rj: { name: 'Rio de Janeiro', latitude: -22.9068, longitude: -43.1729, country: 'Brasil', admin1: 'Rio de Janeiro', timezone: 'America/Sao_Paulo' },
  rio: { name: 'Rio de Janeiro', latitude: -22.9068, longitude: -43.1729, country: 'Brasil', admin1: 'Rio de Janeiro', timezone: 'America/Sao_Paulo' },
  curitiba: { name: 'Curitiba', latitude: -25.4284, longitude: -49.2733, country: 'Brasil', admin1: 'Paraná', timezone: 'America/Sao_Paulo' },
  'belo horizonte': { name: 'Belo Horizonte', latitude: -19.9167, longitude: -43.9345, country: 'Brasil', admin1: 'Minas Gerais', timezone: 'America/Sao_Paulo' },
  bh: { name: 'Belo Horizonte', latitude: -19.9167, longitude: -43.9345, country: 'Brasil', admin1: 'Minas Gerais', timezone: 'America/Sao_Paulo' },
  brasilia: { name: 'Brasília', latitude: -15.7939, longitude: -47.8828, country: 'Brasil', admin1: 'Distrito Federal', timezone: 'America/Sao_Paulo' },
  salvador: { name: 'Salvador', latitude: -12.9714, longitude: -38.5014, country: 'Brasil', admin1: 'Bahia', timezone: 'America/Bahia' },
  fortaleza: { name: 'Fortaleza', latitude: -3.7172, longitude: -38.5433, country: 'Brasil', admin1: 'Ceará', timezone: 'America/Fortaleza' },
  recife: { name: 'Recife', latitude: -8.0476, longitude: -34.877, country: 'Brasil', admin1: 'Pernambuco', timezone: 'America/Recife' },
  'porto alegre': { name: 'Porto Alegre', latitude: -30.0346, longitude: -51.2177, country: 'Brasil', admin1: 'Rio Grande do Sul', timezone: 'America/Sao_Paulo' },
  poa: { name: 'Porto Alegre', latitude: -30.0346, longitude: -51.2177, country: 'Brasil', admin1: 'Rio Grande do Sul', timezone: 'America/Sao_Paulo' },
  manaus: { name: 'Manaus', latitude: -3.119, longitude: -60.0217, country: 'Brasil', admin1: 'Amazonas', timezone: 'America/Manaus' },
  belem: { name: 'Belém', latitude: -1.4558, longitude: -48.4902, country: 'Brasil', admin1: 'Pará', timezone: 'America/Belem' },
  goiania: { name: 'Goiânia', latitude: -16.6869, longitude: -49.2648, country: 'Brasil', admin1: 'Goiás', timezone: 'America/Sao_Paulo' },
  florianopolis: { name: 'Florianópolis', latitude: -27.5954, longitude: -48.548, country: 'Brasil', admin1: 'Santa Catarina', timezone: 'America/Sao_Paulo' },
  floripa: { name: 'Florianópolis', latitude: -27.5954, longitude: -48.548, country: 'Brasil', admin1: 'Santa Catarina', timezone: 'America/Sao_Paulo' },
  vitoria: { name: 'Vitória', latitude: -20.3155, longitude: -40.3128, country: 'Brasil', admin1: 'Espírito Santo', timezone: 'America/Sao_Paulo' },
  campinas: { name: 'Campinas', latitude: -22.9056, longitude: -47.0608, country: 'Brasil', admin1: 'São Paulo', timezone: 'America/Sao_Paulo' },
  natal: { name: 'Natal', latitude: -5.7945, longitude: -35.211, country: 'Brasil', admin1: 'Rio Grande do Norte', timezone: 'America/Fortaleza' },
  'joao pessoa': { name: 'João Pessoa', latitude: -7.1195, longitude: -34.845, country: 'Brasil', admin1: 'Paraíba', timezone: 'America/Fortaleza' },
  maceio: { name: 'Maceió', latitude: -9.6658, longitude: -35.7353, country: 'Brasil', admin1: 'Alagoas', timezone: 'America/Maceio' },
  aracaju: { name: 'Aracaju', latitude: -10.9472, longitude: -37.0731, country: 'Brasil', admin1: 'Sergipe', timezone: 'America/Maceio' },
  teresina: { name: 'Teresina', latitude: -5.0892, longitude: -42.8019, country: 'Brasil', admin1: 'Piauí', timezone: 'America/Fortaleza' },
  'sao luis': { name: 'São Luís', latitude: -2.5307, longitude: -44.3068, country: 'Brasil', admin1: 'Maranhão', timezone: 'America/Fortaleza' },
  cuiaba: { name: 'Cuiabá', latitude: -15.6014, longitude: -56.0979, country: 'Brasil', admin1: 'Mato Grosso', timezone: 'America/Cuiaba' },
  'campo grande': { name: 'Campo Grande', latitude: -20.4697, longitude: -54.6201, country: 'Brasil', admin1: 'Mato Grosso do Sul', timezone: 'America/Campo_Grande' },
  joinville: { name: 'Joinville', latitude: -26.3045, longitude: -48.8487, country: 'Brasil', admin1: 'Santa Catarina', timezone: 'America/Sao_Paulo' },
  londrina: { name: 'Londrina', latitude: -23.3045, longitude: -51.1696, country: 'Brasil', admin1: 'Paraná', timezone: 'America/Sao_Paulo' },
  santos: { name: 'Santos', latitude: -23.9608, longitude: -46.3336, country: 'Brasil', admin1: 'São Paulo', timezone: 'America/Sao_Paulo' },
  lisboa: { name: 'Lisboa', latitude: 38.7223, longitude: -9.1393, country: 'Portugal', admin1: 'Lisboa', timezone: 'Europe/Lisbon' },
  porto: { name: 'Porto', latitude: 41.1579, longitude: -8.6291, country: 'Portugal', admin1: 'Porto', timezone: 'Europe/Lisbon' },
  'nova york': { name: 'Nova York', latitude: 40.7128, longitude: -74.006, country: 'Estados Unidos', admin1: 'New York', timezone: 'America/New_York' },
  'new york': { name: 'New York', latitude: 40.7128, longitude: -74.006, country: 'Estados Unidos', admin1: 'New York', timezone: 'America/New_York' },
  miami: { name: 'Miami', latitude: 25.7617, longitude: -80.1918, country: 'Estados Unidos', admin1: 'Florida', timezone: 'America/New_York' },
  londres: { name: 'Londres', latitude: 51.5074, longitude: -0.1278, country: 'Reino Unido', admin1: 'England', timezone: 'Europe/London' },
  london: { name: 'London', latitude: 51.5074, longitude: -0.1278, country: 'Reino Unido', admin1: 'England', timezone: 'Europe/London' },
  paris: { name: 'Paris', latitude: 48.8566, longitude: 2.3522, country: 'França', admin1: 'Île-de-France', timezone: 'Europe/Paris' },
  toquio: { name: 'Tóquio', latitude: 35.6762, longitude: 139.6503, country: 'Japão', admin1: 'Tokyo', timezone: 'Asia/Tokyo' },
  tokyo: { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, country: 'Japão', admin1: 'Tokyo', timezone: 'Asia/Tokyo' },
  'buenos aires': { name: 'Buenos Aires', latitude: -34.6037, longitude: -58.3816, country: 'Argentina', admin1: 'Buenos Aires', timezone: 'America/Argentina/Buenos_Aires' },
});

export function resolveKnownCity(location: string): KnownCityEntry | null {
  const key = location
    .trim()
    .normalize('NFD')
    .replace(DIACRITICS_RE, '')
    .toLowerCase()
    .replace(/,\s*(?:br|brasil|brazil|pt|portugal)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return KNOWN_CITIES[key] ?? null;
}

type GeocodingApiResult = {
  readonly name?: unknown;
  readonly latitude?: unknown;
  readonly longitude?: unknown;
  readonly country?: unknown;
  readonly admin1?: unknown;
  readonly timezone?: unknown;
};

type GeocodingApiResponse = {
  readonly results?: readonly GeocodingApiResult[];
};

type ForecastCurrentApi = {
  readonly time?: unknown;
  readonly temperature_2m?: unknown;
  readonly apparent_temperature?: unknown;
  readonly relative_humidity_2m?: unknown;
  readonly precipitation?: unknown;
  readonly weather_code?: unknown;
  readonly wind_speed_10m?: unknown;
};

type ForecastDailyApi = {
  readonly time?: readonly unknown[];
  readonly weather_code?: readonly unknown[];
  readonly temperature_2m_max?: readonly unknown[];
  readonly temperature_2m_min?: readonly unknown[];
  readonly precipitation_probability_max?: readonly unknown[];
};

type ForecastApiResponse = {
  readonly timezone?: unknown;
  readonly current?: ForecastCurrentApi;
  readonly daily?: ForecastDailyApi;
};

type CachedLocation = {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly country: string | null;
  readonly admin1: string | null;
  readonly timezone: string | null;
};

export type WeatherCurrent = {
  readonly time: string | null;
  readonly temperatureC: number | null;
  readonly apparentTemperatureC: number | null;
  readonly relativeHumidityPercent: number | null;
  readonly precipitationMm: number | null;
  readonly windSpeedKmh: number | null;
  readonly weatherCode: number | null;
  readonly condition: string;
};

export type WeatherDailyItem = {
  readonly date: string;
  readonly weatherCode: number | null;
  readonly condition: string;
  readonly temperatureMaxC: number | null;
  readonly temperatureMinC: number | null;
  readonly precipitationProbabilityMaxPercent: number | null;
};

type CachedForecast = {
  readonly timezone: string | null;
  readonly current: WeatherCurrent;
  readonly daily: readonly WeatherDailyItem[];
};

export type WeatherToolData = {
  readonly location: string;
  readonly country: string | null;
  readonly admin1: string | null;
  readonly timezone: string;
  readonly current: WeatherCurrent;
  readonly daily: readonly WeatherDailyItem[];
};

const WMO_DESCRIPTIONS: Readonly<Record<number, string>> = {
  0: 'Céu limpo',
  1: 'Poucas nuvens',
  2: 'Parcialmente nublado',
  3: 'Nublado',
  45: 'Nevoeiro',
  48: 'Nevoeiro com geada',
  51: 'Garoa fraca',
  53: 'Garoa moderada',
  55: 'Garoa intensa',
  56: 'Garoa congelante fraca',
  57: 'Garoa congelante intensa',
  61: 'Chuva fraca',
  63: 'Chuva moderada',
  65: 'Chuva forte',
  66: 'Chuva congelante fraca',
  67: 'Chuva congelante forte',
  71: 'Neve fraca',
  73: 'Neve moderada',
  75: 'Neve forte',
  77: 'Grãos de neve',
  80: 'Pancadas de chuva fracas',
  81: 'Pancadas de chuva moderadas',
  82: 'Pancadas de chuva fortes',
  85: 'Pancadas de neve fracas',
  86: 'Pancadas de neve fortes',
  95: 'Tempestade',
  96: 'Tempestade com granizo fraco',
  99: 'Tempestade com granizo forte',
};

export function describeWmoCode(code: number): string {
  if (!Number.isFinite(code)) {
    return 'Condição desconhecida';
  }
  const normalized = Math.trunc(code);
  const exact = WMO_DESCRIPTIONS[normalized];
  if (exact) {
    return exact;
  }
  if (normalized >= 1 && normalized <= 3) {
    return 'Parcialmente nublado';
  }
  if (normalized >= 51 && normalized <= 57) {
    return 'Garoa';
  }
  if (normalized >= 61 && normalized <= 67) {
    return 'Chuva';
  }
  if (normalized >= 71 && normalized <= 77) {
    return 'Neve';
  }
  if (normalized >= 80 && normalized <= 82) {
    return 'Pancadas de chuva';
  }
  if (normalized >= 85 && normalized <= 86) {
    return 'Pancadas de neve';
  }
  if (normalized >= 95 && normalized <= 99) {
    return 'Tempestade';
  }
  return 'Condição desconhecida';
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseForecastDays(raw: unknown): number {
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : Number.NaN;

  if (!Number.isFinite(parsed)) {
    return DEFAULT_FORECAST_DAYS;
  }
  return Math.min(MAX_FORECAST_DAYS, Math.max(MIN_FORECAST_DAYS, Math.round(parsed)));
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return error.name === 'TimeoutError' || error.name === 'AbortError';
}

async function fetchJson<T>(url: string, ctx: ToolExecutionContext): Promise<T> {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(ctx.config.toolTimeoutMs),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

async function resolveLocation(
  location: string,
  ctx: ToolExecutionContext,
): Promise<CachedLocation | null> {
  if (!ctx.fetchImpl) {
    const known = resolveKnownCity(location);
    if (known) {
      return known;
    }
  }

  const now = ctx.now?.();
  const cacheKey = `weather:geo:${location.trim().toLowerCase()}`;
  const cached = getCachedToolValue<CachedLocation>(cacheKey, now);
  if (cached) {
    return cached;
  }

  const url = `${GEOCODING_ENDPOINT}?name=${encodeURIComponent(location)}&count=1&language=pt&format=json`;
  const payload = await fetchJson<GeocodingApiResponse>(url, ctx);
  const first = Array.isArray(payload.results) ? payload.results[0] : undefined;
  if (!first) {
    return null;
  }

  const name = asNonEmptyString(first.name);
  const latitude = asFiniteNumber(first.latitude);
  const longitude = asFiniteNumber(first.longitude);
  if (!name || latitude === null || longitude === null) {
    return null;
  }

  const resolved: CachedLocation = {
    name,
    latitude,
    longitude,
    country: asNonEmptyString(first.country),
    admin1: asNonEmptyString(first.admin1),
    timezone: asNonEmptyString(first.timezone),
  };

  setCachedToolValue(cacheKey, resolved, GEOCODING_CACHE_TTL_MS, now);
  return resolved;
}

function parseForecastPayload(payload: ForecastApiResponse, days: number): CachedForecast | null {
  if (!payload.current || typeof payload.current !== 'object') {
    return null;
  }

  const currentCode = asFiniteNumber(payload.current.weather_code);
  const current: WeatherCurrent = {
    time: asNonEmptyString(payload.current.time),
    temperatureC: asFiniteNumber(payload.current.temperature_2m),
    apparentTemperatureC: asFiniteNumber(payload.current.apparent_temperature),
    relativeHumidityPercent: asFiniteNumber(payload.current.relative_humidity_2m),
    precipitationMm: asFiniteNumber(payload.current.precipitation),
    windSpeedKmh: asFiniteNumber(payload.current.wind_speed_10m),
    weatherCode: currentCode,
    condition: currentCode !== null ? describeWmoCode(currentCode) : 'Condição desconhecida',
  };

  const daily: WeatherDailyItem[] = [];
  const rawDaily = payload.daily;
  if (rawDaily && Array.isArray(rawDaily.time)) {
    const count = Math.min(rawDaily.time.length, days);
    for (let i = 0; i < count; i += 1) {
      const date = asNonEmptyString(rawDaily.time[i]);
      if (!date) {
        continue;
      }
      const code = Array.isArray(rawDaily.weather_code)
        ? asFiniteNumber(rawDaily.weather_code[i])
        : null;
      daily.push({
        date,
        weatherCode: code,
        condition: code !== null ? describeWmoCode(code) : 'Condição desconhecida',
        temperatureMaxC: Array.isArray(rawDaily.temperature_2m_max)
          ? asFiniteNumber(rawDaily.temperature_2m_max[i])
          : null,
        temperatureMinC: Array.isArray(rawDaily.temperature_2m_min)
          ? asFiniteNumber(rawDaily.temperature_2m_min[i])
          : null,
        precipitationProbabilityMaxPercent: Array.isArray(rawDaily.precipitation_probability_max)
          ? asFiniteNumber(rawDaily.precipitation_probability_max[i])
          : null,
      });
    }
  }

  return {
    timezone: asNonEmptyString(payload.timezone),
    current,
    daily,
  };
}

async function fetchForecast(
  location: CachedLocation,
  days: number,
  ctx: ToolExecutionContext,
): Promise<CachedForecast | null> {
  const now = ctx.now?.();
  const cacheKey = `weather:forecast:${location.latitude}:${location.longitude}:${days}`;
  const cached = getCachedToolValue<CachedForecast>(cacheKey, now);
  if (cached) {
    return cached;
  }

  const url =
    `${FORECAST_ENDPOINT}?latitude=${encodeURIComponent(String(location.latitude))}` +
    `&longitude=${encodeURIComponent(String(location.longitude))}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    `&timezone=auto&forecast_days=${days}`;
  const payload = await fetchJson<ForecastApiResponse>(url, ctx);
  const parsed = parseForecastPayload(payload, days);
  if (!parsed) {
    return null;
  }

  setCachedToolValue(cacheKey, parsed, FORECAST_CACHE_TTL_MS, now);
  return parsed;
}

export const weatherTool: ToolDefinition = {
  name: 'weather',
  schema: {
    type: 'function',
    function: {
      name: 'weather',
      description: 'Clima atual e previsão para uma cidade.',
      parameters: {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'Cidade ou localidade (ex.: "São Paulo", "Curitiba").',
          },
          days: {
            type: 'integer',
            description: 'Dias de previsão (1-7, padrão 3).',
            minimum: MIN_FORECAST_DAYS,
            maximum: MAX_FORECAST_DAYS,
          },
        },
        required: ['location'],
        additionalProperties: false,
      },
    },
  },
  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const locationQuery = asNonEmptyString(args.location);
    if (!locationQuery) {
      return {
        ok: false,
        error: 'Informe uma cidade ou localidade para consultar o clima.',
      };
    }

    const days = parseForecastDays(args.days);

    let resolved: CachedLocation | null;
    try {
      resolved = await resolveLocation(locationQuery, ctx);
    } catch (error) {
      return {
        ok: false,
        error: isTimeoutError(error)
          ? 'O serviço de clima demorou demais para responder.'
          : 'Não consegui buscar essa localidade no serviço de clima agora.',
      };
    }

    if (!resolved) {
      return {
        ok: false,
        error: `Não encontrei a localidade "${locationQuery}".`,
      };
    }

    let forecast: CachedForecast | null;
    try {
      forecast = await fetchForecast(resolved, days, ctx);
    } catch (error) {
      return {
        ok: false,
        error: isTimeoutError(error)
          ? 'O serviço de clima demorou demais para responder.'
          : 'Não consegui consultar a previsão do tempo agora.',
      };
    }

    if (!forecast) {
      return {
        ok: false,
        error: 'O serviço de clima retornou dados incompletos.',
      };
    }

    const data: WeatherToolData = {
      location: resolved.name,
      country: resolved.country,
      admin1: resolved.admin1,
      timezone: forecast.timezone ?? resolved.timezone ?? 'UTC',
      current: forecast.current,
      daily: forecast.daily,
    };

    return {
      ok: true,
      data,
      sources: [OPEN_METEO_SOURCE],
      externalData: true,
    };
  },
};
