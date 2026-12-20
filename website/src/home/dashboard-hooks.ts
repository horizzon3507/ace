import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EMPTY_PENDING_NEWBIES, EMPTY_RESOURCES, mapApiConfigToGuild, normalizeAiRuntime,
  normalizeAuthState, normalizeGuildMemos, normalizeGuildResources, normalizePendingNewbies,
  type AiRuntimeInfo, type AuthState, type DashboardGuildSummary, type GuildChannel,
  type GuildConfigApiResponse, type GuildResources, type GuildRole, type GuildSettings,
  type PendingNewbiesInfo,
} from "@/home/dashboard-model";

export function useDashboardAuth() {
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    apiReachable: false,
    configured: false,
    authenticated: false,
    redirectUri: `${window.location.origin}/api/auth/callback`,
    bot: null,
    user: null,
    guilds: [],
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch("/api/me", { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("API unavailable");
        return normalizeAuthState(await res.json(), window.location.origin);
      })
      .then((data) => {
        if (!active) return;
        setAuth(data);
      })
      .catch(() => {
        if (!active) return;
        setAuth((prev) => ({
          ...prev,
          loading: false,
          apiReachable: false,
        }));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return { auth, setAuth };
}

export type ToastNotice = {
  readonly message: string;
  readonly tone: "ok" | "error";
};
export type LogsTestFeedback = {
  readonly tone: "ok" | "error";
  readonly text: string;
};

export function useToast() {
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const showToast = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    setNotice({ message, tone });
    setNoticeVisible(true);
  }, []);

  useEffect(() => {
    if (!notice || !noticeVisible) return;
    let timer: number;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden) {
        timer = window.setTimeout(() => setNoticeVisible(false), notice.tone === "error" ? 6000 : 2800);
      }
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [notice, noticeVisible]);

  return { notice, setNotice, noticeVisible, setNoticeVisible, showToast };
}

export function useMinuteNow(active: boolean, initial: number, key: string): number {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [active, key]);
  return now;
}

export type ChannelChoiceMap = ReadonlyMap<string, GuildChannel & { reason?: string }>;
export type RoleChoiceMap = ReadonlyMap<string, GuildRole & { reason?: string }>;

export function useResourceMaps(activeResources: GuildResources) {
  const channelMap: ChannelChoiceMap = useMemo(() => {
    const map = new Map<string, GuildChannel & { reason?: string }>();
    for (const ch of activeResources.unavailableChannels ?? []) {
      map.set(ch.id, { ...ch, reason: "Sem texto" });
    }
    for (const ch of activeResources.channels) map.set(ch.id, ch);
    return map;
  }, [activeResources]);

  const roleMap: RoleChoiceMap = useMemo(() => {
    const map = new Map<string, GuildRole & { reason?: string }>();
    for (const role of activeResources.unavailableRoles ?? []) {
      map.set(role.id, { ...role, reason: role.managed ? "Gerenciado" : "Padrão" });
    }
    for (const role of activeResources.roles) map.set(role.id, role);
    return map;
  }, [activeResources]);

  const formatChannelLabel = useCallback(
    (id: string): string => {
      const found = channelMap.get(id);
      if (found) return `#${found.name}`;
      return id.startsWith("#") ? id : `#${id}`;
    },
    [channelMap],
  );

  const formatRoleLabel = useCallback(
    (id: string): string => {
      const found = roleMap.get(id);
      if (found) return `@${found.name}`;
      return id.startsWith("@") ? id : `@${id}`;
    },
    [roleMap],
  );

  return { channelMap, roleMap, formatChannelLabel, formatRoleLabel };
}

export function useGuildConfig({
  isLive,
  selectedId,
  guilds,
  onFetchStart,
  onConfigLoaded,
}: {
  readonly isLive: boolean;
  readonly selectedId: string | null;
  readonly guilds: readonly DashboardGuildSummary[];
  readonly onFetchStart: () => void;
  readonly onConfigLoaded: (loaded: GuildSettings) => void;
}) {
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [guildResources, setGuildResources] = useState<GuildResources>(EMPTY_RESOURCES);
  const [resourcesUnavailable, setResourcesUnavailable] = useState(false);
  const [pendingNewbies, setPendingNewbies] = useState<PendingNewbiesInfo>(EMPTY_PENDING_NEWBIES);
  const [guildMemos, setGuildMemos] = useState<readonly string[]>([]);
  const [aiRuntime, setAiRuntime] = useState<AiRuntimeInfo | null>(null);
  const callbacksRef = useRef({ onFetchStart, onConfigLoaded });
  callbacksRef.current = { onFetchStart, onConfigLoaded };

  useEffect(() => {
    if (!isLive || !selectedId) return;
    const guildMeta = guilds.find((g) => g.id === selectedId);
    if (!guildMeta || !guildMeta.botPresent) return;

    let active = true;
    const controller = new AbortController();
    setConfigLoading(true);
    setConfigError(null);
    callbacksRef.current.onFetchStart();

    const fetchConfig = fetch(`/api/guilds/${selectedId}/config`, {
      credentials: "include",
      signal: controller.signal,
    }).then(async (res) => {
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error || `Erro HTTP ${res.status}`);
      }
      return (await res.json()) as GuildConfigApiResponse;
    });

    const fetchResources = fetch(`/api/guilds/${selectedId}/resources`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const parsed: unknown = await res.json();
        return normalizeGuildResources(parsed);
      })
      .catch(() => null);

    Promise.all([fetchConfig, fetchResources])
      .then(([data, resources]) => {
        if (!active) return;
        const loaded = mapApiConfigToGuild(guildMeta, data);
        callbacksRef.current.onConfigLoaded(loaded);
        setGuildResources(resources ?? EMPTY_RESOURCES);
        setResourcesUnavailable(!resources);
        setPendingNewbies(normalizePendingNewbies(data?.pendingNewbies));
        setGuildMemos(normalizeGuildMemos(data?.guildMemos));
        setAiRuntime(normalizeAiRuntime(data?.aiRuntime));
        setConfigLoading(false);
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return;
        setConfigLoading(false);
        const detail = error instanceof Error && error.message && !/fetch|network/i.test(error.message)
          ? error.message
          : null;
        setConfigError(
          detail ?? `Não foi possível carregar as configurações de ${guildMeta.name}. Verifique se o bot está rodando e tente novamente.`,
        );
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isLive, selectedId, guilds, reloadKey]);

  const reloadConfig = useCallback(() => setReloadKey((n) => n + 1), []);

  return {
    configLoading,
    configError,
    reloadConfig,
    guildResources,
    resourcesUnavailable,
    pendingNewbies,
    setPendingNewbies,
    guildMemos,
    setGuildMemos,
    aiRuntime,
    setAiRuntime,
  };
}
