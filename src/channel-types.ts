/** @external GuildText (0), GuildVoice (2), GuildAnnouncement (5) e GuildStageVoice (13) aceitam mensagens — voz e palco pelo chat do canal. */
const TEXT_CHANNEL_TYPES = new Set([0, 2, 5, 13]);
const VOICE_CHANNEL_TYPES = new Set([2, 13]);

export function acceptsTextMessages(type: number | undefined): boolean {
  return type !== undefined && TEXT_CHANNEL_TYPES.has(type);
}

export function isVoiceChannelType(type: number | undefined): boolean {
  return type !== undefined && VOICE_CHANNEL_TYPES.has(type);
}
