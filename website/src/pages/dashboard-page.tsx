import { useCallback, useEffect, useMemo, useState } from "react";
import { CodeSnippet } from "@/components/code-snippet";
import { ChevronLeft, Icon } from "@/components/lime/icon";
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
import { ACE_META } from "@/data/ace";

type GuildAiStyle = "padrao" | "curto" | "tecnico";
type NewbieTarget = "user" | "all" | "app";
type AutoroleCategory = "user" | "app" | "all";
type DashboardSection = "ai" | "autorole" | "newbie" | "general";

type DashboardPageProps = {
  readonly onRegisterLogout?: (fn: (() => void) | null) => void;
};

const DASHBOARD_SECTIONS: readonly {
  readonly id: DashboardSection;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: "ai", label: "Agente", description: "Estilo, cooldown e recursos" },
  { id: "autorole", label: "Autorole", description: "Cargos ao entrar" },
  { id: "newbie", label: "Novato", description: "Cargo temporário" },
  { id: "general", label: "Geral", description: "Prefixo do servidor" },
];

type DashboardUser = {
  readonly id: string;
  readonly username: string;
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
};

const STORAGE_KEY = "ace-dashboard-guilds-v1";

const DEFAULT_CHANNELS: readonly string[] = [
  "#papo-ia",
  "#geral",
  "#ajuda",
  "#comandos",
];

const DEFAULT_ROLES: readonly string[] = [
  "@Membro",
  "@Visitante",
  "@Comunidade",
  "@Bot",
];

const NEWBIE_ROLES: readonly string[] = ["@Novato", "@Recém-chegado", "@Visitante"];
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
      channels: ["#papo-ia", "#geral"],
    },
    autorole: {
      user: ["@Membro"],
      app: ["@Bot"],
      all: "off",
    },
    newbie: {
      enabled: true,
      role: "@Novato",
      duration: "24h",
      target: "user",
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
      all: ["@Visitante"],
    },
    newbie: {
      enabled: false,
      role: "@Novato",
      duration: "1h",
      target: "all",
    },
  },
];

function formatDurationMs(ms: number): string {
  const mins = Math.round(ms / 60_000);
  if (mins % (60 * 24) === 0) return `${mins / (60 * 24)}d`;
  if (mins % 60 === 0) return `${mins / 60}h`;
  return `${Math.max(1, mins)}m`;
}

function parseDurationToMs(raw: string): number {
  const m = /^(\d+)\s*([mhd])$/i.exec(raw.trim());
  if (!m) return 24 * 60 * 60_000;
  const n = Number.parseInt(m[1]!, 10);
  const unit = m[2]!.toLowerCase();
  const mult = unit === "d" ? 86_400_000 : unit === "h" ? 3_600_000 : 60_000;
  return Math.min(30 * 86_400_000, Math.max(60_000, n * mult));
}

function loadSavedGuilds(): GuildSettings[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_GUILDS];
    const parsed = JSON.parse(raw) as GuildSettings[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    return [...DEFAULT_GUILDS];
  }
  return [...DEFAULT_GUILDS];
}

function buildEquivalentCommands(guild: GuildSettings): string {
  const p = guild.prefix.trim() || "a.";
  const lines: string[] = [];

  if (p !== "a.") {
    lines.push(`a.setprefix ${p}`);
  }

  lines.push(`${p}ia ${guild.ai.enabled ? "on" : "off"}`);
  if (guild.ai.enabled) {
    lines.push(`${p}ia estilo ${guild.ai.style}`);
    lines.push(`${p}ia cooldown ${guild.ai.cooldownSec}`);
    lines.push(`${p}ia canvas ${guild.ai.canvas ? "on" : "off"}`);
    lines.push(`${p}ia web ${guild.ai.web ? "on" : "off"}`);
    lines.push(`${p}ia memoria ${guild.ai.memory ? "on" : "off"}`);
    if (guild.ai.channels.length > 0) {
      lines.push(`${p}ia canais ${guild.ai.channels.join(" ")}`);
    }
  }

  for (const category of ["user", "app", "all"] as const) {
    const value = guild.autorole[category];
    if (value === "off") {
      lines.push(`${p}autorole ${category} off`);
    } else if (value.length > 0) {
      lines.push(`${p}autorole ${category} ${value.join(" ")}`);
    }
  }

  if (guild.newbie.enabled && guild.newbie.role.trim()) {
    lines.push(
      `${p}novato ${guild.newbie.role.trim()} ${guild.newbie.duration.trim() || "24h"} ${guild.newbie.target}`,
    );
  } else {
    lines.push(`${p}novato off`);
  }

  return lines.join("\n");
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

export function DashboardPage({ onRegisterLogout }: DashboardPageProps = {}) {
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
  const [activeSection, setActiveSection] = useState<DashboardSection>("ai");
  const [draft, setDraft] = useState<GuildSettings>(
    () => loadSavedGuilds()[0]!,
  );
  const [customChannel, setCustomChannel] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [inputHint, setInputHint] = useState<string | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configReloadKey, setConfigReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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
    fetch(`/api/guilds/${selectedId}/config`, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Erro HTTP ${res.status}`);
        }
        return (await res.json()) as {
          prefix?: string;
          ai?: {
            enabled?: boolean;
            style?: GuildAiStyle;
            cooldownSec?: number;
            canvas?: boolean;
            web?: boolean;
            memory?: boolean;
            channels?: string[];
          };
          autorole?: {
            user?: string[] | "off";
            app?: string[] | "off";
            all?: string[] | "off";
          };
          newbie?: {
            enabled?: boolean;
            roleId?: string;
            durationMs?: number;
            target?: NewbieTarget;
          } | null;
        };
      })
      .then((data) => {
        if (!active) return;
        const loaded: GuildSettings = {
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
            duration: data.newbie?.durationMs
              ? formatDurationMs(data.newbie.durationMs)
              : "24h",
            target: data.newbie?.target ?? "user",
          },
        };
        setSavedGuilds((prev) => {
          const exists = prev.some((g) => g.id === loaded.id);
          return exists
            ? prev.map((g) => (g.id === loaded.id ? loaded : g))
            : [...prev, loaded];
        });
        setDraft(loaded);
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
    }
  }, [savedCurrent, isLive]);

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
  const commandsText = useMemo(() => buildEquivalentCommands(draft), [draft]);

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
    if (!onRegisterLogout) return;
    if (auth.authenticated) {
      onRegisterLogout(() => () => void handleLogout());
    } else {
      onRegisterLogout(null);
    }
    return () => {
      onRegisterLogout(null);
    };
  }, [auth.authenticated, handleLogout, onRegisterLogout]);

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    if (isLive) {
      try {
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
              channels: draft.ai.channels.filter((c) => /^\d+$/.test(c)),
            },
            autorole: {
              user:
                draft.autorole.user === "off"
                  ? "off"
                  : draft.autorole.user.filter((r) => /^\d+$/.test(r)),
              app:
                draft.autorole.app === "off"
                  ? "off"
                  : draft.autorole.app.filter((r) => /^\d+$/.test(r)),
              all:
                draft.autorole.all === "off"
                  ? "off"
                  : draft.autorole.all.filter((r) => /^\d+$/.test(r)),
            },
            newbie:
              draft.newbie.enabled && /^\d+$/.test(draft.newbie.role.trim())
                ? {
                    enabled: true,
                    roleId: draft.newbie.role.trim(),
                    durationMs: parseDurationToMs(draft.newbie.duration),
                    target: draft.newbie.target,
                  }
                : null,
          }),
        });
        if (!res.ok) throw new Error("Save failed");
        setSavedGuilds((prev) =>
          prev.map((item) => (item.id === draft.id ? draft : item)),
        );
        setSaveMessage("Salvo direto no bot.");
      } catch {
        setSaveMessage("Erro ao salvar no servidor. Tente novamente.");
      } finally {
        setSaving(false);
      }
      return;
    }

    const nextGuilds = savedGuilds.map((item) =>
      item.id === draft.id ? draft : item,
    );
    setSavedGuilds(nextGuilds);
    setSaveMessage("Configurações salvas localmente.");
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
  };

  const toggleChannel = (channel: string) => {
    setDraft((prev) => {
      const exists = prev.ai.channels.includes(channel);
      return {
        ...prev,
        ai: {
          ...prev.ai,
          channels: exists
            ? prev.ai.channels.filter((c) => c !== channel)
            : [...prev.ai.channels, channel].slice(0, 20),
        },
      };
    });
  };

  const addCustomChannel = () => {
    const clean = customChannel.trim();
    if (!clean) return;
    if (isLive && !/^\d+$/.test(clean)) {
      setInputHint("No modo conectado ao Fluxer, informe o ID numérico do canal.");
      return;
    }
    setInputHint(null);
    const formatted =
      clean.startsWith("#") || /^\d+$/.test(clean) ? clean : `#${clean}`;
    if (!draft.ai.channels.includes(formatted)) {
      toggleChannel(formatted);
    }
    setCustomChannel("");
  };

  const setAutoroleEnabled = (category: AutoroleCategory, enabled: boolean) => {
    setDraft((prev) => ({
      ...prev,
      autorole: {
        ...prev.autorole,
        [category]: enabled
          ? Array.isArray(prev.autorole[category]) &&
            prev.autorole[category].length > 0
            ? prev.autorole[category]
            : isLive
              ? []
              : [category === "app" ? "@Bot" : "@Membro"]
          : "off",
      },
    }));
  };

  const toggleAutoroleItem = (category: AutoroleCategory, role: string) => {
    setDraft((prev) => {
      const current = prev.autorole[category];
      const list = Array.isArray(current) ? current : [];
      const exists = list.includes(role);
      const next = exists
        ? list.filter((item) => item !== role)
        : [...list, role].slice(0, 15);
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
    if (isLive && !/^\d+$/.test(clean)) {
      setInputHint("No modo conectado ao Fluxer, informe o ID numérico do cargo.");
      return;
    }
    setInputHint(null);
    const formatted =
      clean.startsWith("@") || /^\d+$/.test(clean) ? clean : `@${clean}`;
    toggleAutoroleItem(category, formatted);
    setCustomRole("");
  };

  const allKnownChannels = useMemo(
    () =>
      isLive
        ? [...draft.ai.channels]
        : [...new Set([...DEFAULT_CHANNELS, ...draft.ai.channels])],
    [draft.ai.channels, isLive],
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
              o agente, autorole, novato e prefixo do Ace.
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
    return (
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
                Escolha um servidor
              </h1>
              <Badge variant={isLive ? "success" : "outline"}>
                {isLive ? `Conectado · ${botLabel}` : "Prévia local"}
              </Badge>
            </div>
            <p className="max-w-prose text-base text-fg-2">
              {isLive
                ? `Servidores em que o ${botLabel} está conectado e você tem permissão para configurar.`
                : "Modo prévia local. Selecione um servidor de exemplo ou entre com o Fluxer para gerenciar os seus."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {auth.user ? (
              <div className="flex items-center gap-2.5 rounded-control border border-line bg-surface px-3 py-1.5">
                <Avatar
                  src={auth.user.avatarUrl ?? undefined}
                  name={auth.user.globalName ?? auth.user.username}
                  size="xs"
                />
                <span className="text-sm font-medium text-fg">
                  {auth.user.globalName ?? auth.user.username}
                </span>
              </div>
            ) : (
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
              <CardTitle>Nenhum servidor com {botLabel} encontrado</CardTitle>
              <CardDescription className="max-w-md">
                {auth.guilds.length === 0
                  ? "Você precisa ter permissão de Gerenciar Servidor em pelo menos um servidor no Fluxer."
                  : `Adicione o ${botLabel} em um dos seus servidores abaixo e recarregue a página.`}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <section
            aria-label="Servidores com acesso de configuração"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {selectableGuilds.map((guild) => (
              <Card
                key={guild.id}
                variant="outline"
                className="justify-between gap-5 p-5"
              >
                <div className="flex items-center gap-3.5">
                  <Avatar
                    src={guild.iconUrl ?? undefined}
                    name={guild.name}
                    size="md"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <CardTitle className="truncate text-base">
                      {guild.name}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Badge variant={isLive ? "success" : "neutral"}>
                        {isLive ? `${botLabel} ativo` : "Prévia"}
                      </Badge>
                    </div>
                  </div>
                </div>

                <CardFooter className="pt-0">
                  <Button
                    variant="solid"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setActiveSection("ai");
                      setSelectedId(guild.id);
                    }}
                  >
                    Configurar servidor
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </section>
        )}

        {isLive && liveGuildsWithoutBot.length > 0 && (
          <section className="flex flex-col gap-4 border-t border-line pt-8">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold text-fg">
                Adicionar {botLabel} em outro servidor
              </h2>
              <p className="text-sm text-fg-2">
                Servidores onde você tem permissão de gerenciamento, mas o{" "}
                {botLabel} ainda não entrou.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {liveGuildsWithoutBot.map((guild) => (
                <Card
                  key={guild.id}
                  variant="surface"
                  className="justify-between gap-4 p-5"
                >
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={guild.iconUrl ?? undefined}
                      name={guild.name}
                      size="sm"
                    />
                    <span className="truncate text-sm font-medium text-fg">
                      {guild.name}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    render={
                      <a
                        href={`${botInviteBase}&guild_id=${guild.id}`}
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                    nativeButton={false}
                  >
                    + Adicionar {botLabel}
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

  const sectionStatus = (id: DashboardSection): string => {
    if (id === "ai") return draft.ai.enabled ? "Ativo" : "Off";
    if (id === "newbie") return draft.newbie.enabled ? draft.newbie.duration : "Off";
    if (id === "general") return draft.prefix || "a.";
    const activeCount = (["user", "app", "all"] as const).filter(
      (k) => Array.isArray(draft.autorole[k]) && draft.autorole[k].length > 0,
    ).length;
    return activeCount > 0 ? `${activeCount} ativo${activeCount > 1 ? "s" : ""}` : "Off";
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col items-start gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedId(null)}
          >
            <Icon icon={ChevronLeft} size={16} />
            Trocar servidor
          </Button>

          <div className="flex flex-wrap items-center gap-3">
            <Avatar
              src={activeGuildMeta?.iconUrl ?? undefined}
              name={activeGuildName}
              size="md"
            />
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
                  {activeGuildName}
                </h1>
                <Badge variant={isLive ? "success" : "outline"}>
                  {isLive ? `Conectado · ${botLabel}` : "Prévia local"}
                </Badge>
              </div>
              <p className="text-sm text-fg-2">
                {isLive
                  ? "As alterações salvas aqui são aplicadas direto na configuração do servidor."
                  : "Modo prévia local. Entre com o Fluxer para sincronizar direto com os seus servidores."}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {auth.user ? (
            <div className="flex items-center gap-2.5 rounded-control border border-line bg-surface px-3 py-1.5">
              <Avatar
                src={auth.user.avatarUrl ?? undefined}
                name={auth.user.globalName ?? auth.user.username}
                size="xs"
              />
              <span className="text-sm font-medium text-fg">
                {auth.user.globalName ?? auth.user.username}
              </span>
            </div>
          ) : (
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

      {isLive && configLoading ? (
        <Card variant="outline" className="p-8 text-center">
          <CardHeader className="items-center">
            <CardTitle>
              Carregando configurações de {activeLiveGuild?.name ?? activeGuildName}...
            </CardTitle>
            <CardDescription className="max-w-md">
              Buscando prefixo, agente, autorole e cargo de novato direto no{" "}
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
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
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
                    <Segmented
                      aria-label="Estado do agente no servidor"
                      value={draft.ai.enabled ? "on" : "off"}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, enabled: value === "on" },
                        }))
                      }
                    >
                      <SegmentedItem value="on">Ativo</SegmentedItem>
                      <SegmentedItem value="off">Desativado</SegmentedItem>
                    </Segmented>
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

                    <div className="flex flex-wrap gap-2">
                      {allKnownChannels.map((channel) => (
                        <Chip
                          key={channel}
                          pressed={draft.ai.channels.includes(channel)}
                          onPressedChange={() => toggleChannel(channel)}
                        >
                          {channel}
                        </Chip>
                      ))}
                    </div>

                    <div className="flex max-w-sm items-center gap-2">
                      <Input
                        aria-label={
                          isLive
                            ? "Adicionar canal por ID numérico"
                            : "Adicionar canal por nome ou ID"
                        }
                        value={customChannel}
                        onValueChange={(val) => {
                          setCustomChannel(val);
                          if (inputHint) setInputHint(null);
                        }}
                        placeholder={
                          isLive ? "ID numérico do canal" : "#novo-canal ou ID"
                        }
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
              </Card>
            </div>
          )}

          {activeSection === "autorole" && (
            <div className="flex flex-col gap-4">
              {AUTOROLE_META.map((cat) => {
                const value = draft.autorole[cat.key];
                const enabled = Array.isArray(value);
                const activeRoles = Array.isArray(value) ? value : [];
                const roleChoices = isLive
                  ? activeRoles
                  : [...new Set([...DEFAULT_ROLES, ...activeRoles])];

                return (
                  <Card key={cat.key} variant="outline" className="p-6">
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <CardTitle>{cat.title}</CardTitle>
                          <CardDescription>{cat.description}</CardDescription>
                        </div>
                        <Segmented
                          aria-label={`Autorole para ${cat.title}`}
                          value={enabled ? "on" : "off"}
                          onValueChange={(next) =>
                            setAutoroleEnabled(cat.key, next === "on")
                          }
                        >
                          <SegmentedItem value="on">Ativo</SegmentedItem>
                          <SegmentedItem value="off">Desligado</SegmentedItem>
                        </Segmented>
                      </div>
                    </CardHeader>

                    {enabled && (
                      <CardContent className="flex flex-col gap-3">
                        {roleChoices.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {roleChoices.map((role) => (
                              <Chip
                                key={role}
                                pressed={activeRoles.includes(role)}
                                onPressedChange={() =>
                                  toggleAutoroleItem(cat.key, role)
                                }
                              >
                                {role}
                              </Chip>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-fg-3">
                            Nenhum cargo configurado ainda. Adicione o ID numérico abaixo.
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
                        <FieldLabel>
                          {isLive
                            ? "Adicionar cargo por ID numérico"
                            : "Adicionar cargo personalizado"}
                        </FieldLabel>
                        <Input
                          value={customRole}
                          onValueChange={(val) => {
                            setCustomRole(val);
                            if (inputHint) setInputHint(null);
                          }}
                          placeholder={
                            isLive
                              ? "ID numérico do cargo"
                              : "@Cargo ou ID do cargo"
                          }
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
                    <Segmented
                      aria-label="Estado do cargo de novato"
                      value={draft.newbie.enabled ? "on" : "off"}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          newbie: { ...prev.newbie, enabled: value === "on" },
                        }))
                      }
                    >
                      <SegmentedItem value="on">Ativo</SegmentedItem>
                      <SegmentedItem value="off">Desativado</SegmentedItem>
                    </Segmented>
                  </div>
                </CardHeader>

                <Separator decorative />

                <CardContent className="flex flex-col gap-6">
                  <div className="flex flex-col gap-2.5">
                    <Field name="newbie-role">
                      <FieldLabel>
                        {isLive ? "ID do cargo de novato" : "Cargo de novato"}
                      </FieldLabel>
                      <Input
                        value={draft.newbie.role}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: { ...prev.newbie, role: value },
                          }))
                        }
                        placeholder={
                          isLive
                            ? "ID numérico do cargo"
                            : "@Novato ou ID do cargo"
                        }
                      />
                    </Field>
                    {!isLive && (
                      <div className="flex flex-wrap gap-2">
                        {NEWBIE_ROLES.map((role) => (
                          <Chip
                            key={role}
                            pressed={draft.newbie.role === role}
                            onPressedChange={() =>
                              setDraft((prev) => ({
                                ...prev,
                                newbie: { ...prev.newbie, role },
                              }))
                            }
                          >
                            {role}
                          </Chip>
                        ))}
                      </div>
                    )}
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-surface p-4">
            <span className="text-sm text-fg-2">
              {dirty
                ? "Você tem alterações não salvas."
                : saveMessage ?? "Tudo sincronizado."}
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
        </div>

        <aside
          aria-label="Opções de customização do servidor"
          className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4"
        >
          <Card variant="outline" className="gap-3 p-4">
            <CardHeader className="px-2 pt-1 pb-0">
              <CardTitle className="text-sm font-semibold text-fg-3">
                Customizar
              </CardTitle>
            </CardHeader>
            <nav className="flex flex-col gap-1">
              {DASHBOARD_SECTIONS.map((sec) => {
                const active = activeSection === sec.id;
                return (
                  <Button
                    key={sec.id}
                    variant={active ? "secondary" : "ghost"}
                    size="sm"
                    aria-current={active ? "page" : undefined}
                    className="w-full justify-between"
                    onClick={() => setActiveSection(sec.id)}
                  >
                    <span>{sec.label}</span>
                    <span className="font-mono text-xs text-fg-3">
                      {sectionStatus(sec.id)}
                    </span>
                  </Button>
                );
              })}
            </nav>
          </Card>

          <Card variant="surface" className="p-5">
            <CardHeader>
              <CardTitle className="text-base">Resumo de {draft.name}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm text-fg-2">
              <div className="flex items-center justify-between gap-2">
                <span>Prefixo</span>
                <code className="font-mono text-fg">{draft.prefix || "a."}</code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Agente</span>
                <Badge variant={draft.ai.enabled ? "success" : "neutral"}>
                  {draft.ai.enabled ? `Ativo (${draft.ai.style})` : "Desativado"}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Novato</span>
                <Badge variant={draft.newbie.enabled ? "accent" : "neutral"}>
                  {draft.newbie.enabled
                    ? `${draft.newbie.role || "Sem cargo"} · ${draft.newbie.duration}`
                    : "Desativado"}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <CodeSnippet
            title="comandos prontos para o chat"
            label="Copiar comandos de configuração"
            code={commandsText}
          />
        </aside>
      </div>
      )}
    </main>
  );
}
