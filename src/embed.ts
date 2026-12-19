import { embed, type MemberInfo, type UserInfo, type UserProfileInfo } from 'yuzuha';
import type { AceContext } from './context.js';
import { brand, resolveAssetTarget } from './live.js';

export async function replyAsset(ctx: AceContext, name: string, url: string, authorIcon: string | null = url): Promise<void> {
  await ctx.reply({
    embeds: [embed({
      color: brand.primary,
      author: authorIcon ? { name, iconURL: authorIcon } : { name },
      image: { url: ctx.cdn.asset(url, { size: 4096 }) ?? url },
    })],
  });
}

export type GuildAsset = 'icon' | 'banner';

const guildCopy = Object.freeze({
  icon: Object.freeze({ label: 'Ícone', asset: 'um ícone', authorIcon: true }),
  banner: Object.freeze({ label: 'Banner', asset: 'um banner', authorIcon: false }),
} as const);

export async function replyGuildAsset(ctx: AceContext, kind: GuildAsset): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  let guild;
  try {
    guild = await ctx.resources.users.guild(guildID);
  } catch {
    await ctx.reply(`${emoji.unhappy} Eu não consegui carregar as informações deste servidor...`);
    return;
  }
  const spec = guildCopy[kind];
  const url = kind === 'icon' ? guild.iconURL : guild.bannerURL;
  if (!url) {
    await ctx.reply(`${emoji.unhappy} O servidor ${guild.name} não possui ${spec.asset} configurado...`);
    return;
  }
  await replyAsset(ctx, `${spec.label} de ${guild.name}`, url, spec.authorIcon ? url : null);
}

export type UserAsset = 'avatar' | 'banner';

export async function requireAssetUserId(ctx: AceContext): Promise<string | undefined> {
  const { emoji } = ctx;
  const target = await resolveAssetTarget(ctx);
  if (target.status !== 'found') {
    const text = target.status === 'missing'
      ? `${emoji.unhappy} Eu não encontrei ninguém como ${target.query}! Use menção ou ID de usuário...`
      : target.status === 'ambiguous'
        ? `${emoji.unhappy} Eu encontrei vários membros como ${target.query}! Use menção ou ID de usuário...`
        : ctx.message.guildID
          ? `${emoji.unhappy} Por favor, me informe um usuário válido...`
          : `${emoji.unhappy} Por favor, me informe o usuário por menção ou ID de usuário...`;
    await ctx.reply(text);
    return undefined;
  }
  return target.id;
}

const userCopy = Object.freeze({
  avatar: Object.freeze({ label: 'Avatar', command: 'avatar', fail: 'o avatar', asset: 'um avatar' }),
  banner: Object.freeze({ label: 'Banner', command: 'userbanner', fail: 'o banner', asset: 'um banner' }),
} as const);

const MARKDOWN_STRIP_RE = /[*_~`]/g;

/* @external No Yuzuha 0.8/0.9 o serverProfile repete o user_profile global e users.bannerURL monta /guilds/.../banners com esse hash, que dá 404. O banner de servidor real só vem em member.banner. */
export function userBannerURL(user: UserInfo, member: MemberInfo | null, profile: UserProfileInfo | null): string | null {
  if (member?.banner) return member.bannerURL;
  return profile?.globalProfile?.bannerURL ?? user.bannerURL ?? null;
}

export async function replyUserAsset(ctx: AceContext, kind: UserAsset): Promise<void> {
  const { emoji } = ctx;
  const spec = userCopy[kind];
  const id = await requireAssetUserId(ctx);
  if (!id) return;

  const guildID = ctx.message.guildID;
  let user: UserInfo;
  let url: string | null;
  try {
    if (kind === 'banner') {
      const profile = await Promise.resolve()
        .then(() => ctx.resources.users.profile(id, guildID ?? undefined))
        .catch(() => null);
      const member = profile?.member
        ?? (guildID ? await ctx.resources.users.member(guildID, id).catch(() => null) : null);
      user = member ?? profile?.user ?? (await ctx.resources.users.user(id));
      url = userBannerURL(user, member, profile);
    } else {
      user = guildID
        ? await ctx.resources.users.member(guildID, id).catch(() => ctx.resources.users.user(id))
        : await ctx.resources.users.user(id);
      url = user.avatarURL;
    }
  } catch {
    await ctx.reply(`${emoji.unhappy} Eu não consegui carregar ${spec.fail} deste usuário...`);
    return;
  }
  const label = (user.displayName || user.username).replace(MARKDOWN_STRIP_RE, '') || 'usuário';
  if (!url) {
    await ctx.reply(`${emoji.unhappy} ${label} não possui ${spec.asset} configurado...`);
    return;
  }
  await replyAsset(ctx, `${spec.label} de ${label}`, url);
}
