import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { ChevronRight, Delete, Renew, Send } from "@/brand/ace-icons";
import {
  AceAccordion,
  AceAccordionContent,
  AceAccordionItem,
  AceAccordionTrigger,
  AceAvatar,
  AceBadge,
  AceButton,
  AceCard,
  AceCardContent,
  AceCardDescription,
  AceCardFooter,
  AceCardHeader,
  AceCardTitle,
  AceChip,
  AceFieldDescription,
  AceFieldGroup,
  AceFieldLabel,
  AceIcon,
  AceInput,
  AceSegmented,
  AceSegmentedItem,
  AceSeparator,
  AceSwitch,
} from "@/brand/ace-ui";
import type { DashboardHeaderSession } from "@/lib/dashboard-session";
import {
  DashboardNavigation, dashboardRoute, guildHref, sections, useDraftGuard,
} from "@/home/dashboard-navigation";
import { ResourceChoices } from "@/home/resource-choices";
import { DashboardOverview } from "@/home/dashboard-overview";
import { DashboardContentSkeleton, DashboardSkeleton } from "@/home/page-skeleton";
import { AceIdleSvg } from "@/home/ace-studio";
import type { RouteGuard } from "@/lib/router";
import { ACE_META } from "@/data/ace";
import {
  AUTOROLE_META, DEFAULT_GUILDS, DURATION_PRESETS, EMPTY_PENDING_NEWBIES, EMPTY_RESOURCES, ID_RE,
  LOG_CATEGORIES, MAX_REACTION_ROLE_ENTRIES, MAX_REACTION_ROLE_MESSAGES, PREVIEW_AI_RUNTIME,
  PREVIEW_MEMOS, PREVIEW_RESOURCES, STORAGE_KEY,
  formatRemainingMs, isVoiceChannelType, loadSavedGuilds, mapApiConfigToGuild, parseDurationToMs,
  readAuthErrorFromHash, validateDraft,
  type AiRuntimeInfo, type AuthState, type AutoroleCategory, type DashboardBotInfo,
  type DashboardGuildSummary, type DashboardUser, type GuildAiStyle, type GuildChannel,
  type GuildConfigApiResponse, type GuildResources, type GuildRole, type GuildSettings,
  type LogCategory, type NewbieTarget, type PendingNewbiesInfo,
} from "@/home/dashboard-model";

type DashboardPageProps = {
  readonly hash: string;
  readonly guard: RefObject<RouteGuard | null>;
  readonly onSessionChange?: (session: DashboardHeaderSession | null) => void;
};

function DashboardFrame({ children }: { readonly children: ReactNode }) {
  return <main id="conteudo" tabIndex={-1} className="dash-frame">{children}</main>;
}

export function DashboardPage({ hash, guard, onSessionChange }: DashboardPageProps) {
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
  const authError = readAuthErrorFromHash(hash);
  const [savedGuilds, setSavedGuilds] = useState<GuildSettings[]>(() =>
    loadSavedGuilds(),
  );
  const isLive = auth.authenticated;
  const previewMode = import.meta.env.DEV && !isLive;
  const { server, section: activeSection } = dashboardRoute(hash);
  const queueRef = useRef<HTMLDivElement>(null);
  const selectableGuilds = isLive
    ? auth.guilds.filter((guild) => guild.botPresent)
    : savedGuilds.map(({ id, name }) => ({ id, name, iconUrl: null }));
  const liveGuildsWithoutBot = auth.guilds.filter((guild) => !guild.botPresent);
  const activeGuildMeta = !server && !authError && !isLive
    ? selectableGuilds[0]
    : selectableGuilds.find((g) => g.id === server);
  const selectedId = activeGuildMeta?.id ?? null;
  const [serverSearch, setServerSearch] = useState("");
  const [previewStart] = useState(Date.now);
  const [now, setNow] = useState(previewStart);
  const [draft, setDraft] = useState<GuildSettings>(() => savedGuilds[0]!);
  const [guildResources, setGuildResources] = useState<GuildResources>(EMPTY_RESOURCES);
  const [resourcesUnavailable, setResourcesUnavailable] = useState(false);
  const [pendingNewbies, setPendingNewbies] = useState<PendingNewbiesInfo>(EMPTY_PENDING_NEWBIES);
  const [guildMemos, setGuildMemos] = useState<readonly string[]>([]);
  const [clearedPreviews, setClearedPreviews] = useState<string[]>([]);
  const [aiRuntime, setAiRuntime] = useState<AiRuntimeInfo | null>(null);
  const [customChannel, setCustomChannel] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customIgnoredChannel, setCustomIgnoredChannel] = useState("");
  const [newReactionMessage, setNewReactionMessage] = useState("");
  const [newReactionChannel, setNewReactionChannel] = useState("");
  useEffect(() => {
    const previous = document.title;
    if (activeGuildMeta) document.title = `${sections[activeSection].label} · ${activeGuildMeta.name} · Ace`;
    else document.title = "Dashboard · Ace";
    return () => { document.title = previous; };
  }, [activeSection, activeGuildMeta?.name]);

  const [inputHint, setInputHint] = useState<string | null>(null);
  const [logsTestFeedback, setLogsTestFeedback] = useState<{
    readonly tone: "ok" | "error";
    readonly text: string;
  } | null>(null);
  const [testingLogs, setTestingLogs] = useState(false);
  const [clearingMemos, setClearingMemos] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configReloadKey, setConfigReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: "ok" | "error" } | null>(null);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const showToast = (message: string, tone: "ok" | "error" = "ok") => {
    setNotice({ message, tone });
    setNoticeVisible(true);
  };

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

  useEffect(() => {
    let active = true;
    fetch("/api/me", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("API unavailable");
        return (await res.json()) as {
          configured: boolean;
          authenticated: boolean;
          redirectUri: string;
          bot?: DashboardBotInfo | null;
          user: DashboardUser | null;
          guilds: DashboardGuildSummary[];
        };
      })
      .then((data) => {
        if (!active) return;
        setAuth({
          loading: false,
          apiReachable: true,
          configured: data.configured,
          authenticated: data.authenticated,
          redirectUri:
            data.redirectUri || `${window.location.origin}/api/auth/callback`,
          bot: data.bot ?? null,
          user: data.user,
          guilds: data.guilds,
        });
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
    };
  }, []);

  useEffect(() => {
    setInputHint(null);
    setLogsTestFeedback(null);
    setCustomChannel("");
    setCustomIgnoredChannel("");
    setCustomRole("");
    setNoticeVisible(false);
  }, [selectedId, activeSection]);

  useEffect(() => {
    if (!selectedId || (activeSection !== "newbie" && activeSection !== "overview")) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [selectedId, activeSection]);

  useEffect(() => {
    if (!isLive || !selectedId) return;
    const guildMeta = auth.guilds.find((g) => g.id === selectedId);
    if (!guildMeta || !guildMeta.botPresent) return;

    let active = true;
    setConfigLoading(true);
    setConfigError(null);
    setLogsTestFeedback(null);

    const fetchConfig = fetch(`/api/guilds/${selectedId}/config`, {
      credentials: "include",
    }).then(async (res) => {
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error || `Erro HTTP ${res.status}`);
      }
      return (await res.json()) as GuildConfigApiResponse;
    });

    const fetchResources = fetch(`/api/guilds/${selectedId}/resources`, {
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const parsed = (await res.json()) as Partial<GuildResources>;
        return {
          unavailableChannels: Array.isArray(parsed.unavailableChannels) ? parsed.unavailableChannels : [],
          unavailableRoles: Array.isArray(parsed.unavailableRoles) ? parsed.unavailableRoles : [],
          channels: Array.isArray(parsed.channels) ? parsed.channels : [],
          roles: Array.isArray(parsed.roles) ? parsed.roles : [],
        };
      })
      .catch(() => null);

    Promise.all([fetchConfig, fetchResources])
      .then(([data, resources]) => {
        if (!active) return;
        const loaded = mapApiConfigToGuild(guildMeta, data);
        setSavedGuilds((prev) => {
          const exists = prev.some((g) => g.id === loaded.id);
          return exists
            ? prev.map((g) => (g.id === loaded.id ? loaded : g))
            : [...prev, loaded];
        });
        setDraft(loaded);
        setGuildResources(resources ?? EMPTY_RESOURCES);
        setResourcesUnavailable(!resources);
        setPendingNewbies(data.pendingNewbies ?? EMPTY_PENDING_NEWBIES);
        setGuildMemos(Array.isArray(data.guildMemos) ? data.guildMemos : []);
        setAiRuntime(data.aiRuntime ?? null);
        setNoticeVisible(false);
        setConfigLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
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
    };
  }, [isLive, selectedId, auth.guilds, configReloadKey]);

  const savedCurrent = useMemo(
    () => savedGuilds.find((g) => g.id === selectedId) ?? savedGuilds[0]!,
    [savedGuilds, selectedId],
  );

  useEffect(() => {
    if (!isLive) {
      setDraft(savedCurrent);
      setLogsTestFeedback(null);
    }
  }, [savedCurrent, isLive, selectedId]);

  useEffect(() => {
    if (hash.endsWith("/newbie/fila") && !configLoading && draft.id === selectedId) {
      queueRef.current?.scrollIntoView({ block: "center" });
      queueRef.current?.focus({ preventScroll: true });
    }
  }, [hash, configLoading, draft.id, selectedId]);

  const activeResources = isLive ? guildResources : PREVIEW_RESOURCES;
  const activeMemos = isLive
    ? guildMemos
    : clearedPreviews.includes(draft.id) ? [] : PREVIEW_MEMOS;
  const activeAiRuntime = isLive ? aiRuntime : PREVIEW_AI_RUNTIME;
  const activePendingNewbies = useMemo<PendingNewbiesInfo>(() => {
    if (isLive) return pendingNewbies;
    if (selectedId !== DEFAULT_GUILDS[0].id) return EMPTY_PENDING_NEWBIES;
    return {
      count: 2,
      entries: [
        { userId: "300300300300300301", roleId: "200200200200200204", expiresAt: previewStart + 4 * 3_600_000 },
        { userId: "300300300300300302", roleId: "200200200200200204", expiresAt: previewStart + 18 * 3_600_000 },
      ],
    };
  }, [isLive, pendingNewbies, selectedId, previewStart]);

  const channelMap = useMemo(() => {
    const map = new Map<string, GuildChannel & { reason?: string }>();
    for (const ch of activeResources.unavailableChannels ?? []) {
      map.set(ch.id, { ...ch, reason: "Sem texto" });
    }
    for (const ch of activeResources.channels) map.set(ch.id, ch);
    return map;
  }, [activeResources]);

  const roleMap = useMemo(() => {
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

  const botInviteBase = auth.bot?.id
    ? `https://web.fluxer.app/oauth2/authorize?client_id=${auth.bot.id}&scope=bot&permissions=8`
    : ACE_META.inviteUrl;
  const dirty = selectedId === draft.id && JSON.stringify(draft) !== JSON.stringify(savedCurrent);
  const busy = saving || clearingMemos || testingLogs;
  useDraftGuard(guard, selectedId, dirty, busy, isLive ? null : savedGuilds[0].id);
  const dirtyRef = useRef(dirty);
  const busyRef = useRef(busy);
  dirtyRef.current = dirty;
  busyRef.current = busy;

  const handleLogout = useCallback(async () => {
    if (busyRef.current || !window.confirm(dirtyRef.current
      ? "Descartar as alterações não salvas e sair da conta?"
      : "Sair da sua conta do Fluxer no painel?")) return;
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
    } catch {
      window.alert("Não foi possível sair da conta. Tente novamente.");
      return;
    }
    setAuth((prev) => ({
      ...prev,
      authenticated: false,
      user: null,
      guilds: [],
    }));
    setSavedGuilds(loadSavedGuilds());
    setGuildMemos([]);
    guard.current = null;
    window.location.replace("#/dashboard");
  }, [guard]);

  useEffect(() => {
    if (!onSessionChange) return;
    if (auth.authenticated && auth.user) {
      onSessionChange({
        username: auth.user.username,
        discriminator: auth.user.discriminator ?? null,
        avatarUrl: auth.user.avatarUrl,
        inviteUrl: botInviteBase,
        logout: () => void handleLogout(),
      });
    } else {
      onSessionChange(null);
    }
    return () => {
      onSessionChange(null);
    };
  }, [auth.authenticated, auth.user, botInviteBase, handleLogout, onSessionChange]);

  const handleSave = async () => {
    if (!dirty || busy || validateDraft(draft, isLive, savedCurrent)) return;
    setSaving(true);
    setNoticeVisible(false);
    if (isLive) {
      try {
        const cleanLogChannelId = ID_RE.test(draft.logs.channelId.trim())
          ? draft.logs.channelId.trim()
          : undefined;
        const cleanCategoryChannels: Partial<Record<LogCategory, string>> = {};
        for (const cat of LOG_CATEGORIES) {
          const cid = draft.logs.channels[cat.id]?.trim();
          if (cid && ID_RE.test(cid)) cleanCategoryChannels[cat.id] = cid;
        }
        const cleanIgnored = draft.logs.ignoredChannels.filter((c) => ID_RE.test(c));
        const hasLogsConfig =
          Boolean(cleanLogChannelId) ||
          Object.keys(cleanCategoryChannels).length > 0 ||
          draft.logs.disabled.length > 0 ||
          cleanIgnored.length > 0 ||
          draft.logs.ignoreBots === false;

        const changed = (key: keyof GuildSettings) =>
          JSON.stringify(draft[key]) !== JSON.stringify(savedCurrent[key]);
        const res = await fetch(`/api/guilds/${draft.id}/config`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prefix: changed("prefix") ? draft.prefix : undefined,
            ai: changed("ai") ? draft.ai : undefined,
            autorole: changed("autorole") ? draft.autorole : undefined,
            newbie: !changed("newbie") ? undefined : draft.newbie.role.trim()
              ? {
                  enabled: draft.newbie.enabled,
                  roleId: draft.newbie.role.trim(),
                  durationMs: parseDurationToMs(draft.newbie.duration),
                  target: draft.newbie.target,
                }
              : null,
            logs: !changed("logs") ? undefined : hasLogsConfig
              ? {
                  enabled: draft.logs.enabled,
                  ...(cleanLogChannelId ? { channelId: cleanLogChannelId } : {}),
                  ...(Object.keys(cleanCategoryChannels).length > 0
                    ? { channels: cleanCategoryChannels }
                    : {}),
                  ...(draft.logs.disabled.length > 0 ? { disabled: draft.logs.disabled } : {}),
                  ...(cleanIgnored.length > 0 ? { ignoredChannels: cleanIgnored } : {}),
                  ignoreBots: draft.logs.ignoreBots,
                }
              : null,
            reactionRoles: !changed("reactionRoles") ? undefined : {
              messages: Object.fromEntries(
                Object.entries(draft.reactionRoles.messages).map(([messageId, panel]) => [
                  messageId,
                  {
                    channelId: panel.channelId.trim(),
                    entries: panel.entries.map((entry) => ({
                      emoji: entry.emoji.trim(),
                      roleId: entry.roleId.trim(),
                    })),
                  },
                ]),
              ),
            },
          }),
        });
        if (!res.ok) {
          const error = await res.json().catch(() => null);
          showToast(error?.error || "Não foi possível salvar. Tente novamente.", "error");
          return;
        }
        const updated = (await res.json()) as GuildConfigApiResponse;
        const normalized = mapApiConfigToGuild({ id: draft.id, name: draft.name }, updated);
        setSavedGuilds((prev) =>
          prev.map((item) => (item.id === normalized.id ? normalized : item)),
        );
        setDraft(normalized);
        if (updated.pendingNewbies) setPendingNewbies(updated.pendingNewbies);
        if (Array.isArray(updated.guildMemos)) setGuildMemos(updated.guildMemos);
        if (updated.aiRuntime) setAiRuntime(updated.aiRuntime);
        showToast("Alterações salvas no bot.", "ok");
      } catch {
        showToast("Erro ao salvar no servidor. Tente novamente.", "error");
      } finally {
        setSaving(false);
      }
      return;
    }

    const nextGuilds = savedGuilds.map((item) =>
      item.id === draft.id ? draft : item,
    );
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextGuilds));
      setSavedGuilds(nextGuilds);
      showToast("Configurações salvas neste navegador.");
    } catch {
      showToast("Não foi possível salvar neste navegador.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(savedCurrent);
    setNoticeVisible(false);
    setLogsTestFeedback(null);
  };

  const handleClearMemos = async () => {
    if (!window.confirm(`Apagar todas as memórias de ${draft.name}? Esta ação é permanente.`)) return;
    setClearingMemos(true);
    if (!isLive) {
      setClearedPreviews((ids) => [...ids, draft.id]);
      setClearingMemos(false);
      showToast("Memórias da prévia limpas.", "ok");
      return;
    }
    try {
      const res = await fetch(`/api/guilds/${draft.id}/memos`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Clear memos failed");
      setGuildMemos([]);
      showToast("Memórias do servidor limpas.", "ok");
    } catch {
      showToast("Não foi possível limpar as memórias.", "error");
    } finally {
      setClearingMemos(false);
    }
  };

  const resolvedDraftLogChannel = useMemo(() => {
    const cleanDefault = draft.logs.channelId.trim();
    const pick = (cat: LogCategory): string | undefined => {
      if (draft.logs.disabled.includes(cat)) return undefined;
      const dedicated = draft.logs.channels[cat]?.trim();
      return dedicated || (cleanDefault || undefined);
    };
    return (
      pick("moderation") ??
      pick("messages") ??
      pick("members") ??
      pick("server") ??
      pick("voice") ??
      (cleanDefault || undefined)
    );
  }, [draft.logs]);

  const handleSendLogsTest = async () => {
    setTestingLogs(true);
    setLogsTestFeedback(null);
    if (!isLive) {
      const channelLabel = resolvedDraftLogChannel
        ? formatChannelLabel(resolvedDraftLogChannel)
        : "#logs";
      setTestingLogs(false);
      setLogsTestFeedback({
        tone: "ok",
        text: `Prévia: embed de teste simulado em ${channelLabel}.`,
      });
      return;
    }
    try {
      const payload =
        resolvedDraftLogChannel && ID_RE.test(resolvedDraftLogChannel)
          ? { channelId: resolvedDraftLogChannel }
          : {};
      const res = await fetch(`/api/guilds/${draft.id}/logs/test`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        channelId?: string;
        error?: string;
      };
      if (!res.ok) {
        const message = data.error || "Não foi possível enviar o teste.";
        setLogsTestFeedback({ tone: "error", text: message });
        showToast(message, "error");
        return;
      }
      const label = data.channelId ? formatChannelLabel(data.channelId) : "canal configurado";
      const okMsg = `Embed de teste enviado em ${label}.`;
      setLogsTestFeedback({ tone: "ok", text: okMsg });
      showToast(okMsg, "ok");
    } catch {
      const errMsg = "Falha de rede ao enviar teste de logs.";
      setLogsTestFeedback({ tone: "error", text: errMsg });
      showToast(errMsg, "error");
    } finally {
      setTestingLogs(false);
    }
  };

  const toggleAiChannel = (channelId: string) => {
    setDraft((prev) => {
      const exists = prev.ai.channels.includes(channelId);
      return {
        ...prev,
        ai: {
          ...prev.ai,
          channels: exists
            ? prev.ai.channels.filter((c) => c !== channelId)
            : [...prev.ai.channels, channelId].slice(0, 20),
        },
      };
    });
  };

  const addCustomChannel = () => {
    const clean = customChannel.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do canal.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("#") || ID_RE.test(clean) ? clean : `#${clean}`;
    if (draft.ai.channels.length >= 20) return setInputHint("Selecione até 20 canais.");
    if (!draft.ai.channels.includes(formatted)) {
      toggleAiChannel(formatted);
    }
    setCustomChannel("");
  };

  const setAutoroleEnabled = (category: AutoroleCategory, enabled: boolean) => {
    setDraft((prev) => ({
      ...prev,
      autorole: {
        ...prev.autorole,
        [category]: enabled
          ? Array.isArray(prev.autorole[category]) && prev.autorole[category].length > 0
            ? prev.autorole[category]
            : []
          : "off",
      },
    }));
  };

  const toggleAutoroleItem = (category: AutoroleCategory, roleId: string) => {
    setDraft((prev) => {
      const current = prev.autorole[category];
      const list = Array.isArray(current) ? current : [];
      const exists = list.includes(roleId);
      const next = exists
        ? list.filter((item) => item !== roleId)
        : [...list, roleId].slice(0, 15);
      return {
        ...prev,
        autorole: {
          ...prev.autorole,
          [category]: next,
        },
      };
    });
  };

  const addCustomAutorole = (category: AutoroleCategory) => {
    const clean = customRole.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do cargo.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("@") || ID_RE.test(clean) ? clean : `@${clean}`;
    const roles = draft.autorole[category];
    if (roles !== "off" && roles.length >= 15) return setInputHint("Selecione até 15 cargos por grupo.");
    if (roles === "off" || !roles.includes(formatted)) toggleAutoroleItem(category, formatted);
    setCustomRole("");
  };

  const selectLogsDefaultChannel = (channelId: string) => {
    setLogsTestFeedback(null);
    setDraft((prev) => {
      const nextChannel = prev.logs.channelId === channelId ? "" : channelId;
      const shouldAutoEnable =
        Boolean(nextChannel) &&
        !prev.logs.enabled &&
        !prev.logs.channelId &&
        Object.keys(prev.logs.channels).length === 0;
      return {
        ...prev,
        logs: {
          ...prev.logs,
          enabled: shouldAutoEnable ? true : prev.logs.enabled,
          channelId: nextChannel,
        },
      };
    });
  };

  const toggleLogCategory = (cat: LogCategory) => {
    setDraft((prev) => {
      const isDisabled = prev.logs.disabled.includes(cat);
      return {
        ...prev,
        logs: {
          ...prev.logs,
          disabled: isDisabled
            ? prev.logs.disabled.filter((item) => item !== cat)
            : [...prev.logs.disabled, cat],
        },
      };
    });
  };

  const setLogCategoryChannel = (cat: LogCategory, channelId: string) => {
    setLogsTestFeedback(null);
    setDraft((prev) => {
      const nextChannels: Partial<Record<LogCategory, string>> = { ...prev.logs.channels };
      if (!channelId || nextChannels[cat] === channelId) {
        delete nextChannels[cat];
      } else {
        nextChannels[cat] = channelId;
      }
      const shouldAutoEnable =
        Boolean(nextChannels[cat]) &&
        !prev.logs.enabled &&
        !prev.logs.channelId &&
        Object.keys(prev.logs.channels).length === 0;
      return {
        ...prev,
        logs: {
          ...prev.logs,
          enabled: shouldAutoEnable ? true : prev.logs.enabled,
          channels: nextChannels,
        },
      };
    });
  };

  const toggleIgnoredLogChannel = (channelId: string) => {
    setDraft((prev) => {
      const exists = prev.logs.ignoredChannels.includes(channelId);
      return {
        ...prev,
        logs: {
          ...prev.logs,
          ignoredChannels: exists
            ? prev.logs.ignoredChannels.filter((c) => c !== channelId)
            : [...prev.logs.ignoredChannels, channelId].slice(0, 30),
        },
      };
    });
  };

  const addCustomIgnoredChannel = () => {
    const clean = customIgnoredChannel.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do canal a ignorar.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("#") || ID_RE.test(clean) ? clean : `#${clean}`;
    if (draft.logs.ignoredChannels.length >= 30) return setInputHint("Selecione até 30 canais.");
    if (!draft.logs.ignoredChannels.includes(formatted)) {
      toggleIgnoredLogChannel(formatted);
    }
    setCustomIgnoredChannel("");
  };

  const reactionMessages = Object.entries(draft.reactionRoles.messages);
  const reactionMappingCount = reactionMessages.reduce((total, [, panel]) => total + panel.entries.length, 0);
  const reactionChannelIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...reactionMessages.map(([, panel]) => panel.channelId.trim()).filter(Boolean),
        ...(newReactionChannel ? [newReactionChannel] : []),
      ]),
    ],
    [channelMap, reactionMessages, newReactionChannel],
  );
  const reactionRoleIds = useMemo(
    () => [
      ...new Set([
        ...roleMap.keys(),
        ...reactionMessages.flatMap(([, panel]) =>
          panel.entries.map((entry) => entry.roleId.trim()).filter(Boolean),
        ),
      ]),
    ],
    [roleMap, reactionMessages],
  );

  const updateReactionPanel = (
    messageId: string,
    updater: (panel: GuildSettings["reactionRoles"]["messages"][string]) => GuildSettings["reactionRoles"]["messages"][string],
  ) => {
    setDraft((prev) => {
      const current = prev.reactionRoles.messages[messageId];
      if (!current) return prev;
      return {
        ...prev,
        reactionRoles: {
          messages: { ...prev.reactionRoles.messages, [messageId]: updater(current) },
        },
      };
    });
  };

  const addReactionPanel = () => {
    const messageId = newReactionMessage.trim();
    const channelId = newReactionChannel.trim();
    if (!ID_RE.test(messageId) || !ID_RE.test(channelId)) {
      setInputHint("Informe o ID numérico da mensagem e escolha o canal.");
      return;
    }
    if (draft.reactionRoles.messages[messageId]) {
      setInputHint("Já existe um painel configurado para essa mensagem.");
      return;
    }
    if (reactionMessages.length >= MAX_REACTION_ROLE_MESSAGES) {
      setInputHint(`Limite de ${MAX_REACTION_ROLE_MESSAGES} mensagens com cargos por reação atingido.`);
      return;
    }
    setInputHint(null);
    setDraft((prev) => ({
      ...prev,
      reactionRoles: {
        messages: {
          ...prev.reactionRoles.messages,
          [messageId]: { channelId, entries: [{ emoji: "", roleId: "" }] },
        },
      },
    }));
    setNewReactionMessage("");
    setNewReactionChannel("");
  };

  const removeReactionPanel = (messageId: string) => {
    setDraft((prev) => {
      const next = { ...prev.reactionRoles.messages };
      delete next[messageId];
      return { ...prev, reactionRoles: { messages: next } };
    });
  };

  const addReactionEntry = (messageId: string) => {
    const panel = draft.reactionRoles.messages[messageId];
    if (!panel) return;
    if (panel.entries.length >= MAX_REACTION_ROLE_ENTRIES) {
      setInputHint(`Limite de ${MAX_REACTION_ROLE_ENTRIES} ligações por mensagem atingido.`);
      return;
    }
    setInputHint(null);
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: [...current.entries, { emoji: "", roleId: "" }],
    }));
  };

  const updateReactionEntry = (
    messageId: string,
    index: number,
    patch: { readonly emoji?: string; readonly roleId?: string },
  ) => {
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: current.entries.map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry)),
    }));
  };

  const removeReactionEntry = (messageId: string, index: number) => {
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: current.entries.filter((_, idx) => idx !== index),
    }));
  };

  const aiChannelIds = useMemo(
    () => [
      ...new Set([
        ...[...channelMap.entries()]
          .filter(([, channel]) => !isVoiceChannelType(channel.type))
          .map(([id]) => id),
        ...draft.ai.channels,
      ]),
    ],
    [channelMap, draft.ai.channels],
  );

  const logsChannelIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...(draft.logs.channelId ? [draft.logs.channelId] : []),
      ]),
    ],
    [channelMap, draft.logs.channelId],
  );

  const logsIgnoredIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...draft.logs.ignoredChannels,
      ]),
    ],
    [channelMap, draft.logs.ignoredChannels],
  );

  const newbieRoleIds = useMemo(
    () => [
      ...new Set([
        ...roleMap.keys(),
        ...(draft.newbie.role.trim() ? [draft.newbie.role.trim()] : []),
      ]),
    ],
    [roleMap, draft.newbie.role],
  );

  const dedicatedOverridesCount = useMemo(
    () => Object.values(draft.logs.channels).filter(Boolean).length,
    [draft.logs.channels],
  );

  if (auth.loading) {
    return <DashboardSkeleton />;
  }

  if (!isLive && (!previewMode || server === "entrar" || (server && ID_RE.test(server)) || (authError && !server))) {
    return (
      <DashboardFrame>
        <AceCard variant="outline" className="ace-card-pad-lg ace-card-gap-lg">
          <AceCardHeader className="ace-card-header-gap-3">
            <AceIdleSvg size={48} decorative={false} />
            <h1>Entrar com o Fluxer</h1>
            <AceCardDescription>
              Conecte sua conta para gerenciar os servidores em que você tem a permissão Gerenciar servidor.
            </AceCardDescription>
          </AceCardHeader>
          {authError && <p role="alert" className="dash-text-danger">{authError}</p>}
          {!auth.apiReachable ? (
            <p role="alert">O serviço de login está indisponível. Verifique a conexão com a API do Ace e tente novamente.</p>
          ) : !auth.configured ? (
            <p role="alert">
              O login ainda não foi configurado. Defina <code>FLUXER_CLIENT_SECRET</code> no arquivo <code>.env</code> do bot
              e registre <code>{auth.redirectUri}</code> como URL de retorno no Fluxer.
            </p>
          ) : null}
          {auth.apiReachable && auth.configured ? (
            <a className="ace-btn" data-slot="button" data-variant="solid" data-size="md" href="/api/auth/login">
              <span className="ace-btn-text">Entrar com Fluxer</span>
            </a>
          ) : (
            <AceButton variant="outline" onClick={() => window.location.reload()}>Tentar novamente</AceButton>
          )}
          {previewMode && <a className="ace-btn" data-slot="button" data-variant="ghost" data-size="md" href="#/dashboard"><span className="ace-btn-text">Voltar à prévia local</span></a>}
        </AceCard>
      </DashboardFrame>
    );
  }

  if (!activeGuildMeta) {
    const query = serverSearch.trim().toLocaleLowerCase();
    const matches = (guild: { name: string }) => guild.name.toLocaleLowerCase().includes(query);
    const available = selectableGuilds.filter(matches);
    const others = isLive ? liveGuildsWithoutBot.filter(matches) : [];
    return (
      <DashboardFrame>
        <section className="dash-directory">
          <header className="dash-title">
            <h1>Meus servidores</h1>
            <AceButton variant="outline" size="sm" onClick={() => window.location.reload()}>Atualizar</AceButton>
          </header>
          <AceInput type="search" aria-label="Buscar servidor" value={serverSearch}
            onValueChange={setServerSearch} placeholder="Buscar servidor" />
          {available.length > 0 && (
            <div className="dash-list">
              {available.map((guild) => (
                <a key={guild.id} href={guildHref(guild.id)}>
                  <AceAvatar src={guild.iconUrl ?? undefined} name={guild.name} />
                  <strong>{guild.name}</strong>
                  <span>Gerenciar</span>
                  <AceIcon icon={ChevronRight} />
                </a>
              ))}
            </div>
          )}
          {others.length > 0 && (
            <>
              <h2>Adicionar Ace</h2>
              <div className="dash-list">
                {others.map((guild) => (
                  <a key={guild.id} href={`${botInviteBase}&guild_id=${guild.id}`} target="_blank" rel="noopener noreferrer">
                    <AceAvatar src={guild.iconUrl ?? undefined} name={guild.name} />
                    <strong>{guild.name}</strong>
                    <span>Adicionar</span>
                    <AceIcon icon={ChevronRight} />
                  </a>
                ))}
              </div>
            </>
          )}
          {!available.length && !others.length && (
            <p role="status">{query
              ? "Nenhum servidor encontrado. Tente outro nome."
              : "Você precisa da permissão Gerenciar servidor no Fluxer para configurar o Ace."}</p>
          )}
        </section>
      </DashboardFrame>
    );
  }

  const activeGuildName = activeGuildMeta.name;
  const activeGroups = AUTOROLE_META.filter(({ key }) => {
    const roles = draft.autorole[key];
    return Array.isArray(roles) && roles.length > 0;
  });
  const groups = new Intl.ListFormat("pt-BR").format(activeGroups.map(({ title }) => title.toLocaleLowerCase()));
  const categories = LOG_CATEGORIES.filter(({ id }) =>
    !draft.logs.disabled.includes(id) && (draft.logs.channels[id] || draft.logs.channelId.trim()),
  ).length;
  const enabled = {
    ai: draft.ai.enabled,
    autorole: activeGroups.length > 0,
    newbie: draft.newbie.enabled && Boolean(draft.newbie.role.trim()),
    logs: draft.logs.enabled && categories > 0,
    reactionrole: reactionMappingCount > 0,
  };
  const aiCount = draft.ai.channels.length;
  const style = { padrao: "Padrão", tecnico: "Técnico", curto: "Curto" }[draft.ai.style];
  const { label, description } = sections[activeSection];
  const issue = validateDraft(draft, isLive, savedCurrent);
  const waiting = (isLive && configLoading) || draft.id !== selectedId;
  const nextExpiry = activePendingNewbies.entries.reduce((first, item) =>
    Math.min(first, item.expiresAt), Infinity);

  return (
    <main id="conteudo" tabIndex={-1} className="dashboard-editor">
      <DashboardNavigation
        guild={activeGuildMeta}
        guilds={selectableGuilds}
        invite={botInviteBase}
        live={isLive}
        current={activeSection}
      />
      <section className="dashboard-content">
        <header className="dash-title">
          <div>
            <h1>{label}</h1>
            <p>{description || (isLive
              ? `Configurações do Ace em ${activeGuildName}.`
              : "Servidor de exemplo. As alterações ficam só neste navegador.")}</p>
          </div>
          {isLive && !configError && (
            <AceButton variant="outline" size="sm" disabled={dirty || busy || waiting}
              onClick={() => setConfigReloadKey((n) => n + 1)} icon={<AceIcon icon={Renew} />}>
              Atualizar
            </AceButton>
          )}
        </header>
        {isLive && configError ? (
          <AceCard variant="outline">
            <p role="alert">{configError}</p>
            <AceButton variant="outline" onClick={() => setConfigReloadKey((n) => n + 1)}>Tentar novamente</AceButton>
          </AceCard>
        ) : waiting ? (
          <>
            <p className="sr-only" role="status">Carregando configurações de {activeGuildName}…</p>
            <DashboardContentSkeleton />
          </>
        ) : (
          <>
            {resourcesUnavailable && isLive && (
              <p role="status">Não foi possível listar os canais e cargos. Use os IDs ou atualize o painel.</p>
            )}
            <div inert={saving} key={selectedId} data-section={activeSection}>
            {activeSection === "overview" && (
              <DashboardOverview
                id={draft.id}
                prefix={draft.prefix}
                channels={resourcesUnavailable && isLive ? null : activeResources.channels.length}
                roles={resourcesUnavailable && isLive ? null : activeResources.roles.length}
                pending={activePendingNewbies.count}
                nextRemoval={Number.isFinite(nextExpiry) ? formatRemainingMs(nextExpiry, now) : undefined}
                items={{
                  ai: {
                    enabled: enabled.ai,
                    summary: `${style} · ${draft.ai.cooldownSec}s entre respostas · ${aiCount ? aiCount === 1 ? "1 canal" : aiCount + " canais" : "todos os canais"}`,
                    toggle: (checked) => setDraft({ ...draft, ai: { ...draft.ai, enabled: checked } }),
                  },
                  autorole: {
                    enabled: enabled.autorole,
                    summary: groups ? `Cargos para ${groups}` : "Defina os cargos de entrada",
                  },
                  newbie: {
                    enabled: enabled.newbie,
                    summary: draft.newbie.role.trim()
                      ? `${formatRoleLabel(draft.newbie.role.trim())} por ${draft.newbie.duration}`
                      : "Escolha um cargo temporário",
                    toggle: (checked) => {
                      setDraft({ ...draft, newbie: { ...draft.newbie, enabled: checked } });
                      if (checked && !draft.newbie.role.trim()) window.location.hash = guildHref(draft.id, "newbie");
                    },
                  },
                  logs: {
                    enabled: enabled.logs,
                    summary: categories
                      ? `${draft.logs.channelId ? formatChannelLabel(draft.logs.channelId) : "Canais dedicados"} · ${categories} ${categories === 1 ? "categoria" : "categorias"}`
                      : "Escolha os canais e eventos",
                    toggle: (checked) => {
                      setDraft({ ...draft, logs: { ...draft.logs, enabled: checked } });
                      if (checked && !categories) window.location.hash = guildHref(draft.id, "logs");
                    },
                  },
                  reactionrole: {
                    enabled: enabled.reactionrole,
                    summary: reactionMappingCount
                      ? `${reactionMessages.length} ${reactionMessages.length === 1 ? "painel" : "painéis"} · ${reactionMappingCount} ${reactionMappingCount === 1 ? "ligação" : "ligações"}`
                      : "Nenhuma ligação configurada",
                  },
                }}
              />
            )}

            {activeSection === "ai" && (
              <div className="dash-stack dash-gap-5">
                <AceCard variant="outline" className="ace-card-pad-lg">
                  <AceCardHeader>
                    <div className="dash-head-row">
                      <div>
                        <AceCardTitle>Agente no servidor</AceCardTitle>
                        <AceCardDescription>
                          Controla se o Ace responde quando mencionado com @Ace.
                        </AceCardDescription>
                      </div>
                      <AceSwitch
                        aria-label="Estado do agente no servidor"
                        checked={draft.ai.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, enabled: checked },
                          }))
                        }
                      />
                    </div>
                  </AceCardHeader>

                  <AceSeparator decorative />

                  <AceCardContent className="dash-stack dash-gap-6">
                    <div className="dash-stack dash-gap-2">
                      <span className="dash-field-label">
                        Estilo de resposta
                      </span>
                      <AceSegmented
                        aria-label="Estilo de resposta do agente"
                        value={draft.ai.style}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, style: value as GuildAiStyle },
                          }))
                        }
                        fill
                      >
                        <AceSegmentedItem value="padrao">Padrão</AceSegmentedItem>
                        <AceSegmentedItem value="curto">Curto</AceSegmentedItem>
                        <AceSegmentedItem value="tecnico">Técnico</AceSegmentedItem>
                      </AceSegmented>
                    </div>

                    <div className="dash-max-xs">
                      <AceFieldGroup name="ai-cooldown">
                        <AceFieldLabel>Intervalo por usuário (segundos)</AceFieldLabel>
                        <AceInput
                          type="number"
                          min={1}
                          max={120}
                          value={draft.ai.cooldownSec ? String(draft.ai.cooldownSec) : ""}
                          onValueChange={(raw) => {
                            const parsed = Number(raw);
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, cooldownSec: Number.isInteger(parsed) ? parsed : 0 },
                            }));
                          }}
                        />
                        <AceFieldDescription>
                          Entre 1 e 120 segundos entre mensagens da mesma pessoa.
                        </AceFieldDescription>
                      </AceFieldGroup>
                    </div>

                    <div className="dash-stack dash-gap-25">
                      <span className="dash-field-label">
                        Recursos ativos
                      </span>
                      <div
                        role="group"
                        aria-label="Recursos do agente"
                        className="dash-wrap"
                      >
                        <AceChip
                          pressed={draft.ai.canvas}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, canvas: pressed },
                            }))
                          }
                        >
                          Gráficos e imagens
                        </AceChip>
                        <AceChip
                          pressed={draft.ai.web}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, web: pressed },
                            }))
                          }
                        >
                          Pesquisa na web
                        </AceChip>
                        <AceChip
                          pressed={draft.ai.memory}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, memory: pressed },
                            }))
                          }
                        >
                          Memória do servidor
                        </AceChip>
                      </div>
                    </div>

                    <div className="dash-stack dash-gap-3">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Canais permitidos
                        </span>
                        <span className="dash-hint">
                          Sem seleção, o Ace responde em todos os canais. Selecione até 20.
                        </span>
                      </div>

                      {aiChannelIds.length > 0 ? (
                        <ResourceChoices
                          ids={aiChannelIds}
                          selected={draft.ai.channels}
                          label="Canais permitidos"
                          channels={channelMap}
                          toggle={toggleAiChannel}
                          limit={20}
                        />
                      ) : (
                        <p className="dash-caption">
                          Nenhum canal listado. Informe um ID numérico abaixo se quiser restringir.
                        </p>
                      )}

                      <div className="dash-input-row">
                        <AceInput
                          aria-label="Adicionar canal por ID numérico"
                          value={customChannel}
                          onValueChange={(val) => {
                            setCustomChannel(val);
                            if (inputHint) setInputHint(null);
                          }}
                          placeholder="Adicionar por ID do canal"
                        />
                        <AceButton
                          variant="outline"
                          size="sm"
                          onClick={addCustomChannel}
                        >
                          Adicionar
                        </AceButton>
                      </div>
                      {inputHint && (
                        <p role="alert" className="dash-hint dash-hint-error">
                          {inputHint}
                        </p>
                      )}
                    </div>
                  </AceCardContent>

                  {activeAiRuntime && (
                    <>
                      <AceSeparator decorative />
                      <AceCardFooter className="dash-runtime-meta">
                        <div className="dash-inline-wrap">
                          <AceBadge variant={activeAiRuntime.enabled ? "success" : "neutral"}>
                            {activeAiRuntime.enabled ? "IA online" : "IA desativada"}
                          </AceBadge>
                          {activeAiRuntime.enabled && (
                            <span className="dash-mono">
                              {activeAiRuntime.accountsCount} conta
                              {activeAiRuntime.accountsCount === 1 ? "" : "s"}
                              {activeAiRuntime.providers
                                ? ` · ${activeAiRuntime.providers}`
                                : ""}
                            </span>
                          )}
                        </div>
                        <span className="dash-mono">
                          rápido: {activeAiRuntime.models.fast} · profundo:{" "}
                          {activeAiRuntime.models.deep}
                        </span>
                      </AceCardFooter>
                    </>
                  )}
                </AceCard>

                <AceCard variant="outline" className="ace-card-pad-lg">
                  <AceCardHeader>
                    <div className="dash-head-row">
                      <div className="dash-stack dash-gap-1">
                        <div className="dash-inline">
                          <AceCardTitle>Memórias do servidor</AceCardTitle>
                          <AceBadge variant="neutral">{activeMemos.length}</AceBadge>
                        </div>
                        <AceCardDescription>
                          Fatos salvos pelo Ace para manter contexto nas conversas deste servidor.
                        </AceCardDescription>
                      </div>
                      <AceButton
                        variant="outline"
                        size="sm"
                        pending={clearingMemos}
                        disabled={activeMemos.length === 0 || busy}
                        icon={<AceIcon icon={Delete} size={16} />}
                        onClick={() => void handleClearMemos()}
                      >
                        Limpar memórias
                      </AceButton>
                    </div>
                  </AceCardHeader>

                  <AceCardContent>
                    {activeMemos.length === 0 ? (
                      <p className="dash-empty-text">
                        Nenhuma memória registrada para este servidor ainda.
                      </p>
                    ) : (
                      <ul
                        role="list"
                        className="dash-panel-list dash-panel-list-surface"
                      >
                        {activeMemos.map((memo, index) => (
                          <li
                            key={`${index}-${memo.slice(0, 24)}`}
                            className="dash-panel-item"
                          >
                            {memo}
                          </li>
                        ))}
                      </ul>
                    )}
                  </AceCardContent>
                </AceCard>
              </div>
            )}

            {activeSection === "autorole" && (
              <div className="dash-stack dash-gap-4">
                {AUTOROLE_META.map((cat) => {
                  const value = draft.autorole[cat.key];
                  const enabled = Array.isArray(value);
                  const activeRoles = Array.isArray(value) ? value : [];
                  const roleChoices = [
                    ...new Set([
                      ...roleMap.keys(),
                      ...activeRoles,
                    ]),
                  ];

                  return (
                    <AceCard key={cat.key} variant="outline" className="ace-card-pad-lg">
                      <AceCardHeader>
                        <div className="dash-head-row">
                          <div>
                            <AceCardTitle>{cat.title}</AceCardTitle>
                            <AceCardDescription>{cat.description}</AceCardDescription>
                          </div>
                          <AceSwitch
                            aria-label={`Autorole para ${cat.title}`}
                            checked={enabled}
                            onCheckedChange={(checked) =>
                              setAutoroleEnabled(cat.key, checked)
                            }
                          />
                        </div>
                      </AceCardHeader>

                      {enabled && (
                        <AceCardContent className="dash-stack dash-gap-3">
                          {roleChoices.length > 0 ? (
                            <ResourceChoices
                              ids={roleChoices}
                              selected={activeRoles}
                              label={`Cargos para ${cat.title}`}
                              roles={roleMap}
                              toggle={(id) => toggleAutoroleItem(cat.key, id)}
                              limit={15}
                            />
                          ) : (
                            <p className="dash-caption">
                              Nenhum cargo carregado ainda. Informe o ID numérico abaixo.
                            </p>
                          )}
                        </AceCardContent>
                      )}
                    </AceCard>
                  );
                })}

                <AceCard variant="surface" className="ace-card-pad-md">
                  <div className="dash-stack dash-gap-2">
                    <div className="dash-role-add-row">
                      <div className="dash-role-field">
                        <AceFieldGroup name="custom-role">
                          <AceFieldLabel>Adicionar cargo por ID numérico</AceFieldLabel>
                          <AceInput
                            value={customRole}
                            onValueChange={(val) => {
                              setCustomRole(val);
                              if (inputHint) setInputHint(null);
                            }}
                            placeholder="ID numérico do cargo"
                          />
                        </AceFieldGroup>
                      </div>
                      <AceButton
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("user")}
                      >
                        + Pessoas
                      </AceButton>
                      <AceButton
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("app")}
                      >
                        + Bots
                      </AceButton>
                      <AceButton
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("all")}
                      >
                        + Todos
                      </AceButton>
                    </div>
                    {inputHint && (
                      <p role="alert" className="dash-hint dash-hint-error">
                        {inputHint}
                      </p>
                    )}
                  </div>
                </AceCard>
              </div>
            )}

            {activeSection === "newbie" && (
              <div className="dash-stack dash-gap-5">
                <AceCard variant="outline" className="ace-card-pad-lg">
                  <AceCardHeader>
                    <div className="dash-head-row">
                      <div>
                        <AceCardTitle>Cargo temporário de novato</AceCardTitle>
                        <AceCardDescription>
                          Entrega um cargo ao entrar e remove automaticamente
                          depois do tempo definido (1m até 30d).
                        </AceCardDescription>
                      </div>
                      <AceSwitch
                        aria-label="Estado do cargo de novato"
                        checked={draft.newbie.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: { ...prev.newbie, enabled: checked },
                          }))
                        }
                      />
                    </div>
                  </AceCardHeader>

                  <AceSeparator decorative />

                  <AceCardContent className="dash-stack dash-gap-6">
                    <div className="dash-stack dash-gap-3">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Cargo de novato
                        </span>
                        <span className="dash-hint">
                          {draft.newbie.role.trim()
                            ? `Selecionado: ${formatRoleLabel(draft.newbie.role.trim())}`
                            : "Escolha um cargo abaixo ou informe o ID numérico."}
                        </span>
                      </div>

                      {newbieRoleIds.length > 0 && (
                        <ResourceChoices
                          ids={newbieRoleIds}
                          selected={[draft.newbie.role.trim()]}
                          label="Cargos de novato"
                          roles={roleMap}
                          toggle={(id) => setDraft({ ...draft, newbie: { ...draft.newbie, role: draft.newbie.role.trim() === id ? "" : id } })}
                        />
                      )}

                      <div className="dash-max-xs">
                        <AceFieldGroup name="newbie-role">
                          <AceFieldLabel>ID manual do cargo (opcional)</AceFieldLabel>
                          <AceInput
                            value={draft.newbie.role}
                            onValueChange={(value) =>
                              setDraft((prev) => ({
                                ...prev,
                                newbie: { ...prev.newbie, role: value },
                              }))
                            }
                            placeholder="ID numérico do cargo"
                          />
                        </AceFieldGroup>
                      </div>
                    </div>

                    <div className="dash-stack dash-gap-25">
                      <AceFieldGroup name="newbie-duration">
                        <AceFieldLabel>Duração até remover o cargo</AceFieldLabel>
                        <AceInput
                          value={draft.newbie.duration}
                          onValueChange={(value) =>
                            setDraft((prev) => ({
                              ...prev,
                              newbie: { ...prev.newbie, duration: value },
                            }))
                          }
                          placeholder="Ex.: 24h, 3d, 7d"
                        />
                        <AceFieldDescription>
                          Mínimo de 1 minuto (1m) e máximo de 30 dias (30d).
                        </AceFieldDescription>
                      </AceFieldGroup>
                      <div className="dash-wrap">
                        {DURATION_PRESETS.map((preset) => (
                          <AceChip
                            key={preset}
                            pressed={draft.newbie.duration === preset}
                            onPressedChange={() =>
                              setDraft((prev) => ({
                                ...prev,
                                newbie: { ...prev.newbie, duration: preset },
                              }))
                            }
                          >
                            {preset}
                          </AceChip>
                        ))}
                      </div>
                    </div>

                    <div className="dash-stack dash-gap-2">
                      <span className="dash-field-label">
                        Quem recebe o cargo
                      </span>
                      <AceSegmented
                        aria-label="Público alvo do cargo de novato"
                        value={draft.newbie.target}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: {
                              ...prev.newbie,
                              target: value as NewbieTarget,
                            },
                          }))
                        }
                        fill
                      >
                        <AceSegmentedItem value="user">Pessoas</AceSegmentedItem>
                        <AceSegmentedItem value="all">Todos</AceSegmentedItem>
                        <AceSegmentedItem value="app">Bots</AceSegmentedItem>
                      </AceSegmented>
                    </div>
                  </AceCardContent>
                </AceCard>

                <AceCard variant="surface" className="ace-card-pad-md">
                  <div ref={queueRef} tabIndex={-1} className="dash-stack dash-gap-3">
                    <div className="dash-head-row dash-head-tight">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Fila de remoção automática
                        </span>
                        <span className="dash-hint">
                          {activePendingNewbies.count === 0
                            ? "Nenhum membro aguardando remoção do cargo de novato no momento."
                            : `Exibindo ${activePendingNewbies.entries.length} de ${activePendingNewbies.count}.`}
                        </span>
                      </div>
                      <AceBadge variant={activePendingNewbies.count > 0 ? "accent" : "neutral"}>
                        {activePendingNewbies.count} pendente
                        {activePendingNewbies.count === 1 ? "" : "s"}
                      </AceBadge>
                    </div>

                    {activePendingNewbies.entries.length > 0 && (
                      <ul
                        role="list"
                        className="dash-panel-list"
                      >
                        {activePendingNewbies.entries.map((entry) => (
                          <li
                            key={`${entry.userId}:${entry.roleId}`}
                            className="dash-queue-item"
                          >
                            <span className="dash-mono dash-text-fg">
                              ID {entry.userId} · {formatRoleLabel(entry.roleId)}
                            </span>
                            <span className="dash-text-muted">
                              {formatRemainingMs(entry.expiresAt, now)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </AceCard>
              </div>
            )}

            {activeSection === "logs" && (
              <div className="dash-stack dash-gap-5">
                <AceCard variant="outline" className="ace-card-pad-lg">
                  <AceCardHeader>
                    <div className="dash-head-row">
                      <div>
                        <AceCardTitle>Logs do servidor</AceCardTitle>
                        <AceCardDescription>
                          Registra eventos nos canais escolhidos. Mensagens dos
                          próprios canais de log são ignoradas automaticamente.
                        </AceCardDescription>
                      </div>
                      <AceSwitch
                        aria-label="Estado dos logs do servidor"
                        checked={draft.logs.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            logs: { ...prev.logs, enabled: checked },
                          }))
                        }
                      />
                    </div>
                  </AceCardHeader>

                  <AceSeparator decorative />

                  <AceCardContent className="dash-stack dash-gap-6">
                    <div className="dash-stack dash-gap-3">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Canal padrão de logs
                        </span>
                        <span className="dash-hint">
                          {draft.logs.channelId.trim()
                            ? `Selecionado: ${formatChannelLabel(draft.logs.channelId.trim())}`
                            : "Usado por todas as categorias ativas sem canal dedicado."}
                        </span>
                      </div>

                      {logsChannelIds.length > 0 && (
                        <ResourceChoices
                          ids={logsChannelIds}
                          selected={[draft.logs.channelId.trim()]}
                          label="Canal padrão de logs"
                          channels={channelMap}
                          toggle={selectLogsDefaultChannel}
                        />
                      )}

                      <div className="dash-max-xs">
                        <AceFieldGroup name="logs-default-channel">
                          <AceFieldLabel>ID manual do canal (opcional)</AceFieldLabel>
                          <AceInput
                            value={draft.logs.channelId}
                            onValueChange={(value) => {
                              setLogsTestFeedback(null);
                              setDraft((prev) => ({
                                ...prev,
                                logs: { ...prev.logs, channelId: value },
                              }));
                            }}
                            placeholder="ID numérico do canal"
                          />
                        </AceFieldGroup>
                      </div>
                    </div>

                    <div className="dash-stack dash-gap-25">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Categorias monitoradas
                        </span>
                        <span className="dash-hint">
                          Escolha quais eventos o Ace registra no servidor.
                        </span>
                      </div>
                      <div
                        role="group"
                        aria-label="Categorias de logs"
                        className="dash-wrap"
                      >
                        {LOG_CATEGORIES.map((cat) => (
                          <AceChip
                            key={cat.id}
                            pressed={!draft.logs.disabled.includes(cat.id)}
                            onPressedChange={() => toggleLogCategory(cat.id)}
                          >
                            {cat.label}
                          </AceChip>
                        ))}
                      </div>
                    </div>

                    <div className="dash-accordion-panel">
                      <AceAccordion>
                        <AceAccordionItem value="dedicated-channels">
                          <AceAccordionTrigger className="ace-accordion-trigger-compact">
                            <span className="dash-inline">
                              <span>Canais dedicados por categoria</span>
                              {dedicatedOverridesCount > 0 && (
                                <AceBadge variant="accent">
                                  {dedicatedOverridesCount} dedicado
                                  {dedicatedOverridesCount === 1 ? "" : "s"}
                                </AceBadge>
                              )}
                            </span>
                          </AceAccordionTrigger>
                          <AceAccordionContent>
                            <div className="dash-accordion-list">
                              {LOG_CATEGORIES.map((cat) => {
                                const currentOverride = draft.logs.channels[cat.id] ?? "";
                                const categoryChannels = [
                                  ...new Set([
                                    ...channelMap.keys(),
                                    ...(currentOverride ? [currentOverride] : []),
                                  ]),
                                ];
                                return (
                                  <div
                                    key={cat.id}
                                    className="dash-log-category"
                                  >
                                    <div className="dash-head-row dash-head-tight">
                                      <div className="dash-stack">
                                        <span className="dash-field-label">
                                          {cat.label}
                                        </span>
                                        <span className="dash-caption">
                                          {cat.description}
                                        </span>
                                      </div>
                                      <AceBadge variant={currentOverride ? "accent" : "neutral"}>
                                        {currentOverride
                                          ? formatChannelLabel(currentOverride)
                                          : "Canal padrão"}
                                      </AceBadge>
                                    </div>

                                    {channelMap.size > 0 ? (
                                      <ResourceChoices
                                        ids={categoryChannels}
                                        selected={[currentOverride]}
                                        label={`Canais para ${cat.label}`}
                                        channels={channelMap}
                                        toggle={(id) => setLogCategoryChannel(cat.id, id)}
                                        clearLabel="Usar padrão"
                                        placeholder="Selecionar canal"
                                      />
                                    ) : (
                                      <div className="dash-max-xs">
                                        <AceInput
                                          aria-label={`Canal dedicado para ${cat.label}`}
                                          value={currentOverride}
                                          onValueChange={(val) =>
                                            setLogCategoryChannel(cat.id, val.trim())
                                          }
                                          placeholder="ID numérico do canal"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </AceAccordionContent>
                        </AceAccordionItem>
                      </AceAccordion>
                    </div>

                    <div className="dash-stack dash-gap-3">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Canais ignorados (mensagens)
                        </span>
                        <span className="dash-hint">
                          Edições e exclusões nestes canais não serão registradas
                          (máximo de 30).
                        </span>
                      </div>

                      {logsIgnoredIds.length > 0 && (
                        <ResourceChoices
                          ids={logsIgnoredIds}
                          selected={draft.logs.ignoredChannels}
                          label="Canais ignorados"
                          channels={channelMap}
                          toggle={toggleIgnoredLogChannel}
                          limit={30}
                        />
                      )}

                      <div className="dash-input-row">
                        <AceInput
                          aria-label="Adicionar canal ignorado por ID numérico"
                          value={customIgnoredChannel}
                          onValueChange={(val) => {
                            setCustomIgnoredChannel(val);
                            if (inputHint) setInputHint(null);
                          }}
                          placeholder="Ignorar por ID do canal"
                        />
                        <AceButton
                          variant="outline"
                          size="sm"
                          onClick={addCustomIgnoredChannel}
                        >
                          Adicionar
                        </AceButton>
                      </div>
                      {inputHint && (
                        <p role="alert" className="dash-hint dash-hint-error">
                          {inputHint}
                        </p>
                      )}
                    </div>

                    <div className="dash-setting-row">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Ignorar mensagens de bots
                        </span>
                        <span className="dash-hint">
                          Evita ruído de mensagens editadas ou apagadas por outros bots.
                        </span>
                      </div>
                      <AceSwitch
                        aria-label="Ignorar mensagens de bots nos logs"
                        checked={draft.logs.ignoreBots}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            logs: { ...prev.logs, ignoreBots: checked },
                          }))
                        }
                      />
                    </div>
                  </AceCardContent>

                  <AceSeparator decorative />

                  <AceCardFooter className="dash-card-footer-stack">
                    <div className="dash-head-row">
                      <div className="dash-stack dash-gap-05">
                        <span className="dash-field-label">
                          Testar envio de logs
                        </span>
                        <span className="dash-hint">
                          {resolvedDraftLogChannel
                            ? `Envia um embed de teste em ${formatChannelLabel(resolvedDraftLogChannel)}.`
                            : "Selecione um canal padrão ou dedicado para habilitar o teste."}
                        </span>
                      </div>
                      <AceButton
                        variant="outline"
                        size="sm"
                        pending={testingLogs}
                        disabled={!resolvedDraftLogChannel || (isLive && !ID_RE.test(resolvedDraftLogChannel))}
                        icon={<AceIcon icon={Send} size={16} />}
                        onClick={() => void handleSendLogsTest()}
                      >
                        Enviar teste
                      </AceButton>
                    </div>

                    {logsTestFeedback && (
                      <div
                        role={logsTestFeedback.tone === "error" ? "alert" : "status"}
                        className={
                          logsTestFeedback.tone === "error"
                            ? "dash-feedback dash-feedback-error"
                            : "dash-feedback dash-feedback-success"
                        }
                      >
                        {logsTestFeedback.text}
                      </div>
                    )}
                  </AceCardFooter>
                </AceCard>
              </div>
            )}

            {activeSection === "reactionrole" && (
              <div className="dash-stack dash-gap-4">
                {reactionMessages.length === 0 ? (
                  <AceCard variant="surface" className="ace-card-pad-lg">
                    <div className="dash-stack dash-gap-1">
                      <AceCardTitle>Nenhum cargo por reação configurado ainda</AceCardTitle>
                      <AceCardDescription>
                        Ligue emojis de uma mensagem a cargos: quem reagir recebe o cargo e, ao tirar a reação, perde o cargo.
                      </AceCardDescription>
                    </div>
                  </AceCard>
                ) : (
                  reactionMessages.map(([messageId, panel]) => (
                    <AceCard key={messageId} variant="outline" className="ace-card-pad-lg">
                      <AceCardHeader>
                        <div className="dash-head-row">
                          <div className="dash-stack dash-gap-05">
                            <AceCardTitle>Mensagem <code>{messageId}</code></AceCardTitle>
                            <AceCardDescription>
                              {panel.channelId.trim()
                                ? formatChannelLabel(panel.channelId.trim())
                                : "Informe o canal onde a mensagem está."}
                            </AceCardDescription>
                          </div>
                          <AceButton
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => removeReactionPanel(messageId)}
                          >
                            Remover painel
                          </AceButton>
                        </div>
                      </AceCardHeader>
                      <AceCardContent className="dash-stack dash-gap-4">
                        <AceFieldGroup name={`reaction-channel-${messageId}`}>
                          <AceFieldLabel>Canal da mensagem</AceFieldLabel>
                          <ResourceChoices
                            ids={reactionChannelIds}
                            selected={panel.channelId.trim() ? [panel.channelId.trim()] : []}
                            label="Canal da mensagem"
                            channels={channelMap}
                            toggle={(id) =>
                              updateReactionPanel(messageId, (current) => ({
                                ...current,
                                channelId: current.channelId.trim() === id ? "" : id,
                              }))
                            }
                            clearLabel="Limpar canal"
                            placeholder="Selecionar canal"
                          />
                          <AceFieldDescription>
                            {panel.channelId.trim()
                              ? `Canal: #${channelMap.get(panel.channelId.trim())?.name ?? panel.channelId.trim()}`
                              : "Escolha o canal onde a mensagem está."}
                          </AceFieldDescription>
                        </AceFieldGroup>

                        <div className="dash-stack dash-gap-3">
                          <div className="dash-head-row dash-head-tight">
                            <span className="dash-field-label">Ligações</span>
                            <AceButton
                              variant="outline"
                              size="sm"
                              disabled={busy || panel.entries.length >= MAX_REACTION_ROLE_ENTRIES}
                              onClick={() => addReactionEntry(messageId)}
                            >
                              Adicionar ligação
                            </AceButton>
                          </div>
                          {panel.entries.length === 0 ? (
                            <p className="dash-caption">Adicione uma ligação de emoji e cargo para ativar esta mensagem.</p>
                          ) : (
                            panel.entries.map((entry, index) => (
                              <div key={`${messageId}-${index}`} className="dash-stack dash-gap-2">
                                <div className="dash-role-add-row">
                                  <div className="dash-role-field">
                                    <AceFieldGroup name={`reaction-emoji-${messageId}-${index}`}>
                                      <AceFieldLabel>Emoji</AceFieldLabel>
                                      <AceInput
                                        value={entry.emoji}
                                        onValueChange={(value) => updateReactionEntry(messageId, index, { emoji: value })}
                                        placeholder="Ex.: 🔥 ou <:vip:123>"
                                      />
                                    </AceFieldGroup>
                                  </div>
                                  <div className="dash-role-field">
                                    <AceFieldGroup name={`reaction-role-${messageId}-${index}`}>
                                      <AceFieldLabel>Cargo</AceFieldLabel>
                                      {reactionRoleIds.length > 0 ? (
                                        <ResourceChoices
                                          ids={reactionRoleIds}
                                          selected={entry.roleId.trim() ? [entry.roleId.trim()] : []}
                                          label={`Cargo da ligação ${index + 1}`}
                                          roles={roleMap}
                                          toggle={(id) =>
                                            updateReactionEntry(messageId, index, {
                                              roleId: entry.roleId.trim() === id ? "" : id,
                                            })
                                          }
                                          clearLabel="Limpar cargo"
                                          placeholder="Selecionar cargo"
                                        />
                                      ) : (
                                        <p className="dash-caption">
                                          Nenhum cargo listado. Informe o ID manual abaixo.
                                        </p>
                                      )}
                                    </AceFieldGroup>
                                  </div>
                                  <AceButton
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => removeReactionEntry(messageId, index)}
                                    icon={<AceIcon icon={Delete} size={16} />}
                                  >
                                    Remover
                                  </AceButton>
                                </div>
                                <div className="dash-max-xs">
                                  <AceFieldGroup name={`reaction-role-manual-${messageId}-${index}`}>
                                    <AceFieldLabel>ID manual do cargo (opcional)</AceFieldLabel>
                                    <AceInput
                                      value={entry.roleId}
                                      onValueChange={(value) => updateReactionEntry(messageId, index, { roleId: value })}
                                      placeholder="Ex.: 123456789012345678"
                                    />
                                  </AceFieldGroup>
                                </div>
                                <span className="dash-hint">
                                  {entry.roleId.trim()
                                    ? `Cargo: ${formatRoleLabel(entry.roleId.trim())}`
                                    : "Escolha um cargo ou informe o ID numérico."}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </AceCardContent>
                    </AceCard>
                  ))
                )}

                <AceCard variant="surface" className="ace-card-pad-md">
                  <div className="dash-stack dash-gap-3">
                    <div className="dash-stack dash-gap-05">
                      <AceCardTitle>Adicionar painel</AceCardTitle>
                      <AceCardDescription>
                        Use o ID da mensagem onde o Ace vai reagir e ligar as reações aos cargos.
                      </AceCardDescription>
                    </div>
                    <div className="dash-role-add-row">
                      <div className="dash-role-field">
                        <AceFieldGroup name="reaction-new-message">
                          <AceFieldLabel>ID da mensagem</AceFieldLabel>
                          <AceInput
                            value={newReactionMessage}
                            onValueChange={(value) => {
                              setNewReactionMessage(value);
                              if (inputHint) setInputHint(null);
                            }}
                            placeholder="ID numérico da mensagem"
                          />
                        </AceFieldGroup>
                      </div>
                      <div className="dash-role-field">
                        <AceFieldGroup name="reaction-new-channel">
                          <AceFieldLabel>Canal da mensagem</AceFieldLabel>
                          <ResourceChoices
                            ids={reactionChannelIds}
                            selected={newReactionChannel ? [newReactionChannel] : []}
                            label="Canal da mensagem"
                            channels={channelMap}
                            toggle={(id) => {
                              setNewReactionChannel((prev) => (prev === id ? "" : id));
                              if (inputHint) setInputHint(null);
                            }}
                            clearLabel="Limpar canal"
                            placeholder="Selecionar canal"
                          />
                        </AceFieldGroup>
                      </div>
                      <AceButton
                        variant="outline"
                        size="sm"
                        disabled={busy || reactionMessages.length >= MAX_REACTION_ROLE_MESSAGES}
                        onClick={addReactionPanel}
                      >
                        Adicionar painel
                      </AceButton>
                    </div>
                    {inputHint && (
                      <p role="alert" className="dash-hint dash-hint-error">{inputHint}</p>
                    )}
                  </div>
                </AceCard>
              </div>
            )}

            {activeSection === "general" && (
              <div className="dash-form-narrow">
                <AceFieldGroup name="guild-prefix">
                  <AceFieldLabel>Prefixo dos comandos</AceFieldLabel>
                  <AceInput
                    maxLength={10}
                    value={draft.prefix}
                    onValueChange={(value) =>
                      setDraft((prev) => ({ ...prev, prefix: value.replace(/\s+/g, "") }))
                    }
                    placeholder="a."
                  />
                  <AceFieldDescription>De 1 a 10 caracteres, sem espaços.</AceFieldDescription>
                </AceFieldGroup>
              </div>
            )}

            </div>
            {dirty && (
              <div className="dash-save" aria-label="Alterações no servidor">
                {issue ? (
                  <span role="alert"><a href={guildHref(draft.id, issue.section)}>{issue.text}</a></span>
                ) : <span className="dash-unsaved">Alterações não salvas</span>}
                <div className="dash-inline">
                  <AceButton
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={handleReset}
                  >
                    Descartar
                  </AceButton>
                  <AceButton
                    variant="primary"
                    size="sm"
                    pending={saving}
                    disabled={busy || Boolean(issue)}
                    onClick={() => void handleSave()}
                  >
                    Salvar alterações
                  </AceButton>
                </div>
              </div>
            )}
          </>
        )}
      </section>
      {notice && (
        <div role={notice.tone === "error" ? "alert" : "status"} className="dash-toast"
          aria-hidden={!noticeVisible} data-open={noticeVisible}
          onTransitionEnd={(event) => {
            if (!noticeVisible && event.propertyName === "opacity") setNotice(null);
          }}>
          <AceIdleSvg size={28} decorative />
          {notice.message}
        </div>
      )}
    </main>
  );
}