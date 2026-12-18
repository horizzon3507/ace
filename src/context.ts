import type { CommandContext, CommandContextLike } from 'yuzuha';

export type AceContext = Omit<CommandContextLike, 'args'> & Pick<CommandContext, 'requireGuild'> & {
  client?: CommandContext['client'];
  http?: CommandContext['http'];
  sendStream?: CommandContext['sendStream'];
  isOwner?: CommandContext['isOwner'];
  shard?: CommandContext['shard'];
  voiceStates?: CommandContext['voiceStates'];
  locale?: CommandContext['locale'];
};
