import { embed, SDK, type GuildInfo, type RoleInfo } from 'yuzuha';
import type { AceContext } from './context.js';
import { requireAssetUserId } from './embed.js';
import { brand, formatAge, formatDayStamp } from './live.js';

const MARKDOWN_CHARS_RE = /[*_~`]/g;
const safe = <T>(fn: () => Promise<T>): Promise<T | null> => Promise.resolve().then(fn).catch(() => null);
const noun = (n: number, singular: string, plural = `${singular}s`) => n === 1 ? singular : plural;

/* @external Sem gateway, resolve/fetch do client vira request REST que nunca retorna — só vale chamar quando isReady. ctx.client é getter que lança sem native. */
function nativeClient(ctx: AceContext) {
  try {
    const client = ctx.client;
    return client?.isReady() ? client : null;
  } catch {
    return null;
  }
}

function roleExtremes(roles: readonly RoleInfo[] | null, guildID?: string | null, owned?: ReadonlySet<string>) {
  let top: RoleInfo | undefined;
  let base: RoleInfo | undefined;
  if (roles) {
    for (const role of roles) {
      if (role.id === guildID || (owned && !owned.has(role.id))) continue;
      if (!top || role.position > top.position) top = role;
      if (!base || role.position < base.position || (owned && role.position === base.position)) base = role;
    }
  }
  return { top, base };
}

const PRIVILEGE_LADDER: readonly { flag: keyof typeof SDK.PermissionFlags; label: string }[] = Object.freeze([
  { flag: 'Administrator', label: 'Administrador' },
  { flag: 'ManageGuild', label: 'Gerenciar servidor' },
  { flag: 'ManageRoles', label: 'Gerenciar cargos' },
  { flag: 'ManageChannels', label: 'Gerenciar canais' },
  { flag: 'BanMembers', label: 'Banir membros' },
  { flag: 'KickMembers', label: 'Expulsar membros' },
  { flag: 'ModerateMembers', label: 'Moderar membros' },
  { flag: 'ManageMessages', label: 'Gerenciar mensagens' },
]);

const topPrivilege = (permissions: string): string | null => {
  const bits = BigInt(permissions || '0');
  return PRIVILEGE_LADDER.find(({ flag }) => (bits & SDK.PermissionFlags[flag]) !== 0n)?.label ?? null;
};

export async function replyUserInfo(ctx: AceContext): Promise<void> {
  const { emoji } = ctx;
  const id = await requireAssetUserId(ctx);
  if (!id) return;

  const guildID = ctx.message.guildID;
  const profile = await safe(() => ctx.resources.users.profile(id, guildID ?? undefined));
  const member = guildID ? profile?.member ?? await safe(() => ctx.resources.users.member(guildID, id)) : null;
  const user = member ?? profile?.user ?? await safe(() => ctx.resources.users.user(id));
  if (!user) {
    await ctx.reply(`${emoji.unhappy} Eu não consegui carregar as informações deste usuário...`);
    return;
  }

  const client = nativeClient(ctx);
  const owned = new Set(member?.roles);
  if (guildID) owned.delete(guildID);
  const [roleList, native] = await Promise.all([
    guildID && owned.size ? safe(() => ctx.resources.roles.list(guildID)) : null,
    client ? safe(() => client.users.resolve(user.id)) : null,
  ]);

  const name = (user.displayName || user.username).replace(MARKDOWN_CHARS_RE, '') || 'usuário';
  const avatar = user.avatarURL;
  const banner = (guildID ? profile?.serverProfile?.bannerURL : null)
    ?? profile?.globalProfile?.bannerURL
    ?? user.bannerURL;
  const bio = profile?.serverProfile?.bio ?? profile?.globalProfile?.bio;
  const pronouns = profile?.serverProfile?.pronouns ?? profile?.globalProfile?.pronouns;
  const mutuals = profile?.globalProfile?.mutualGuildIDs?.length ?? 0;
  const accounts = profile?.globalProfile?.connectedAccounts ?? [];
  const color = profile?.serverProfile?.accentColor ?? profile?.globalProfile?.accentColor ?? brand.background;

  const created = new Date(user.createdTimestamp);
  const fields: { name: string; value: string; inline: boolean }[] = [];

  const tag = native?.discriminator && native.discriminator !== '0'
    ? `${user.username}#${native.discriminator}`
    : user.username;
  const ficha = [
    `Este ${user.bot ? 'aplicativo' : 'usuário'} é <@${user.id}>, de nome de usuário \`${tag}\` e ID \`${user.id}\`!`,
  ];
  const nickname = member?.nickname?.replace(MARKDOWN_CHARS_RE, '');
  if (nickname) {
    ficha.push(`Seu apelido neste servidor é **${nickname}**!`);
  }
  if (mutuals > 0) {
    ficha.push(`Este usuário divide **${mutuals}** ${noun(mutuals, 'servidor', 'servidores')} comigo!`);
  }
  fields.push({ name: `${emoji.accountCircle} Ficha`, value: ficha.join('\n'), inline: true });
  fields.push({
    name: `${emoji.calendar} Criada em`,
    value: `A conta deste usuário foi criada em ${formatDayStamp(created)}, ${formatAge(created)}!`,
    inline: true,
  });

  if (member) {
    const joined = new Date(member.joinedTimestamp);
    fields.push({
      name: `${emoji.doorOpen} Entrada`,
      value: `Este membro entrou neste servidor em ${formatDayStamp(joined)}, ${formatAge(joined)}!`,
      inline: true,
    });

    const { top, base } = roleExtremes(roleList, guildID, owned);
    const total = owned.size;
    const hierarquia = [
      total === 0
        ? 'Este membro não possui cargos!'
        : `Este membro possui **${total}** ${noun(total, 'cargo', 'cargos')}!`,
    ];
    const privilege = topPrivilege(member.permissions);
    if (privilege) {
      hierarquia.push(`Seu maior privilégio é **${privilege}**!`);
    }
    fields.push({ name: `${emoji.trophy} Hierarquia`, value: hierarquia.join('\n'), inline: true });

    if (top && base) {
      fields.push({
        name: `${emoji.vipCrown} Cargos`,
        value: top === base
          ? `Seu único cargo é **<@&${top.id}>**!`
          : `Seu cargo mais alto é **<@&${top.id}>** e o mais baixo é **<@&${base.id}>**!`,
        inline: true,
      });
    }

    if (member.timedOutUntil !== null && member.timedOutUntil > Date.now()) {
      fields.push({
        name: `${emoji.micOff} Situação`,
        value: `Este membro está silenciado até ${formatDayStamp(new Date(member.timedOutUntil))}!`,
        inline: true,
      });
    }
  }

  if (pronouns) {
    fields.push({
      name: `${emoji.userHeart} Pronomes`,
      value: `Seus pronomes são "**${pronouns}**". Incrível, não é?`,
      inline: true,
    });
  }

  if (accounts.length > 0) {
    let list = '';
    for (let i = 0; i < accounts.length; i += 1) {
      const account = accounts[i]!;
      const label = `\`${account.name ?? account.type ?? '?'}\``;
      list = i === 0 ? label : `${list}, ${label}`;
    }
    fields.push({ name: `${emoji.links} Conexões`, value: `Este usuário conectou ${list}!`, inline: true });
  }
  if (bio) {
    fields.push({ name: `${emoji.quillPen} Bio`, value: bio, inline: false });
  }

  await ctx.reply({
    embeds: [embed({
      color,
      author: avatar ? { name: `Informações de ${name}`, iconURL: avatar } : { name: `Informações de ${name}` },
      thumbnail: avatar ? { url: ctx.cdn.asset(avatar, { size: 1024 }) ?? avatar } : undefined,
      image: banner ? { url: ctx.cdn.asset(banner, { size: 4096 }) ?? banner } : undefined,
      fields,
    })],
  });
}

const NEEDED_PERMISSIONS: { flag: keyof typeof SDK.PermissionFlags; label: string }[] = [
  { flag: 'SendMessages', label: 'Enviar mensagens' },
  { flag: 'ManageMessages', label: 'Gerenciar mensagens' },
  { flag: 'ManageRoles', label: 'Gerenciar cargos' },
  { flag: 'ManageGuild', label: 'Gerenciar servidor' },
  { flag: 'KickMembers', label: 'Expulsar membros' },
  { flag: 'BanMembers', label: 'Banir membros' },
  { flag: 'ModerateMembers', label: 'Moderar membros' },
];

const VERIFICATION_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'nenhum', 1: 'baixo', 2: 'médio', 3: 'alto', 4: 'máximo',
});

const CONTENT_FILTER_LABELS: Readonly<Record<number, string>> = Object.freeze({
  0: 'desativado', 1: 'membros sem cargo', 2: 'todos os membros',
});

const FEATURE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  ANIMATED_BANNER: 'banner animado',
  ANIMATED_ICON: 'ícone animado',
  BANNER: 'banner',
  INVITE_SPLASH: 'splash de convite',
  VERIFIED: 'verificado',
  PARTNERED: 'parceiro',
  COMMUNITY: 'comunidade',
  DISCOVERABLE: 'descobrível',
  CLONE_EMOJI_ENABLED: 'clonar emojis',
  TEXT_CHANNEL_FLEXIBLE_NAMES: 'nomes flexíveis de canal',
  VANITY_URL: 'URL personalizada',
  MEMBER_VERIFICATION_GATE_ENABLED: 'verificação de entrada',
  NEWS: 'anúncios',
  THREADS_ENABLED: 'tópicos',
});

export async function replyGuildInfo(ctx: AceContext): Promise<void> {
  const { emoji } = ctx;
  const guildID = ctx.requireGuild();
  let guild: GuildInfo;
  try {
    guild = await ctx.resources.users.guild(guildID);
  } catch {
    await ctx.reply(`${emoji.unhappy} Eu não consegui carregar as informações deste servidor...`);
    return;
  }

  const client = nativeClient(ctx);
  const memberLimit = 1000;
  const [counts, members, roles, channels, me, owner, native] = await Promise.all([
    safe(() => ctx.resources.users.guildCounts(guildID)),
    (guild.memberCount ?? 0) > memberLimit ? null : safe(() => ctx.resources.users.members(guildID, memberLimit)),
    safe(() => ctx.resources.roles.list(guildID)),
    safe(() => ctx.resources.channels.list(guildID)),
    safe(() => ctx.resources.users.me(guildID)),
    safe(async () => {
      const nativeOwner = client && await safe(() => client.users.resolve(guild.ownerID));
      return nativeOwner ?? ctx.resources.users.user(guild.ownerID);
    }),
    client ? safe(() => client.guilds.resolve(guildID)) : null,
  ]);

  const joinAnd = (parts: readonly string[]): string => {
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0]!;
    if (parts.length === 2) return `${parts[0]} e ${parts[1]}`;
    return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
  };

  const ownerTag = owner && 'discriminator' in owner && owner.discriminator && owner.discriminator !== '0'
    ? `${owner.username}#${owner.discriminator}`
    : owner?.username;
  const ownerLine = ownerTag
    ? `O detentor(a) deste servidor é <@${guild.ownerID}>, de nome de usuário \`${ownerTag}\` e ID \`${guild.ownerID}\`!`
    : `O detentor(a) deste servidor é <@${guild.ownerID}>, ID \`${guild.ownerID}\`!`;

  const created = new Date(guild.createdTimestamp);
  const fields: { name: string; value: string; inline: boolean }[] = [
    { name: `${emoji.accountCircle} Ficha`, value: ownerLine, inline: true },
    { name: `${emoji.cake2} Criado em`, value: `Este servidor foi criado em ${formatDayStamp(created)}, ${formatAge(created)}!`, inline: true },
  ];

  const total = counts?.memberCount ?? guild.memberCount ?? members?.length ?? null;
  if (total !== null) {
    let split = '';
    if (members?.length && members.length === total) {
      let bots = 0;
      for (const member of members) if (member.bot) bots++;
      const humans = total - bots;
      split = `, sendo **${humans}** ${noun(humans, 'humano')} e **${bots}** ${noun(bots, 'aplicativo')}`;
    }
    const online = counts?.onlineCount !== undefined ? `Temos **${counts.onlineCount}** usuários online!` : '';
    fields.push({
      name: `${emoji.team} Usuários`,
      value: `Há **${total}** ${noun(total, 'usuário')}${split}${online ? `. ${online}` : '!'}`,
      inline: true,
    });
  }

  if (roles?.length) {
    const { top, base } = roleExtremes(roles, guildID);
    const tail = top && base && top.id !== base.id
      ? `, sendo o que está no topo **<@&${top.id}>** e o que está na base **<@&${base.id}>**`
      : top ? `, sendo o que está no topo **<@&${top.id}>**` : '';
    fields.push({ name: `${emoji.vipCrown} Cargos`, value: `Este servidor possui **${roles.length}** ${noun(roles.length, 'cargo')}${tail}!`, inline: true });
  }

  if (channels?.length) {
    let textCount = 0;
    let voiceCount = 0;
    let forumCount = 0;
    let categoryCount = 0;
    for (let i = 0; i < channels.length; i += 1) {
      const type = channels[i]!.type;
      if (type === 0 || type === 5) textCount += 1;
      else if (type === 2 || type === 13) voiceCount += 1;
      else if (type === 15) forumCount += 1;
      else if (type === 4) categoryCount += 1;
    }
    const items: string[] = [];
    if (textCount) items.push(`**${textCount}** ${noun(textCount, 'canal de texto', 'canais de texto')}`);
    if (voiceCount) items.push(`**${voiceCount}** ${noun(voiceCount, 'canal de voz', 'canais de voz')}`);
    if (forumCount) items.push(`**${forumCount}** ${noun(forumCount, 'fórum', 'fóruns')}`);
    if (categoryCount) items.push(`**${categoryCount}** ${noun(categoryCount, 'categoria', 'categorias')}`);
    fields.push({
      name: `${emoji.chatThread} Canais`,
      value: `Há **${channels.length}** ${noun(channels.length, 'canal', 'canais')}${items.length ? `, sendo deles ${joinAnd(items)}` : ''}!`,
      inline: true,
    });
  }

  if (guild.features?.length) {
    const list = guild.features.map((feature) => FEATURE_LABELS[feature] ?? `\`${feature}\``).join(', ');
    fields.push({ name: `${emoji.sparkling} Recursos`, value: list, inline: true });
  }

  /* @external Segurança + Ajustes: verificação, MFA, NSFW, filtro e notificações — o GuildInfo do port não traz nenhum, então resolve via client nativo quando há. */
  if (native) {
    fields.push({
      name: `${emoji.shield} Segurança`,
      value: [
        `O nível de verificação deste servidor é **${VERIFICATION_LABELS[native.verificationLevel] ?? `${native.verificationLevel}`}**!`,
        `A autenticação em duas etapas está **${native.mfaLevel === 1 ? 'exigida' : 'desativada'}**!`,
        `Este servidor **${native.nsfw ? 'é' : 'não é'}** marcado como NSFW!`,
      ].join('\n'),
      inline: true,
    });
    fields.push({
      name: `${emoji.settings} Ajustes`,
      value: [
        native.explicitContentFilter === 0
          ? 'O filtro de conteúdo explícito está **desativado**!'
          : `O filtro de conteúdo explícito varre **${CONTENT_FILTER_LABELS[native.explicitContentFilter] ?? `${native.explicitContentFilter}`}**!`,
        `As notificações padrão chegam para **${native.defaultMessageNotifications === 1 ? 'apenas menções' : 'todas as mensagens'}**!`,
      ].join('\n'),
      inline: true,
    });
  }

  if (me) {
    const bits = BigInt(me.permissions);
    const admin = (bits & SDK.PermissionFlags.Administrator) !== 0n;
    const has = (flag: keyof typeof SDK.PermissionFlags) => admin || (bits & SDK.PermissionFlags[flag]) !== 0n;
    const missing = NEEDED_PERMISSIONS.filter(({ flag }) => !has(flag)).map(({ label }) => `**${label.toLowerCase()}**`);
    fields.push({
      name: `${emoji.stethoscope} Diagnóstico`,
      value: missing.length === 0
        ? 'Não se preocupe com minhas permissões! **Todas** elas foram fornecidas corretamente, garantindo meu funcionamento estável!'
        : `Eu ainda necessito das permissões ${joinAnd(missing)} para garantir o meu funcionamento estável!`,
      inline: true,
    });
  }

  const icon = guild.iconURL;
  const banner = guild.bannerURL;
  await ctx.reply({
    embeds: [embed({
      color: brand.background,
      author: { name: `Informações de ${guild.name}`, iconURL: icon ?? undefined },
      thumbnail: icon ? { url: ctx.cdn.asset(icon, { size: 1024 }) ?? icon } : undefined,
      image: banner ? { url: ctx.cdn.asset(banner, { size: 4096 }) ?? banner } : undefined,
      fields,
    })],
  });
}
