import { metricsOff, metricsSettings, type MetricsConfig } from "../../../src/metrics-model";
import { activityRules, type ActivityRule } from "../../../src/activity-rules";
import type { DashboardSection } from "@/home/dashboard-navigation";

export type GuildAiStyle = "padrao" | "curto" | "tecnico";
export type NewbieTarget = "user" | "all" | "app";
export type AutoroleCategory = "user" | "app" | "all";
export type LogCategory = "messages" | "members" | "moderation" | "server" | "voice" | "channels" | "permissions" | "roles" | "invites" | "webhooks" | "expressions" | "reactions" | "automation" | "tickets" | "deletions";

export const LOG_CATEGORIES: readonly {
  readonly id: LogCategory;
  readonly label: string;
  readonly description: string;
}[] = [
  { id: "messages", label: "Mensagens", description: "Edições e exclusões" },
  { id: "members", label: "Membros", description: "Entradas, saídas, apelidos e cargos" },
  { id: "moderation", label: "Moderação", description: "Banimentos, expulsões e punições" },
  { id: "server", label: "Servidor", description: "Configuração geral e destino herdado pelas categorias do servidor" },
  { id: "channels", label: "Canais", description: "Criação, edição, exclusão e threads · herda Servidor" },
  { id: "permissions", label: "Permissões", description: "Mudanças de acesso aos canais · herda Servidor" },
  { id: "roles", label: "Cargos", description: "Criação, alterações de permissões e remoção · herda Servidor" },
  { id: "invites", label: "Convites", description: "Criação, edição e revogação · herda Servidor" },
  { id: "webhooks", label: "Webhooks", description: "Criação, alterações e exclusão · herda Servidor" },
  { id: "expressions", label: "Emojis e figurinhas", description: "Adições, remoções e mudanças de nome · herda Servidor" },
  { id: "deletions", label: "Auditoria de exclusões", description: "Responsável, canal e quantidade de mensagens excluídas · exige canal dedicado" },
  { id: "reactions", label: "Reações", description: "Adições e remoções em mensagens · exige canal dedicado" },
  { id: "automation", label: "Automações", description: "Autorole, novato e cargos por reação · exige canal dedicado" },
  { id: "tickets", label: "Tickets", description: "Abertura, encerramento e configuração do suporte · exige canal dedicado" },
  { id: "voice", label: "Voz", description: "Entradas, saídas e trocas de call" },
];

type DashboardUser = {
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

type DashboardBotInfo = {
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

type ReactionRoleEntry = {
  readonly emoji: string;
  readonly roleId: string;
};

type ReactionRoleMessage = {
  readonly channelId: string;
  readonly entries: readonly ReactionRoleEntry[];
};

type ReactionRolesSettings = {
  readonly messages: Readonly<Record<string, ReactionRoleMessage>>;
};

const EMPTY_REACTION_ROLES: ReactionRolesSettings = { messages: {} };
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
  readonly metrics: MetricsConfig;
  readonly activityRoles: ActivityRule[];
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
  readonly metrics?: MetricsConfig;
  readonly activityRoles?: ActivityRule[];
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

const EMPTY_LOGS: GuildLogsSettings = {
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
    metrics: metricsOff,
    activityRoles: [],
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
    metrics: metricsOff,
    activityRoles: [],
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function normalizeAiRuntime(value: unknown): AiRuntimeInfo | null {
  const source = asRecord(value);
  const models = asRecord(source?.models);
  if (!source || !models || typeof source.enabled !== "boolean") return null;
  if (typeof source.accountsCount !== "number" || !Number.isFinite(source.accountsCount) || source.accountsCount < 0) return null;
  const keys = ["ultraFast", "fast", "agent", "deep", "fallback", "classifier"] as const;
  if (keys.some((key) => typeof models[key] !== "string")) return null;
  return {
    enabled: source.enabled,
    accountsCount: Math.floor(source.accountsCount),
    providers: typeof source.providers === "string" ? source.providers : undefined,
    classifierEnabled: typeof source.classifierEnabled === "boolean" ? source.classifierEnabled : undefined,
    models: Object.fromEntries(keys.map((key) => [key, models[key]])) as AiRuntimeInfo["models"],
  };
}

export function normalizeAuthState(value: unknown, origin: string): AuthState {
  const source = asRecord(value);
  if (!source || typeof source.configured !== "boolean" || typeof source.authenticated !== "boolean") {
    throw new Error("Resposta de autenticação inválida.");
  }
  const rawUser = asRecord(source.user);
  const user = rawUser && typeof rawUser.id === "string" && typeof rawUser.username === "string"
    ? {
      id: rawUser.id,
      username: rawUser.username,
      globalName: typeof rawUser.globalName === "string" ? rawUser.globalName : null,
      avatarUrl: typeof rawUser.avatarUrl === "string" ? rawUser.avatarUrl : null,
      discriminator: typeof rawUser.discriminator === "string" ? rawUser.discriminator : null,
    }
    : null;
  const rawBot = asRecord(source.bot);
  const bot = rawBot && typeof rawBot.id === "string" && typeof rawBot.username === "string"
    ? { id: rawBot.id, username: rawBot.username }
    : null;
  const guilds = Array.isArray(source.guilds) ? source.guilds.flatMap((value) => {
    const guild = asRecord(value);
    if (!guild || typeof guild.id !== "string" || typeof guild.name !== "string" || typeof guild.botPresent !== "boolean") return [];
    return [{
      id: guild.id,
      name: guild.name,
      iconUrl: typeof guild.iconUrl === "string" ? guild.iconUrl : null,
      botPresent: guild.botPresent,
    }];
  }) : [];
  return {
    loading: false,
    apiReachable: true,
    configured: source.configured,
    authenticated: source.authenticated && user !== null,
    redirectUri: typeof source.redirectUri === "string" && source.redirectUri
      ? source.redirectUri
      : `${origin}/api/auth/callback`,
    bot,
    user,
    guilds,
  };
}

export function normalizePendingNewbies(value: unknown): PendingNewbiesInfo {
  const source = asRecord(value);
  if (!source) return EMPTY_PENDING_NEWBIES;
  const entries = Array.isArray(source.entries)
    ? source.entries.flatMap((item) => {
      const entry = asRecord(item);
      if (!entry || typeof entry.userId !== "string" || !ID_RE.test(entry.userId)) return [];
      if (typeof entry.roleId !== "string" || !ID_RE.test(entry.roleId)) return [];
      if (typeof entry.expiresAt !== "number" || !Number.isFinite(entry.expiresAt)) return [];
      return [{ userId: entry.userId, roleId: entry.roleId, expiresAt: entry.expiresAt }];
    })
    : [];
  return {
    count: typeof source.count === "number" && Number.isFinite(source.count)
      ? Math.max(entries.length, Math.floor(source.count))
      : entries.length,
    entries,
  };
}

export function normalizeGuildMemos(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((memo): memo is string => typeof memo === "string") : [];
}

function normalizeChannel(value: unknown): GuildChannel | null {
  const channel = asRecord(value);
  if (!channel || typeof channel.id !== "string" || typeof channel.name !== "string") return null;
  if (typeof channel.type !== "number" || typeof channel.position !== "number") return null;
  if (!Number.isFinite(channel.type) || !Number.isFinite(channel.position)) return null;
  return {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    position: channel.position,
    category: typeof channel.category === "string" ? channel.category : undefined,
    categoryPosition: typeof channel.categoryPosition === "number" ? channel.categoryPosition : undefined,
    parentID: typeof channel.parentID === "string" ? channel.parentID : undefined,
  };
}

function normalizeRole(value: unknown): GuildRole | null {
  const role = asRecord(value);
  if (!role || typeof role.id !== "string" || typeof role.name !== "string") return null;
  if (typeof role.color !== "number" || typeof role.position !== "number" || typeof role.managed !== "boolean") return null;
  if (!Number.isFinite(role.color) || !Number.isFinite(role.position)) return null;
  return {
    id: role.id,
    name: role.name,
    color: role.color,
    position: role.position,
    managed: role.managed,
    hoist: typeof role.hoist === "boolean" ? role.hoist : undefined,
    category: typeof role.category === "string" ? role.category : undefined,
  };
}

export function normalizeGuildResources(value: unknown): GuildResources | null {
  const source = asRecord(value);
  if (!source) return null;
  const channels = Array.isArray(source.channels) ? source.channels.map(normalizeChannel).filter((item) => item !== null) : [];
  const roles = Array.isArray(source.roles) ? source.roles.map(normalizeRole).filter((item) => item !== null) : [];
  const unavailableChannels = Array.isArray(source.unavailableChannels)
    ? source.unavailableChannels.map(normalizeChannel).filter((item) => item !== null)
    : [];
  const unavailableRoles = Array.isArray(source.unavailableRoles)
    ? source.unavailableRoles.map(normalizeRole).filter((item) => item !== null)
    : [];
  return { channels, roles, unavailableChannels, unavailableRoles };
}

function validString(value: unknown, fallback: string, allowEmpty = true): string {
  return typeof value === "string" && (allowEmpty || value.length > 0) ? value : fallback;
}

function validBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function validIds(value: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(value)) return fallback;
  return [...new Set(value.filter((item): item is string => typeof item === "string" && ID_RE.test(item)))];
}

function validRoleSelection(value: unknown, fallback: readonly string[] | "off"): readonly string[] | "off" {
  if (value === "off") return value;
  if (!Array.isArray(value)) return fallback;
  return validIds(value, []);
}

function normalizeSavedGuild(item: unknown, fallback: GuildSettings): GuildSettings {
  const source = asRecord(item) ?? {};
  const ai = asRecord(source.ai) ?? {};
  const autorole = asRecord(source.autorole) ?? {};
  const newbie = asRecord(source.newbie) ?? {};
  const logs = asRecord(source.logs) ?? {};
  const rawLogChannels = asRecord(logs.channels) ?? {};
  const logChannels: Partial<Record<LogCategory, string>> = {};
  for (const { id } of LOG_CATEGORIES) {
    const value = rawLogChannels[id];
    if (typeof value === "string" && (!value || ID_RE.test(value))) logChannels[id] = value;
  }
  const disabled = Array.isArray(logs.disabled)
    ? [...new Set(logs.disabled.filter((id): id is LogCategory => LOG_CATEGORIES.some((category) => category.id === id)))]
    : fallback.logs.disabled;
  const duration = validString(newbie.duration, fallback.newbie.duration);
  const durationMs = parseDurationToMs(duration);
  return {
    id: validString(source.id, fallback.id, false),
    name: validString(source.name, fallback.name, false),
    prefix: typeof source.prefix === "string" && source.prefix.length > 0 && source.prefix.length <= 10
      ? source.prefix
      : fallback.prefix,
    ai: {
      enabled: validBoolean(ai.enabled, fallback.ai.enabled),
      style: ai.style === "padrao" || ai.style === "curto" || ai.style === "tecnico" ? ai.style : fallback.ai.style,
      cooldownSec: typeof ai.cooldownSec === "number" && Number.isFinite(ai.cooldownSec) && ai.cooldownSec >= 1 && ai.cooldownSec <= 120
        ? ai.cooldownSec
        : fallback.ai.cooldownSec,
      canvas: validBoolean(ai.canvas, fallback.ai.canvas),
      web: validBoolean(ai.web, fallback.ai.web),
      memory: validBoolean(ai.memory, fallback.ai.memory),
      channels: validIds(ai.channels, fallback.ai.channels),
    },
    autorole: {
      user: validRoleSelection(autorole.user, fallback.autorole.user),
      app: validRoleSelection(autorole.app, fallback.autorole.app),
      all: validRoleSelection(autorole.all, fallback.autorole.all),
    },
    newbie: {
      enabled: validBoolean(newbie.enabled, fallback.newbie.enabled),
      role: typeof newbie.role === "string" && (!newbie.role || ID_RE.test(newbie.role)) ? newbie.role : fallback.newbie.role,
      duration: durationMs >= 60_000 && durationMs <= 30 * 86_400_000 ? duration : fallback.newbie.duration,
      target: newbie.target === "user" || newbie.target === "all" || newbie.target === "app" ? newbie.target : fallback.newbie.target,
    },
    logs: {
      enabled: validBoolean(logs.enabled, fallback.logs.enabled),
      channelId: typeof logs.channelId === "string" && (!logs.channelId || ID_RE.test(logs.channelId)) ? logs.channelId : fallback.logs.channelId,
      channels: asRecord(logs.channels) ? logChannels : fallback.logs.channels,
      disabled,
      ignoredChannels: validIds(logs.ignoredChannels, fallback.logs.ignoredChannels),
      ignoreBots: validBoolean(logs.ignoreBots, fallback.logs.ignoreBots),
    },
    metrics: metricsSettings(source.metrics) ?? fallback.metrics,
    activityRoles: activityRules(source.activityRoles) ?? fallback.activityRoles,
    reactionRoles: normalizeReactionRoles(source.reactionRoles, fallback.reactionRoles),
  };
}

export function parseSavedGuilds(raw: string | null): GuildSettings[] {
  if (!raw) return [...DEFAULT_GUILDS];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_GUILDS];
    return parsed.map((item, index) =>
      normalizeSavedGuild(item, DEFAULT_GUILDS[index] ?? DEFAULT_GUILDS[0]!),
    );
  } catch {
    return [...DEFAULT_GUILDS];
  }
}

export function loadSavedGuilds(): GuildSettings[] {
  try {
    return parseSavedGuilds(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [...DEFAULT_GUILDS];
  }
}

export function mapApiConfigToGuild(
  guildMeta: { readonly id: string; readonly name: string },
  data: GuildConfigApiResponse,
): GuildSettings {
  const source = asRecord(data) ?? {};
  const ai = asRecord(source.ai) ?? {};
  const autorole = asRecord(source.autorole) ?? {};
  const newbie = asRecord(source.newbie) ?? {};
  const logs = asRecord(source.logs) ?? {};
  const fallback: GuildSettings = {
    ...DEFAULT_GUILDS[0]!,
    id: guildMeta.id,
    name: guildMeta.name,
    ai: { ...DEFAULT_GUILDS[0]!.ai, channels: [] },
    autorole: { user: "off", app: "off", all: "off" },
    newbie: { enabled: false, role: "", duration: "24h", target: "user" },
    logs: { ...EMPTY_LOGS },
    metrics: metricsOff,
    activityRoles: [],
    reactionRoles: EMPTY_REACTION_ROLES,
  };
  const durationMs = newbie.durationMs;
  return normalizeSavedGuild({
    id: guildMeta.id,
    name: guildMeta.name,
    prefix: source.prefix,
    ai,
    autorole,
    newbie: {
      enabled: newbie.enabled,
      role: newbie.roleId,
      duration: typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs > 0
        ? formatDurationMs(durationMs)
        : undefined,
      target: newbie.target,
    },
    logs,
    metrics: source.metrics,
    activityRoles: source.activityRoles,
    reactionRoles: source.reactionRoles,
  }, fallback);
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
  if (!metricsSettings(draft.metrics)) {
    return { section: "metrics", text: "Escolha um canal de texto para a retrospectiva." };
  }
  if (!activityRules(draft.activityRoles)) {
    return { section: "activity", text: "Escolha um cargo diferente por regra e informe um número inteiro de 1 a 10.000 (até 100 no ranking)." };
  }
  if (invalidId(draft.newbie.role) || (draft.newbie.enabled && !draft.newbie.role.trim())) {
    return { section: "newbie", text: "Escolha um cargo de novato." };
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
        return { section: "reactionrole", text: "Escolha o canal da mensagem." };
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
          return { section: "reactionrole", text: "Escolha um cargo para cada ligação." };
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
    return { section: "logs", text: "Escolha canais válidos para os logs." };
  }
  if (logs.enabled && !LOG_CATEGORIES.some(({ id }) =>
    draftDestination(logs, id))) {
    return { section: "logs", text: "Escolha um canal para pelo menos uma categoria ativa de logs." };
  }
  return null;
}

export function draftDestination(logs: GuildSettings["logs"], id: LogCategory): string | undefined {
  if (logs.disabled.includes(id)) return undefined;
  const dedicated = logs.channels[id]?.trim();
  if (dedicated) return dedicated;
  if (["reactions", "automation", "tickets", "deletions"].includes(id)) return undefined;
  if (["channels", "permissions", "roles", "invites", "webhooks", "expressions"].includes(id)) {
    return draftDestination(logs, "server");
  }
  return logs.channelId.trim() || undefined;
}

export function resolveDraftLogChannel(logs: GuildSettings["logs"]): string | undefined {
  return ["moderation" as const, ...LOG_CATEGORIES.map(category => category.id)]
    .map(id => draftDestination(logs, id)).find(Boolean);
}


type GuildConfigPutPayload = {
  readonly prefix?: string;
  readonly ai?: GuildSettings["ai"];
  readonly autorole?: GuildSettings["autorole"];
  readonly metrics?: MetricsConfig;
  readonly activityRoles?: ActivityRule[];
  readonly newbie?: {
    readonly enabled: boolean;
    readonly roleId: string;
    readonly durationMs: number;
    readonly target: NewbieTarget;
  } | null;
  readonly logs?: {
    readonly enabled: boolean;
    readonly channelId?: string;
    readonly channels?: Partial<Record<LogCategory, string>>;
    readonly disabled?: readonly LogCategory[];
    readonly ignoredChannels?: readonly string[];
    readonly ignoreBots: boolean;
  } | null;
  readonly reactionRoles?: {
    readonly messages: Record<string, {
      readonly channelId: string;
      readonly entries: readonly { readonly emoji: string; readonly roleId: string }[];
    }>;
  };
};

export function buildGuildConfigPutPayload(draft: GuildSettings, saved: GuildSettings): GuildConfigPutPayload {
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
    JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);
  return {
    prefix: changed("prefix") ? draft.prefix : undefined,
    ai: changed("ai") ? draft.ai : undefined,
    autorole: changed("autorole") ? draft.autorole : undefined,
    metrics: changed("metrics") ? draft.metrics : undefined,
    activityRoles: changed("activityRoles") ? draft.activityRoles : undefined,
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
  };
}
