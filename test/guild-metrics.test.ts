import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, SDK, type Payload, type Yuzuha } from 'yuzuha';
import config from '../yuzuha.config.js';
import { configureTickets, openTicket } from '../src/tickets.js';
import { stopActivityRoles } from '../src/activity-roles.js';
import { stopNewbieRoleSweeper } from '../src/newbie-role.js';
import { bindGuildBeta, setGuildBetaCache } from '../src/guild-beta.js';
import { GuildMetrics, metricsConfig, metricsReport, scheduleMetrics, stopGuildMetrics } from '../src/guild-metrics.js';
import { dayMs, localDay, metricsOff, summarize, type MetricsConfig } from '../src/metrics-model.js';
import { updateVariables } from '../src/variables.js';

const monday = Date.parse('2032-03-01T12:00:00Z');
const sunday = monday - dayMs;

async function setup(frequency: MetricsConfig['frequency'] = 'weekly') {
  const store = new MemoryStore();
  bindGuildBeta(store);
  metricsConfig.bind(store);
  setGuildBetaCache('1', true);
  const config = { enabled: true, frequency, channelId: '42' };
  metricsConfig.setCache('1', config);
  await updateVariables(store, vars => scheduleMetrics(vars, '1', config, sunday));
  const sent: Payload[] = [];
  const create = () => new GuildMetrics(store, async (id, payload) => {
    assert.equal(id, '42');
    sent.push(payload);
  });
  return { store, sent, engine: create(), create };
}

test('contagem isolada, sem duplicatas, com meia-noite e pico de Brasília', async () => {
  const { engine, store } = await setup();
  const midnight = monday - 9 * 3_600_000;
  await engine.record('1', 'messages', midnight - 1, '100');
  await engine.record('1', 'messages', midnight - 1, '100');
  await engine.record('1', 'messages', midnight, '101');
  await engine.record('1', 'messages', midnight + 1, '102');
  await engine.record('1', 'updated', midnight);
  await engine.record('2', 'joins', midnight);
  setGuildBetaCache('1', false);
  await engine.record('1', 'leaves', midnight);
  await engine.flush(monday);
  const { days, today } = await metricsReport(store, '1', monday);
  assert.equal(days[today - 1].hours[23], 1);
  assert.equal(days[today].hours[0], 2);
  const { total, peak, busiest } = summarize(days, today - 1, today + 1);
  assert.equal(peak, 0);
  assert.equal(busiest, today);
  assert.equal(total.messages, 3);
  assert.equal(total.updated, 1);
  assert.equal(total.leaves, 0);
  assert.deepEqual((await metricsReport(store, '2', monday)).days, {});
  assert.deepEqual((await metricsReport(store, '1', monday + 90 * dayMs)).days, {});
});

for (const frequency of ['weekly', 'monthly'] as const) {
  test(`retrospectiva ${frequency} às 9h, exclui hoje e não repete após reinício`, async () => {
    const { store, engine, sent, create } = await setup(frequency);
    await engine.record('1', 'opened', sunday);
    await engine.record('1', 'created', monday);
    await engine.record('1', 'messages', sunday - 10 * dayMs);
    await engine.publish(monday - 1);
    assert.equal(sent.length, 0);
    await Promise.all([engine.publish(monday), engine.publish(monday)]);
    await create().publish(monday + 1);
    assert.equal(sent.length, 1);
    const card = sent[0].embeds![0];
    assert.match(card.title!, frequency === 'weekly' ? /23\/02 a 29\/02/ : /01\/02 a 29\/02/);
    assert.ok(card.description?.includes(frequency === 'weekly' ? '**0** mensagens' : '**1** mensagens'));
    assert.match(JSON.stringify(card), /Tickets abertos/);
    assert.match(JSON.stringify(card), /0 criados/);
    const report = await metricsReport(store, '1', monday);
    assert.equal(report.lastSent, monday);
    assert.equal(report.next, monday + (frequency === 'weekly' ? 7 : 31) * dayMs);
  });
}

test('falha de transporte agenda nova tentativa e desligar cancela o agendamento', async () => {
  const { store, sent, create } = await setup();
  await new GuildMetrics(store, async () => { throw new Error('sem acesso'); }).publish(monday);
  const report = await metricsReport(store, '1', monday);
  assert.equal(report.failed, true);
  const retry = monday + 900_000;
  assert.equal(report.next, retry);
  await create().publish(retry - 1);
  assert.equal(sent.length, 0);
  await create().publish(retry);
  assert.equal(sent.length, 1);
  assert.equal((await metricsReport(store, '1', retry)).failed, false);
  await updateVariables(store, vars => scheduleMetrics(vars, '1', metricsOff, retry));
  metricsConfig.setCache('1', metricsOff);
  const engine = create();
  await engine.record('1', 'opened', retry);
  await engine.publish(retry + 7 * dayMs);
  assert.equal(sent.length, 1);
  assert.equal((await metricsReport(store, '1', retry)).days[localDay(retry)], undefined);
});

test('eventos do gateway excluem bots, webhooks e mensagens de tickets, mesmo sem Logs', async t => {
  const store = new MemoryStore();
  const handlers = new Map<string, (event: unknown) => Promise<void>>();
  const bot = { store, client: {}, resources: {}, on: handlers.set.bind(handlers) };
  await config.setup?.(bot as unknown as Yuzuha);
  t.after(async () => {
    stopNewbieRoleSweeper();
    await stopActivityRoles();
    await stopGuildMetrics();
  });
  setGuildBetaCache('1', true);
  metricsConfig.setCache('1', { ...metricsOff, enabled: true });
  await configureTickets('1', '12');
  await openTicket('1', '2', async () => '15', async () => {});
  const message = handlers.get(SDK.Events.MessageCreate)!;
  const example = {
    guildId: '1', channelId: '3', createdAt: new Date(), author: { id: '2' },
    content: 'mensagem privada', type: SDK.MessageType.Default,
  };
  await message({ ...example, id: '4' });
  await message({ ...example, id: '5', type: SDK.MessageType.Reply });
  await message({ ...example, id: '6', webhookId: '7' });
  await message({ ...example, id: '8', author: { id: '9', bot: true } });
  await message({ ...example, id: '10', channelId: '15' });
  await handlers.get(SDK.Events.ChannelCreate)!({ guildId: '1', id: '11', type: 0 });
  await stopGuildMetrics();
  const { days } = await metricsReport(store, '1');
  const day = days[localDay(example.createdAt.getTime())];
  assert.equal(day.messages, 2);
  assert.equal(day.created, 1);
  assert.doesNotMatch(JSON.stringify(days), /privada|author|channelId/);
});
