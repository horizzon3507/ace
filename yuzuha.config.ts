import { defineConfig, SDK, type Command } from 'yuzuha';
import { bindAiStore } from './src/ai/state.js';
import { startDashboardApi } from './src/dashboard-api.js';
import { bindGuildAi } from './src/guild-ai.js';
import { bindGuildAutoroles } from './src/guild-autorole.js';
import { bindGuildLogs } from './src/guild-logs.js';
import {
  bindLogTransport,
  logChannelEvent,
  logGuildBan,
  logMemberJoin,
  logMemberLeave,
  logMemberUpdate,
  logMessageDelete,
  logMessageDeleteBulk,
  logMessageEdit,
  logRoleEvent,
  logVoiceState,
  rememberMessageForLogs,
} from './src/guild-logs-engine.js';
import { bindGuildNewbie } from './src/guild-newbie.js';
import { bindGuildPrefixes, guildPrefix } from './src/guild-prefix.js';
import { grantJoinRole, handleAiMessage, isBareMention, mentionMessage, prefix, unknownCommandMessage } from './src/live.js';
import { logInteraction, payloadByteSize } from './src/metrics.js';
import { bindNewbieStore, cancelNewbieRoleForMember, grantNewbieRole, startNewbieRoleSweeper } from './src/newbie-role.js';

export default defineConfig({
  name: 'ace',
  owners: ['1473035660161241245'],
  prefix: async (message) => await guildPrefix(message.guildID) ?? prefix(),
  commands: './commands',
  memberCache: { ttlMs: 300_000, max: 1_000 },
  cacheSweepers: { messages: { intervalMs: 300_000, maxAgeMs: 1_800_000 } },
  concurrency: { max: 64, perGuild: 8, maxPending: 256 },
  clientOptions: {
    defaultReplyPing: false,
    defaultAllowedMentions: {
      repliedUser: false,
    },
    presence: {
      status: 'online',
      activities: [
        {
          name: 'Fluxer',
          type: 1,
          url: 'https://twitch.tv/fluxer',
        },
      ],
    },
  },
  setup(bot) {
    bindGuildPrefixes(bot.store);
    bindGuildAutoroles(bot.store);
    bindGuildAi(bot.store);
    bindGuildNewbie(bot.store);
    bindGuildLogs(bot.store);
    bindLogTransport(bot.transport);
    bindNewbieStore(bot.store);
    bindAiStore(bot.store);
    startDashboardApi({
      store: bot.store,
      hasGuild: (guildID) => Boolean(bot.client.guilds?.has(guildID) || bot.client.guilds?.cache?.has(guildID)),
      getBotUser: () => (bot.client.user ? { id: bot.client.user.id, username: bot.client.user.username } : null),
      listChannels: async (guildID) => {
        const list = await bot.resources.channels.list(guildID);
        return list.map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          position: c.position,
        }));
      },
      listRoles: async (guildID) => {
        const list = await bot.resources.roles.list(guildID);
        return list.map((r) => ({
          id: r.id,
          name: r.name,
          color: r.color,
          position: r.position,
          managed: r.managed,
        }));
      },
      sendMessage: (channelID, payload) => bot.transport.send(channelID, payload),
      getStatus: () => {
        const ping = bot.transport.ping;
        return {
          guilds: bot.client.guilds?.size ?? 0,
          ping: Number.isFinite(ping) && ping >= 0 ? Math.round(ping) : null,
          commandsCount: bot.listCommands().filter((c) => !c.hidden).length,
        };
      },
    });
    startNewbieRoleSweeper(bot.resources, {
      onRemoved(entry) {
        logInteraction({
          label: 'novato',
          name: 'expirado',
          status: 'ok',
          ms: 0.1,
          inputBytes: Buffer.byteLength(entry.userId, 'utf8'),
          outputBytes: 0,
        });
      },
    });
    let cachedCommands: readonly Command[] = [];
    let cachedNames: readonly string[] = Object.freeze([]);
    const getCommandNames = (): readonly string[] => {
      const current = bot.listCommands();
      if (current.length === cachedCommands.length && current.every((command, index) => command === cachedCommands[index])) {
        return cachedNames;
      }
      const next: string[] = [];
      for (let i = 0; i < current.length; i += 1) {
        const command = current[i]!;
        next.push(command.name);
        if (command.aliases) {
          for (let j = 0; j < command.aliases.length; j += 1) {
            next.push(command.aliases[j]!);
          }
        }
      }
      cachedCommands = current;
      cachedNames = Object.freeze(next);
      return cachedNames;
    };

    bot.on(SDK.Events.MessageCreate, async (message) => {
      rememberMessageForLogs(message);
      const me = bot.client.user;
      if (!me || message.author.bot || !message.content) return;
      const startedAt = performance.now();
      const inputSize = payloadByteSize(message.content);
      const author = message.author.globalName || message.author.username;
      const mentioned = message.mentions.some((user) => user.id === me.id);
      if (isBareMention(message.content, me.id, mentioned)) {
        const p = await guildPrefix(message.guildId) ?? prefix();
        const replyText = mentionMessage(p);
        await message.reply(replyText, { ping: false });
        logInteraction({
          label: 'mencao',
          name: '@Ace',
          status: 'ok',
          ms: Math.max(0.1, performance.now() - startedAt),
          inputBytes: inputSize.bytes,
          outputBytes: payloadByteSize(replyText).bytes,
          ...(author ? { author } : {}),
        });
        return;
      }
      const p = await guildPrefix(message.guildId) ?? prefix();
      if (message.content.startsWith(p)) {
        const missing = unknownCommandMessage(message.content, p, getCommandNames());
        if (missing) {
          await message.reply(missing, { ping: false });
          logInteraction({
            label: 'comando',
            name: message.content.slice(0, 32).split(/\s+/)[0] ?? p,
            status: 'desconhecido',
            ms: Math.max(0.1, performance.now() - startedAt),
            inputBytes: inputSize.bytes,
            outputBytes: payloadByteSize(missing).bytes,
            ...(author ? { author } : {}),
          });
        }
        return;
      }
      await handleAiMessage(message, bot, { commandPrefix: p });
    });

    bot.on(SDK.Events.GuildMemberAdd, async (member) => {
      const startedAt = performance.now();
      const input = member.user?.username ?? member.id ?? '';
      const [granted, newbie] = await Promise.all([
        grantJoinRole(member),
        grantNewbieRole(member).catch(() => ({ granted: false })),
        logMemberJoin(member).catch(() => false),
      ]);
      if (granted) {
        logInteraction({
          label: 'autorole',
          name: 'join',
          status: 'ok',
          ms: Math.max(0.1, performance.now() - startedAt),
          inputBytes: Buffer.byteLength(input, 'utf8'),
          outputBytes: 0,
          ...(member.user?.username ? { author: member.user.username } : {}),
        });
      }
      if (newbie.granted) {
        logInteraction({
          label: 'novato',
          name: 'join',
          status: 'ok',
          ms: Math.max(0.1, performance.now() - startedAt),
          inputBytes: Buffer.byteLength(input, 'utf8'),
          outputBytes: 0,
          ...(member.user?.username ? { author: member.user.username } : {}),
        });
      }
    });

    bot.on(SDK.Events.GuildMemberRemove, async (member) => {
      const guildId = member.guild?.id;
      const userId = member.user?.id ?? member.id;
      await Promise.all([
        cancelNewbieRoleForMember(guildId, userId),
        logMemberLeave(member).catch(() => false),
      ]);
    });

    bot.on(SDK.Events.MessageUpdate, (oldMsg, newMsg) => {
      void logMessageEdit(oldMsg, newMsg);
    });
    bot.on(SDK.Events.MessageDelete, (msg) => {
      void logMessageDelete(msg);
    });
    bot.on(SDK.Events.MessageDeleteBulk, (payload) => {
      void logMessageDeleteBulk(payload);
    });
    bot.on(SDK.Events.GuildMemberUpdate, (oldMember, newMember) => {
      void logMemberUpdate(oldMember, newMember);
    });
    bot.on(SDK.Events.GuildBanAdd, (ban) => {
      void logGuildBan(ban, 'ban');
    });
    bot.on(SDK.Events.GuildBanRemove, (ban) => {
      void logGuildBan(ban, 'unban');
    });
    bot.on(SDK.Events.ChannelCreate, (channel) => {
      void logChannelEvent('create', channel);
    });
    bot.on(SDK.Events.ChannelDelete, (channel) => {
      void logChannelEvent('delete', channel);
    });
    bot.on(SDK.Events.ChannelUpdate, (oldChannel, newChannel) => {
      void logChannelEvent('update', oldChannel, newChannel);
    });
    bot.on(SDK.Events.GuildRoleCreate, (role) => {
      void logRoleEvent('create', { role });
    });
    bot.on(SDK.Events.GuildRoleDelete, (role, guildId, roleId) => {
      void logRoleEvent('delete', { role, guildId, roleId });
    });
    bot.on(SDK.Events.GuildRoleUpdate, (oldRole, role) => {
      void logRoleEvent('update', { oldRole, role });
    });
    bot.on(SDK.Events.VoiceStateUpdate, (data) => {
      void logVoiceState(data);
    });
  },
});
