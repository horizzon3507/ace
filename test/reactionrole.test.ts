import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearGuildReactionRolesCache,
  guildReactionRoles,
  normalizeReactionRoleConfig,
  setGuildReactionRolesCache,
  type ReactionRoleConfig,
} from '../src/guild-reaction-roles.js';
import {
  applyReactionRole,
  type ReactionRoleResources,
} from '../src/reaction-roles.js';
import {
  parseReactionEmojiInput,
  reactionEmojiKey,
  reactionEmojiTag,
} from '../src/reaction-emoji.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

setGuildBetaCache('100', true);

test('normalizeReactionRoleConfig descarta lixo, deduplica emojis e aplica o limite por mensagem', () => {
  const entries = Array.from({ length: 25 }, (_, index) => ({ emoji: `e${index}`, roleId: '42' }));
  entries.push({ emoji: 'e0', roleId: '43' });
  const normalized = normalizeReactionRoleConfig({
    messages: {
      invalida: { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
      '300': { channelId: '200', entries },
      '301': { channelId: '200', entries: [{ emoji: 'emoji com espaço', roleId: '42' }] },
    },
  });
  assert.equal(Object.keys(normalized?.messages ?? {}).length, 1);
  assert.equal(normalized?.messages['300']?.entries.length, 20);
  assert.equal(normalized?.messages['300']?.entries[0]?.emoji, 'e0');
  assert.equal(normalized?.messages['300']?.entries.filter((entry) => entry.emoji === 'e0').length, 1);
  assert.equal(normalizeReactionRoleConfig({ messages: {} }), undefined);
  assert.equal(normalizeReactionRoleConfig(null), undefined);
});

test('normalizeReactionRoleConfig canonicaliza tags custom para a chave da reação', () => {
  const normalized = normalizeReactionRoleConfig({
    messages: {
      '300': {
        channelId: '200',
        entries: [
          { emoji: '<:vip:123>', roleId: '42' },
          { emoji: 'vip:123', roleId: '43' },
        ],
      },
    },
  });
  assert.deepEqual(normalized?.messages['300']?.entries, [{ emoji: 'vip:123', roleId: '42' }]);
});

test('parseReactionEmojiInput canonicaliza unicode e custom, e reactionEmojiTag remonta a tag', () => {
  assert.equal(parseReactionEmojiInput('🔥'), '🔥');
  assert.equal(parseReactionEmojiInput('<:vip:123>'), 'vip:123');
  assert.equal(parseReactionEmojiInput('<a:party:123>'), 'a:party:123');
  assert.equal(parseReactionEmojiInput('vip:123'), 'vip:123');
  assert.equal(parseReactionEmojiInput(':fire:'), undefined);
  assert.equal(parseReactionEmojiInput(''), undefined);
  assert.equal(reactionEmojiKey({ name: 'vip', id: '123' }), 'vip:123');
  assert.equal(reactionEmojiKey({ name: 'party', id: '123', animated: true }), 'a:party:123');
  assert.equal(reactionEmojiKey({ name: '🔥' }), '🔥');
  assert.equal(reactionEmojiTag('vip:123'), '<:vip:123>');
  assert.equal(reactionEmojiTag('a:party:123'), '<a:party:123>');
  assert.equal(reactionEmojiTag('🔥'), '🔥');
});

function applyResources(calls: { add: string[]; remove: string[]; reactionUsers: string[] }, users: string[] = []): ReactionRoleResources {
  return {
    roles: {
      async add(guildID: string, userID: string, roleID: string) {
        calls.add.push(`${guildID}:${userID}:${roleID}`);
      },
      async remove(guildID: string, userID: string, roleID: string) {
        calls.remove.push(`${guildID}:${userID}:${roleID}`);
      },
    },
    messages: {
      async reactionUsersPage(channelID: string, messageID: string, emojiKey: string) {
        calls.reactionUsers.push(`${channelID}:${messageID}:${emojiKey}`);
        return { users, hasMore: false, nextAfter: null };
      },
    },
  };
}

test('applyReactionRole entrega no add, remove no unreact e ignora reação não configurada', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  setGuildReactionRolesCache('100', {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });
  const calls = { add: [] as string[], remove: [] as string[], reactionUsers: [] as string[] };
  const resources = applyResources(calls);

  assert.deepEqual(await applyReactionRole(resources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'add',
  }), { status: 'added', roleId: '42' });
  assert.deepEqual(calls.add, ['100:1:42']);

  assert.deepEqual(await applyReactionRole(resources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '✅', action: 'add',
  }), { status: 'ignored' });
  assert.deepEqual(calls.add, ['100:1:42']);

  assert.deepEqual(await applyReactionRole(resources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'remove',
  }), { status: 'removed', roleId: '42' });
  assert.deepEqual(calls.remove, ['100:1:42']);
  assert.deepEqual(calls.reactionUsers, []);
});

test('applyReactionRole reconhece emoji custom pelo ID mesmo se nome/animação mudarem', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  setGuildReactionRolesCache('100', {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: 'vip:55', roleId: '42' }] },
    },
  });
  const calls = { add: [] as string[], remove: [] as string[], reactionUsers: [] as string[] };

  assert.deepEqual(await applyReactionRole(applyResources(calls), {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: 'a:vip:55', action: 'add',
  }), { status: 'added', roleId: '42' });
  assert.deepEqual(calls.add, ['100:1:42']);

  const normalized = normalizeReactionRoleConfig({
    messages: {
      '300': {
        channelId: '200',
        entries: [
          { emoji: 'vip:55', roleId: '42' },
          { emoji: 'a:vip:55', roleId: '43' },
        ],
      },
    },
  });
  assert.equal(normalized?.messages['300']?.entries.length, 1);
});

test('applyReactionRole devolve erro quando a API falha e mantém a configuração', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  const config: ReactionRoleConfig = {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  };
  setGuildReactionRolesCache('100', config);
  const resources: ReactionRoleResources = {
    roles: {
      async add() { throw new Error('API indisponível'); },
      async remove() { throw new Error('não deve remover'); },
    },
    messages: {
      async reactionUsersPage() {
        return { users: [], hasMore: false, nextAfter: null };
      },
    },
  };

  const result = await applyReactionRole(resources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'add',
  });
  assert.equal(result.status, 'error');
  assert.equal(result.roleId, '42');
  assert.equal((result.error as Error).message, 'API indisponível');
  assert.deepEqual(await guildReactionRoles('100'), config);
});

test('applyReactionRole serializa add/remove rápidos do mesmo usuário', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  setGuildReactionRolesCache('100', {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });
  const calls: string[] = [];
  let finishAdd!: () => void;
  const addGate = new Promise<void>((resolve) => { finishAdd = resolve; });
  const resources: ReactionRoleResources = {
    roles: {
      async add() {
        calls.push('add:start');
        await addGate;
        calls.push('add:end');
      },
      async remove() {
        calls.push('remove');
      },
    },
    messages: {
      async reactionUsersPage() {
        return { users: [], hasMore: false, nextAfter: null };
      },
    },
  };
  const base = { guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥' };

  const added = applyReactionRole(resources, { ...base, action: 'add' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const removed = applyReactionRole(resources, { ...base, action: 'remove' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, ['add:start']);

  finishAdd();
  assert.equal((await added).status, 'added');
  assert.equal((await removed).status, 'removed');
  assert.deepEqual(calls, ['add:start', 'add:end', 'remove']);
});

test('applyReactionRole não remove cargo quando outra reação do mesmo cargo continua ativa', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  setGuildReactionRolesCache('100', {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
      '301': { channelId: '200', entries: [{ emoji: '✅', roleId: '42' }] },
    },
  });
  const calls = { add: [] as string[], remove: [] as string[], reactionUsers: [] as string[] };
  const keptResources = applyResources(calls, ['1']);

  assert.deepEqual(await applyReactionRole(keptResources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'remove',
  }), { status: 'kept', roleId: '42' });
  assert.deepEqual(calls.remove, []);
  assert.deepEqual(calls.reactionUsers, ['200:301:✅']);

  calls.reactionUsers.length = 0;
  const removedResources = applyResources(calls, []);
  assert.deepEqual(await applyReactionRole(removedResources, {
    guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'remove',
  }), { status: 'removed', roleId: '42' });
  assert.deepEqual(calls.remove, ['100:1:42']);
});

test('paginação incompleta nunca autoriza remover um cargo compartilhado', async (t) => {
  t.after(() => clearGuildReactionRolesCache());
  setGuildReactionRolesCache('100', {
    messages: {
      '300': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
      '301': { channelId: '200', entries: [{ emoji: '✅', roleId: '42' }] },
    },
  });
  const calls = { add: [], remove: [], reactionUsers: [] };
  for (const mode of ['missing', 'stuck', 'limit']) {
    let pages = 0;
    const result = await applyReactionRole({
      roles: applyResources(calls).roles,
      messages: {
        async reactionUsersPage() {
          pages++;
          return { users: ['2'], hasMore: true, nextAfter: mode === 'missing' ? null : mode === 'stuck' ? '2' : String(pages) };
        },
      },
    }, { guildID: '100', channelID: '200', messageID: '300', userID: '1', emojiKey: '🔥', action: 'remove' });
    assert.equal(result.status, 'error');
    assert.equal(pages, mode === 'missing' ? 1 : mode === 'stuck' ? 2 : 20);
  }
  assert.deepEqual(calls.remove, []);
});
