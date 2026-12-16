import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ChevronRight,
  Delete,
  Icon,
  Renew,
  Send,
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
import {
  DashboardNavigation, dashboardRoute, guildHref, sections, useDraftGuard, type DashboardSection,
} from "@/home/dashboard-navigation";
import { ResourceChoices } from "@/home/resource-choices";
import { DashboardOverview } from "@/home/dashboard-overview";
import type { RouteGuard } from "@/lib/router";
import { ACE_META } from "@/data/ace";

type GuildAiStyle = "padrao" | "curto" | "tecnico";
type NewbieTarget = "user" | "all" | "app";
type AutoroleCategory = "user" | "app" | "all";
type LogCategory = "messages" | "members" | "moderation" | "server" | "voice";
type DashboardPageProps = {
  readonly hash: string;
  readonly guard: RefObject<RouteGuard | null>;
  readonly onSessionChange?: (session: DashboardHeaderSession | null) => void;
};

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
  readonly category?: string;
  readonly categoryPosition?: number;
  readonly parentID?: string;
  readonly id: string;
  readonly name: string;
  readonly type: number;
  readonly position: number;
};

type GuildRole = {
  readonly hoist?: boolean;
  readonly category?: string;
  readonly id: string;
  readonly name: string;
  readonly color: number;
  readonly position: number;
  readonly managed: boolean;
};

type GuildResources = {
  readonly unavailableChannels?: readonly GuildChannel[];
  readonly unavailableRoles?: readonly GuildRole[];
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
  readonly providers?: string;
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
    { id: "100100100100100101", name: "geral", type: 0, position: 0, category: "Comunidade" },
    { id: "100100100100100102", name: "papo-ia", type: 0, position: 1, category: "Comunidade" },
    { id: "100100100100100103", name: "ajuda", type: 0, position: 2, category: "Suporte" },
    { id: "100100100100100104", name: "comandos", type: 0, position: 3, category: "Suporte" },
    { id: "100100100100100105", name: "logs", type: 0, position: 4, category: "Equipe" },
    { id: "100100100100100106", name: "log-moderacao", type: 0, position: 5, category: "Equipe" },
    { id: "100100100100100107", name: "staff", type: 0, position: 6, category: "Equipe" },
  ],
  roles: [
    { id: "200200200200200201", name: "Membro", color: 0x648de5, position: 5, managed: false, category: "Comunidade" },
    { id: "200200200200200202", name: "Comunidade", color: 0x34b878, position: 4, managed: false, category: "Comunidade" },
    { id: "200200200200200203", name: "Visitante", color: 0x8c919a, position: 3, managed: false, category: "Entrada" },
    { id: "200200200200200204", name: "Novato", color: 0xf5841f, position: 2, managed: false, category: "Entrada" },
    { id: "200200200200200205", name: "Bot", color: 0x9eb7e5, position: 1, managed: false, category: "Aplicativos" },
  ],
};

const PREVIEW_MEMOS: readonly string[] = [
  "A comunidade faz encontros semanais às sextas às 20h.",
  "O canal #ajuda é focado em dúvidas sobre Fluxer e bots.",
];

const PREVIEW_AI_RUNTIME: AiRuntimeInfo = {
  enabled: true,
  accountsCount: 2,
  providers: "2 credenciais Cloudflare",
  classifierEnabled: true,
  models: {
    ultraFast: "gemma-4-26b-a4b-it",
    fast: "glm-4.7-flash",
    agent: "glm-4.7-flash",
    deep: "gpt-oss-120b",
    fallback: "gemma-4-26b-a4b-it",
    classifier: "clef-flash",
  },
};

const DURATION_PRESETS: readonly string[] = ["10m", "1h", "24h", "3d", "7d", "30d"];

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

function formatRemainingMs(expiresAt: number, now: number): string {
  const diffMs = expiresAt - now;
  if (diffMs <= 60_000) return "em breve";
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
  if (!m) return 0;
  const n = Number.parseInt(m[1]!, 10);
  const unit = m[2]!.toLowerCase();
  const mult = unit === "d" ? 86_400_000 : unit === "h" ? 3_600_000 : 60_000;
  return n * mult;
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

function readAuthErrorFromHash(hash: string): string | null {
  const idx = hash.indexOf("?");
  if (idx === -1) return null;
  const params = new URLSearchParams(hash.slice(idx + 1));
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

function validateDraft(draft: GuildSettings, live: boolean, saved: GuildSettings): { section: DashboardSection; text: string } | null {
  const invalidId = (value: string) => live && value.trim() && !ID_RE.test(value.trim());
  if (!draft.prefix || draft.prefix.length > 16) {
    return { section: "general", text: "Use um prefixo de 1 a 16 caracteres." };
  }
  if (draft.ai.cooldownSec < 1 || draft.ai.cooldownSec > 120) {
    return { section: "ai", text: "Use um intervalo de 1 a 120 segundos." };
  }
  for (const { key, title } of AUTOROLE_META) {
    const roles = draft.autorole[key];
    if (roles !== saved.autorole[key] && roles !== "off" && !roles.length) {
      return { section: "autorole", text: `Selecione um cargo para o grupo “${title}”.` };
    }
  }
  if (invalidId(draft.newbie.role) || (draft.newbie.enabled && !draft.newbie.role.trim())) {
    return { section: "newbie", text: "Escolha um cargo de novato ou informe o ID numérico." };
  }
  const duration = parseDurationToMs(draft.newbie.duration);
  if (draft.newbie.role.trim() && (duration < 60_000 || duration > 30 * 86_400_000)) {
    return { section: "newbie", text: "Informe uma duração entre 1m e 30d, como 24h." };
  }
  const logs = draft.logs;
  if (logs === saved.logs) return null;
  if ([logs.channelId, ...Object.values(logs.channels)].some(invalidId)) {
    return { section: "logs", text: "Informe um ID numérico para cada canal de logs." };
  }
  if (logs.enabled && !LOG_CATEGORIES.some(({ id }) =>
    !logs.disabled.includes(id) && (logs.channelId.trim() || logs.channels[id]?.trim()))) {
    return { section: "logs", text: "Escolha um canal para pelo menos uma categoria ativa de logs." };
  }
  return null;
}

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
        throw new Error(`Erro HTTP ${res.status}`);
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

  const handleLogout = useCallback(async () => {
    if (busy || !window.confirm(dirty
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
  }, [dirty, busy, guard]);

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

  const aiChannelIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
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
    return <DashboardFrame><p role="status">Carregando servidores…</p></DashboardFrame>;
  }

  if (!isLive && (server === "entrar" || (server && ID_RE.test(server)) || (authError && !server))) {
    return (
      <DashboardFrame>
        <Card variant="outline" className="gap-5 p-6">
          <CardHeader className="gap-3">
            <img src="./assets/expressions/ace-01-normal.png" alt="Ace" width={48} height={48} />
            <h1>Entrar com o Fluxer</h1>
            <CardDescription>
              Conecte sua conta para gerenciar os servidores em que você tem a permissão Gerenciar servidor.
            </CardDescription>
          </CardHeader>
          {authError && <p role="alert" className="text-danger-text">{authError}</p>}
          {!auth.apiReachable ? (
            <p role="alert">O serviço de login está indisponível. Verifique a conexão com a API do Ace e tente novamente.</p>
          ) : !auth.configured ? (
            <p role="alert">
              O login ainda não foi configurado. Defina <code>FLUXER_CLIENT_SECRET</code> no arquivo <code>.env</code> do bot
              e registre <code>{auth.redirectUri}</code> como URL de retorno no Fluxer.
            </p>
          ) : null}
          {auth.apiReachable && auth.configured ? (
            <Button variant="solid" render={<a href="/api/auth/login" />} nativeButton={false}>
              Entrar com Fluxer
            </Button>
          ) : (
            <Button variant="outline" onClick={() => window.location.reload()}>Tentar novamente</Button>
          )}
          <Button variant="ghost" render={<a href="#/dashboard" />} nativeButton={false}>Voltar à prévia local</Button>
        </Card>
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
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>Atualizar</Button>
          </header>
          <Input type="search" aria-label="Buscar servidor" value={serverSearch}
            onValueChange={setServerSearch} placeholder="Buscar servidor" />
          {available.length > 0 && (
            <div className="dash-list">
              {available.map((guild) => (
                <a key={guild.id} href={guildHref(guild.id)}>
                  <Avatar src={guild.iconUrl ?? undefined} name={guild.name} />
                  <strong>{guild.name}</strong>
                  <span>Gerenciar</span>
                  <Icon icon={ChevronRight} />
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
                    <Avatar src={guild.iconUrl ?? undefined} name={guild.name} />
                    <strong>{guild.name}</strong>
                    <span>Adicionar</span>
                    <Icon icon={ChevronRight} />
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
        enabled={waiting || configError ? {} : enabled}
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
            <Button variant="outline" size="sm" disabled={dirty || busy || waiting}
              onClick={() => setConfigReloadKey((n) => n + 1)} icon={<Icon icon={Renew} />}>
              Atualizar
            </Button>
          )}
        </header>
        {isLive && configError ? (
          <Card variant="outline">
            <p role="alert">{configError}</p>
            <Button variant="outline" onClick={() => setConfigReloadKey((n) => n + 1)}>Tentar novamente</Button>
          </Card>
        ) : waiting ? (
          <p role="status">Carregando configurações de {activeGuildName}…</p>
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
                }}
              />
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

                  <CardContent className="flex flex-col gap-6">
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
                        <FieldLabel>Intervalo por usuário (segundos)</FieldLabel>
                        <Input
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
                              {activeAiRuntime.accountsCount} conta
                              {activeAiRuntime.accountsCount === 1 ? "" : "s"}
                              {activeAiRuntime.providers
                                ? ` · ${activeAiRuntime.providers}`
                                : ""}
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
                        disabled={activeMemos.length === 0 || busy}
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
                      ...roleMap.keys(),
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
                            <ResourceChoices
                              ids={roleChoices}
                              selected={activeRoles}
                              label={`Cargos para ${cat.title}`}
                              roles={roleMap}
                              toggle={(id) => toggleAutoroleItem(cat.key, id)}
                              limit={15}
                            />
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

                  <CardContent className="flex flex-col gap-6">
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
                        <ResourceChoices
                          ids={newbieRoleIds}
                          selected={[draft.newbie.role.trim()]}
                          label="Cargos de novato"
                          roles={roleMap}
                          toggle={(id) => setDraft({ ...draft, newbie: { ...draft.newbie, role: draft.newbie.role.trim() === id ? "" : id } })}
                        />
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
                        <SegmentedItem value="app">Bots</SegmentedItem>
                      </Segmented>
                    </div>
                  </CardContent>
                </Card>

                <Card variant="surface" className="p-5">
                  <div ref={queueRef} tabIndex={-1} className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-fg">
                          Fila de remoção automática
                        </span>
                        <span className="text-xs text-fg-2">
                          {activePendingNewbies.count === 0
                            ? "Nenhum membro aguardando remoção do cargo de novato no momento."
                            : `Exibindo ${activePendingNewbies.entries.length} de ${activePendingNewbies.count}.`}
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
                        {activePendingNewbies.entries.map((entry) => (
                          <li
                            key={`${entry.userId}:${entry.roleId}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <span className="font-mono text-fg">
                              ID {entry.userId} · {formatRoleLabel(entry.roleId)}
                            </span>
                            <span className="text-fg-3">
                              {formatRemainingMs(entry.expiresAt, now)}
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

                  <CardContent className="flex flex-col gap-6">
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
                        <ResourceChoices
                          ids={logsChannelIds}
                          selected={[draft.logs.channelId.trim()]}
                          label="Canal padrão de logs"
                          channels={channelMap}
                          toggle={selectLogsDefaultChannel}
                        />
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
                                    ...channelMap.keys(),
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

                                    {channelMap.size > 0 ? (
                                      <ResourceChoices
                                        ids={categoryChannels}
                                        selected={[currentOverride]}
                                        label={`Canais para ${cat.label}`}
                                        channels={channelMap}
                                        toggle={(id) => setLogCategoryChannel(cat.id, id)}
                                        clearLabel="Usar padrão"
                                      />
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
                        <ResourceChoices
                          ids={logsIgnoredIds}
                          selected={draft.logs.ignoredChannels}
                          label="Canais ignorados"
                          channels={channelMap}
                          toggle={toggleIgnoredLogChannel}
                          limit={30}
                        />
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
                        disabled={!resolvedDraftLogChannel || (isLive && !ID_RE.test(resolvedDraftLogChannel))}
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
              <div className="flex max-w-md flex-col gap-4">
                <Field name="guild-prefix">
                  <FieldLabel>Prefixo dos comandos</FieldLabel>
                  <Input
                    maxLength={16}
                    value={draft.prefix}
                    onValueChange={(value) =>
                      setDraft((prev) => ({ ...prev, prefix: value.replace(/\s+/g, "") }))
                    }
                    placeholder="a."
                  />
                  <FieldDescription>De 1 a 16 caracteres, sem espaços.</FieldDescription>
                </Field>
              </div>
            )}

            </div>
            {dirty && (
              <div className="dash-save" aria-label="Alterações no servidor">
                {issue ? (
                  <span role="alert"><a href={guildHref(draft.id, issue.section)}>{issue.text}</a></span>
                ) : <span className="dash-unsaved">Alterações não salvas</span>}
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={handleReset}
                  >
                    Descartar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    pending={saving}
                    disabled={busy || Boolean(issue)}
                    onClick={() => void handleSave()}
                  >
                    Salvar alterações
                  </Button>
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
          <img src={notice.tone === "ok"
            ? "./assets/expressions/ace-02-feliz.png"
            : "./assets/expressions/ace-12-pensativo.png"} width={28} height={28} alt="" />
          {notice.message}
        </div>
      )}
    </main>
  );
}
