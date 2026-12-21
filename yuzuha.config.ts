import { startGuildMetrics, track } from './src/guild-metrics.js';
import { startActivityRoles } from './src/activity-roles.js';
import { defineConfig, SDK, type Command } from 'yuzuha';
import { bindAiStore, resetBotChain } from './src/ai/state.js';
import { bindGuildAi } from './src/guild-ai.js';
import { bindGuildAutoroles } from './src/guild-autorole.js';
import { bindGuildBeta, guildBeta } from './src/guild-beta.js';
import { bindTickets, forgetDeletedChannel, isTicketChannel } from './src/tickets.js';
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
  logSystemEvent,
  logVoiceState,
  logWebhooksUpdate,
  rememberMessageForLogs,
} from './src/guild-logs-engine.js';
import { bindGuildNewbie } from './src/guild-newbie.js';
import { bindGuildReactionRoles } from './src/guild-reaction-roles.js';
import { bindGuildPrefixes, guildPrefix } from './src/guild-prefix.js';
import { grantJoinRole, handleAiMessage, isBareMention, mentionMessage, prefix, unknownCommandMessage } from './src/live.js';
import { logInteraction, payloadByteSize } from './src/metrics.js';
import { applyReactionRole } from './src/reaction-roles.js';
import { reactionEmojiKey } from './src/reaction-emoji.js';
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
    bindGuildReactionRoles(bot.store);
    bindGuildBeta(bot.store);
    bindTickets(bot.store);
    startGuildMetrics(bot.store, (channel, payload) => bot.transport.send(channel, payload));
    const activity = startActivityRoles(bot.store, bot.resources);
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
      if (message.guildId && await isTicketChannel(message.guildId, message.channelId)) return;
      if (message.guildId && !message.author.bot && !message.webhookId &&
          (message.type === SDK.MessageType.Default || message.type === SDK.MessageType.Reply)) {
        track(message.guildId, 'messages', message.createdAt.getTime(), message.id);
        void activity.record(message.guildId, message.author.id, message.createdAt.getTime(), message.id).catch(console.error);
      }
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
      await handleAiMessage(message, bot, { commandPrefix: p, progress: true });
    });

    const logReactionRole = (
      input: { guildID: string; channelID: string; action: 'add' | 'remove'; userID: string; messageID: string },
      roleId: string | undefined,
      status: 'added' | 'removed' | 'kept' | 'error',
      startedAt: number,
      author?: string,
    ) => {
      if (status === 'added' || status === 'removed') track(input.guildID, status === 'added' ? 'reactions' : 'removals');
      void logSystemEvent(input.guildID, 'automation', {
        added: 'Cargo por reação concedido', removed: 'Cargo por reação removido',
        kept: 'Cargo mantido por outra reação', error: 'Falha ao aplicar cargo por reação',
      }[status], input.userID, input.channelID, `Mensagem: ${input.messageID} · Cargo: ${roleId ?? "desconhecido"}`).catch(console.error);
      if (status === 'kept') return;
      logInteraction({
        label: 'reacao',
        name: input.action,
        status: status === 'error' ? 'erro' : 'ok',
        ms: Math.max(0.1, performance.now() - startedAt),
        inputBytes: Buffer.byteLength(`${input.userID}:${input.messageID}`, 'utf8'),
        outputBytes: 0,
        ...(author ? { author } : {}),
      });
    };

    for (const [event, action] of [
      [SDK.Events.MessageReactionAdd, 'add'],
      [SDK.Events.MessageReactionRemove, 'remove'],
    ] as const) {
      bot.on(event, async (payload) => {
        const channelGuildID = payload.channel && 'guildId' in payload.channel ? payload.channel.guildId : null;
        const guildID = payload.reaction?.guildId ?? payload.message?.guildId ?? payload.member?.guild?.id ?? channelGuildID;
        const emojiKey = reactionEmojiKey(payload.emoji);
        if (!guildID || !emojiKey || payload.userId === bot.client.user?.id || payload.user?.bot) return;
        const startedAt = performance.now();
        const input = { action, guildID, channelID: payload.channelId, messageID: payload.messageId, userID: payload.userId, emojiKey };
        void logSystemEvent(input.guildID, 'reactions', input.action === 'add' ? 'Reação adicionada' : 'Reação removida',
          input.userID, input.channelID, `Mensagem: ${input.messageID} · ${emojiKey}`).catch(console.error);
        const result = await applyReactionRole(bot.resources, input);
        if (result.status !== 'ignored') logReactionRole(input, result.roleId, result.status, startedAt, payload.user?.username);
      });
    }

    bot.on(SDK.Events.MessageReactionAddMany, async (payload) => {
      if (!payload.guildId) return;
      await Promise.all(payload.reactions.map(async (entry) => {
        const emojiKey = reactionEmojiKey(entry.emoji);
        if (!emojiKey || entry.userId === bot.client.user?.id || entry.member?.user?.bot) return;
        const startedAt = performance.now();
        const input = { action: 'add' as const, guildID: payload.guildId!, channelID: payload.channelId, messageID: payload.messageId, userID: entry.userId, emojiKey };
        void logSystemEvent(input.guildID, 'reactions', input.action === 'add' ? 'Reação adicionada' : 'Reação removida',
          input.userID, input.channelID, `Mensagem: ${input.messageID} · ${emojiKey}`).catch(console.error);
        const result = await applyReactionRole(bot.resources, input);
        if (result.status !== 'ignored') {
          logReactionRole(input, result.roleId, result.status, startedAt, entry.member?.user?.username);
        }
      }));
    });

    bot.on(SDK.Events.GuildMemberAdd, async (member) => {
      const startedAt = performance.now();
      track(member.guild?.id, 'joins');
      const input = member.user?.username ?? member.id ?? '';
      const beta = member.guild?.id ? await guildBeta(member.guild.id) : false;
      const [granted, newbie] = await Promise.all([
        grantJoinRole(member),
        beta ? grantNewbieRole(member).catch(() => ({ granted: false })) : Promise.resolve({ granted: false }),
        logMemberJoin(member).catch(() => false),
      ]);
      for (const [label, applied] of [['autorole', granted], ['novato', newbie.granted]] as const) {
        if (!applied) continue;
        track(member.guild?.id, label === 'autorole' ? 'autorole' : 'newbie');
        if (member.guild?.id && member.id) void logSystemEvent(member.guild.id, 'automation',
          label === 'autorole' ? 'Cargos de entrada concedidos' : 'Cargo de novato concedido', member.id).catch(console.error);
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
      track(guildId, 'leaves');
      const userId = member.user?.id ?? member.id;
      await Promise.all([
        activity.leave(guildId, userId),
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
      if ('guildId' in channel && typeof channel.guildId === 'string') track(channel.guildId, 'created');
      void logChannelEvent('create', channel);
    });
    bot.on(SDK.Events.ChannelDelete, (channel) => {
      if ('guildId' in channel && typeof channel.guildId === 'string') {
        track(channel.guildId, 'deleted');
        void forgetDeletedChannel(channel.guildId, channel.id).catch(error => console.error('tickets:', error));
      }
      void logChannelEvent('delete', channel);
    });
    bot.on(SDK.Events.ChannelUpdate, (oldChannel, newChannel) => {
      if ('guildId' in newChannel && typeof newChannel.guildId === 'string') track(newChannel.guildId, 'updated');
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
