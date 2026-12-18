import test from 'node:test';
import assert from 'node:assert/strict';
import type { Store } from 'yuzuha';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import novato from '../commands/novato.js';
import { emoji } from '../src/emoji.js';
import {
  bindGuildNewbie,
  clearGuildNewbieCache,
  guildNewbieRole,
  setGuildNewbieCache,
} from '../src/guild-newbie.js';
import {
  bindNewbieStore,
  cancelNewbieRoleForMember,
  clearGuildNewbieExpirations,
  grantNewbieRole,
  listGuildNewbieExpirations,
  startNewbieRoleSweeper,
  stopNewbieRoleSweeper,
  sweepExpiredNewbieRoles,
} from '../src/newbie-role.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const VAR = JSON.stringify(['guild', '100', 'newbie_role']);

const role = (id: string, position: number, extra = {}) => ({
  id,
  name: `cargo${id}`,
  color: 0,
  position,
  permissions: '0',
  hoist: false,
  mentionable: false,
  unicodeEmoji: null,
  managed: false,
  ...extra,
});

const member = (id: string, roles: string[], permissions = '0') => ({
  id,
  username: `u${id}`,
  displayName: `U${id}`,
  bot: false,
  avatarURL: null,
  bannerURL: null,
  createdTimestamp: 0,
  nickname: null,
  joinedTimestamp: 0,
  roles,
  permissions,
  timedOutUntil: null,
});

const resolve = (positions: Record<string, number>, extra: Record<string, object> = {}) =>
  async (_g: string, query: string) => {
    const id = query.replace(/<@&|>/g, '');
    if (id in positions) return role(id, positions[id]!, extra[id] ?? {});
    throw new Error('nope');
  };

const hierarchy: MockResourceOverrides = {
  users: {
    async guild() {
      return { id: '100', name: 'S', ownerID: '2', iconURL: null, bannerURL: null, memberCount: 3, createdTimestamp: 0 };
    },
    async member(_g: string, userID: string) {
      return member(userID, userID === '999' ? ['8'] : ['7']);
    },
  },
  roles: {
    resolve: resolve({ '42': 5, '43': 4 }),
    async list() {
      return [role('8', 10), role('7', 9), role('42', 5), role('43', 4)];
    },
  },
};

function makeBot(resources?: MockResourceOverrides) {
  setGuildBetaCache('100', true);
  const fixture = createTestBot({ prefix: 'a.', commands: [novato], emoji, resources });
  bindGuildNewbie(fixture.store);
  bindNewbieStore(fixture.store);
  return fixture;
}

const clean = (fixture: { destroy(): Promise<unknown> | unknown }) => () => {
  stopNewbieRoleSweeper();
  clearGuildNewbieCache();
  bindGuildNewbie(undefined);
  bindNewbieStore(undefined);
  return fixture.destroy();
};

test('a.novato exibe painel não configurado e depois configurado com subcomandos', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.novato'), 'success');
  const emptyCard = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.ok(emptyCard);
  assert.match(emptyCard.description ?? '', /não configurado/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato <@&42> 24h'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /<@&42> por \*\*1 dia\*\*/);
  assert.deepEqual(await guildNewbieRole('100'), {
    enabled: true,
    roleId: '42',
    durationMs: 24 * 60 * 60_000,
    target: 'user',
  });
  assert.deepEqual(await fixture.store.read((state) => state.variables[VAR]), {
    enabled: true,
    roleId: '42',
    durationMs: 24 * 60 * 60_000,
    target: 'user',
  });

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato'), 'success');
  const activeCard = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(activeCard?.description ?? '', /\*\*Status\*\*: ativo/);
  assert.match(activeCard?.description ?? '', /<@&42>/);
  assert.match(activeCard?.description ?? '', /1 dia/);
  assert.deepEqual(fixture.errors, []);
});

test('a.novato cargo, tempo, alvo, off/on e limpar funcionam e preservam dados', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.novato <@&42> 2h'), 'success');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato cargo <@&43>'), 'success');
  assert.equal((await guildNewbieRole('100'))?.roleId, '43');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato tempo 7d'), 'success');
  assert.equal((await guildNewbieRole('100'))?.durationMs, 7 * 24 * 60 * 60_000);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato alvo all'), 'success');
  assert.equal((await guildNewbieRole('100'))?.target, 'all');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato off'), 'success');
  assert.equal((await guildNewbieRole('100'))?.enabled, false);
  assert.equal((await guildNewbieRole('100'))?.roleId, '43');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato on'), 'success');
  assert.equal((await guildNewbieRole('100'))?.enabled, true);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato limpar'), 'success');
  assert.equal(await guildNewbieRole('100'), undefined);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('a.novato recusa duração fora do limite, cargo gerenciado e cargo acima na hierarquia', async (t) => {
  const fixture = makeBot({
    users: hierarchy.users,
    roles: {
      resolve: resolve({ '42': 12, '43': 5 }, { '43': { managed: true } }),
      list: hierarchy.roles!.list,
    },
  });
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.novato <@&43> 30s'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /entre \*\*1 minuto\*\* e \*\*30 dias\*\*/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato <@&43> 60d'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /entre \*\*1 minuto\*\* e \*\*30 dias\*\*/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato <@&43> 10m'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não consigo entregar/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.novato <@&42> 10m'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /acima do meu maior cargo/);

  assert.equal(await guildNewbieRole('100'), undefined);
});

test('grantNewbieRole entrega cargo, agenda expiração persistente, lista em a.novato pendentes e remove ao expirar', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 10 * 60_000,
    target: 'user',
  });

  const baseNow = 1_700_000_000_000;
  const addedHuman: string[] = [];
  const addedBot: string[] = [];

  const botRes = await grantNewbieRole(
    {
      guild: { id: '100' },
      user: { id: '555', bot: true },
      roles: {
        has: (id) => addedBot.includes(id),
        add: async (id) => { addedBot.push(id); },
      },
    },
    baseNow,
  );
  assert.equal(botRes.granted, false);
  assert.deepEqual(addedBot, []);

  const humanRes = await grantNewbieRole(
    {
      guild: { id: '100' },
      user: { id: '777', bot: false },
      roles: {
        has: (id) => addedHuman.includes(id),
        add: async (id) => { addedHuman.push(id); },
      },
    },
    baseNow,
  );
  assert.equal(humanRes.granted, true);
  assert.equal(humanRes.roleId, '42');
  assert.equal(humanRes.expiresAt, baseNow + 10 * 60_000);
  assert.deepEqual(addedHuman, ['42']);

  assert.equal(await fixture.send('a.novato pendentes'), 'success');
  const pendingEmbed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(pendingEmbed?.description ?? '', /<@777>/);
  assert.match(pendingEmbed?.description ?? '', /<@&42>/);

  const removedCalls: string[] = [];
  const remover = {
    roles: {
      async remove(guildID: string, userID: string, roleID: string) {
        removedCalls.push(`${guildID}:${userID}:${roleID}`);
      },
    },
  };
  const before = await sweepExpiredNewbieRoles(remover, { now: () => baseNow + 5 * 60_000 });
  assert.equal(before.removed, 0);
  assert.deepEqual(removedCalls, []);

  clearGuildNewbieCache();
  const after = await sweepExpiredNewbieRoles(remover, { now: () => baseNow + 10 * 60_000 + 1 });
  assert.equal(after.removed, 1);
  assert.deepEqual(removedCalls, ['100:777:42']);
  assert.deepEqual(await listGuildNewbieExpirations('100'), []);
});

test('sweeper descarta erro permanente (404/MEMBER_NOT_FOUND), faz backoff em erro transiente e limpa saída precoce', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'all',
  });

  const baseNow = 1_700_000_000_000;
  const makeMember = (id: string) => ({
    guild: { id: '100' },
    user: { id, bot: false },
    roles: { has: () => false, add: async () => undefined },
  });

  await grantNewbieRole(makeMember('1001'), baseNow);
  await grantNewbieRole(makeMember('1002'), baseNow);
  await grantNewbieRole(makeMember('1003'), baseNow);

  assert.equal(await cancelNewbieRoleForMember('100', '1003'), 1);

  const res = await sweepExpiredNewbieRoles(
    {
      roles: {
        async remove(_g, userID) {
          if (userID === '1001') {
            const err = new Error('Unknown Member') as Error & { status: number };
            err.status = 404;
            throw err;
          }
          if (userID === '1002') {
            throw new Error('502 Bad Gateway');
          }
        },
      },
    },
    { now: () => baseNow + 70_000 },
  );

  assert.equal(res.dropped, 1);
  assert.equal(res.retried, 1);
  const remaining = await listGuildNewbieExpirations('100');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]!.userId, '1002');
  assert.equal(remaining[0]!.attempts, 1);
  assert.ok(remaining[0]!.expiresAt > baseNow + 70_000);
});

test('startNewbieRoleSweeper remove automaticamente quando timer vence', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'user',
  });

  const baseNow = Date.now();
  await grantNewbieRole(
    {
      guild: { id: '100' },
      user: { id: '888', bot: false },
      roles: { has: () => false, add: async () => undefined },
    },
    baseNow - 65_000,
  );

  const removed: string[] = [];
  let done!: () => void;
  const waited = new Promise<void>((resolveDone) => { done = resolveDone; });

  startNewbieRoleSweeper(
    {
      roles: {
        async remove(g, u, r) {
          removed.push(`${g}:${u}:${r}`);
        },
      },
    },
    {
      onRemoved() {
        done();
      },
    },
  );

  await waited;
  assert.deepEqual(removed, ['100:888:42']);
  assert.deepEqual(await listGuildNewbieExpirations('100'), []);
});

test('grants concorrentes serializam a fila sem perder entradas; cancels concorrentes e ordenação por expiração', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'user',
  });

  const baseNow = 1_700_000_000_000;
  const makeMember = (id: string) => ({
    guild: { id: '100' },
    user: { id, bot: false },
    roles: { has: () => false, add: async () => undefined },
  });
  const ids = ['2001', '2002', '2003', '2004', '2005', '2006', '2007', '2008'];

  const results = await Promise.all(ids.map(id => grantNewbieRole(makeMember(id), baseNow)));
  assert.equal(results.every(result => result.granted), true);
  assert.deepEqual((await listGuildNewbieExpirations('100')).map(entry => entry.userId).sort(), ids);

  const cancels = await Promise.all(ids.slice(0, 2).map(id => cancelNewbieRoleForMember('100', id)));
  assert.deepEqual(cancels, [1, 1]);
  assert.deepEqual((await listGuildNewbieExpirations('100')).map(entry => entry.userId).sort(), ids.slice(2));

  assert.equal(await clearGuildNewbieExpirations('100'), 6);
  setGuildNewbieCache('100', { enabled: true, roleId: '42', durationMs: 3 * 60_000, target: 'user' });
  await grantNewbieRole(makeMember('3003'), baseNow);
  setGuildNewbieCache('100', { enabled: true, roleId: '42', durationMs: 1 * 60_000, target: 'user' });
  await grantNewbieRole(makeMember('3001'), baseNow);
  setGuildNewbieCache('100', { enabled: true, roleId: '42', durationMs: 2 * 60_000, target: 'user' });
  await grantNewbieRole(makeMember('3002'), baseNow);

  const ordered = await listGuildNewbieExpirations('100');
  assert.deepEqual(ordered.map(entry => entry.userId), ['3001', '3002', '3003']);
  assert.deepEqual(
    ordered.map(entry => entry.expiresAt),
    [baseNow + 60_000, baseNow + 2 * 60_000, baseNow + 3 * 60_000],
  );
});

test('grantNewbieRole não reporta sucesso quando a persistência da fila rejeita', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'user',
  });
  bindNewbieStore({
    async read(): Promise<never> { throw new Error('leitura indisponível'); },
    async update(): Promise<never> { throw new Error('fila indisponível'); },
  } as unknown as Store);

  let roleAdds = 0;
  await assert.rejects(
    grantNewbieRole(
      {
        guild: { id: '100' },
        user: { id: '4001', bot: false },
        roles: {
          has: () => false,
          add: async () => {
            roleAdds += 1;
          },
        },
      },
      1_700_000_000_000,
    ),
    /fila indisponível/,
  );
  assert.equal(roleAdds, 0);
});

test('falha ao entregar cargo remove reserva nova e falha em renovação restaura expiração anterior', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'user',
  });
  const baseNow = 1_700_000_000_000;
  const failingMember = (id: string) => ({
    guild: { id: '100' },
    user: { id, bot: false },
    roles: {
      has: () => false,
      add: async () => {
        throw new Error('cargo indisponível');
      },
    },
  });

  await assert.rejects(grantNewbieRole(failingMember('5001'), baseNow), /cargo indisponível/);
  assert.deepEqual(await listGuildNewbieExpirations('100'), []);

  const firstMember = {
    guild: { id: '100' },
    user: { id: '5002', bot: false },
    roles: { has: () => false, add: async () => undefined },
  };
  const first = await grantNewbieRole(firstMember, baseNow);
  assert.equal(first.granted, true);

  await assert.rejects(grantNewbieRole(failingMember('5002'), baseNow + 30_000), /cargo indisponível/);
  const restored = await listGuildNewbieExpirations('100');
  assert.equal(restored.length, 1);
  assert.equal(restored[0]?.userId, '5002');
  assert.equal(restored[0]?.expiresAt, baseNow + 60_000);
});

test('leituras simultâneas das pendências compartilham a fila sem vazar dados entre consultas', async (t) => {
  t.after(() => bindNewbieStore(undefined));
  const one = { guildId: '100', userId: '42', roleId: '7', expiresAt: 100 };
  const two = { ...one, guildId: '200' };
  let reads = 0;
  bindNewbieStore({
    async readVariable() {
      if (++reads === 1) throw new Error('indisponível');
      return [two, one];
    },
  } as unknown as Store);
  const list = listGuildNewbieExpirations;
  assert.deepEqual(await Promise.all([list('100'), list('200')]), [[], []]);
  const [first, second, other, empty] = await Promise.all([list('100'), list('100'), list('200'), list('300')]);
  assert.equal(reads, 2);
  first[0]!.expiresAt = 0;
  assert.deepEqual(second, [one]);
  assert.deepEqual(other, [two]);
  assert.deepEqual(empty, []);
});

test('pendências isolam servidores com o mesmo usuário e cargo, inclusive ao cancelar', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));
  const one = { guildId: '100', userId: '42', roleId: '7', expiresAt: 100 };
  const two = { ...one, guildId: '200', expiresAt: 200 };
  await fixture.store.update(state => {
    state.variables[JSON.stringify(['global', 'ace', 'newbie_expirations'])] = [two, one];
  });
  assert.deepEqual(await listGuildNewbieExpirations('100'), [one]);
  assert.equal(await cancelNewbieRoleForMember('100', '42'), 1);
  assert.equal(await cancelNewbieRoleForMember('100', '42'), 0);
  assert.deepEqual(await listGuildNewbieExpirations('200'), [two]);
});

test('fila cheia rejeita novato novo sem descartar trabalhos existentes, mas permite renovação', async (t) => {
  const fixture = makeBot(hierarchy);
  t.after(clean(fixture));

  setGuildNewbieCache('100', {
    enabled: true,
    roleId: '42',
    durationMs: 60_000,
    target: 'user',
  });
  const baseNow = 1_700_000_000_000;
  await fixture.store.update(state => {
    state.variables[JSON.stringify(['global', 'ace', 'newbie_expirations'])] = Array.from(
      { length: 5_000 },
      (_, index) => ({
        guildId: '100',
        userId: `9${String(index).padStart(15, '0')}`,
        roleId: '42',
        expiresAt: baseNow + index + 1,
      }),
    );
  });

  let roleAdds = 0;
  const member = (id: string) => ({
    guild: { id: '100' },
    user: { id, bot: false },
    roles: {
      has: () => false,
      add: async () => {
        roleAdds += 1;
      },
    },
  });

  await assert.rejects(grantNewbieRole(member('8000000000000000'), baseNow), /Fila de novatos cheia/);
  assert.equal(roleAdds, 0);
  assert.equal((await listGuildNewbieExpirations('100')).length, 5_000);

  const renewal = await grantNewbieRole(member('9000000000000000'), baseNow + 30_000);
  assert.equal(renewal.granted, true);
  assert.equal(roleAdds, 1);
  assert.equal((await listGuildNewbieExpirations('100')).length, 5_000);
});
