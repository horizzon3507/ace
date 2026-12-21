import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { SDK, type ChannelInfo } from 'yuzuha';
import { createTestBot } from 'yuzuha/testing';
import privateCmd from '../commands/private.js';
import unprivateCmd from '../commands/unprivate.js';
import descriptionCmd from '../commands/description.js';
import { emoji } from '../src/emoji.js';
import { clearGuildBetaCache, setGuildBetaCache } from '../src/guild-beta.js';

type LockCall = {
  action: 'lock' | 'unlock';
  channelID: string;
  options?: { permission?: string; targetID?: string; reason?: string };
};

function channel(id: string, type: number, topic: string | null = null, guildID = '100'): ChannelInfo {
  return { id, name: `canal-${id}`, type, guildID, parentID: null, position: 0, topic, slowmode: 0, nsfw: false };
}

function setup(t: TestContext) {
  const calls: LockCall[] = [];
  const edits: [string, Record<string, unknown>][] = [];
  const channels = new Map<string, ChannelInfo>([
    ['200', channel('200', 0, 'Regras antigas')],
    ['201', channel('201', 0)],
    ['202', channel('202', 2)],
    ['203', channel('203', 4)],
    ['204', channel('204', 0, null)],
    ['301', channel('301', 0, null, '101')],
  ]);
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [privateCmd, unprivateCmd, descriptionCmd],
    emoji,
    resources: {
      channels: {
        async get(id: string) {
          const found = channels.get(id);
          if (!found) throw new Error('not found');
          return found;
        },
        async lock(channelID: string, options?: LockCall['options']) {
          calls.push({ action: 'lock', channelID, options });
          return { channelID, targetID: '100', permission: options?.permission ?? 'SendMessages', locked: true };
        },
        async unlock(channelID: string, options?: LockCall['options']) {
          calls.push({ action: 'unlock', channelID, options });
          return { channelID, targetID: '100', permission: options?.permission ?? 'SendMessages', locked: false };
        },
        async edit(id: string, input: Record<string, unknown>) {
          edits.push([id, input]);
          const updated = { ...channels.get(id)!, ...input } as ChannelInfo;
          channels.set(id, updated);
          return updated;
        },
      },
    },
  });
  fixture.transport.setMember('100', {
    id: '1', owner: false, permissions: SDK.PermissionFlags.ManageChannels, rank: 10,
  });
  setGuildBetaCache('100', true);
  t.after(() => {
    clearGuildBetaCache();
    return fixture.destroy();
  });
  return { fixture, calls, edits };
}

test('private esconde o canal atual e outro canal citado, com motivo', async t => {
  const { fixture, calls } = setup(t);
  assert.equal(await fixture.send('a.private', { channelID: '200' }), 'success');
  assert.deepEqual(calls.at(-1), {
    action: 'lock', channelID: '200',
    options: { permission: 'ViewChannel', reason: 'Hory: Sem motivo informado.' },
  });
  const content = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /Canal \*\*privado\*\*!/);
  assert.match(content, /Só quem tem permissão/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.private <#201> reunião interna', { channelID: '200' }), 'success');
  assert.deepEqual(calls.at(-1), {
    action: 'lock', channelID: '201',
    options: { permission: 'ViewChannel', reason: 'Hory: reunião interna' },
  });
  const mentioned = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(mentioned, /Canal <#201> \*\*privado\*\*!/);
  assert.match(mentioned, /Motivo: reunião interna/);
});

test('private recusa categoria, canal de outro servidor e canal inexistente', async t => {
  const { fixture, calls } = setup(t);
  for (const input of ['a.private <#203>', 'a.private <#301>', 'a.private <#999>']) {
    assert.equal(await fixture.send(input, { channelID: '200' }), 'success');
    const content = fixture.messages.at(-1)?.payload.content ?? '';
    assert.match(content, /tipo de canal|não encontrei nenhum canal/, input);
    await fixture.tick(3_100);
  }
  assert.deepEqual(calls, []);
});

test('unprivate devolve a visibilidade para @everyone', async t => {
  const { fixture, calls } = setup(t);
  assert.equal(await fixture.send('a.unprivate <#201>', { channelID: '200' }), 'success');
  assert.deepEqual(calls.at(-1), {
    action: 'unlock', channelID: '201',
    options: { permission: 'ViewChannel', reason: 'Hory: Sem motivo informado.' },
  });
  const content = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /\*\*público\*\*!/);
  assert.match(content, /@everyone/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.unprivate', { channelID: '200' }), 'success');
  assert.equal(calls.at(-1)?.channelID, '200');
});

test('private, unprivate e description ficam atrás do a.beta', async t => {
  const { fixture, calls, edits } = setup(t);
  setGuildBetaCache('100', false);
  for (const input of ['a.private', 'a.unprivate', 'a.description']) {
    assert.equal(await fixture.send(input, { channelID: '200' }), 'guarded', input);
    assert.match(fixture.messages.at(-1)?.payload.content ?? '', /beta/, input);
    await fixture.tick(3_100);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(edits, []);
});

test('comandos novos exigem Gerenciar Canais do autor', async t => {
  const { fixture, calls, edits } = setup(t);
  fixture.transport.setMember('100', { id: '1', owner: false, permissions: 0n, rank: 1 });
  for (const input of ['a.private', 'a.unprivate', 'a.description']) {
    assert.equal(await fixture.send(input, { channelID: '200' }), 'guarded', input);
    await fixture.tick(3_100);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(edits, []);
});

test('description mostra, define e limpa a descrição do canal', async t => {
  const { fixture, edits } = setup(t);
  assert.equal(await fixture.send('a.description', { channelID: '200' }), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Regras antigas/);
  assert.deepEqual(edits, []);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.description Regras novas', { channelID: '200' }), 'success');
  assert.deepEqual(edits.at(-1), ['200', { topic: 'Regras novas', reason: 'Hory: descrição do canal' }]);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /atualizada/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.description <#201> Avisos do canal', { channelID: '200' }), 'success');
  assert.deepEqual(edits.at(-1), ['201', { topic: 'Avisos do canal', reason: 'Hory: descrição do canal' }]);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.description limpar', { channelID: '200' }), 'success');
  assert.deepEqual(edits.at(-1), ['200', { topic: '', reason: 'Hory: descrição do canal' }]);
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /limpa/);
});

test('description avisa quando não há texto, passa de 1024 ou o canal não é textual', async t => {
  const { fixture, edits } = setup(t);
  assert.equal(await fixture.send('a.description <#204>', { channelID: '200' }), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não tem descrição configurada/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send(`a.description ${'x'.repeat(1025)}`, { channelID: '200' }), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /1024/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.description <#202> oi', { channelID: '200' }), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /canais de texto ou anúncios/);
  assert.deepEqual(edits, []);
});
