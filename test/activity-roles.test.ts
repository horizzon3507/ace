import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from 'yuzuha';
import { ActivityRoles, activityConfig } from '../src/activity-roles.js';
import { bindGuildBeta, setGuildBetaCache } from '../src/guild-beta.js';

const start = Date.parse('2026-12-21T03:00:00Z');

function setup() {
  const store = new MemoryStore();
  bindGuildBeta(store);
  setGuildBetaCache('1', true);
  activityConfig.bind(store);
  const changes: string[] = [];
  const resources = {
    users: { member: async (_: string, user: string) => ({ roles: user === '9' ? ['11'] : [] }) },
    roles: {
      async add(_: string, user: string, role: string) { changes.push('+' + user + ':' + role); },
      async remove(_: string, user: string, role: string) { changes.push('-' + user + ':' + role); },
    },
  };
  const create = () => new ActivityRoles(store, resources);
  return { engine: create(), create, changes, resources };
}

test('meta e pico acumulam, respeitam o intervalo móvel e expiram à meia-noite de Brasília após reinício', async () => {
  const { engine, create, changes } = setup();
  activityConfig.setCache('1', [
    { roleId: '11', metric: 'daily', threshold: 2 },
    { roleId: '12', metric: 'peak', threshold: 2 },
  ]);
  await engine.record('1', '2', start);
  await engine.record('1', '2', start + 600000);
  await engine.flush(start + 600000);
  assert.deepEqual(changes, ['+2:11']);
  await engine.record('1', '2', start + 600001);
  await engine.flush(start + 600001);
  assert.deepEqual(changes, ['+2:11', '+2:12']);
  const restarted = create();
  await restarted.restore();
  await restarted.flush(start + 86399999);
  assert.equal(changes.length, 2);
  await restarted.flush(start + 86400000);
  assert.deepEqual(changes, ['+2:11', '+2:12', '-2:11', '-2:12']);
});

test('ranking desempata por ordem de chegada e passa o cargo ao próximo quando o líder sai', async () => {
  const { engine, changes } = setup();
  activityConfig.setCache('1', [{ roleId: '11', metric: 'top', threshold: 1 }]);
  await engine.record('1', '3', start);
  await engine.record('1', '2', start + 1);
  await engine.flush(start + 2);
  await engine.record('1', '2', start + 3);
  await engine.flush(start + 4);
  assert.deepEqual(changes, ['+3:11', '-3:11', '+2:11']);
  await engine.leave('1', '2');
  await engine.flush(start + 6);
  assert.deepEqual(changes, ['+3:11', '-3:11', '+2:11', '+3:11']);
});

test('desativar remove somente cargos entregues pela atividade e não conta mensagens anteriores', async () => {
  const { engine, changes } = setup();
  await engine.record('1', '4', start);
  activityConfig.setCache('1', [{ roleId: '11', metric: 'daily', threshold: 1 }]);
  await engine.record('1', '9', start);
  await engine.record('1', '5', start);
  await engine.flush(start);
  activityConfig.setCache('1', undefined);
  engine.refresh('1');
  await engine.flush(start);
  assert.deepEqual(changes, ['+5:11', '-5:11']);
});

test('reentregas não pontuam e editar a meta recalcula a partir da contagem de hoje', async () => {
  const { engine, changes } = setup();
  activityConfig.setCache('1', [{ roleId: '11', metric: 'daily', threshold: 2 }]);
  await Promise.all(Array.from({ length: 10 }, () => engine.record('1', '5', start, '100')));
  await engine.flush(start);
  assert.deepEqual(changes, []);
  activityConfig.setCache('1', [{ roleId: '11', metric: 'daily', threshold: 1 }]);
  engine.refresh('1');
  await engine.flush(start);
  assert.deepEqual(changes, ['+5:11']);
  setGuildBetaCache('1', false);
  engine.refresh('1');
  await engine.flush(start);
  assert.deepEqual(changes, ['+5:11', '-5:11']);
});

test('após falha na entrega, verifica se o cargo foi concedido por outra pessoa antes de tentar de novo', async () => {
  const { engine, changes, resources } = setup();
  activityConfig.setCache('1', [{ roleId: '11', metric: 'daily', threshold: 1 }]);
  resources.roles.add = async () => { throw new Error('indisponível'); };
  await engine.record('1', '5', start);
  await engine.flush(start);
  resources.users.member = async () => ({ roles: ['11'] });
  resources.roles.add = async () => { changes.push('adicionado'); };
  await engine.flush(start + 60000);
  await engine.flush(start + 86400000);
  assert.deepEqual(changes, []);
});
