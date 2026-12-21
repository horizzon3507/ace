import type { Payload, Store } from 'yuzuha';

export type DashboardUser = {
  id: string;
  username: string;
  discriminator: string | null;
  globalName: string | null;
  avatarUrl: string | null;
};

export type DashboardGuildSummary = {
  id: string;
  name: string;
  iconUrl: string | null;
  botPresent: boolean;
};

export type DashboardBotInfo = {
  id: string;
  username: string;
};

export type DashboardChannel = {
  parentID?: string | null;
  category?: string;
  categoryPosition?: number;
  id: string;
  name: string;
  type: number;
  position: number;
};

export type DashboardRole = {
  hoist?: boolean;
  category?: string;
  id: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
};

export type DashboardBotStatus = {
  guilds: number;
  ping: number | null;
  commandsCount: number;
};

export type DashboardApiStatus = {
  enabled: boolean;
  running: boolean;
  port: number;
  oauthConfigured: boolean;
};

export type GuildResourcesResult = {
  unavailableChannels: DashboardChannel[];
  unavailableRoles: DashboardRole[];
  channels: DashboardChannel[];
  roles: DashboardRole[];
};

export type SessionRecord = {
  id: string;
  user: DashboardUser;
  guilds: DashboardGuildSummary[];
  expiresAt: number;
};

export type BotBridge = {
  readonly store: Store;
  readonly hasGuild?: (guildID: string) => boolean;
  readonly getBotUser?: () => DashboardBotInfo | null;
  readonly listChannels?: (guildID: string) => Promise<readonly DashboardChannel[]>;
  readonly createTicketChannel?: (guildID: string, authorID: string, roleId: string) => Promise<string>;
  readonly deleteTicketChannel?: (channelID: string) => Promise<unknown>;
  readonly canAssignActivityRoles?: (guildID: string, authorID: string, ids: string[]) => Promise<boolean>;
  readonly listRoles?: (guildID: string) => Promise<readonly DashboardRole[]>;
  readonly sendMessage?: (channelID: string, payload: Payload) => Promise<unknown>;
  readonly react?: (channelID: string, messageID: string, emoji: string) => Promise<unknown>;
  readonly removeReaction?: (channelID: string, messageID: string, emoji: string) => Promise<unknown>;
  readonly getStatus?: () => DashboardBotStatus;
};

export type DashboardHandlerOptions = {
  readonly staticDir?: string | null;
};

export const DEFAULT_CLIENT_ID = '1565400101596172288';
export const DEFAULT_PORT = 3480;
export const MAX_PREFIX_LEN = 10;
export const ID_RE = /^\d+$/;
export const WHITESPACE_RE = /\s/;
