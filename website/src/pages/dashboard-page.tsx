import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckmarkFilled,
  ChevronLeft,
  ChevronRight,
  Delete,
  Edit,
  Icon,
  Notification,
  Screen,
  Send,
  Time,
  type LimeIcon,
} from "@/components/lime/icon";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/lime/ui/accordion";
import { Avatar } from "@/components/lime/ui/avatar";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { Chip } from "@/components/lime/ui/chip";
import { Field, FieldDescription, FieldLabel } from "@/components/lime/ui/field";
import { Input } from "@/components/lime/ui/input";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { Separator } from "@/components/lime/ui/separator";
import { Switch } from "@/components/lime/ui/switch";
import type { DashboardHeaderSession } from "@/components/site-shell";
import { ACE_META } from "@/data/ace";

type GuildAiStyle = "padrao" | "curto" | "tecnico";
type NewbieTarget = "user" | "all" | "app";
type AutoroleCategory = "user" | "app" | "all";
type LogCategory = "messages" | "members" | "moderation" | "server" | "voice";
type DashboardSection = "overview" | "ai" | "autorole" | "newbie" | "logs" | "general";

type DashboardPageProps = {
  readonly onSessionChange?: (session: DashboardHeaderSession | null) => void;
};

type DashboardNavGroup = "Painel" | "Módulos" | "Servidor";

const DASHBOARD_SECTIONS: readonly {
  readonly id: DashboardSection;
  readonly group: DashboardNavGroup;
  readonly label: string;
  readonly description: string;
  readonly icon: LimeIcon;
}[] = [
  {
    id: "overview",
    group: "Painel",
    label: "Visão geral",
    description: "Ative módulos rapidamente ou abra a configuração de cada recurso.",
    icon: Screen,
  },
  {
    id: "ai",
    group: "Módulos",
    label: "Agente",
    description: "Estilo de resposta, cooldown, ferramentas e memória do servidor.",
    icon: Send,
  },
  {
    id: "autorole",
    group: "Módulos",
    label: "Autorole",
    description: "Cargos entregues automaticamente quando alguém entra.",
    icon: CheckmarkFilled,
  },
  {
    id: "newbie",
    group: "Módulos",
    label: "Novato",
    description: "Cargo temporário removido automaticamente após o prazo.",
    icon: Time,
  },
  {
    id: "logs",
    group: "Módulos",
    label: "Logs",
    description: "Auditoria de mensagens, membros, moderação, servidor e voz.",
    icon: Notification,
  },
  {
    id: "general",
    group: "Servidor",
    label: "Geral",
    description: "Prefixo dos comandos neste servidor.",
    icon: Edit,
  },
];

const NAV_GROUPS: readonly DashboardNavGroup[] = ["Painel", "Módulos", "Servidor"];

const LOG_CATEGORIES: readonly {
  readonly id: LogCategory;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: "messages", label: "Mensagens", description: "Edições e exclusões" },
  { id: "members", label: "Membros", description: "Entradas, saídas, apelidos e cargos" },
  { id: "moderation", label: "Moderação", description: "Banimentos, expulsões e punições" },
  { id: "server", label: "Servidor", description: "Canais e cargos criados ou editados" },
  { id: "voice", label: "Voz", description: "Entradas, saídas e trocas de call" },
];

type DashboardUser = {
  readonly id: string;
  readonly username: string;
  readonly discriminator?: string | null;
  readonly globalName: string | null;
  readonly avatarUrl: string | null;
};

type DashboardGuildSummary = {
  readonly id: string;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly botPresent: boolean;
};

type DashboardBotInfo = {
  readonly id: string;
  readonly username: string;
};

type GuildChannel = {
  readonly id: string;
  readonly name: string;
  readonly type: number;
  readonly position: number;
};

type GuildRole = {
  readonly id: string;
  readonly name: string;
  readonly color: number;
  readonly position: number;
  readonly managed: boolean;
};

type GuildResources = {
  readonly channels: readonly GuildChannel[];
  readonly roles: readonly GuildRole[];
};

type PendingNewbieEntry = {
  readonly userId: string;
  readonly roleId: string;
  readonly expiresAt: number;
};

type PendingNewbiesInfo = {
  readonly count: number;
  readonly entries: readonly PendingNewbieEntry[];
};

type AiRuntimeInfo = {
  readonly enabled: boolean;
  readonly accountsCount: number;
  readonly providerLabel?: string;
  readonly classifierEnabled?: boolean;
  readonly models: {
    readonly ultraFast: string;
    readonly fast: string;
    readonly agent: string;
    readonly deep: string;
    readonly fallback: string;
    readonly classifier: string;
  };
};

type AuthState = {
  readonly loading: boolean;
  readonly apiReachable: boolean;
  readonly configured: boolean;
  readonly authenticated: boolean;
  readonly redirectUri: string;
  readonly bot: DashboardBotInfo | null;
  readonly user: DashboardUser | null;
  readonly guilds: readonly DashboardGuildSummary[];
};

type GuildLogsSettings = {
  readonly enabled: boolean;
  readonly channelId: string;
  readonly channels: Partial<Record<LogCategory, string>>;
  readonly disabled: readonly LogCategory[];
  readonly ignoredChannels: readonly string[];
  readonly ignoreBots: boolean;
};

type GuildSettings = {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly ai: {
    readonly enabled: boolean;
    readonly style: GuildAiStyle;
    readonly cooldownSec: number;
    readonly canvas: boolean;
    readonly web: boolean;
    readonly memory: boolean;
    readonly channels: readonly string[];
  };
  readonly autorole: {
    readonly user: readonly string[] | "off";
    readonly app: readonly string[] | "off";
    readonly all: readonly string[] | "off";
  };
  readonly newbie: {
    readonly enabled: boolean;
    readonly role: string;
    readonly duration: string;
    readonly target: NewbieTarget;
  };
  readonly logs: GuildLogsSettings;
};

type GuildConfigApiResponse = {
  readonly prefix?: string;
  readonly ai?: {
    readonly enabled?: boolean;
    readonly style?: GuildAiStyle;
    readonly cooldownSec?: number;
    readonly canvas?: boolean;
    readonly web?: boolean;
    readonly memory?: boolean;
    readonly channels?: string[];
  };
  readonly autorole?: {
    readonly user?: string[] | "off";
    readonly app?: string[] | "off";
    readonly all?: string[] | "off";
  };
  readonly newbie?: {
    readonly enabled?: boolean;
    readonly roleId?: string;
    readonly durationMs?: number;
    readonly target?: NewbieTarget;
  } | null;
  readonly logs?: {
    readonly enabled?: boolean;
    readonly channelId?: string;
    readonly channels?: Partial<Record<LogCategory, string>>;
    readonly disabled?: LogCategory[];
    readonly ignoredChannels?: string[];
    readonly ignoreBots?: boolean;
  } | null;
  readonly pendingNewbies?: PendingNewbiesInfo;
  readonly guildMemos?: readonly string[];
  readonly aiRuntime?: AiRuntimeInfo;
};

const STORAGE_KEY = "ace-dashboard-guilds-v1";
const ID_RE = /^\d+$/;

const EMPTY_LOGS: GuildLogsSettings = {
  enabled: false,
  channelId: "",
  channels: {},
  disabled: [],
  ignoredChannels: [],
  ignoreBots: true,
};

const EMPTY_RESOURCES: GuildResources = {
  channels: [],
  roles: [],
};

const EMPTY_PENDING_NEWBIES: PendingNewbiesInfo = {
  count: 0,
  entries: [],
};

const PREVIEW_RESOURCES: GuildResources = {
  channels: [
    { id: "100100100100100101", name: "geral", type: 0, position: 0 },
    { id: "100100100100100102", name: "papo-ia", type: 0, position: 1 },
    { id: "100100100100100103", name: "ajuda", type: 0, position: 2 },
    { id: "100100100100100104", name: "comandos", type: 0, position: 3 },
    { id: "100100100100100105", name: "logs", type: 0, position: 4 },
    { id: "100100100100100106", name: "log-moderacao", type: 0, position: 5 },
    { id: "100100100100100107", name: "staff", type: 0, position: 6 },
  ],
  roles: [
    { id: "200200200200200201", name: "Membro", color: 0x648de5, position: 5, managed: false },
    { id: "200200200200200202", name: "Comunidade", color: 0x34b878, position: 4, managed: false },
    { id: "200200200200200203", name: "Visitante", color: 0x8c919a, position: 3, managed: false },
    { id: "200200200200200204", name: "Novato", color: 0xf5841f, position: 2, managed: false },
    { id: "200200200200200205", name: "Bot", color: 0x9eb7e5, position: 1, managed: false },
  ],
};

const PREVIEW_MEMOS: readonly string[] = [
  "A comunidade faz encontros semanais às sextas às 20h.",
  "O canal #ajuda é focado em dúvidas sobre Fluxer e bots.",
];

const PREVIEW_AI_RUNTIME: AiRuntimeInfo = {
  enabled: true,
  accountsCount: 2,
  providerLabel: "Groq + NVIDIA NIM",
  classifierEnabled: false,
  models: {
    ultraFast: "gpt-oss-20b",
    fast: "gpt-oss-20b",
    agent: "gpt-oss-20b",
    deep: "gpt-oss-20b",
    fallback: "gpt-oss-20b",
    classifier: "desligado",
  },
};

const DURATION_PRESETS: readonly string[] = ["10m", "1h", "24h", "3d", "7d", "30d"];
const PREFIX_PRESETS: readonly string[] = ["a.", "!", "?", "."];

const DEFAULT_GUILDS: readonly GuildSettings[] = [
  {
    id: "comunidade-fluxer",
    name: "Comunidade Fluxer",
    prefix: "a.",
    ai: {
      enabled: true,
      style: "padrao",
      cooldownSec: 5,
      canvas: true,
      web: true,
      memory: true,
      channels: ["100100100100100102", "100100100100100101"],
    },
    autorole: {
      user: ["200200200200200201"],
      app: ["200200200200200205"],
      all: "off",
    },
    newbie: {
      enabled: true,
      role: "200200200200200204",
      duration: "24h",
      target: "user",
    },
    logs: {
      enabled: true,
      channelId: "100100100100100105",
      channels: { moderation: "100100100100100106" },
      disabled: ["voice"],
      ignoredChannels: ["100100100100100107"],
      ignoreBots: true,
    },
  },
  {
    id: "servidor-testes",
    name: "Servidor de Testes",
    prefix: "!",
    ai: {
      enabled: true,
      style: "curto",
      cooldownSec: 3,
      canvas: true,
      web: false,
      memory: false,
      channels: [],
    },
    autorole: {
      user: "off",
      app: "off",
      all: ["200200200200200203"],
    },
    newbie: {
      enabled: false,
      role: "200200200200200204",
      duration: "1h",
      target: "all",
    },
    logs: { ...EMPTY_LOGS },
  },
];

function formatDurationMs(ms: number): string {
  const mins = Math.round(ms / 60_000);
  if (mins % (60 * 24) === 0) return `${mins / (60 * 24)}d`;
  if (mins % 60 === 0) return `${mins / 60}h`;
  return `${Math.max(1, mins)}m`;
}

function formatRemainingMs(expiresAt: number): string {
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 60_000) return "expirando em breve";
  const totalMins = Math.ceil(diffMs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `em ${days}d ${hours}h` : `em ${days}d`;
  if (hours > 0) return mins > 0 ? `em ${hours}h ${mins}m` : `em ${hours}h`;
  return `em ${mins}m`;
}

function parseDurationToMs(raw: string): number {
  const m = /^(\d+)\s*([mhd])$/i.exec(raw.trim());
  if (!m) return 24 * 60 * 60_000;
  const n = Number.parseInt(m[1]!, 10);
  const unit = m[2]!.toLowerCase();
  const mult = unit === "d" ? 86_400_000 : unit === "h" ? 3_600_000 : 60_000;
  return Math.min(30 * 86_400_000, Math.max(60_000, n * mult));
}

function normalizeSavedGuild(item: Partial<GuildSettings>, fallback: GuildSettings): GuildSettings {
  return {
    id: item.id ?? fallback.id,
    name: item.name ?? fallback.name,
    prefix: item.prefix ?? fallback.prefix,
    ai: {
      ...fallback.ai,
      ...(item.ai ?? {}),
      channels: Array.isArray(item.ai?.channels) ? item.ai.channels : fallback.ai.channels,
    },
    autorole: {
      ...fallback.autorole,
      ...(item.autorole ?? {}),
    },
    newbie: {
      ...fallback.newbie,
      ...(item.newbie ?? {}),
    },
    logs: {
      ...fallback.logs,
      ...(item.logs ?? {}),
      channels: item.logs?.channels ?? fallback.logs.channels,
      disabled: Array.isArray(item.logs?.disabled) ? item.logs.disabled : fallback.logs.disabled,
      ignoredChannels: Array.isArray(item.logs?.ignoredChannels)
        ? item.logs.ignoredChannels
        : fallback.logs.ignoredChannels,
    },
  };
}

function loadSavedGuilds(): GuildSettings[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_GUILDS];
    const parsed = JSON.parse(raw) as Partial<GuildSettings>[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item, idx) =>
        normalizeSavedGuild(item, DEFAULT_GUILDS[idx] ?? DEFAULT_GUILDS[0]!),
      );
    }
  } catch {
    return [...DEFAULT_GUILDS];
  }
  return [...DEFAULT_GUILDS];
}

function mapApiConfigToGuild(
  guildMeta: { readonly id: string; readonly name: string },
  data: GuildConfigApiResponse,
): GuildSettings {
  return {
    id: guildMeta.id,
    name: guildMeta.name,
    prefix: data.prefix ?? "a.",
    ai: {
      enabled: data.ai?.enabled ?? true,
      style: data.ai?.style ?? "padrao",
      cooldownSec: data.ai?.cooldownSec ?? 5,
      canvas: data.ai?.canvas ?? true,
      web: data.ai?.web ?? true,
      memory: data.ai?.memory ?? true,
      channels: data.ai?.channels ?? [],
    },
    autorole: {
      user: data.autorole?.user ?? "off",
      app: data.autorole?.app ?? "off",
      all: data.autorole?.all ?? "off",
    },
    newbie: {
      enabled: data.newbie?.enabled ?? false,
      role: data.newbie?.roleId ?? "",
      duration: data.newbie?.durationMs ? formatDurationMs(data.newbie.durationMs) : "24h",
      target: data.newbie?.target ?? "user",
    },
    logs: {
      enabled: data.logs?.enabled ?? false,
      channelId: data.logs?.channelId ?? "",
      channels: data.logs?.channels ?? {},
      disabled: data.logs?.disabled ?? [],
      ignoredChannels: data.logs?.ignoredChannels ?? [],
      ignoreBots: data.logs?.ignoreBots ?? true,
    },
  };
}

function readAuthErrorFromHash(): string | null {
  const idx = window.location.hash.indexOf("?");
  if (idx === -1) return null;
  const params = new URLSearchParams(window.location.hash.slice(idx + 1));
  const code = params.get("auth_error");
  const detail = params.get("auth_detail");
  if (!code) return null;
  if (code === "missing_secret") {
    return "Configure FLUXER_CLIENT_SECRET no .env do bot para habilitar o login OAuth2.";
  }
  if (code === "invalid_state") {
    return "Sessão de login expirada ou inválida. Tente entrar novamente.";
  }
  const base =
    "Não foi possível concluir o login com o Fluxer. Verifique o redirect URI e as credenciais.";
  return detail ? `${base} (${detail})` : base;
}

const AUTOROLE_META: readonly {
  readonly key: AutoroleCategory;
  readonly title: string;
  readonly description: string;
}[] = [
  {
    key: "user",
    title: "Pessoas",
    description: "Cargos entregues automaticamente para novos membros humanos.",
  },
  {
    key: "app",
    title: "Bots",
    description: "Cargos entregues quando um bot entra no servidor.",
  },
  {
    key: "all",
    title: "Todos",
    description: "Cargos aplicados tanto para pessoas quanto para bots.",
  },
];

export function DashboardPage({ onSessionChange }: DashboardPageProps = {}) {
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
  const [previewMode, setPreviewMode] = useState(false);
  const [authError] = useState<string | null>(() => readAuthErrorFromHash());
  const [savedGuilds, setSavedGuilds] = useState<GuildSettings[]>(() =>
    loadSavedGuilds(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [serverSearch, setServerSearch] = useState("");
  const [activeSection, setActiveSection] = useState<DashboardSection>("overview");
  const [draft, setDraft] = useState<GuildSettings>(
    () => loadSavedGuilds()[0]!,
  );
  const [guildResources, setGuildResources] = useState<GuildResources>(EMPTY_RESOURCES);
  const [pendingNewbies, setPendingNewbies] = useState<PendingNewbiesInfo>(EMPTY_PENDING_NEWBIES);
  const [guildMemos, setGuildMemos] = useState<readonly string[]>([]);
  const [previewMemos, setPreviewMemos] = useState<readonly string[]>(() => [...PREVIEW_MEMOS]);
  const [aiRuntime, setAiRuntime] = useState<AiRuntimeInfo | null>(null);
  const [customChannel, setCustomChannel] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customIgnoredChannel, setCustomIgnoredChannel] = useState("");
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
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastTone, setToastTone] = useState<"ok" | "error">("ok");
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, tone: "ok" | "error" = "ok") => {
    setSaveMessage(message);
    setToastTone(tone);
    setToastOpen(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastOpen(false);
      toastTimerRef.current = null;
    }, 2400);
  };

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

  const isLive = auth.authenticated && !previewMode;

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
        throw new Error(`Erro HTTP ${res.status}`);
      }
      return (await res.json()) as GuildConfigApiResponse;
    });

    const fetchResources = fetch(`/api/guilds/${selectedId}/resources`, {
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) return EMPTY_RESOURCES;
        const parsed = (await res.json()) as Partial<GuildResources>;
        return {
          channels: Array.isArray(parsed.channels) ? parsed.channels : [],
          roles: Array.isArray(parsed.roles) ? parsed.roles : [],
        };
      })
      .catch(() => EMPTY_RESOURCES);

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
        setGuildResources(resources);
        setPendingNewbies(data.pendingNewbies ?? EMPTY_PENDING_NEWBIES);
        setGuildMemos(Array.isArray(data.guildMemos) ? data.guildMemos : []);
        setAiRuntime(data.aiRuntime ?? null);
        setSaveMessage(null);
        setConfigLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setConfigLoading(false);
        setConfigError(
          `Não foi possível carregar as configurações de ${guildMeta.name}. Verifique se o bot está rodando e tente novamente.`,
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
      setSaveMessage(null);
      setLogsTestFeedback(null);
    }
  }, [savedCurrent, isLive]);

  const activeResources = isLive ? guildResources : PREVIEW_RESOURCES;
  const activeMemos = isLive ? guildMemos : previewMemos;
  const activeAiRuntime = isLive ? aiRuntime : PREVIEW_AI_RUNTIME;
  const activePendingNewbies = useMemo<PendingNewbiesInfo>(() => {
    if (isLive) return pendingNewbies;
    const now = Date.now();
    return {
      count: 2,
      entries: [
        { userId: "300300300300300301", roleId: "200200200200200204", expiresAt: now + 4 * 3_600_000 },
        { userId: "300300300300300302", roleId: "200200200200200204", expiresAt: now + 18 * 3_600_000 },
      ],
    };
  }, [isLive, pendingNewbies]);

  const channelMap = useMemo(() => {
    const map = new Map<string, GuildChannel>();
    for (const ch of activeResources.channels) map.set(ch.id, ch);
    return map;
  }, [activeResources.channels]);

  const roleMap = useMemo(() => {
    const map = new Map<string, GuildRole>();
    for (const role of activeResources.roles) map.set(role.id, role);
    return map;
  }, [activeResources.roles]);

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

  const liveGuildsWithBot = useMemo(
    () => auth.guilds.filter((g) => g.botPresent),
    [auth.guilds],
  );
  const liveGuildsWithoutBot = useMemo(
    () => auth.guilds.filter((g) => !g.botPresent),
    [auth.guilds],
  );
  const activeLiveGuild = isLive && selectedId
    ? liveGuildsWithBot.find((g) => g.id === selectedId)
    : undefined;
  const botLabel = auth.bot?.username || "Ace";
  const botInviteBase = auth.bot?.id
    ? `https://web.fluxer.app/oauth2/authorize?client_id=${auth.bot.id}&scope=bot&permissions=8`
    : ACE_META.inviteUrl;
  const dirty = JSON.stringify(draft) !== JSON.stringify(savedCurrent);

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      void 0;
    }
    setAuth((prev) => ({
      ...prev,
      authenticated: false,
      user: null,
      guilds: [],
    }));
    setSelectedId(null);
    setPreviewMode(false);
  }, []);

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
    setSaving(true);
    setSaveMessage(null);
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

        const res = await fetch(`/api/guilds/${draft.id}/config`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prefix: draft.prefix,
            ai: {
              enabled: draft.ai.enabled,
              style: draft.ai.style,
              cooldownSec: draft.ai.cooldownSec,
              canvas: draft.ai.canvas,
              web: draft.ai.web,
              memory: draft.ai.memory,
              channels: draft.ai.channels.filter((c) => ID_RE.test(c)),
            },
            autorole: {
              user:
                draft.autorole.user === "off"
                  ? "off"
                  : draft.autorole.user.filter((r) => ID_RE.test(r)),
              app:
                draft.autorole.app === "off"
                  ? "off"
                  : draft.autorole.app.filter((r) => ID_RE.test(r)),
              all:
                draft.autorole.all === "off"
                  ? "off"
                  : draft.autorole.all.filter((r) => ID_RE.test(r)),
            },
            newbie: ID_RE.test(draft.newbie.role.trim())
              ? {
                  enabled: draft.newbie.enabled,
                  roleId: draft.newbie.role.trim(),
                  durationMs: parseDurationToMs(draft.newbie.duration),
                  target: draft.newbie.target,
                }
              : null,
            logs: hasLogsConfig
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
          }),
        });
        if (!res.ok) throw new Error("Save failed");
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
    setSavedGuilds(nextGuilds);
    showToast("Configurações salvas localmente.", "ok");
    setSaving(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextGuilds));
    } catch {
      return;
    }
  };

  const handleReset = () => {
    setDraft(savedCurrent);
    setSaveMessage(null);
    setLogsTestFeedback(null);
  };

  const handleClearMemos = async () => {
    setClearingMemos(true);
    if (!isLive) {
      setPreviewMemos([]);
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
          [category]: next.length > 0 ? next : "off",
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
    toggleAutoroleItem(category, formatted);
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
    if (!draft.logs.ignoredChannels.includes(formatted)) {
      toggleIgnoredLogChannel(formatted);
    }
    setCustomIgnoredChannel("");
  };

  const aiChannelIds = useMemo(
    () => [
      ...new Set([
        ...activeResources.channels.map((c) => c.id),
        ...draft.ai.channels,
      ]),
    ],
    [activeResources.channels, draft.ai.channels],
  );

  const logsChannelIds = useMemo(
    () => [
      ...new Set([
        ...activeResources.channels.map((c) => c.id),
        ...(draft.logs.channelId ? [draft.logs.channelId] : []),
      ]),
    ],
    [activeResources.channels, draft.logs.channelId],
  );

  const logsIgnoredIds = useMemo(
    () => [
      ...new Set([
        ...activeResources.channels.map((c) => c.id),
        ...draft.logs.ignoredChannels,
      ]),
    ],
    [activeResources.channels, draft.logs.ignoredChannels],
  );

  const newbieRoleIds = useMemo(
    () => [
      ...new Set([
        ...activeResources.roles.map((r) => r.id),
        ...(draft.newbie.role.trim() ? [draft.newbie.role.trim()] : []),
      ]),
    ],
    [activeResources.roles, draft.newbie.role],
  );

  const dedicatedOverridesCount = useMemo(
    () => Object.values(draft.logs.channels).filter(Boolean).length,
    [draft.logs.channels],
  );

  if (auth.loading && !previewMode) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col items-center justify-center gap-6 px-4 py-16 sm:px-6 sm:py-24">
        <Card variant="outline" className="w-full gap-3 p-8 text-center">
          <CardHeader className="items-center">
            <CardTitle className="text-lg">
              Verificando sessão com o Fluxer...
            </CardTitle>
            <CardDescription>
              Carregando sua conta e a lista de servidores gerenciáveis.
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (!auth.authenticated && !previewMode) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col items-center justify-center gap-6 px-4 py-16 sm:px-6 sm:py-24">
        <Card variant="outline" className="w-full gap-6 p-6 sm:p-8">
          <CardHeader className="items-center text-center">
            <img
              src="./assets/expressions/ace-01-normal.png"
              alt="Ace"
              width={56}
              height={56}
              className="mb-2 size-14 shrink-0"
            />
            <CardTitle className="text-xl sm:text-2xl">
              Entrar com o Fluxer
            </CardTitle>
            <CardDescription className="max-w-md text-base">
              Conecte sua conta do Fluxer para escolher um servidor e configurar
              o agente, autorole, novato, logs e prefixo do Ace.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {authError && (
              <div
                role="alert"
                className="rounded-panel border border-line bg-danger-tint px-4 py-3 text-sm text-danger-text"
              >
                {authError}
              </div>
            )}

            {!auth.loading && (!auth.apiReachable || !auth.configured) && (
              <div className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-4 text-xs leading-normal text-fg-2">
                <span className="font-semibold text-fg">
                  Configuração do login OAuth2
                </span>
                <span>
                  Adicione <code className="font-mono">FLUXER_CLIENT_SECRET</code>{" "}
                  no <code className="font-mono">.env</code> do bot, registre o
                  callback{" "}
                  <code className="font-mono">{auth.redirectUri}</code> no
                  portal de desenvolvedor do Fluxer e rode o bot junto com o
                  site.
                </span>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-col items-stretch gap-3">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              render={<a href="/api/auth/login" />}
              nativeButton={false}
            >
              Entrar com Fluxer
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => setPreviewMode(true)}
            >
              Abrir prévia local sem login
            </Button>
          </CardFooter>
        </Card>
      </main>
    );
  }

  const selectableGuilds = isLive
    ? liveGuildsWithBot.map((g) => ({
        id: g.id,
        name: g.name,
        iconUrl: g.iconUrl,
      }))
    : savedGuilds.map((g) => ({
        id: g.id,
        name: g.name,
        iconUrl: null as string | null,
      }));

  if (!selectedId) {
    const query = serverSearch.trim().toLowerCase();
    const filteredSelectable = query
      ? selectableGuilds.filter((g) => g.name.toLowerCase().includes(query))
      : selectableGuilds;
    const filteredWithoutBot = query
      ? liveGuildsWithoutBot.filter((g) => g.name.toLowerCase().includes(query))
      : liveGuildsWithoutBot;
    const totalServersCount =
      selectableGuilds.length + (isLive ? liveGuildsWithoutBot.length : 0);

    return (
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
        <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
                Seus servidores
              </h1>
              {!isLive && <Badge variant="outline">Prévia local</Badge>}
            </div>
            <p className="max-w-prose text-sm text-fg-2 sm:text-base">
              {isLive
                ? "Escolha um servidor para gerenciar módulos, permissões e respostas do Ace."
                : "Modo prévia local. Selecione um servidor de exemplo ou entre com o Fluxer para gerenciar os seus."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {totalServersCount >= 2 && (
              <div className="w-full sm:w-64">
                <Input
                  type="search"
                  aria-label="Buscar servidor"
                  value={serverSearch}
                  onValueChange={setServerSearch}
                  placeholder="Buscar servidor..."
                />
              </div>
            )}
            {!auth.user && (
              <Button
                variant="primary"
                size="sm"
                render={<a href="/api/auth/login" />}
                nativeButton={false}
              >
                Entrar com Fluxer
              </Button>
            )}
          </div>
        </section>

        {selectableGuilds.length === 0 ? (
          <Card variant="outline" className="p-8 text-center">
            <CardHeader className="items-center">
              <CardTitle>Nenhum servidor pronto para configurar</CardTitle>
              <CardDescription className="max-w-md">
                {auth.guilds.length === 0
                  ? "Você precisa ter permissão de Gerenciar Servidor em pelo menos um servidor no Fluxer."
                  : "Adicione o Ace em um dos seus servidores abaixo e recarregue a página."}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : filteredSelectable.length === 0 ? (
          <Card variant="surface" className="p-6 text-center">
            <p className="text-sm text-fg-2">
              Nenhum servidor encontrado para &ldquo;{serverSearch.trim()}&rdquo;.
            </p>
          </Card>
        ) : (
          <section
            aria-label="Servidores com acesso de configuração"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredSelectable.map((guild) => (
              <Card
                key={guild.id}
                variant="outline"
                className="justify-between gap-5 overflow-hidden p-0 transition-colors duration-(--dur-fast) ease-(--ease-out) hover:border-line-strong"
              >
                <div className="flex items-center gap-3.5 border-b border-line bg-surface p-5">
                  <Avatar
                    src={guild.iconUrl ?? undefined}
                    name={guild.name}
                    size="lg"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <CardTitle className="truncate text-base">
                      {guild.name}
                    </CardTitle>
                    <span className="text-xs text-fg-3">
                      {isLive ? "Pronto para configurar" : "Servidor de exemplo"}
                    </span>
                  </div>
                </div>

                <CardFooter className="px-5 pt-0 pb-5">
                  <Button
                    variant="solid"
                    size="sm"
                    className="w-full justify-between"
                    onClick={() => {
                      setActiveSection("overview");
                      setSelectedId(guild.id);
                    }}
                  >
                    <span>Gerenciar</span>
                    <Icon icon={ChevronRight} size={16} />
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </section>
        )}

        {isLive && filteredWithoutBot.length > 0 && (
          <section className="flex flex-col gap-4 border-t border-line pt-8">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-fg">
                Adicionar em outro servidor
              </h2>
              <p className="text-sm text-fg-2">
                Servidores onde você tem permissão de gerenciamento, mas o Ace
                ainda não entrou.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWithoutBot.map((guild) => (
                <Card
                  key={guild.id}
                  variant="surface"
                  className="justify-between gap-4 p-5"
                >
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={guild.iconUrl ?? undefined}
                      name={guild.name}
                      size="md"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-medium text-fg">
                        {guild.name}
                      </span>
                      <span className="text-xs text-fg-3">Não adicionado</span>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    render={
                      <a
                        href={`${botInviteBase}&guild_id=${guild.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                    nativeButton={false}
                  >
                    + Adicionar Ace
                  </Button>
                </Card>
              ))}
            </div>
          </section>
        )}
      </main>
    );
  }

  const activeGuildMeta = selectableGuilds.find((g) => g.id === selectedId);
  const activeGuildName = activeGuildMeta?.name ?? draft.name;

  const autoroleActiveCount = (["user", "app", "all"] as const).filter(
    (k) => Array.isArray(draft.autorole[k]) && draft.autorole[k].length > 0,
  ).length;

  const isSectionEnabled = (id: DashboardSection): boolean | null => {
    if (id === "ai") return draft.ai.enabled;
    if (id === "autorole") return autoroleActiveCount > 0;
    if (id === "newbie") return draft.newbie.enabled;
    if (id === "logs") {
      const hasChannel =
        Boolean(draft.logs.channelId.trim()) || dedicatedOverridesCount > 0;
      return draft.logs.enabled && hasChannel;
    }
    return null;
  };

  const activeSectionMeta =
    DASHBOARD_SECTIONS.find((sec) => sec.id === activeSection) ??
    DASHBOARD_SECTIONS[0]!;

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <aside
        aria-label="Opções de customização do servidor"
        className="w-full shrink-0 border-b border-line bg-surface p-4 lg:w-68 lg:border-e lg:border-b-0 lg:p-5"
      >
        <div className="flex flex-col gap-5 lg:sticky lg:top-20">
          <div className="flex flex-col gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => setSelectedId(null)}
            >
              <Icon icon={ChevronLeft} size={16} />
              Servidores
            </Button>

            <div className="flex w-full items-center gap-3 rounded-panel border border-line bg-page p-2.5">
              <Avatar
                src={activeGuildMeta?.iconUrl ?? undefined}
                name={activeGuildName}
                size="sm"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold text-fg">
                  {activeGuildName}
                </span>
                <span className="font-mono text-xs text-fg-3">
                  {isLive ? `prefixo ${draft.prefix || "a."}` : "Prévia local"}
                </span>
              </div>
            </div>

            {selectableGuilds.length > 1 && (
              <div
                role="group"
                aria-label="Trocar rapidamente de servidor"
                className="flex flex-wrap items-center gap-1.5 px-0.5"
              >
                {selectableGuilds.map((guild) => {
                  const isCurrent = guild.id === selectedId;
                  return (
                    <Button
                      key={guild.id}
                      variant={isCurrent ? "secondary" : "ghost"}
                      size="icon-sm"
                      title={guild.name}
                      aria-label={`Trocar para ${guild.name}`}
                      aria-pressed={isCurrent}
                      onClick={() => setSelectedId(guild.id)}
                    >
                      <Avatar
                        src={guild.iconUrl ?? undefined}
                        name={guild.name}
                        size="xs"
                      />
                    </Button>
                  );
                })}
              </div>
            )}
          </div>

          <nav
            aria-label="Seções do painel (mobile)"
            className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
          >
            {DASHBOARD_SECTIONS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <Button
                  key={sec.id}
                  variant={active ? "secondary" : "ghost"}
                  size="sm"
                  aria-current={active ? "page" : undefined}
                  className="shrink-0"
                  onClick={() => setActiveSection(sec.id)}
                >
                  <Icon icon={sec.icon} size={16} />
                  <span>{sec.label}</span>
                </Button>
              );
            })}
          </nav>

          <nav className="hidden flex-col gap-5 lg:flex">
            {NAV_GROUPS.map((group) => (
              <div key={group} className="flex flex-col gap-1">
                <span className="px-3 pb-1 text-xs font-semibold text-fg-3">
                  {group}
                </span>
                {DASHBOARD_SECTIONS.filter((s) => s.group === group).map((sec) => {
                  const active = activeSection === sec.id;
                  const enabled = isSectionEnabled(sec.id);
                  return (
                    <Button
                      key={sec.id}
                      variant={active ? "secondary" : "ghost"}
                      size="sm"
                      aria-current={active ? "page" : undefined}
                      className="w-full justify-between"
                      onClick={() => setActiveSection(sec.id)}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon icon={sec.icon} size={16} />
                        <span>{sec.label}</span>
                      </span>
                      {enabled !== null ? (
                        <span
                          aria-label={enabled ? "Ativo" : "Desativado"}
                          className={
                            enabled
                              ? "size-2 rounded-full bg-success"
                              : "size-2 rounded-full bg-line-strong"
                          }
                        />
                      ) : sec.id === "general" ? (
                        <span className="font-mono text-xs text-fg-3">
                          {draft.prefix || "a."}
                        </span>
                      ) : null}
                    </Button>
                  );
                })}
              </div>
            ))}
          </nav>

          {!auth.user && (
            <div className="pt-2">
              <Button
                variant="solid"
                size="sm"
                className="w-full"
                render={<a href="/api/auth/login" />}
                nativeButton={false}
              >
                Entrar com Fluxer
              </Button>
            </div>
          )}
        </div>
      </aside>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8 sm:py-10">
        <header className="flex flex-col gap-1.5 border-b border-line pb-5">
          <div className="flex items-center gap-1.5 text-xs text-fg-3">
            <span>{activeGuildName}</span>
            <span>/</span>
            <span className="text-fg-2">{activeSectionMeta.label}</span>
          </div>
          <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg">
            {activeSectionMeta.label}
          </h1>
          <p className="text-sm text-fg-2">{activeSectionMeta.description}</p>
        </header>

        {isLive && configLoading ? (
          <Card variant="outline" className="p-8 text-center">
            <CardHeader className="items-center">
              <CardTitle>
                Carregando configurações de {activeLiveGuild?.name ?? activeGuildName}...
              </CardTitle>
              <CardDescription className="max-w-md">
                Buscando prefixo, agente, autorole, novato, logs e canais direto no{" "}
                {botLabel}.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : isLive && configError ? (
          <Card variant="outline" className="p-8 text-center">
            <CardHeader className="items-center">
              <CardTitle>Erro ao carregar configurações</CardTitle>
              <CardDescription className="max-w-md">
                {configError}
              </CardDescription>
            </CardHeader>
            <CardFooter className="justify-center pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfigReloadKey((k) => k + 1)}
              >
                Tentar novamente
              </Button>
            </CardFooter>
          </Card>
        ) : (
          <>
            {activeSection === "overview" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card variant="outline" className="justify-between gap-5 p-5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Icon icon={Send} size={20} className="text-fg-2" />
                        <CardTitle className="text-base">Agente</CardTitle>
                      </div>
                      <Switch
                        aria-label="Ativar agente"
                        checked={draft.ai.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, enabled: checked },
                          }))
                        }
                      />
                    </div>
                    <CardDescription>
                      Estilo {draft.ai.style} · cooldown {draft.ai.cooldownSec}s
                      {draft.ai.channels.length > 0
                        ? ` · ${draft.ai.channels.length} canal${draft.ai.channels.length === 1 ? "" : "is"}`
                        : " · todos os canais"}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setActiveSection("ai")}
                    >
                      <span>Configurar agente</span>
                      <Icon icon={ChevronRight} size={16} />
                    </Button>
                  </CardFooter>
                </Card>

                <Card variant="outline" className="justify-between gap-5 p-5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Icon icon={CheckmarkFilled} size={20} className="text-fg-2" />
                        <CardTitle className="text-base">Autorole</CardTitle>
                      </div>
                      <Badge variant={autoroleActiveCount > 0 ? "success" : "neutral"}>
                        {autoroleActiveCount > 0
                          ? `${autoroleActiveCount} ativo${autoroleActiveCount === 1 ? "" : "s"}`
                          : "Desligado"}
                      </Badge>
                    </div>
                    <CardDescription>
                      Cargos automáticos para pessoas, bots ou todos os membros ao entrar.
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setActiveSection("autorole")}
                    >
                      <span>Configurar autorole</span>
                      <Icon icon={ChevronRight} size={16} />
                    </Button>
                  </CardFooter>
                </Card>

                <Card variant="outline" className="justify-between gap-5 p-5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Icon icon={Time} size={20} className="text-fg-2" />
                        <CardTitle className="text-base">Novato</CardTitle>
                      </div>
                      <Switch
                        aria-label="Ativar cargo de novato"
                        checked={draft.newbie.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: { ...prev.newbie, enabled: checked },
                          }))
                        }
                      />
                    </div>
                    <CardDescription>
                      {draft.newbie.role.trim()
                        ? `${formatRoleLabel(draft.newbie.role.trim())} por ${draft.newbie.duration}`
                        : `Duração ${draft.newbie.duration} · nenhum cargo definido`}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setActiveSection("newbie")}
                    >
                      <span>Configurar novato</span>
                      <Icon icon={ChevronRight} size={16} />
                    </Button>
                  </CardFooter>
                </Card>

                <Card variant="outline" className="justify-between gap-5 p-5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Icon icon={Notification} size={20} className="text-fg-2" />
                        <CardTitle className="text-base">Logs</CardTitle>
                      </div>
                      <Switch
                        aria-label="Ativar logs"
                        checked={draft.logs.enabled}
                        onCheckedChange={(checked) =>
                          setDraft((prev) => ({
                            ...prev,
                            logs: { ...prev.logs, enabled: checked },
                          }))
                        }
                      />
                    </div>
                    <CardDescription>
                      {draft.logs.channelId.trim()
                        ? `Canal padrão ${formatChannelLabel(draft.logs.channelId.trim())} · ${LOG_CATEGORIES.length - draft.logs.disabled.length} categorias`
                        : "Defina um canal para registrar eventos do servidor."}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => setActiveSection("logs")}
                    >
                      <span>Configurar logs</span>
                      <Icon icon={ChevronRight} size={16} />
                    </Button>
                  </CardFooter>
                </Card>

                <Card variant="surface" className="justify-between gap-4 p-5 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Icon icon={Edit} size={20} className="text-fg-2" />
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-fg">
                          Prefixo do servidor
                        </span>
                        <span className="text-xs text-fg-2">
                          Prefixo atual:{" "}
                          <code className="font-mono font-medium text-fg">
                            {draft.prefix || "a."}
                          </code>
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveSection("general")}
                    >
                      Alterar prefixo
                    </Button>
                  </div>
                </Card>
              </div>
            )}

            {activeSection === "ai" && (
              <div className="flex flex-col gap-5">
                <Card variant="outline" className="p-6">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle>Agente no servidor</CardTitle>
                        <CardDescription>
                          Controla se o Ace responde quando mencionado com @Ace.
                        </CardDescription>
                      </div>
                      <Switch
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
                  </CardHeader>

                  <Separator decorative />

                  <CardContent
                    className={
                      draft.ai.enabled
                        ? "flex flex-col gap-6 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                        : "flex flex-col gap-6 opacity-55 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                    }
                  >
                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-medium text-fg">
                        Estilo de resposta
                      </span>
                      <Segmented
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
                        <SegmentedItem value="padrao">Padrão</SegmentedItem>
                        <SegmentedItem value="curto">Curto</SegmentedItem>
                        <SegmentedItem value="tecnico">Técnico</SegmentedItem>
                      </Segmented>
                    </div>

                    <div className="max-w-xs">
                      <Field name="ai-cooldown">
                        <FieldLabel>Cooldown por usuário (segundos)</FieldLabel>
                        <Input
                          type="number"
                          min={1}
                          max={120}
                          value={String(draft.ai.cooldownSec)}
                          onValueChange={(raw) => {
                            const parsed = Number.parseInt(raw, 10);
                            const clamped = Number.isFinite(parsed)
                              ? Math.min(120, Math.max(1, parsed))
                              : 5;
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, cooldownSec: clamped },
                            }));
                          }}
                        />
                        <FieldDescription>
                          Entre 1 e 120 segundos entre mensagens da mesma pessoa.
                        </FieldDescription>
                      </Field>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <span className="text-sm font-medium text-fg">
                        Recursos ativos
                      </span>
                      <div
                        role="group"
                        aria-label="Recursos do agente"
                        className="flex flex-wrap gap-2"
                      >
                        <Chip
                          pressed={draft.ai.canvas}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, canvas: pressed },
                            }))
                          }
                        >
                          Gráficos e imagens
                        </Chip>
                        <Chip
                          pressed={draft.ai.web}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, web: pressed },
                            }))
                          }
                        >
                          Pesquisa na web
                        </Chip>
                        <Chip
                          pressed={draft.ai.memory}
                          onPressedChange={(pressed) =>
                            setDraft((prev) => ({
                              ...prev,
                              ai: { ...prev.ai, memory: pressed },
                            }))
                          }
                        >
                          Memória do servidor
                        </Chip>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Canais permitidos
                        </span>
                        <span className="text-xs text-fg-2">
                          Deixe nenhum selecionado para permitir em todos os
                          canais (máximo de 20).
                        </span>
                      </div>

                      {aiChannelIds.length > 0 ? (
                        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-panel border border-line bg-surface p-3">
                          {aiChannelIds.map((channelId) => (
                            <Chip
                              key={channelId}
                              pressed={draft.ai.channels.includes(channelId)}
                              onPressedChange={() => toggleAiChannel(channelId)}
                            >
                              {formatChannelLabel(channelId)}
                            </Chip>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-fg-3">
                          Nenhum canal listado. Informe um ID numérico abaixo se quiser restringir.
                        </p>
                      )}

                      <div className="flex max-w-sm items-center gap-2">
                        <Input
                          aria-label="Adicionar canal por ID numérico"
                          value={customChannel}
                          onValueChange={(val) => {
                            setCustomChannel(val);
                            if (inputHint) setInputHint(null);
                          }}
                          placeholder="Adicionar por ID do canal"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={addCustomChannel}
                        >
                          Adicionar
                        </Button>
                      </div>
                      {inputHint && (
                        <p role="alert" className="text-xs text-danger-text">
                          {inputHint}
                        </p>
                      )}
                    </div>
                  </CardContent>

                  {activeAiRuntime && (
                    <>
                      <Separator decorative />
                      <CardFooter className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-fg-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={activeAiRuntime.enabled ? "success" : "neutral"}>
                            {activeAiRuntime.enabled ? "IA online" : "IA desativada"}
                          </Badge>
                          {activeAiRuntime.enabled && (
                            <span className="font-mono">
                              {activeAiRuntime.accountsCount}{" "}
                              {activeAiRuntime.accountsCount === 1 ? "credencial" : "credenciais"}
                              {activeAiRuntime.providerLabel ? ` · ${activeAiRuntime.providerLabel}` : ""}
                            </span>
                          )}
                        </div>
                        <span className="font-mono">
                          rápido: {activeAiRuntime.models.fast} · profundo:{" "}
                          {activeAiRuntime.models.deep}
                        </span>
                      </CardFooter>
                    </>
                  )}
                </Card>

                <Card variant="outline" className="p-6">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <CardTitle>Memórias do servidor</CardTitle>
                          <Badge variant="neutral">{activeMemos.length}</Badge>
                        </div>
                        <CardDescription>
                          Fatos salvos pelo Ace para manter contexto nas conversas deste servidor.
                        </CardDescription>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        pending={clearingMemos}
                        disabled={activeMemos.length === 0}
                        icon={<Icon icon={Delete} size={16} />}
                        onClick={() => void handleClearMemos()}
                      >
                        Limpar memórias
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent>
                    {activeMemos.length === 0 ? (
                      <p className="text-sm text-fg-3">
                        Nenhuma memória registrada para este servidor ainda.
                      </p>
                    ) : (
                      <ul
                        role="list"
                        className="flex flex-col divide-y divide-line rounded-panel border border-line bg-surface"
                      >
                        {activeMemos.map((memo, index) => (
                          <li
                            key={`${index}-${memo.slice(0, 24)}`}
                            className="px-4 py-3 text-sm text-fg"
                          >
                            {memo}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {activeSection === "autorole" && (
              <div className="flex flex-col gap-4">
                {AUTOROLE_META.map((cat) => {
                  const value = draft.autorole[cat.key];
                  const enabled = Array.isArray(value);
                  const activeRoles = Array.isArray(value) ? value : [];
                  const roleChoices = [
                    ...new Set([
                      ...activeResources.roles.map((r) => r.id),
                      ...activeRoles,
                    ]),
                  ];

                  return (
                    <Card key={cat.key} variant="outline" className="p-6">
                      <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <CardTitle>{cat.title}</CardTitle>
                            <CardDescription>{cat.description}</CardDescription>
                          </div>
                          <Switch
                            aria-label={`Autorole para ${cat.title}`}
                            checked={enabled}
                            onCheckedChange={(checked) =>
                              setAutoroleEnabled(cat.key, checked)
                            }
                          />
                        </div>
                      </CardHeader>

                      {enabled && (
                        <CardContent className="flex flex-col gap-3">
                          {roleChoices.length > 0 ? (
                            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-panel border border-line bg-surface p-3">
                              {roleChoices.map((roleId) => (
                                <Chip
                                  key={roleId}
                                  pressed={activeRoles.includes(roleId)}
                                  onPressedChange={() =>
                                    toggleAutoroleItem(cat.key, roleId)
                                  }
                                >
                                  {formatRoleLabel(roleId)}
                                </Chip>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-fg-3">
                              Nenhum cargo carregado ainda. Informe o ID numérico abaixo.
                            </p>
                          )}
                        </CardContent>
                      )}
                    </Card>
                  );
                })}

                <Card variant="surface" className="p-5">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-0 flex-1 sm:max-w-xs">
                        <Field name="custom-role">
                          <FieldLabel>Adicionar cargo por ID numérico</FieldLabel>
                          <Input
                            value={customRole}
                            onValueChange={(val) => {
                              setCustomRole(val);
                              if (inputHint) setInputHint(null);
                            }}
                            placeholder="ID numérico do cargo"
                          />
                        </Field>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("user")}
                      >
                        + Pessoas
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("app")}
                      >
                        + Bots
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => addCustomAutorole("all")}
                      >
                        + Todos
                      </Button>
                    </div>
                    {inputHint && (
                      <p role="alert" className="text-xs text-danger-text">
                        {inputHint}
                      </p>
                    )}
                  </div>
                </Card>
              </div>
            )}

            {activeSection === "newbie" && (
              <div className="flex flex-col gap-5">
                <Card variant="outline" className="p-6">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle>Cargo temporário de novato</CardTitle>
                        <CardDescription>
                          Entrega um cargo ao entrar e remove automaticamente
                          depois do tempo definido (1m até 30d).
                        </CardDescription>
                      </div>
                      <Switch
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
                  </CardHeader>

                  <Separator decorative />

                  <CardContent
                    className={
                      draft.newbie.enabled
                        ? "flex flex-col gap-6 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                        : "flex flex-col gap-6 opacity-55 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                    }
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Cargo de novato
                        </span>
                        <span className="text-xs text-fg-2">
                          {draft.newbie.role.trim()
                            ? `Selecionado: ${formatRoleLabel(draft.newbie.role.trim())}`
                            : "Escolha um cargo abaixo ou informe o ID numérico."}
                        </span>
                      </div>

                      {newbieRoleIds.length > 0 && (
                        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-panel border border-line bg-surface p-3">
                          {newbieRoleIds.map((roleId) => (
                            <Chip
                              key={roleId}
                              pressed={draft.newbie.role.trim() === roleId}
                              onPressedChange={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  newbie: {
                                    ...prev.newbie,
                                    role:
                                      prev.newbie.role.trim() === roleId
                                        ? ""
                                        : roleId,
                                  },
                                }))
                              }
                            >
                              {formatRoleLabel(roleId)}
                            </Chip>
                          ))}
                        </div>
                      )}

                      <div className="max-w-xs">
                        <Field name="newbie-role">
                          <FieldLabel>ID manual do cargo (opcional)</FieldLabel>
                          <Input
                            value={draft.newbie.role}
                            onValueChange={(value) =>
                              setDraft((prev) => ({
                                ...prev,
                                newbie: { ...prev.newbie, role: value },
                              }))
                            }
                            placeholder="ID numérico do cargo"
                          />
                        </Field>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <Field name="newbie-duration">
                        <FieldLabel>Duração até remover o cargo</FieldLabel>
                        <Input
                          value={draft.newbie.duration}
                          onValueChange={(value) =>
                            setDraft((prev) => ({
                              ...prev,
                              newbie: { ...prev.newbie, duration: value },
                            }))
                          }
                          placeholder="Ex.: 24h, 3d, 7d"
                        />
                        <FieldDescription>
                          Mínimo de 1 minuto (1m) e máximo de 30 dias (30d).
                        </FieldDescription>
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        {DURATION_PRESETS.map((preset) => (
                          <Chip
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
                          </Chip>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-medium text-fg">
                        Quem recebe o cargo
                      </span>
                      <Segmented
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
                        <SegmentedItem value="user">Pessoas</SegmentedItem>
                        <SegmentedItem value="all">Todos</SegmentedItem>
                        <SegmentedItem value="app">Apenas bots</SegmentedItem>
                      </Segmented>
                    </div>
                  </CardContent>
                </Card>

                <Card variant="surface" className="p-5">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Fila de remoção automática
                        </span>
                        <span className="text-xs text-fg-2">
                          {activePendingNewbies.count === 0
                            ? "Nenhum membro aguardando remoção do cargo de novato no momento."
                            : `${activePendingNewbies.count} membro${activePendingNewbies.count === 1 ? "" : "s"} aguardando remoção automática.`}
                        </span>
                      </div>
                      <Badge variant={activePendingNewbies.count > 0 ? "accent" : "neutral"}>
                        {activePendingNewbies.count} pendente
                        {activePendingNewbies.count === 1 ? "" : "s"}
                      </Badge>
                    </div>

                    {activePendingNewbies.entries.length > 0 && (
                      <ul
                        role="list"
                        className="flex flex-col divide-y divide-line rounded-panel border border-line bg-page"
                      >
                        {activePendingNewbies.entries.slice(0, 5).map((entry) => (
                          <li
                            key={`${entry.userId}:${entry.roleId}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <span className="font-mono text-fg">
                              ID {entry.userId} · {formatRoleLabel(entry.roleId)}
                            </span>
                            <span className="text-fg-3">
                              {formatRemainingMs(entry.expiresAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              </div>
            )}

            {activeSection === "logs" && (
              <div className="flex flex-col gap-5">
                <Card variant="outline" className="p-6">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle>Logs do servidor</CardTitle>
                        <CardDescription>
                          Registra eventos nos canais escolhidos. Mensagens dos
                          próprios canais de log são ignoradas automaticamente.
                        </CardDescription>
                      </div>
                      <Switch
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
                  </CardHeader>

                  <Separator decorative />

                  <CardContent
                    className={
                      draft.logs.enabled
                        ? "flex flex-col gap-6 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                        : "flex flex-col gap-6 opacity-55 transition-opacity duration-(--dur-fast) ease-(--ease-out)"
                    }
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Canal padrão de logs
                        </span>
                        <span className="text-xs text-fg-2">
                          {draft.logs.channelId.trim()
                            ? `Selecionado: ${formatChannelLabel(draft.logs.channelId.trim())}`
                            : "Usado por todas as categorias ativas sem canal dedicado."}
                        </span>
                      </div>

                      {logsChannelIds.length > 0 && (
                        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-panel border border-line bg-surface p-3">
                          {logsChannelIds.map((channelId) => (
                            <Chip
                              key={channelId}
                              pressed={draft.logs.channelId.trim() === channelId}
                              onPressedChange={() =>
                                selectLogsDefaultChannel(channelId)
                              }
                            >
                              {formatChannelLabel(channelId)}
                            </Chip>
                          ))}
                        </div>
                      )}

                      <div className="max-w-xs">
                        <Field name="logs-default-channel">
                          <FieldLabel>ID manual do canal (opcional)</FieldLabel>
                          <Input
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
                        </Field>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Categorias monitoradas
                        </span>
                        <span className="text-xs text-fg-2">
                          Escolha quais eventos o Ace registra no servidor.
                        </span>
                      </div>
                      <div
                        role="group"
                        aria-label="Categorias de logs"
                        className="flex flex-wrap gap-2"
                      >
                        {LOG_CATEGORIES.map((cat) => (
                          <Chip
                            key={cat.id}
                            pressed={!draft.logs.disabled.includes(cat.id)}
                            onPressedChange={() => toggleLogCategory(cat.id)}
                          >
                            {cat.label}
                          </Chip>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-panel border border-line bg-surface px-4">
                      <Accordion>
                        <AccordionItem value="dedicated-channels">
                          <AccordionTrigger className="py-3 text-sm">
                            <span className="flex items-center gap-2">
                              <span>Canais dedicados por categoria</span>
                              {dedicatedOverridesCount > 0 && (
                                <Badge variant="accent">
                                  {dedicatedOverridesCount} dedicado
                                  {dedicatedOverridesCount === 1 ? "" : "s"}
                                </Badge>
                              )}
                            </span>
                          </AccordionTrigger>
                          <AccordionContent>
                            <div className="flex flex-col gap-4 pt-1">
                              {LOG_CATEGORIES.map((cat) => {
                                const currentOverride = draft.logs.channels[cat.id] ?? "";
                                const categoryChannels = [
                                  ...new Set([
                                    ...activeResources.channels.map((c) => c.id),
                                    ...(currentOverride ? [currentOverride] : []),
                                  ]),
                                ];
                                return (
                                  <div
                                    key={cat.id}
                                    className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-col">
                                        <span className="text-sm font-medium text-fg">
                                          {cat.label}
                                        </span>
                                        <span className="text-xs text-fg-3">
                                          {cat.description}
                                        </span>
                                      </div>
                                      <Badge variant={currentOverride ? "accent" : "neutral"}>
                                        {currentOverride
                                          ? formatChannelLabel(currentOverride)
                                          : "Canal padrão"}
                                      </Badge>
                                    </div>

                                    {categoryChannels.length > 0 ? (
                                      <div className="flex flex-wrap gap-1.5">
                                        <Chip
                                          pressed={!currentOverride}
                                          onPressedChange={() =>
                                            setLogCategoryChannel(cat.id, "")
                                          }
                                        >
                                          Usar padrão
                                        </Chip>
                                        {categoryChannels.map((channelId) => (
                                          <Chip
                                            key={channelId}
                                            pressed={currentOverride === channelId}
                                            onPressedChange={() =>
                                              setLogCategoryChannel(cat.id, channelId)
                                            }
                                          >
                                            {formatChannelLabel(channelId)}
                                          </Chip>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="max-w-xs">
                                        <Input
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
                          </AccordionContent>
                        </AccordionItem>
                      </Accordion>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Canais ignorados (mensagens)
                        </span>
                        <span className="text-xs text-fg-2">
                          Edições e exclusões nestes canais não serão registradas
                          (máximo de 30).
                        </span>
                      </div>

                      {logsIgnoredIds.length > 0 && (
                        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-panel border border-line bg-surface p-3">
                          {logsIgnoredIds.map((channelId) => (
                            <Chip
                              key={channelId}
                              pressed={draft.logs.ignoredChannels.includes(channelId)}
                              onPressedChange={() =>
                                toggleIgnoredLogChannel(channelId)
                              }
                            >
                              {formatChannelLabel(channelId)}
                            </Chip>
                          ))}
                        </div>
                      )}

                      <div className="flex max-w-sm items-center gap-2">
                        <Input
                          aria-label="Adicionar canal ignorado por ID numérico"
                          value={customIgnoredChannel}
                          onValueChange={(val) => {
                            setCustomIgnoredChannel(val);
                            if (inputHint) setInputHint(null);
                          }}
                          placeholder="Ignorar por ID do canal"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={addCustomIgnoredChannel}
                        >
                          Adicionar
                        </Button>
                      </div>
                      {inputHint && (
                        <p role="alert" className="text-xs text-danger-text">
                          {inputHint}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-panel border border-line bg-surface px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Ignorar mensagens de bots
                        </span>
                        <span className="text-xs text-fg-2">
                          Evita ruído de mensagens editadas ou apagadas por outros bots.
                        </span>
                      </div>
                      <Switch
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
                  </CardContent>

                  <Separator decorative />

                  <CardFooter className="flex flex-col items-stretch gap-3 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Testar envio de logs
                        </span>
                        <span className="text-xs text-fg-2">
                          {resolvedDraftLogChannel
                            ? `Envia um embed de teste em ${formatChannelLabel(resolvedDraftLogChannel)}.`
                            : "Selecione um canal padrão ou dedicado para habilitar o teste."}
                        </span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        pending={testingLogs}
                        disabled={!resolvedDraftLogChannel}
                        icon={<Icon icon={Send} size={16} />}
                        onClick={() => void handleSendLogsTest()}
                      >
                        Enviar teste
                      </Button>
                    </div>

                    {logsTestFeedback && (
                      <div
                        role={logsTestFeedback.tone === "error" ? "alert" : "status"}
                        className={
                          logsTestFeedback.tone === "error"
                            ? "rounded-control border border-line bg-danger-tint px-3.5 py-2 text-xs text-danger-text"
                            : "rounded-control border border-line bg-success-tint px-3.5 py-2 text-xs text-success-text"
                        }
                      >
                        {logsTestFeedback.text}
                      </div>
                    )}
                  </CardFooter>
                </Card>
              </div>
            )}

            {activeSection === "general" && (
              <div className="flex flex-col gap-5">
                <Card variant="outline" className="p-6">
                  <CardHeader>
                    <CardTitle>Prefixo do servidor</CardTitle>
                    <CardDescription>
                      Define o caractere usado antes dos comandos neste servidor.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-4">
                    <div className="max-w-xs">
                      <Field name="guild-prefix">
                        <FieldLabel>Prefixo atual</FieldLabel>
                        <Input
                          value={draft.prefix}
                          onValueChange={(value) =>
                            setDraft((prev) => ({
                              ...prev,
                              prefix: value.replace(/\s+/g, ""),
                            }))
                          }
                          placeholder="a."
                        />
                        <FieldDescription>
                          Não pode conter espaços. Padrão global: a.
                        </FieldDescription>
                      </Field>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {PREFIX_PRESETS.map((preset) => (
                        <Chip
                          key={preset}
                          pressed={draft.prefix === preset}
                          onPressedChange={() =>
                            setDraft((prev) => ({ ...prev, prefix: preset }))
                          }
                        >
                          {preset}
                        </Chip>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            <div
              aria-hidden={!dirty}
              data-open={dirty ? "true" : "false"}
              className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line-strong bg-page px-4 py-3 shadow-overlay transition-[opacity,transform] duration-(--dur-base) ease-(--ease-out) data-[open=false]:pointer-events-none data-[open=false]:translate-y-3 data-[open=false]:opacity-0 data-[open=true]:translate-y-0 data-[open=true]:opacity-100 motion-reduce:translate-y-0"
            >
              <span className="text-sm font-medium text-fg">
                Alterações não salvas
              </span>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!dirty || saving}
                  onClick={handleReset}
                >
                  Descartar
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  pending={saving}
                  disabled={!dirty}
                  onClick={() => void handleSave()}
                >
                  Salvar alterações
                </Button>
              </div>
            </div>
          </>
        )}
      </main>

      <div
        role="status"
        aria-live="polite"
        aria-hidden={!toastOpen}
        data-open={toastOpen ? "true" : "false"}
        className={
          toastTone === "error"
            ? "pointer-events-none fixed top-20 right-4 z-(--z-toast) flex items-center gap-2 rounded-control border border-line bg-danger-tint px-3.5 py-2 text-sm text-danger-text shadow-overlay transition-[opacity,transform] duration-(--dur-base) ease-(--ease-out) data-[open=false]:-translate-y-2 data-[open=false]:scale-(--scale-enter) data-[open=false]:opacity-0 data-[open=true]:translate-y-0 data-[open=true]:scale-100 data-[open=true]:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100"
            : "pointer-events-none fixed top-20 right-4 z-(--z-toast) flex items-center gap-2 rounded-control border border-line bg-page px-3.5 py-2 text-sm text-fg shadow-overlay transition-[opacity,transform] duration-(--dur-base) ease-(--ease-out) data-[open=false]:-translate-y-2 data-[open=false]:scale-(--scale-enter) data-[open=false]:opacity-0 data-[open=true]:translate-y-0 data-[open=true]:scale-100 data-[open=true]:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100"
        }
      >
        {saveMessage}
      </div>
    </div>
  );
}
