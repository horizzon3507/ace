import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot } from 'yuzuha/testing';
import { emoji } from '../src/emoji.js';
import { diffPermissionLabels } from '../src/permissions.js';
import cargo from '../commands/cargo.js';
import canal from '../commands/canal.js';
import servidor from '../commands/servidor.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const commands = [cargo, canal, servidor];

type Role = {
  id: string; name: string; color: number; position: number; permissions: string;
  hoist: boolean; mentionable: boolean; unicodeEmoji: null; managed: false; guildID: string;
};

function role(id: string, name: string, position = 10): Role {
  return { id, name, color: 0, position, permissions: '0', hoist: false, mentionable: false, unicodeEmoji: null, managed: false, guildID: '100' };
}

function member(id: string, username: string) {
  return {
    id, username, displayName: username, bot: false, avatarURL: null, bannerURL: null,
    createdTimestamp: 1_600_000_000_000, nickname: null, joinedTimestamp: 1_650_000_000_000,
    roles: [], permissions: '0', timedOutUntil: null,
  };
}

function channel(id: string, name: string, type: number, parentID: string | null = null) {
  return { id, name, type, guildID: '100', parentID, position: 1, topic: null, slowmode: 0, nsfw: false };
}

function fixture() {
  const roles = new Map<string, Role>([['10', role('10', 'Membro')]]);
  const channels = new Map([
    ['200', channel('200', 'geral', 0)],
    ['201', channel('201', 'Comunidade', 4)],
    ['202', channel('202', 'voz', 2)],
  ]);
  const calls: Record<string, any[]> = { roleAdd: [], roleRemove: [], roleCreate: [], roleEdit: [], roleDelete: [], roleMove: [], channelCreate: [], channelEdit: [], channelDelete: [], slowmode: [], channelMove: [], category: [], guildEdit: [] };
  const resources = {
    roles: {
      resolve: async (guildID: string, query: string) => {
        assert.equal(guildID, '100');
        const id = /^<@&(\d+)>$/.exec(query)?.[1] ?? (/^\d+$/.test(query) ? query : undefined);
        const found = id ? roles.get(id) : [...roles.values()].find((item) => item.name.toLowerCase() === query.toLowerCase());
        if (!found) throw new Error('not found');
        return found;
      },
      list: async () => [...roles.values()],
      has: async (_guildID: string, userID: string, roleID: string) => userID === '2' && roleID === '10',
      create: async (_guildID: string, input: Record<string, unknown>) => {
        calls.roleCreate.push(input);
        const created = { ...role('11', String(input.name)), color: Number(input.color ?? 0), permissions: '0' };
        roles.set(created.id, created);
        return created;
      },
      add: async (_guildID: string, userID: string, roleID: string) => { calls.roleAdd.push([userID, roleID]); },
      remove: async (_guildID: string, userID: string, roleID: string) => { calls.roleRemove.push([userID, roleID]); },
      edit: async (_guildID: string, roleID: string, input: Record<string, unknown>) => {
        calls.roleEdit.push([roleID, input]);
        const current = roles.get(roleID)!;
        const updated = { ...current, ...input, permissions: Array.isArray(input.permissions) ? '32' : current.permissions };
        roles.set(roleID, updated);
        return updated;
      },
      delete: async (_guildID: string, roleID: string, reason?: string) => { calls.roleDelete.push([roleID, reason]); roles.delete(roleID); },
      move: async (_guildID: string, roleID: string, position: number) => { calls.roleMove.push([roleID, position]); },
    },
    users: {
      member: async (_guildID: string, id: string) => {
        if (id === '2') return member('2', 'alvo');
        throw Object.assign(new Error('not found'), { status: 404 });
      },
      searchMembers: async () => ({ members: [], total: 0, hasMore: false, indexing: false }),
      members: async () => [member('2', 'alvo')],
      editGuild: async (_guildID: string, input: Record<string, unknown>) => {
        calls.guildEdit.push(input);
        return { id: '100', name: String(input.name ?? 'Servidor'), ownerID: '1', iconURL: null, bannerURL: null, memberCount: null, createdTimestamp: 1_500_000_000_000 };
      },
    },
    channels: {
      get: async (id: string) => {
        const found = channels.get(id);
        if (!found) throw new Error('not found');
        return found;
      },
      list: async () => [...channels.values()],
      create: async (_guildID: string, input: Record<string, unknown>) => {
        calls.channelCreate.push(input);
        const created = channel('203', String(input.name), Number(input.type), typeof input.parentID === 'string' ? input.parentID : null);
        channels.set(created.id, created);
        return created;
      },
      edit: async (id: string, input: Record<string, unknown>) => {
        calls.channelEdit.push([id, input]);
        const current = channels.get(id)!;
        const updated = { ...current, ...input };
        channels.set(id, updated);
        return updated;
      },
      delete: async (id: string, reason?: string) => { calls.channelDelete.push([id, reason]); channels.delete(id); },
      setSlowmode: async (id: string, seconds: number, reason?: string) => { calls.slowmode.push([id, seconds, reason]); },
      move: async (id: string, position: number) => { calls.channelMove.push([id, position]); },
      setCategory: async (id: string, parentID: string | null, reason?: string) => {
        calls.category.push([id, parentID, reason]);
        const current = channels.get(id)!;
        return { ...current, parentID };
      },
    },
  };
  setGuildBetaCache('100', true);
  return { fixture: createTestBot({ prefix: 'a.', commands, emoji, resources: resources as never }), calls, roles, channels };
}

test('cargo cria com cor e permissões válidas sem mencionar o cargo na confirmação', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.cargo criar Membro Verificado #57f287 perms=ManageMessages,KickMembers'), 'success');
  assert.deepEqual(calls.roleCreate[0], {
    name: 'Membro Verificado', color: 0x57f287, permissions: ['ManageMessages', 'KickMembers'], reason: 'Hory: cargo criado pelo comando',
  });
  const content = f.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /Cargo \*\*Membro Verificado\*\* criado/);
  assert.doesNotMatch(content, /<@&11>/);
  assert.deepEqual(f.errors, []);
});

async function cooldown(f: { tick(ms?: number): Promise<void> }): Promise<void> {
  await f.tick(3_100);
}

test('cargo dá e tira cargo por menção de cargo e usuário', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.cargo dar <@&10> <@2> bom trabalho'), 'success');
  assert.deepEqual(calls.roleAdd, [['2', '10']]);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /entregue para \*\*alvo\*\*/);
  await cooldown(f);
  assert.equal(await f.send('a.cargo tirar <@&10> <@2>'), 'success');
  assert.deepEqual(calls.roleRemove, [['2', '10']]);
  assert.deepEqual(f.errors, []);
});

test('cargo edita nome, cor, flags, permissões, posição e apaga', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  for (const input of [
    'a.cargo renomear <@&10> Membro Oficial',
    'a.cargo cor <@&10> #ff8800',
    'a.cargo separar <@&10> on',
    'a.cargo mencionar <@&10> on',
    'a.cargo perms <@&10> ManageMessages',
    'a.cargo mover <@&10> 3',
    'a.cargo apagar <@&10> limpeza',
  ]) {
    assert.equal(await f.send(input), 'success', input);
    await cooldown(f);
  }
  assert.deepEqual(calls.roleEdit.map(([, input]) => input), [
    { name: 'Membro Oficial', reason: 'Hory: renomear cargo' },
    { color: 0xff8800, reason: 'Hory: cor do cargo' },
    { hoist: true, reason: 'Hory: separação do cargo' },
    { mentionable: true, reason: 'Hory: menção do cargo' },
    { permissions: ['ManageMessages'], reason: 'Hory: permissões do cargo' },
  ]);
  assert.deepEqual(calls.roleMove, [['10', 3]]);
  assert.deepEqual(calls.roleDelete, [['10', 'Hory: limpeza']]);
  assert.deepEqual(f.errors, []);
});

test('mudanças de permissões mantêm a ordem dos bits e ignoram os desconhecidos', () => {
  const before = (1n << 28n) | (1n << 40n) | (1n << 80n);
  const after = (1n << 54n) | (1n << 2n) | (1n << 80n) | (1n << 79n);
  assert.deepEqual(diffPermissionLabels(before, after), {
    added: ['Banir membros', 'Ver membros do canal'],
    removed: ['Gerenciar cargos', 'Moderar membros'],
  });
});

test('cargo perms valida toda a lista mesmo com espaços após a vírgula', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.cargo perms <@&10> ManageMessages, KickMembers, manage_messages'), 'success');
  assert.deepEqual(calls.roleEdit[0][1].permissions, ['ManageMessages', 'KickMembers']);
  await cooldown(f);
  assert.equal(await f.send('a.cargo perms <@&10> ManageMessages, Invalida'), 'success');
  assert.equal(calls.roleEdit.length, 1);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /Informe permissões/);
});

test('cargo recusa permissão desconhecida antes de bater na API', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.cargo perms <@&10> Administratorr'), 'success');
  assert.equal(calls.roleEdit.length, 0);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /Informe permissões separadas/);
});

test('cargo bloqueia hierarquia quando o alvo está acima do bot', async (t) => {
  const { fixture: f, calls, roles } = fixture();
  t.after(() => f.destroy());
  roles.set('99', role('99', 'Topo', 99));
  assert.equal(await f.send('a.cargo dar <@&99> <@2>'), 'success');
  assert.equal(calls.roleAdd.length, 0);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /abaixo dos cargos do autor e do bot/);
  assert.deepEqual(f.errors, []);
});

test('canal cria canal de texto dentro de categoria informada por menção', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.canal criar texto bate-papo <#201>'), 'success');
  assert.deepEqual(calls.channelCreate[0], {
    name: 'bate-papo', type: 0, parentID: '201', reason: 'Hory: canal criado pelo comando',
  });
  assert.match(f.messages.at(-1)?.payload.content ?? '', /Canal <#203> \(\*\*bate-papo\*\*\) criado/);
  assert.deepEqual(f.errors, []);
});

test('canal usa o canal atual quando nenhum alvo é informado', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.canal renomear geral-renomeado'), 'success');
  assert.deepEqual(calls.channelEdit, [['200', { name: 'geral-renomeado', reason: 'Hory: renomear canal' }]]);
  await cooldown(f);
  assert.equal(await f.send('a.canal topico regras atualizadas'), 'success');
  assert.deepEqual(calls.channelEdit[1], ['200', { topic: 'regras atualizadas', reason: 'Hory: tópico do canal' }]);
  await cooldown(f);
  assert.equal(await f.send('a.canal slowmode 10'), 'success');
  assert.deepEqual(calls.slowmode, [['200', 10, 'Hory: modo lento']]);
  await cooldown(f);
  assert.equal(await f.send('a.canal nsfw on'), 'success');
  assert.deepEqual(calls.channelEdit[2], ['200', { nsfw: true, reason: 'Hory: nsfw do canal' }]);
  await cooldown(f);
  assert.equal(await f.send('a.canal categoria <#201>'), 'success');
  assert.deepEqual(calls.category, [['200', '201', 'Hory: categoria do canal']]);
  await cooldown(f);
  assert.equal(await f.send('a.canal mover 2'), 'success');
  assert.deepEqual(calls.channelMove, [['200', 2]]);
  assert.deepEqual(f.errors, []);
});

test('canal exige menção explícita para apagar e não permite categoria errada', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.canal apagar'), 'success');
  assert.equal(calls.channelDelete.length, 0);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /mencione explicitamente/);
  await cooldown(f);
  assert.equal(await f.send('a.canal apagar <#200> reorganização'), 'success');
  assert.deepEqual(calls.channelDelete, [['200', 'Hory: reorganização']]);
  await cooldown(f);
  assert.equal(await f.send('a.canal criar texto teste <#202>'), 'success');
  assert.equal(calls.channelCreate.length, 0);
  assert.match(f.messages.at(-1)?.payload.content ?? '', /não é uma categoria/);
});

test('servidor edita nome, canal de sistema e AFK com validação de tipo', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  assert.equal(await f.send('a.servidor nome Comunidade Ace'), 'success');
  assert.deepEqual(calls.guildEdit[0], { name: 'Comunidade Ace' });
  await cooldown(f);
  assert.equal(await f.send('a.servidor sistema <#200>'), 'success');
  assert.deepEqual(calls.guildEdit[1], { systemChannelID: '200' });
  await cooldown(f);
  assert.equal(await f.send('a.servidor afk <#202> 300'), 'success');
  assert.deepEqual(calls.guildEdit[2], { afkChannelID: '202', afkTimeout: 300 });
  await cooldown(f);
  assert.equal(await f.send('a.servidor afktempo 900'), 'success');
  assert.deepEqual(calls.guildEdit[3], { afkTimeout: 900 });
  await cooldown(f);
  assert.equal(await f.send('a.servidor afk <#200>'), 'success');
  assert.match(f.messages.at(-1)?.payload.content ?? '', /não é um canal de voz/);
  assert.equal(calls.guildEdit.length, 4);
  assert.deepEqual(f.errors, []);
});

test('comandos administrativos ficam guarded para autor sem permissão de comando', async (t) => {
  const { fixture: f, calls } = fixture();
  t.after(() => f.destroy());
  f.transport.setMember('100', { id: '1', owner: false, permissions: 0n, rank: 1 });
  assert.equal(await f.send('a.cargo criar Teste'), 'guarded');
  await cooldown(f);
  assert.equal(await f.send('a.canal criar texto teste'), 'guarded');
  await cooldown(f);
  assert.equal(await f.send('a.servidor nome Teste'), 'guarded');
  assert.equal(calls.roleCreate.length + calls.channelCreate.length + calls.guildEdit.length, 0);
});
