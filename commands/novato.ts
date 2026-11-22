import { defineCommand, embed, formatDuration, parseDuration, type RoleInfo } from 'yuzuha';
import { brand as palette } from '../src/brand.js';
import {
  guildNewbieRole,
  MAX_NEWBIE_DURATION_MS,
  MIN_NEWBIE_DURATION_MS,
  setGuildNewbieCache,
  type NewbieRoleConfig,
  type NewbieRoleTarget,
} from '../src/guild-newbie.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix } from '../src/live.js';
import {
  clearGuildNewbieExpirations,
  listGuildNewbieExpirations,
} from '../src/newbie-role.js';

const ADMIN = 0x8n;
const ON_RE = /^(on|ligar|ligado|ativar|ativo|enable)$/i;
const OFF_RE = /^(off|desligar|desligado|desativar|inativo|disable)$/i;
const RESET_RE = /^(reset|limpar|remover|apagar|delete|clear)$/i;

const TARGET_ALIASES: Readonly<Record<string, NewbieRoleTarget>> = Object.freeze({
  user: 'user',
  usuario: 'user',
  usuário: 'user',
  usuarios: 'user',
  usuários: 'user',
  membro: 'user',
  membros: 'user',
  humano: 'user',
  humanos: 'user',
  all: 'all',
  todos: 'all',
  tudo: 'all',
  app: 'app',
  apps: 'app',
  bot: 'app',
  bots: 'app',
});

const TARGET_LABELS: Readonly<Record<NewbieRoleTarget, string>> = Object.freeze({
  user: 'usuários (humanos)',
  all: 'todos (usuários e bots)',
  app: 'apenas bots',
});

type MemberRef = { roles: string[]; permissions: string };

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

const normalizeArg = (raw?: string): string =>
  (raw ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function parseValidDuration(raw?: string): { ok: true; ms: number } | { ok: false; reason: 'invalid' | 'range' } {
  if (!raw?.trim()) return { ok: false, reason: 'invalid' };
  let ms: number;
  try {
    ms = parseDuration(raw.trim());
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!Number.isFinite(ms) || ms < MIN_NEWBIE_DURATION_MS || ms > MAX_NEWBIE_DURATION_MS) {
    return { ok: false, reason: 'range' };
  }
  return { ok: true, ms: Math.trunc(ms) };
}

type RoleResolveContext = {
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

async function resolveAssignableRole(
  ctx: RoleResolveContext,
  guildID: string,
  token: string,
): Promise<RoleInfo | null> {
  let role: RoleInfo;
  try {
    role = await ctx.resources.roles.resolve(guildID, token);
  } catch {
    await ctx.reply(
      `${ctx.emoji.unhappy} Eu não encontrei nenhum cargo como ${token}! Use menção, ID ou nome exato...`,
    );
    return null;
  }

  const [guild, author, me, roles] = await Promise.all([
    ctx.resources.users.guild(guildID),
    ctx.resources.users.member(guildID, ctx.authorID),
    ctx.resources.users.member(guildID, ctx.transport.botID),
    ctx.resources.roles.list(guildID),
  ]);
  const botTop = topOf(roles, me, guild.ownerID, ctx.transport.botID);
  const authorTop = topOf(roles, author, guild.ownerID, ctx.authorID);

  if (role.managed || role.id === guildID) {
    await ctx.reply(
      `${ctx.emoji.unhappy} O cargo **${role.name}** eu não consigo entregar! Ele é do @everyone ou é gerenciado por uma integração...`,
    );
    return null;
  }
  if (role.position >= botTop) {
    await ctx.reply(
      `${ctx.emoji.unhappy} O cargo **${role.name}** está acima do meu maior cargo! Eu não conseguiria entregá-lo ou removê-lo...`,
    );
    return null;
  }
  if (role.position >= authorTop) {
    await ctx.reply(
      `${ctx.emoji.unhappy} O cargo **${role.name}** está acima do seu maior cargo! Você não pode delegá-lo...`,
    );
    return null;
  }
  return role;
}

export default defineCommand({
  name: 'novato',
  description: 'Cargo temporário para membros novos que sai sozinho depois de um tempo.',
  aliases: Object.freeze([
    'newbie',
    'temprole',
    'cargotemp',
    'membronovo',
    'calouro',
    'newmember',
    'novatorole',
  ]) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageRoles']) as string[],
  botPermissions: Object.freeze(['ManageRoles']) as string[],
  cooldown: 3_000,
  examples: Object.freeze([
    'novato @Novato 24h',
    'novato @Novato 7d user',
    'novato tempo 3d',
    'novato off',
    'novato pendentes',
  ]) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const p = (await guildPrefix(guildID)) ?? prefix();
    const [first, ...rest] = ctx.tokens;
    const action = normalizeArg(first);
    const current = await guildNewbieRole(guildID);

    const save = async (next: NewbieRoleConfig | undefined): Promise<void> => {
      if (!next) {
        await ctx.data.guild.delete('newbie_role');
        setGuildNewbieCache(guildID, undefined);
      } else {
        await ctx.data.guild.set('newbie_role', next);
        setGuildNewbieCache(guildID, next);
      }
    };

    // 1. Painel de status: `a.novato` ou `a.novato status`/`info`
    if (!first || action === 'info' || action === 'status') {
      const pending = await listGuildNewbieExpirations(guildID);
      const target: NewbieRoleTarget = current?.target ?? 'user';
      const color = !current
        ? palette.unstable
        : current.enabled
          ? brand.primary
          : palette.error;
      const statusText = !current
        ? 'não configurado'
        : current.enabled
          ? 'ativo'
          : 'desligado (configuração preservada)';

      const card = embed({
        color,
        title: `${ctx.emoji.userHeart} Cargo de Membro Novo`,
        description: [
          `${ctx.emoji.dot} **Status**: ${statusText}`,
          `${ctx.emoji.dot} **Cargo**: ${current ? `<@&${current.roleId}>` : '_nenhum definido_'}`,
          `${ctx.emoji.dot} **Duração**: ${current ? `**${formatDuration(current.durationMs)}**` : '_não definida_'}`,
          `${ctx.emoji.dot} **Alvo**: ${TARGET_LABELS[target]}`,
          `${ctx.emoji.dot} **Pendentes de remoção**: **${pending.length}** membro(s)`,
        ].join('\n'),
        fields: [
          {
            name: `${ctx.emoji.settings} Como configurar`,
            value: [
              `\`${p}novato @cargo <tempo> [user|all|app]\` — configura e ativa tudo de uma vez (ex: \`24h\`, \`7d\`, \`30m\`)`,
              `\`${p}novato cargo @cargo\` · \`${p}novato tempo <duração>\` · \`${p}novato alvo <user|all|app>\``,
              `\`${p}novato on\` / \`${p}novato off\` — liga ou desliga mantendo a config`,
              `\`${p}novato pendentes\` — lista quem ainda está com o cargo temporário`,
              `\`${p}novato limpar\` — remove a configuração e cancela remoções pendentes`,
            ].join('\n'),
            inline: false,
          },
        ],
        footer: { text: 'Duração permitida: 1 minuto até 30 dias · persiste mesmo após reinício' },
      });

      await ctx.reply({ embeds: [card] });
      return;
    }

    // 2. Lista de pendentes: `a.novato pendentes`
    if (action === 'pendentes' || action === 'lista' || action === 'fila' || action === 'ativos') {
      const pending = await listGuildNewbieExpirations(guildID);
      if (pending.length === 0) {
        await ctx.reply(`${ctx.emoji.information} Não há nenhum membro aguardando remoção do cargo de novato agora.`);
        return;
      }
      const now = Date.now();
      const lines = pending.slice(0, 15).map((entry) => {
        const remaining = Math.max(1_000, entry.expiresAt - now);
        const unix = Math.floor(entry.expiresAt / 1_000);
        return `${ctx.emoji.dot} <@${entry.userId}> — <@&${entry.roleId}> sai <t:${unix}:R> (${formatDuration(remaining)})`;
      });
      if (pending.length > 15) {
        lines.push(`-# … e mais ${pending.length - 15} membro(s) na fila.`);
      }
      const card = embed({
        color: brand.primary,
        title: `${ctx.emoji.time} Novatos pendentes (${pending.length})`,
        description: lines.join('\n'),
      });
      await ctx.reply({ embeds: [card] });
      return;
    }

    // 3. Limpar / resetar tudo: `a.novato limpar` | `a.novato reset`
    if (RESET_RE.test(first)) {
      await save(undefined);
      const cleared = await clearGuildNewbieExpirations(guildID);
      const extra = cleared > 0 ? ` (${cleared} remoção(ões) pendente(s) cancelada(s))` : '';
      await ctx.reply(`${ctx.emoji.happy} Cargo de membro novo removido e configuração limpa${extra}!`);
      return;
    }

    // 4. Liga / desliga mantendo cargo e duração: `a.novato on` | `a.novato off`
    if (ON_RE.test(first)) {
      if (!current) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Ainda não tem nenhum cargo de novato configurado aqui!\n-# ╰ Configure com \`${p}novato @cargo 24h\``,
        );
        return;
      }
      await save({ ...current, enabled: true });
      await ctx.reply(
        `${ctx.emoji.happy} Cargo de membro novo **ativado**: <@&${current.roleId}> por **${formatDuration(current.durationMs)}**!`,
      );
      return;
    }

    if (OFF_RE.test(first)) {
      if (!current) {
        await ctx.reply(`${ctx.emoji.information} O cargo de membro novo já não está configurado neste servidor.`);
        return;
      }
      await save({ ...current, enabled: false });
      await ctx.reply(
        `${ctx.emoji.happy} Cargo de membro novo **desligado** (configuração salva — use \`${p}novato on\` pra religar).`,
      );
      return;
    }

    // 5. Alterar só o cargo: `a.novato cargo @cargo`
    if (action === 'cargo' || action === 'role') {
      if (!current) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Configure primeiro o cargo e o tempo juntos!\n-# ╰ Ex: \`${p}novato @Novato 24h\``,
        );
        return;
      }
      const roleToken = rest[0];
      if (!roleToken) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe o novo cargo!\n-# ╰ Ex: \`${p}novato cargo @Novato\``);
        return;
      }
      const role = await resolveAssignableRole(ctx, guildID, roleToken);
      if (!role) return;
      await save({ ...current, roleId: role.id });
      await ctx.reply(`${ctx.emoji.happy} Cargo de membro novo atualizado para <@&${role.id}>!`);
      return;
    }

    // 6. Alterar só a duração: `a.novato tempo <duração>`
    if (action === 'tempo' || action === 'duracao' || action === 'duration') {
      if (!current) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Configure primeiro o cargo e o tempo juntos!\n-# ╰ Ex: \`${p}novato @Novato 24h\``,
        );
        return;
      }
      const parsed = parseValidDuration(rest[0]);
      if (!parsed.ok) {
        await ctx.reply(
          parsed.reason === 'range'
            ? `${ctx.emoji.unhappy} A duração precisa ficar entre **1 minuto** e **30 dias**!\n-# ╰ Ex: \`${p}novato tempo 7d\``
            : `${ctx.emoji.unhappy} Me informe uma duração válida (ex: \`30m\`, \`12h\`, \`7d\`)!\n-# ╰ Ex: \`${p}novato tempo 24h\``,
        );
        return;
      }
      await save({ ...current, durationMs: parsed.ms });
      await ctx.reply(
        `${ctx.emoji.happy} Duração do cargo de membro novo atualizada para **${formatDuration(parsed.ms)}**!`,
      );
      return;
    }

    // 7. Alterar só o alvo: `a.novato alvo <user|all|app>`
    if (action === 'alvo' || action === 'target' || action === 'quem') {
      if (!current) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Configure primeiro o cargo e o tempo juntos!\n-# ╰ Ex: \`${p}novato @Novato 24h user\``,
        );
        return;
      }
      const rawTarget = rest[0]?.trim().toLowerCase() ?? '';
      const mapped = TARGET_ALIASES[rawTarget];
      if (!mapped) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Alvo inválido! Use \`user\` (humanos), \`all\` (todos) ou \`app\` (bots)...\n-# ╰ Ex: \`${p}novato alvo user\``,
        );
        return;
      }
      await save({ ...current, target: mapped });
      await ctx.reply(`${ctx.emoji.happy} Alvo do cargo de membro novo definido para **${TARGET_LABELS[mapped]}**!`);
      return;
    }

    // 8. Configuração completa em um comando: `a.novato <@cargo> <duração> [user|all|app]`
    const durationToken = rest[0];
    if (!durationToken) {
      await ctx.reply(
        `${ctx.emoji.unhappy} Me informe o cargo e a duração (ex: \`30m\`, \`24h\`, \`7d\`)!\n-# ╰ Ex: \`${p}novato @Novato 24h\``,
      );
      return;
    }

    const parsedDuration = parseValidDuration(durationToken);
    if (!parsedDuration.ok) {
      await ctx.reply(
        parsedDuration.reason === 'range'
          ? `${ctx.emoji.unhappy} A duração precisa ficar entre **1 minuto** e **30 dias**!\n-# ╰ Ex: \`${p}novato @Novato 7d\``
          : `${ctx.emoji.unhappy} Não entendi a duração \`${durationToken}\`! Use formatos como \`30m\`, \`12h\`, \`7d\`...\n-# ╰ Ex: \`${p}novato @Novato 24h\``,
      );
      return;
    }

    let target: NewbieRoleTarget = current?.target ?? 'user';
    if (rest[1]) {
      const mapped = TARGET_ALIASES[rest[1].trim().toLowerCase()];
      if (!mapped) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Alvo inválido \`${rest[1]}\`! Use \`user\`, \`all\` ou \`app\`...\n-# ╰ Ex: \`${p}novato @Novato 24h user\``,
        );
        return;
      }
      target = mapped;
    }

    const role = await resolveAssignableRole(ctx, guildID, first);
    if (!role) return;

    await save({
      enabled: true,
      roleId: role.id,
      durationMs: parsedDuration.ms,
      target,
    });

    await ctx.reply(
      `${ctx.emoji.happy} Cargo de membro novo configurado: <@&${role.id}> por **${formatDuration(parsedDuration.ms)}** (${TARGET_LABELS[target]})!`,
    );
  },
});
