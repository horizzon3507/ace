export type PermissionDefinition = {
  readonly key: string;
  readonly bit: bigint;
  readonly label: string;
};

/**
 * Permissões do Fluxer (`1n << n`), com o mesmo conjunto/ordem usado pela
 * administração de cargos e rótulos pt-BR para os logs de servidor.
 */
export const PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = Object.freeze([
  { key: 'CreateInstantInvite', bit: 1n << 0n, label: 'Criar convite' },
  { key: 'KickMembers', bit: 1n << 1n, label: 'Expulsar membros' },
  { key: 'BanMembers', bit: 1n << 2n, label: 'Banir membros' },
  { key: 'Administrator', bit: 1n << 3n, label: 'Administrador' },
  { key: 'ManageChannels', bit: 1n << 4n, label: 'Gerenciar canais' },
  { key: 'ManageGuild', bit: 1n << 5n, label: 'Gerenciar servidor' },
  { key: 'AddReactions', bit: 1n << 6n, label: 'Adicionar reações' },
  { key: 'ViewAuditLog', bit: 1n << 7n, label: 'Ver registro de auditoria' },
  { key: 'PrioritySpeaker', bit: 1n << 8n, label: 'Palestrante prioritário' },
  { key: 'Stream', bit: 1n << 9n, label: 'Transmitir' },
  { key: 'ViewChannel', bit: 1n << 10n, label: 'Ver canais' },
  { key: 'SendMessages', bit: 1n << 11n, label: 'Enviar mensagens' },
  { key: 'SendTtsMessages', bit: 1n << 12n, label: 'Enviar mensagens TTS' },
  { key: 'ManageMessages', bit: 1n << 13n, label: 'Gerenciar mensagens' },
  { key: 'EmbedLinks', bit: 1n << 14n, label: 'Inserir links' },
  { key: 'AttachFiles', bit: 1n << 15n, label: 'Anexar arquivos' },
  { key: 'ReadMessageHistory', bit: 1n << 16n, label: 'Ler histórico' },
  { key: 'MentionEveryone', bit: 1n << 17n, label: 'Mencionar todos' },
  { key: 'UseExternalEmojis', bit: 1n << 18n, label: 'Usar emojis externos' },
  { key: 'Connect', bit: 1n << 20n, label: 'Conectar (voz)' },
  { key: 'Speak', bit: 1n << 21n, label: 'Falar' },
  { key: 'MuteMembers', bit: 1n << 22n, label: 'Silenciar membros' },
  { key: 'DeafenMembers', bit: 1n << 23n, label: 'Ensurdecer membros' },
  { key: 'MoveMembers', bit: 1n << 24n, label: 'Mover membros' },
  { key: 'UseVad', bit: 1n << 25n, label: 'Usar detecção de voz' },
  { key: 'ChangeNickname', bit: 1n << 26n, label: 'Alterar apelido' },
  { key: 'ManageNicknames', bit: 1n << 27n, label: 'Gerenciar apelidos' },
  { key: 'ManageRoles', bit: 1n << 28n, label: 'Gerenciar cargos' },
  { key: 'ManageWebhooks', bit: 1n << 29n, label: 'Gerenciar webhooks' },
  { key: 'ManageExpressions', bit: 1n << 30n, label: 'Gerenciar emojis e figurinhas' },
  { key: 'UseExternalStickers', bit: 1n << 37n, label: 'Usar figurinhas externas' },
  { key: 'ModerateMembers', bit: 1n << 40n, label: 'Moderar membros' },
  { key: 'CreateExpressions', bit: 1n << 43n, label: 'Criar emojis e figurinhas' },
  { key: 'PinMessages', bit: 1n << 51n, label: 'Fixar mensagens' },
  { key: 'BypassSlowmode', bit: 1n << 52n, label: 'Ignorar modo lento' },
  { key: 'UpdateRtcRegion', bit: 1n << 53n, label: 'Alterar região de voz' },
  { key: 'ViewChannelMembers', bit: 1n << 54n, label: 'Ver membros do canal' },
]);

export const PERMISSION_NAMES: readonly string[] = Object.freeze(
  PERMISSION_DEFINITIONS.map((definition) => definition.key),
);

export function diffPermissionLabels(
  previousBits: bigint,
  nextBits: bigint,
): { added: string[]; removed: string[] } {
  const added: string[] = [];
  const removed: string[] = [];
  for (const definition of PERMISSION_DEFINITIONS) {
    const before = (previousBits & definition.bit) !== 0n;
    const after = (nextBits & definition.bit) !== 0n;
    if (after && !before) added.push(definition.label);
    else if (before && !after) removed.push(definition.label);
  }
  return { added, removed };
}
