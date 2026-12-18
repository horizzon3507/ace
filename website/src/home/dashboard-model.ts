import type { DashboardSection } from "@/home/dashboard-navigation";

export type GuildAiStyle = "padrao" | "curto" | "tecnico";
export type NewbieTarget = "user" | "all" | "app";
export type AutoroleCategory = "user" | "app" | "all";
export type LogCategory = "messages" | "members" | "moderation" | "server" | "voice";

export const LOG_CATEGORIES: readonly {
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

export type DashboardUser = {
  readonly id: string;
  readonly username: string;
  readonly discriminator?: string | null;
  readonly globalName: string | null;
  readonly avatarUrl: string | null;
};

export type DashboardGuildSummary = {
  readonly id: string;
  readonly name: string;
  readonly iconUrl: string | null;
  readonly botPresent: boolean;
};

export type DashboardBotInfo = {
  readonly id: string;
  readonly username: string;
};

export type GuildChannel = {
  readonly category?: string;
  readonly categoryPosition?: number;
  readonly parentID?: string;
  readonly id: string;
  readonly name: string;
  readonly type: number;
  readonly position: number;
};

export type GuildRole = {
  readonly hoist?: boolean;
  readonly category?: string;
  readonly id: string;
  readonly name: string;
  readonly color: number;
  readonly position: number;
  readonly managed: boolean;
};

export type GuildResources = {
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

export type PendingNewbiesInfo = {
  readonly count: number;
  readonly entries: readonly PendingNewbieEntry[];
};

export type AiRuntimeInfo = {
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

export type AuthState = {
  readonly loading: boolean;
  readonly apiReachable: boolean;
  readonly configured: boolean;
  readonly authenticated: boolean;
  readonly redirectUri: string;
  readonly bot: DashboardBotInfo | null;
  readonly user: DashboardUser | null;
  readonly guilds: readonly DashboardGuildSummary[];
};

export type ReactionRoleEntry = {
  readonly emoji: string;
  readonly roleId: string;
};

export type ReactionRoleMessage = {
  readonly channelId: string;
  readonly entries: readonly ReactionRoleEntry[];
};

export type ReactionRolesSettings = {
  readonly messages: Readonly<Record<string, ReactionRoleMessage>>;
};

export const EMPTY_REACTION_ROLES: ReactionRolesSettings = { messages: {} };
export const MAX_REACTION_ROLE_MESSAGES = 25;
export const MAX_REACTION_ROLE_ENTRIES = 20;

type GuildLogsSettings = {
  readonly enabled: boolean;
  readonly channelId: string;
  readonly channels: Partial<Record<LogCategory, string>>;
  readonly disabled: readonly LogCategory[];
  readonly ignoredChannels: readonly string[];
  readonly ignoreBots: boolean;
};

export type GuildSettings = {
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
  readonly reactionRoles: ReactionRolesSettings;
};

export type GuildConfigApiResponse = {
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
  readonly reactionRoles?: {
    readonly messages?: Record<string, {
      readonly channelId?: string;
      readonly entries?: readonly { readonly emoji?: string; readonly roleId?: string }[];
    }>;
  } | null;
  readonly pendingNewbies?: PendingNewbiesInfo;
  readonly guildMemos?: readonly string[];
  readonly aiRuntime?: AiRuntimeInfo;
};

export const STORAGE_KEY = "ace-dashboard-guilds-v1";
export const ID_RE = /^\d+$/;

export const EMPTY_LOGS: GuildLogsSettings = {
  enabled: false,
  channelId: "",
  channels: {},
  disabled: [],
  ignoredChannels: [],
  ignoreBots: true,
};

export const isVoiceChannelType = (type: number | undefined) => type === 2 || type === 13;

export const EMPTY_RESOURCES: GuildResources = {
  channels: [],
  roles: [],
};

export const EMPTY_PENDING_NEWBIES: PendingNewbiesInfo = {
  count: 0,
  entries: [],
};

export const PREVIEW_RESOURCES: GuildResources = {
  channels: [
    { id: "100100100100100101", name: "geral", type: 0, position: 0, category: "Comunidade" },
    { id: "100100100100100102", name: "papo-ia", type: 0, position: 1, category: "Comunidade" },
    { id: "100100100100100103", name: "ajuda", type: 0, position: 2, category: "Suporte" },
    { id: "100100100100100104", name: "comandos", type: 0, position: 3, category: "Suporte" },
    { id: "100100100100100105", name: "logs", type: 0, position: 4, category: "Equipe" },
    { id: "100100100100100106", name: "log-moderacao", type: 0, position: 5, category: "Equipe" },
    { id: "100100100100100107", name: "staff", type: 0, position: 6, category: "Equipe" },
    { id: "100100100100100108", name: "call-geral", type: 2, position: 7, category: "Comunidade" },
  ],
  roles: [
    { id: "200200200200200201", name: "Membro", color: 0x648de5, position: 5, managed: false, category: "Comunidade" },
    { id: "200200200200200202", name: "Comunidade", color: 0x34b878, position: 4, managed: false, category: "Comunidade" },
    { id: "200200200200200203", name: "Visitante", color: 0x8c919a, position: 3, managed: false, category: "Entrada" },
    { id: "200200200200200204", name: "Novato", color: 0xf5841f, position: 2, managed: false, category: "Entrada" },
    { id: "200200200200200205", name: "Bot", color: 0x9eb7e5, position: 1, managed: false, category: "Aplicativos" },
  ],
};

export const PREVIEW_MEMOS: readonly string[] = [
  "A comunidade faz encontros semanais às sextas às 20h.",
  "O canal #ajuda é focado em dúvidas sobre Fluxer e bots.",
];

export const PREVIEW_AI_RUNTIME: AiRuntimeInfo = {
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

export const DURATION_PRESETS: readonly string[] = ["10m", "1h", "24h", "3d", "7d", "30d"];

export const DEFAULT_GUILDS: readonly GuildSettings[] = [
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
    reactionRoles: {
      messages: {
        "300300300300300301": {
          channelId: "100100100100100101",
          entries: [
            { emoji: "🔥", roleId: "200200200200200201" },
            { emoji: "🎮", roleId: "200200200200200202" },
          ],
        },
      },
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
    reactionRoles: EMPTY_REACTION_ROLES,
  },
];

function formatDurationMs(ms: number): string {
  const mins = Math.round(ms / 60_000);
  if (mins % (60 * 24) === 0) return `${mins / (60 * 24)}d`;
  if (mins % 60 === 0) return `${mins / 60}h`;
  return `${Math.max(1, mins)}m`;
}

export function formatRemainingMs(expiresAt: number, now: number): string {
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

export function parseDurationToMs(raw: string): number {
  const m = /^(\d+)\s*([mhd])$/i.exec(raw.trim());
  if (!m) return 0;
  const n = Number.parseInt(m[1]!, 10);
  const unit = m[2]!.toLowerCase();
  const mult = unit === "d" ? 86_400_000 : unit === "h" ? 3_600_000 : 60_000;
  return n * mult;
}

function normalizeReactionRoles(raw: unknown, fallback: ReactionRolesSettings): ReactionRolesSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const source = (raw as { messages?: unknown }).messages;
  if (!source || typeof source !== "object" || Array.isArray(source)) return EMPTY_REACTION_ROLES;
  const messages: Record<string, ReactionRoleMessage> = {};
  let panels = 0;
  for (const [messageId, value] of Object.entries(source as Record<string, unknown>)) {
    if (panels >= MAX_REACTION_ROLE_MESSAGES) break;
    if (!ID_RE.test(messageId) || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    if (typeof record.channelId !== "string" || !ID_RE.test(record.channelId)) continue;
    const seen = new Set<string>();
    const entries: ReactionRoleEntry[] = [];
    if (Array.isArray(record.entries)) {
      for (const item of record.entries) {
        if (entries.length >= MAX_REACTION_ROLE_ENTRIES) break;
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const entry = item as Record<string, unknown>;
        if (typeof entry.emoji !== "string" || !entry.emoji.trim()) continue;
        if (typeof entry.roleId !== "string" || !ID_RE.test(entry.roleId)) continue;
        const emoji = entry.emoji.trim();
        if (seen.has(emoji)) continue;
        seen.add(emoji);
        entries.push({ emoji, roleId: entry.roleId });
      }
    }
    if (!entries.length) continue;
    messages[messageId] = { channelId: record.channelId, entries };
    panels += 1;
  }
  return { messages };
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
    reactionRoles: normalizeReactionRoles(item.reactionRoles, fallback.reactionRoles),
  };
}

export function loadSavedGuilds(): GuildSettings[] {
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

export function mapApiConfigToGuild(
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
    reactionRoles: normalizeReactionRoles(data.reactionRoles, EMPTY_REACTION_ROLES),
  };
}

export function readAuthErrorFromHash(hash: string): string | null {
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

export const AUTOROLE_META: readonly {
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

export function validateDraft(draft: GuildSettings, live: boolean, saved: GuildSettings): { section: DashboardSection; text: string } | null {
  const invalidId = (value: string) => live && value.trim() && !ID_RE.test(value.trim());
  if (!draft.prefix || draft.prefix.length > 10) {
    return { section: "general", text: "Use um prefixo de 1 a 10 caracteres." };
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
  if (draft.reactionRoles !== saved.reactionRoles) {
    const panels = Object.entries(draft.reactionRoles.messages);
    if (panels.length > MAX_REACTION_ROLE_MESSAGES) {
      return { section: "reactionrole", text: `Use no máximo ${MAX_REACTION_ROLE_MESSAGES} mensagens com cargos por reação.` };
    }
    for (const [messageId, panel] of panels) {
      if (!ID_RE.test(messageId)) {
        return { section: "reactionrole", text: "Informe um ID numérico para a mensagem." };
      }
      if (!ID_RE.test(panel.channelId.trim())) {
        return { section: "reactionrole", text: "Informe um ID numérico para o canal." };
      }
      if (panel.entries.length === 0) {
        return { section: "reactionrole", text: "Adicione pelo menos uma ligação de emoji e cargo." };
      }
      if (panel.entries.length > MAX_REACTION_ROLE_ENTRIES) {
        return { section: "reactionrole", text: `Use no máximo ${MAX_REACTION_ROLE_ENTRIES} ligações por mensagem.` };
      }
      const seen = new Set<string>();
      for (const entry of panel.entries) {
        const emoji = entry.emoji.trim();
        if (!emoji) return { section: "reactionrole", text: "Informe o emoji de cada ligação." };
        if (!ID_RE.test(entry.roleId.trim())) {
          return { section: "reactionrole", text: "Informe um ID numérico para o cargo." };
        }
        if (seen.has(emoji)) {
          return { section: "reactionrole", text: "Use um emoji único por ligação na mesma mensagem." };
        }
        seen.add(emoji);
      }
    }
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

