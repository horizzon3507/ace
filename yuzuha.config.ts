import { defineConfig, SDK, type Command } from 'yuzuha';
import { bindAiStore, resetBotChain } from './src/ai/state.js';
import { bindGuildAi } from './src/guild-ai.js';
import { bindGuildAutoroles } from './src/guild-autorole.js';
import { handleAuditLogEntry } from './src/guild-logs-audit.js';
import { bindGuildLogs } from './src/guild-logs.js';
import {
  bindLogTransport,
  logChannelEvent,
  logChannelPinsUpdate,
  logEmojisUpdate,
  logGuildBan,
  logGuildUpdate,
  logInviteCreate,
  logInviteDelete,
  logMemberJoin,
  logMemberLeave,
  logMemberUpdate,
  logMessageDelete,
  logMessageDeleteBulk,
  logMessageEdit,
  logRoleEvent,
  logStickersUpdate,
  logVoiceState,
  logWebhooksUpdate,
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
      if (!me || !message.content) return;
      if (message.author.id === me.id) return;
      if (message.author.bot) {
        if (!message.guildId) return;
        const p = await guildPrefix(message.guildId) ?? prefix();
        await handleAiMessage(message, bot, { commandPrefix: p });
        return;
      }
      if (message.guildId) {
        resetBotChain(message.channelId);
      }
      const startedAt = performance.now();
      const mentioned = message.mentions.some((user) => user.id === me.id);
      if (isBareMention(message.content, me.id, mentioned)) {
        const p = await guildPrefix(message.guildId) ?? prefix();
        const replyText = mentionMessage(p);
        await message.reply(replyText, { ping: false });
        const author = message.author.globalName || message.author.username;
        logInteraction({
          label: 'mencao',
          name: '@Ace',
          status: 'ok',
          ms: Math.max(0.1, performance.now() - startedAt),
          inputBytes: payloadByteSize(message.content).bytes,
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
          const author = message.author.globalName || message.author.username;
          logInteraction({
            label: 'comando',
            name: message.content.slice(0, 32).split(/\s+/)[0] ?? p,
            status: 'desconhecido',
            ms: Math.max(0.1, performance.now() - startedAt),
            inputBytes: payloadByteSize(message.content).bytes,
            outputBytes: payloadByteSize(missing).bytes,
            ...(author ? { author } : {}),
          });
        }
        return;
      }
      if (message.guildId && !mentioned && message.referencedMessage?.author?.id !== me.id) return;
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
      for (const [label, applied] of [['autorole', granted], ['novato', newbie.granted]] as const) {
        if (!applied) continue;
        logInteraction({
          label,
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
    bot.on(SDK.Events.InviteCreate, (invite) => {
      void logInviteCreate(invite);
    });
    bot.on(SDK.Events.InviteDelete, (payload) => {
      void logInviteDelete(payload);
    });
    bot.on(SDK.Events.GuildEmojisUpdate, (payload) => {
      void logEmojisUpdate(payload);
    });
    bot.on(SDK.Events.GuildStickersUpdate, (payload) => {
      void logStickersUpdate(payload);
    });
    bot.on(SDK.Events.GuildUpdate, (oldGuild, newGuild) => {
      void logGuildUpdate(oldGuild, newGuild);
    });
    bot.on(SDK.Events.ChannelPinsUpdate, (payload) => {
      void logChannelPinsUpdate(payload);
    });
    bot.on(SDK.Events.WebhooksUpdate, (payload) => {
      void logWebhooksUpdate(payload);
    });
    bot.on(SDK.Events.GuildAuditLogEntryCreate, (entry) => {
      void handleAuditLogEntry(entry, { ...(bot.client.user?.id ? { botId: bot.client.user.id } : {}) }).catch(() => false);
    });
  },
});
