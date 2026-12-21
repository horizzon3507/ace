import { SDK, type CommandContext } from 'yuzuha';
import { TicketError } from './tickets.js';

type TicketContext = Pick<CommandContext, 'resources' | 'guildID' | 'authorID' | 'transport' | 'client'>;

const flags = SDK.PermissionFlags;
const access = flags.ViewChannel | flags.SendMessages | flags.ReadMessageHistory;
const required = access | flags.ManageChannels | flags.ManageRoles;

export async function checkTicketSupport(ctx: TicketContext, roleId: string): Promise<void> {
  const [roles, bot] = await Promise.all([
    ctx.resources.roles.list(ctx.guildID),
    ctx.transport.member(ctx.guildID, ctx.transport.botID),
  ]);
  const role = roles.find(item => item.id === roleId);
  if (!role || role.managed || roleId === ctx.guildID) {
    throw new TicketError('Escolha um cargo de suporte deste servidor que não seja de integração nem o cargo de todos.');
  }
  if (!bot.owner && !(bot.permissions & flags.Administrator) && (bot.permissions & required) !== required) {
    throw new TicketError('Preciso gerenciar canais e cargos, ver canais, enviar mensagens e ler o histórico.');
  }
}

export async function createTicketChannel(ctx: TicketContext, roleId: string): Promise<string> {
  await checkTicketSupport(ctx, roleId);
  const guild = await ctx.client.guilds.resolve(ctx.guildID);
  const { Role, Member } = SDK.OverwriteType;
  const channel = await guild.createChannel({
    type: SDK.ChannelType.GuildText,
    name: `ticket-${ctx.authorID}`,
    permissionOverwrites: [
      { id: ctx.guildID, type: Role, deny: flags.ViewChannel },
      { id: roleId, type: Role, allow: access },
      { id: ctx.authorID, type: Member, allow: access },
      { id: ctx.transport.botID, type: Member, allow: access },
    ],
  });
  return channel.id;
}

export async function removeTicketChannel(ctx: TicketContext, channelId: string): Promise<void> {
  const channel = await ctx.client.channels.fetch(channelId);
  if (!channel.isGuild() || channel.guildId !== ctx.guildID || channel.type !== SDK.ChannelType.GuildText) {
    throw new TicketError('Não consegui validar o canal do ticket neste servidor.');
  }
  await channel.delete();
}
