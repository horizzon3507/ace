import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot } from 'yuzuha/testing';
import beta from '../commands/beta.js';
import changelog from '../commands/changelog.js';
import { emoji } from '../src/emoji.js';
import {
  BETA_VARIABLE,
  bindGuildBeta,
  clearGuildBetaCache,
  guildBeta,
  setGuildBetaCache,
} from '../src/guild-beta.js';

const VAR = JSON.stringify(['guild', '100', BETA_VARIABLE]);

function bot(votes: (string | null)[]) {
  const queue = [...votes];
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [beta],
    emoji,
    authorization: 'off',
    resources: {
      collectors: {
        awaitReaction: async () => {
          const emoji = queue.shift();
          if (emoji === undefined) throw new Error('fila de votos vazia');
          return emoji === null ? null : { userID: 'u1', emoji, messageID: '1' };
        },
      },
      messages: {
        clearReactions: async () => undefined,
        removeReaction: async () => undefined,
      },
    },
  });
  bindGuildBeta(fixture.store);
  return fixture;
}

const clean = (fixture: { destroy(): Promise<unknown> | unknown }) =>
  () => { clearGuildBetaCache(); return fixture.destroy(); };

test('a.beta pede confirmação e ativa o acesso antecipado com ✅', async (t) => {
  const fixture = bot(['✅']);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.beta'), 'success');
  assert.deepEqual(fixture.transport.reactions.map((item) => item.emoji), ['✅', '❌']);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), true);
  assert.equal(await guildBeta('100'), true);
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(card?.description ?? '', /Acesso antecipado \*\*ativado\*\*/);
  assert.match(card?.description ?? '', /`a\.beta`/);
});

test('a.beta cancela com ❌ e mantém o estado atual', async (t) => {
  const fixture = bot(['❌']);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.beta'), 'success');
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
  assert.equal(await guildBeta('100'), undefined);
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(card?.description ?? '', /cancelada.*desativado/);
});

test('a.beta trata confirmação expirada sem alterar o estado', async (t) => {
  const fixture = bot([null]);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.beta'), 'success');
  assert.equal(await guildBeta('100'), undefined);
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(card?.description ?? '', /expirou.*desativado/);
});

test('a.beta desativa o acesso antecipado com ✅ quando já está ativo', async (t) => {
  const fixture = bot(['✅']);
  t.after(clean(fixture));
  await fixture.store.update((state) => {
    state.variables[VAR] = true;
  });
  setGuildBetaCache('100', true);

  assert.equal(await fixture.send('a.beta'), 'success');
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
  assert.equal(await guildBeta('100'), undefined);
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(card?.description ?? '', /Acesso antecipado \*\*desativado\*\*/);
});

test('a.beta exige servidor e permissão Gerenciar Servidor', () => {
  assert.equal(beta.guildOnly, true);
  assert.deepEqual(beta.permissions, ['ManageGuild']);
});

test('comandos novos recusam sem o a.beta ativo', async (t) => {
  clearGuildBetaCache();
  const fixture = createTestBot({
    prefix: 'a.',
    commands: [changelog],
    emoji,
    authorization: 'off',
    resources: { messages: { clearReactions: async () => undefined, removeReaction: async () => undefined } },
  });
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.changelog'), 'guarded');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /canal beta.*a\.beta/);
});
