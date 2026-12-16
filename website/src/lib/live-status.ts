import { useEffect, useState } from "react";

export type LiveBotAiModels = {
  readonly ultraFast: string;
  readonly fast: string;
  readonly agent: string;
  readonly deep: string;
  readonly fallback: string;
  readonly classifier: string;
};

export type LiveBotAiStatus = {
  readonly enabled: boolean;
  readonly accountsCount: number;
  readonly providers?: string;
  readonly classifierEnabled: boolean;
  readonly models: LiveBotAiModels;
};

export type LiveBotStatus = {
  readonly online: boolean;
  readonly version: string;
  readonly uptimeSec: number;
  readonly guilds: number;
  readonly ping: number | null;
  readonly commandsCount: number;
  readonly ai?: LiveBotAiStatus;
};

const CACHE_TTL_MS = 60_000;

let cachedStatus: LiveBotStatus | null = null;
let cachedAt = 0;
let inFlightRequest: Promise<LiveBotStatus | null> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseAiStatus(raw: unknown): LiveBotAiStatus | undefined {
  if (!isRecord(raw) || !isRecord(raw.models)) return undefined;
  const models = raw.models;
  if (
    typeof raw.enabled !== "boolean" ||
    typeof models.ultraFast !== "string" ||
    typeof models.fast !== "string" ||
    typeof models.deep !== "string" ||
    typeof models.classifier !== "string"
  ) {
    return undefined;
  }

  return {
    enabled: raw.enabled,
    accountsCount:
      typeof raw.accountsCount === "number" && Number.isFinite(raw.accountsCount)
        ? Math.max(0, Math.trunc(raw.accountsCount))
        : 0,
    ...(typeof raw.providers === "string" && raw.providers.length > 0
      ? { providers: raw.providers }
      : {}),
    classifierEnabled: Boolean(raw.classifierEnabled),
    models: {
      ultraFast: models.ultraFast,
      fast: models.fast,
      agent: typeof models.agent === "string" ? models.agent : "",
      deep: models.deep,
      fallback: typeof models.fallback === "string" ? models.fallback : "",
      classifier: models.classifier,
    },
  };
}

function parseLiveBotStatus(raw: unknown): LiveBotStatus | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.online !== "boolean" || typeof raw.guilds !== "number") {
    return null;
  }

  return {
    online: raw.online,
    version: typeof raw.version === "string" ? raw.version : "",
    uptimeSec:
      typeof raw.uptimeSec === "number" && Number.isFinite(raw.uptimeSec)
        ? Math.max(0, Math.trunc(raw.uptimeSec))
        : 0,
    guilds: Number.isFinite(raw.guilds) ? Math.max(0, Math.trunc(raw.guilds)) : 0,
    ping:
      typeof raw.ping === "number" && Number.isFinite(raw.ping) && raw.ping >= 0
        ? Math.round(raw.ping)
        : null,
    commandsCount:
      typeof raw.commandsCount === "number" && Number.isFinite(raw.commandsCount)
        ? Math.max(0, Math.trunc(raw.commandsCount))
        : 0,
    ai: parseAiStatus(raw.ai),
  };
}

function hasFreshCache(): boolean {
  return cachedAt > 0 && Date.now() - cachedAt < CACHE_TTL_MS;
}

async function fetchLiveBotStatus(): Promise<LiveBotStatus | null> {
  if (hasFreshCache()) {
    return cachedStatus;
  }
  if (inFlightRequest) {
    return inFlightRequest;
  }

  inFlightRequest = (async () => {
    try {
      const response = await fetch("/api/status", {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        return null;
      }
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.toLowerCase().includes("application/json")) {
        return null;
      }
      const payload: unknown = await response.json();
      return parseLiveBotStatus(payload);
    } catch {
      return null;
    }
  })()
    .then((result) => {
      cachedStatus = result;
      cachedAt = Date.now();
      return result;
    })
    .finally(() => {
      inFlightRequest = null;
    });

  return inFlightRequest;
}

export function useLiveBotStatus(): LiveBotStatus | null {
  const [status, setStatus] = useState<LiveBotStatus | null>(() =>
    hasFreshCache() ? cachedStatus : null,
  );

  useEffect(() => {
    if (hasFreshCache()) {
      setStatus(cachedStatus);
      return;
    }

    let active = true;
    void fetchLiveBotStatus().then((next) => {
      if (active) {
        setStatus(next);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  return status;
}
