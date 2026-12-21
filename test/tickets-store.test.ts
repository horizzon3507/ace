import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createTestBot } from 'yuzuha/testing';
import { clearGuildLogsCache, setGuildLogsCache } from '../src/guild-logs.js';
import { bindLogTransport, logMessageDelete, logMessageDeleteBulk, logMessageEdit, resetGuildLogsRuntime } from '../src/guild-logs-engine.js';
import { bindTickets, closeTicket, configureTickets, forgetDeletedChannel, openTicket, readTickets, TicketError } from '../src/tickets.js';

async function setup(t: TestContext) {
  const fixture = createTestBot({ prefix: 'a.' });
  bindTickets(fixture.store);
  t.after(async () => {
    bindTickets(undefined);
    await fixture.destroy();
  });
  await configureTickets('100', '200');
  return fixture.store;
}

test('abertura concorrente preserva um canal por autor e o cargo original após reinício', async t => {
  const store = await setup(t);
  let count = 0;
  const open = (user: string) => openTicket('100', user, async () => String(++count), async () => assert.fail());
  const [first, duplicate, second] = await Promise.all([open('10'), open('10'), open('11')]);
  assert.equal(count, 2);
  assert.deepEqual(first, duplicate);
  await configureTickets('100', null);
  await assert.rejects(open('12'), TicketError);
  bindTickets(undefined);
  bindTickets(store);
  assert.deepEqual(await readTickets('100'), { roleId: null, open: [first, second] });
  await assert.rejects(closeTicket('101', first.channelId, async () => assert.fail()), TicketError);
  await assert.rejects(closeTicket('100', first.channelId, async () => { throw new Error('negado'); }), /negado/);
  await configureTickets('100', '300');
  assert.deepEqual(await open('10'), first);
  await forgetDeletedChannel('100', first.channelId);
  assert.equal((await open('10')).roleId, '300');
  assert.deepEqual((await readTickets('100')).open[0], second);
});

test('falha ao persistir desfaz o canal criado sem publicar o ticket', async t => {
  const store = await setup(t);
  const removed: string[] = [];
  const original = store.updateVariables;
  store.updateVariables = async () => { throw new Error('sem espaço'); };
  try {
    await assert.rejects(openTicket('100', '10', async () => '123', async id => { removed.push(id); }), /sem espaço/);
  } finally {
    if (original) store.updateVariables = original;
    else delete store.updateVariables;
  }
  assert.deepEqual(removed, ['123']);
  assert.deepEqual((await readTickets('100')).open, []);
});

test('logs de edição e exclusão não expõem mensagens do ticket', async t => {
  await setup(t);
  const sent: string[] = [];
  bindLogTransport({ async send(id) { sent.push(id); } });
  setGuildLogsCache('100', { enabled: true, channelId: '900000000000000001' });
  t.after(() => {
    resetGuildLogsRuntime();
    clearGuildLogsCache();
  });
  await openTicket('100', '10', async () => '123', async () => assert.fail());
  const msg = { guildId: '100', channelId: '123', id: '1', content: 'privado' };
  await logMessageEdit(null, msg);
  await logMessageDelete(msg);
  await logMessageDeleteBulk({ ...msg, ids: ['1'] });
  assert.deepEqual(sent, []);
  await logMessageDelete({ ...msg, channelId: '456' });
  assert.deepEqual(sent, ['900000000000000001']);
});
