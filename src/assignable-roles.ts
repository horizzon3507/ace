import type { RoleInfo } from 'yuzuha';

const ADMIN = 0x8n;

type MemberRef = { roles: string[]; permissions: string };

export function topOf(
  roles: readonly { id: string; position: number }[],
  member: MemberRef,
  ownerID: string,
  userID: string,
): number {
  if (userID === ownerID) return Number.MAX_SAFE_INTEGER;
  const owned = new Set(member.roles);
  let highest = 0;
  for (const role of roles) {
    if (role.position > highest && owned.has(role.id)) highest = role.position;
  }
  return highest;
}

export type RoleResolveContext = {
  readonly authorID: string;
  readonly emoji: Record<string, string>;
  readonly transport: { readonly botID: string };
  readonly resources: {
    readonly users: {
      guild(guildID: string): Promise<{ ownerID: string }>;
      member(guildID: string, userID: string): Promise<MemberRef>;
    };
    readonly roles: {
      resolve(guildID: string, query: string): Promise<RoleInfo>;
      list(guildID: string): Promise<RoleInfo[]>;
    };
  };
  reply(content: string): Promise<unknown>;
};

export async function resolveAssignableRoles(
  ctx: RoleResolveContext,
  guildID: string,
  tokens: readonly string[],
  temporary = false,
): Promise<RoleInfo[] | null> {
  const resolved: RoleInfo[] = [];
  for (const token of tokens.length > 1 ? new Set(tokens) : tokens) {
    let role: RoleInfo;
    try {
      role = await ctx.resources.roles.resolve(guildID, token);
    } catch {
      await ctx.reply(
        `${ctx.emoji.unhappy} Eu não encontrei nenhum cargo como ${token}! Use menção, ID ou nome exato...`,
      );
      return null;
    }
    if (role.managed || role.id === guildID) {
      await ctx.reply(
        `${ctx.emoji.unhappy} O cargo **${role.name}** eu não consigo entregar! Ele é do @everyone ou é gerenciado por uma integração...`,
      );
      return null;
    }
    resolved.push(role);
  }

  const [guild, author, me, roles] = await Promise.all([
    ctx.resources.users.guild(guildID),
    ctx.resources.users.member(guildID, ctx.authorID),
    ctx.resources.users.member(guildID, ctx.transport.botID),
    ctx.resources.roles.list(guildID),
  ]);
  const botTop = topOf(roles, me, guild.ownerID, ctx.transport.botID);
  const authorTop = topOf(roles, author, guild.ownerID, ctx.authorID);
  const authorBits = BigInt(author.permissions);
  const botBits = BigInt(me.permissions);
  const authorAdmin = guild.ownerID === ctx.authorID || (authorBits & ADMIN) !== 0n;
  const botAdmin = guild.ownerID === ctx.transport.botID || (botBits & ADMIN) !== 0n;
  for (const role of resolved) {
    if (role.position >= botTop) {
      await ctx.reply(
        `${ctx.emoji.unhappy} O cargo **${role.name}** está acima do meu maior cargo! Eu não conseguiria entregá-lo${temporary ? ' ou removê-lo' : ''}...`,
      );
      return null;
    }
    if (role.position >= authorTop) {
      await ctx.reply(
        `${ctx.emoji.unhappy} O cargo **${role.name}** está acima do seu maior cargo! Você não pode delegá-lo...`,
      );
      return null;
    }
    const required = BigInt(role.permissions);
    if ((!authorAdmin && (authorBits & required) !== required) || (!botAdmin && (botBits & required) !== required)) {
      await ctx.reply(`${ctx.emoji.unhappy} O cargo **${role.name}** contém permissões que você ou eu não temos...`);
      return null;
    }
  }
  return resolved;
}
