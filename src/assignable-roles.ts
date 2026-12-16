import type { RoleInfo } from 'yuzuha';

const ADMIN = 0x8n;

type MemberRef = { roles: string[]; permissions: string };

/** Maior posição do membro; Administrator e dono do servidor passam por cima de tudo. */
function topOf(
  roles: readonly { id: string; position: number }[],
  member: MemberRef,
  ownerID: string,
  userID: string,
): number {
  if (userID === ownerID || (BigInt(member.permissions) & ADMIN) !== 0n) {
    return Number.MAX_SAFE_INTEGER;
  }
  const owned = new Set(member.roles);
  let highest = 0;
  for (let i = 0; i < roles.length; i += 1) {
    const role = roles[i]!;
    if (owned.has(role.id) && role.position > highest) highest = role.position;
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
  for (const token of new Set(tokens)) {
    try {
      resolved.push(await ctx.resources.roles.resolve(guildID, token));
    } catch {
      await ctx.reply(
        `${ctx.emoji.unhappy} Eu não encontrei nenhum cargo como ${token}! Use menção, ID ou nome exato...`,
      );
      return null;
    }
  }

  const [guild, author, me, roles] = await Promise.all([
    ctx.resources.users.guild(guildID),
    ctx.resources.users.member(guildID, ctx.authorID),
    ctx.resources.users.member(guildID, ctx.transport.botID),
    ctx.resources.roles.list(guildID),
  ]);
  const botTop = topOf(roles, me, guild.ownerID, ctx.transport.botID);
  const authorTop = topOf(roles, author, guild.ownerID, ctx.authorID);
  for (const role of resolved) {
    if (role.managed || role.id === guildID) {
      await ctx.reply(
        `${ctx.emoji.unhappy} O cargo **${role.name}** eu não consigo entregar! Ele é do @everyone ou é gerenciado por uma integração...`,
      );
      return null;
    }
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
  }
  return resolved;
}
