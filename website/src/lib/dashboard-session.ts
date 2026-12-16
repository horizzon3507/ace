export type DashboardHeaderSession = {
  readonly username: string;
  readonly discriminator: string | null;
  readonly avatarUrl: string | null;
  readonly inviteUrl: string;
  readonly logout: () => void;
};
