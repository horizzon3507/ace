import { defineCommand } from 'yuzuha';
import { runRoleAdmin } from '../src/admin.js';
import { betaOnly } from '../src/guild-beta.js';

export default defineCommand({
  name: 'cargo',
  description: 'Cria, edita, entrega, remove e apaga cargos do servidor.',
  aliases: Object.freeze(['role', 'cargos', 'roles', 'admincargo']) as string[],
  guildOnly: true,
  permissions: Object.freeze(['ManageRoles']) as string[],
  botPermissions: Object.freeze(['ManageRoles']) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze([
    'cargo criar Membro Verificado #57f287',
    'cargo dar @Membro @usuario',
    'cargo tirar @Membro @usuario',
    'cargo perms @Moderador ManageMessages,KickMembers',
    'cargo apagar @CargoAntigo',
  ]) as string[],
  run: (ctx) => runRoleAdmin(ctx),
});
