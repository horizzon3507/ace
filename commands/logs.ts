import { defineCommand, embed } from 'yuzuha';
import { brand as palette } from '../src/brand.js';
import { parseChannelRef } from '../src/channel-lock.js';
import {
  guildLogsConfig,
  LOG_CATEGORIES,
  LOG_CATEGORY_LABELS,
  MAX_IGNORED_LOG_CHANNELS,
  resolveLogChannel,
  setGuildLogsCache,
  type GuildLogsConfig,
  type LogCategory,
} from '../src/guild-logs.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix } from '../src/live.js';

const ON_RE = /^(on|ligar|ligado|ativar|ativo|enable|sim|true|1)$/i;
const OFF_RE = /^(off|desligar|desligado|desativar|inativo|disable|n[aã]o|false|0)$/i;
const RESET_RE = /^(reset|limpar|remover|apagar|delete|clear)$/i;
const DEFAULT_RE = /^(padr[aã]o|default|geral)$/i;

const CATEGORY_ALIASES: Readonly<Record<string, LogCategory>> = Object.freeze({
  messages: 'messages',
  message: 'messages',
  mensagens: 'messages',
  mensagem: 'messages',
  msg: 'messages',
  msgs: 'messages',
  members: 'members',
  member: 'members',
  membros: 'members',
  membro: 'members',
  moderation: 'moderation',
  mod: 'moderation',
  moderacao: 'moderation',
  acoes: 'moderation',
  punicoes: 'moderation',
  server: 'server',
  servidor: 'server',
  estrutura: 'server',
  canais: 'server',
  cargos: 'server',
  voice: 'voice',
  voz: 'voice',
  call: 'voice',
  calls: 'voice',
});

const normalizeArg = (raw?: string): string =>
  (raw ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default defineCommand({
  name: 'logs',
  description: 'Configura logs de mensagens, membros, moderação, servidor e voz.',
  aliases: Object.freeze([
    'log',
    'audit',
    'auditoria',
    'modlog',
    'modlogs',
    'registro',
    'registros',
    'setlogs',
  ]) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageGuild']) as string[],
  cooldown: 3_000,
  examples: Object.freeze([
    'logs #logs',
    'logs mensagens #log-mensagens',
    'logs voz off',
    'logs ignorar #staff',
    'logs testar',
  ]) as string[],
  async run(ctx) {
    const guildID = ctx.requireGuild();
    const p = (await guildPrefix(guildID)) ?? prefix();
    const [first, ...rest] = ctx.tokens;
    const action = normalizeArg(first);
    const current = await guildLogsConfig(guildID);

    const save = async (next: GuildLogsConfig | undefined): Promise<void> => {
      if (!next) {
        await ctx.data.guild.delete('logs');
        setGuildLogsCache(guildID, undefined);
      } else {
        await ctx.data.guild.set('logs', next);
        setGuildLogsCache(guildID, next);
      }
    };

    const resolveValidChannel = async (token?: string): Promise<string | null> => {
      const id = parseChannelRef(token);
      if (!id) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Não reconheci o canal ${token ?? ''}! Use menção (\`#canal\`) ou ID...\n-# ╰ Ex: \`${p}logs #logs\``,
        );
        return null;
      }
      const fetched = await ctx.resources.channels.get(id).catch(() => null);
      if (fetched && fetched.type !== 0 && fetched.type !== 5) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Só consigo enviar logs em canais de texto ou anúncios!`,
        );
        return null;
      }
      return id;
    };

    // 1. Painel principal: `a.logs` ou `a.logs info`/`status`
    if (!first || action === 'info' || action === 'status') {
      const configured = Boolean(current?.channelId || (current?.channels && Object.keys(current.channels).length > 0));
      const color = !configured
        ? palette.unstable
        : current?.enabled
          ? brand.primary
          : palette.error;
      const statusText = !configured
        ? 'não configurado'
        : current?.enabled
          ? 'ativo'
          : 'desligado (configuração preservada)';

      const categoryLines = LOG_CATEGORIES.map((cat) => {
        const disabled = current?.disabled?.includes(cat);
        const dedicated = current?.channels?.[cat];
        const effective = resolveLogChannel(current, cat);
        const state = disabled
          ? 'desligado'
          : effective
            ? dedicated
              ? `<#${dedicated}> (dedicado)`
              : `<#${effective}> (padrão)`
            : '_sem canal_';
        return `${ctx.emoji.dot} **${LOG_CATEGORY_LABELS[cat]}**: ${state}`;
      });

      const ignoredText =
        current?.ignoredChannels && current.ignoredChannels.length > 0
          ? current.ignoredChannels.map((id) => `<#${id}>`).join(' ')
          : 'nenhum';

      const card = embed({
        color,
        title: `${ctx.emoji.shield} Logs do Servidor`,
        description: [
          `${ctx.emoji.dot} **Status**: ${statusText}`,
          `${ctx.emoji.dot} **Canal padrão**: ${current?.channelId ? `<#${current.channelId}>` : '_nenhum definido_'}`,
          `${ctx.emoji.dot} **Ignorar bots**: ${current?.ignoreBots === false ? 'não (registra bots)' : 'sim'}`,
          `${ctx.emoji.dot} **Canais ignorados**: ${ignoredText}`,
        ].join('\n'),
        fields: [
          {
            name: `${ctx.emoji.barChart} Categorias`,
            value: categoryLines.join('\n'),
            inline: false,
          },
          {
            name: `${ctx.emoji.settings} Como configurar`,
            value: [
              `\`${p}logs #canal\` — define o canal padrão e ativa tudo`,
              `\`${p}logs <mensagens|membros|moderacao|servidor|voz> #canal | on | off | padrao\``,
              `\`${p}logs ignorar #canal\` (ou \`limpar\`) · \`${p}logs bots <on|off>\``,
              `\`${p}logs on\` / \`${p}logs off\` · \`${p}logs testar\` · \`${p}logs reset\``,
            ].join('\n'),
            inline: false,
          },
        ],
        footer: { text: 'Eventos nos próprios canais de log são ignorados automaticamente' },
      });

      await ctx.reply({ embeds: [card] });
      return;
    }

    // 2. Atalho direto: `a.logs #canal` ou `a.logs canal #canal`
    const directChannelId = parseChannelRef(first);
    if (directChannelId || action === 'canal' || action === 'channel') {
      const token = directChannelId ? first : rest[0];
      if (!token) {
        await ctx.reply(`${ctx.emoji.unhappy} Me informe o canal padrão de logs!\n-# ╰ Ex: \`${p}logs #logs\``);
        return;
      }
      const id = await resolveValidChannel(token);
      if (!id) return;
      await save({
        ...(current ?? { enabled: true }),
        enabled: true,
        channelId: id,
      });
      await ctx.reply(`${ctx.emoji.happy} Canal padrão de logs definido para <#${id}> e sistema **ativado**!`);
      return;
    }

    // 3. Reset total: `a.logs reset` | `a.logs limpar`
    if (RESET_RE.test(first)) {
      await save(undefined);
      await ctx.reply(`${ctx.emoji.happy} Configuração de logs deste servidor foi removida!`);
      return;
    }

    // 4. Liga / desliga geral: `a.logs on` | `a.logs off`
    if (ON_RE.test(first)) {
      if (!current || (!current.channelId && !current.channels)) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Defina primeiro um canal de logs!\n-# ╰ Ex: \`${p}logs #logs\``,
        );
        return;
      }
      await save({ ...current, enabled: true });
      await ctx.reply(`${ctx.emoji.happy} Logs do servidor **ativados**!`);
      return;
    }

    if (OFF_RE.test(first)) {
      if (!current) {
        await ctx.reply(`${ctx.emoji.information} Os logs já não estão configurados neste servidor.`);
        return;
      }
      await save({ ...current, enabled: false });
      await ctx.reply(
        `${ctx.emoji.happy} Logs do servidor **desligados** (canais preservados — use \`${p}logs on\` pra religar).`,
      );
      return;
    }

    // 5. Ignorar canais: `a.logs ignorar <#canal|limpar>`
    if (action === 'ignorar' || action === 'ignore') {
      const target = rest[0];
      if (!target) {
        const list = current?.ignoredChannels?.length
          ? current.ignoredChannels.map((id) => `<#${id}>`).join(' ')
          : 'nenhum';
        await ctx.reply(
          `${ctx.emoji.information} Canais ignorados nos logs de mensagens: ${list}\n-# ╰ Use \`${p}logs ignorar #canal\` para alternar ou \`${p}logs ignorar limpar\``,
        );
        return;
      }
      if (RESET_RE.test(target)) {
        const next: GuildLogsConfig = { ...(current ?? { enabled: true }) };
        delete next.ignoredChannels;
        await save(next);
        await ctx.reply(`${ctx.emoji.happy} Lista de canais ignorados nos logs foi limpa!`);
        return;
      }
      const id = parseChannelRef(target);
      if (!id) {
        await ctx.reply(`${ctx.emoji.unhappy} Informe uma menção (\`#canal\`) ou ID de canal válido!`);
        return;
      }
      const existing = [...(current?.ignoredChannels ?? [])];
      const idx = existing.indexOf(id);
      if (idx >= 0) {
        existing.splice(idx, 1);
        const next: GuildLogsConfig = { ...(current ?? { enabled: true }) };
        if (existing.length > 0) next.ignoredChannels = existing;
        else delete next.ignoredChannels;
        await save(next);
        await ctx.reply(`${ctx.emoji.happy} <#${id}> saiu da lista de canais ignorados.`);
        return;
      }
      if (existing.length >= MAX_IGNORED_LOG_CHANNELS) {
        await ctx.reply(`${ctx.emoji.unhappy} Limite de ${MAX_IGNORED_LOG_CHANNELS} canais ignorados atingido!`);
        return;
      }
      existing.push(id);
      await save({ ...(current ?? { enabled: true }), ignoredChannels: existing });
      await ctx.reply(`${ctx.emoji.happy} <#${id}> agora será ignorado nos logs de mensagens!`);
      return;
    }

    // 6. Ignorar ou registrar bots: `a.logs bots <on|off>`
    if (action === 'bots' || action === 'bot') {
      const arg = rest[0];
      if (!arg) {
        await ctx.reply(
          `${ctx.emoji.information} Registrar mensagens de bots está **${current?.ignoreBots === false ? 'ligado' : 'desligado'}**.\n-# ╰ Use \`${p}logs bots on\` para logar bots ou \`${p}logs bots off\` para ignorá-los.`,
        );
        return;
      }
      if (ON_RE.test(arg)) {
        await save({ ...(current ?? { enabled: true }), ignoreBots: false });
        await ctx.reply(`${ctx.emoji.happy} Mensagens de bots agora **serão registradas** nos logs!`);
        return;
      }
      if (OFF_RE.test(arg)) {
        await save({ ...(current ?? { enabled: true }), ignoreBots: true });
        await ctx.reply(`${ctx.emoji.happy} Mensagens de bots agora **serão ignoradas** nos logs!`);
        return;
      }
      await ctx.reply(`${ctx.emoji.unhappy} Use \`on\` ou \`off\`!\n-# ╰ Ex: \`${p}logs bots off\``);
      return;
    }

    // 7. Testar envio de log: `a.logs testar`
    if (action === 'testar' || action === 'test' || action === 'teste') {
      const targetChannel =
        resolveLogChannel(current, 'moderation') ??
        resolveLogChannel(current, 'messages') ??
        current?.channelId;
      if (!targetChannel) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Nenhum canal de logs ativo para testar!\n-# ╰ Configure com \`${p}logs #logs\``,
        );
        return;
      }
      const testCard = embed({
        color: palette.online,
        title: `${ctx.emoji.shield} Teste de logs do Ace`,
        description: `Tudo certo por aqui! Teste disparado por <@${ctx.authorID}>.`,
        timestamp: new Date().toISOString(),
      });
      try {
        await ctx.transport.send(targetChannel, { embeds: [testCard] });
        await ctx.reply(`${ctx.emoji.happy} Mensagem de teste enviada em <#${targetChannel}>!`);
      } catch {
        await ctx.reply(
          `${ctx.emoji.unhappy} Não consegui enviar o teste em <#${targetChannel}> — verifique se tenho permissão de enviar mensagens e embeds lá!`,
        );
      }
      return;
    }

    // 8. Configuração por categoria: `a.logs <categoria> <#canal|on|off|padrao>`
    const category = CATEGORY_ALIASES[action];
    if (category) {
      const label = LOG_CATEGORY_LABELS[category];
      const value = rest[0];
      if (!value) {
        const eff = resolveLogChannel(current, category);
        const state = current?.disabled?.includes(category)
          ? 'desligado'
          : eff
            ? `<#${eff}>`
            : 'sem canal';
        await ctx.reply(
          `${ctx.emoji.information} Logs de **${label}**: ${state}\n-# ╰ Use \`${p}logs ${action} #canal\`, \`on\`, \`off\` ou \`padrao\``,
        );
        return;
      }

      if (OFF_RE.test(value)) {
        const disabled = new Set<LogCategory>(current?.disabled ?? []);
        disabled.add(category);
        await save({ ...(current ?? { enabled: true }), disabled: [...disabled] });
        await ctx.reply(`${ctx.emoji.happy} Logs de **${label}** **desligados**!`);
        return;
      }

      if (ON_RE.test(value)) {
        const disabled = (current?.disabled ?? []).filter((item) => item !== category);
        const next: GuildLogsConfig = { ...(current ?? { enabled: true }) };
        if (disabled.length > 0) next.disabled = disabled;
        else delete next.disabled;
        await save(next);
        await ctx.reply(`${ctx.emoji.happy} Logs de **${label}** **ligados**!`);
        return;
      }

      if (DEFAULT_RE.test(value) || RESET_RE.test(value)) {
        const channels = { ...(current?.channels ?? {}) };
        delete channels[category];
        const next: GuildLogsConfig = { ...(current ?? { enabled: true }) };
        if (Object.keys(channels).length > 0) next.channels = channels;
        else delete next.channels;
        await save(next);
        await ctx.reply(`${ctx.emoji.happy} Logs de **${label}** voltaram para o canal padrão!`);
        return;
      }

      const id = await resolveValidChannel(value);
      if (!id) return;
      const disabled = (current?.disabled ?? []).filter((item) => item !== category);
      const next: GuildLogsConfig = {
        ...(current ?? { enabled: true }),
        enabled: true,
        channels: { ...(current?.channels ?? {}), [category]: id },
      };
      if (disabled.length > 0) next.disabled = disabled;
      else delete next.disabled;
      await save(next);
      await ctx.reply(`${ctx.emoji.happy} Logs de **${label}** configurados em <#${id}>!`);
      return;
    }

    await ctx.reply(
      `${ctx.emoji.unhappy} Não reconheci a opção \`${first}\`!\n-# ╰ Use \`${p}logs\` para ver o painel ou \`${p}logs #canal\` para ativar.`,
    );
  },
});
