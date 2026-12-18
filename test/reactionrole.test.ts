import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import type { ChannelInfo, MessageInfo } from 'yuzuha';
import reactionrole from '../commands/reactionrole.js';
import { emoji } from '../src/emoji.js';
import {
  bindGuildReactionRoles,
  clearGuildReactionRolesCache,
  guildReactionRoles,
  normalizeReactionRoleConfig,
  REACTION_ROLE_VARIABLE,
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

const VAR = JSON.stringify(['guild', '100', REACTION_ROLE_VARIABLE]);

const role = (id: string, position: number, extra = {}) => ({
  id, name: `cargo${id}`, color: 0, position, permissions: '0',
  hoist: false, mentionable: false, unicodeEmoji: null, managed: false, ...extra,
});

const member = (id: string, roles: string[], permissions = '0') => ({
  id, username: `u${id}`, displayName: `U${id}`, bot: false,
  avatarURL: null, bannerURL: null, createdTimestamp: 0,
  nickname: null, joinedTimestamp: 0, roles, permissions, timedOutUntil: null,
});

const messageInfo = (channelID: string, id: string): MessageInfo => ({
  guildID: '100',
  id,
  channelID,
  authorID: '1',
  authorName: 'Hory',
  content: 'painel',
  createdTimestamp: 0,
  pinned: false,
  attachments: [],
  embeds: [],
});

const channelInfo = (id: string): ChannelInfo => ({
  id,
  name: `canal-${id}`,
  type: 0,
  guildID: '100',
  parentID: null,
  position: 0,
  topic: null,
  slowmode: 0,
  nsfw: false,
});

const baseResources = (): MockResourceOverrides => ({
  users: {
    async guild() {
      return { id: '100', name: 'S', ownerID: '2', iconURL: null, bannerURL: null, memberCount: 3, createdTimestamp: 0 };
    },
    async member(_g: string, userID: string) {
      return member(userID, userID === '999' ? ['8'] : ['7']);
    },
  },
  roles: {
    async resolve(_g: string, query: string) {
      const id = query.replace(/<@&|>/g, '');
      if (id === '42') return role('42', 5);
      throw new Error('nope');
    },
    async list() {
      return [role('8', 10), role('7', 9), role('42', 5)];
    },
  },
  channels: {
    async get(id: string) {
      return channelInfo(id);
    },
  },
  messages: {
    async fetch(channelID: string, messageID: string) {
      return messageInfo(channelID, messageID);
    },
    async removeReaction() {
      return undefined;
    },
  },
});

function bot(resources?: MockResourceOverrides) {
  setGuildBetaCache('100', true);
  const fixture = createTestBot({ prefix: 'a.', commands: [reactionrole], emoji, resources });
  bindGuildReactionRoles(fixture.store);
  return fixture;
}

const clean = (fixture: { destroy(): Promise<unknown> | unknown }) =>
  () => { clearGuildReactionRolesCache(); return fixture.destroy(); };

async function seedConfig(fixture: ReturnType<typeof bot>, config: ReactionRoleConfig): Promise<void> {
  await fixture.store.update((state) => {
    state.variables[VAR] = config;
  });
  setGuildReactionRolesCache('100', config);
}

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

test('a.reactionrole sem argumentos mostra o painel de status', async (t) => {
  const fixture = bot();
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.title, '<:teamfill:1570190682222505987> Reaction Roles');
  assert.match(embed?.description ?? '', /\*\*Status\*\*: não configurado/);
  assert.match(embed?.fields?.[0]?.value ?? '', /reactionrole add \[#canal\] <mensagem> <emoji> <cargo>/);
});

test('a.reactionrole add valida cargo, reage na mensagem e persiste a ligação', async (t) => {
  const fixture = bot(baseResources());
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole add 123456789012345678 🔥 <@&42>'), 'success');
  const content = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /🔥 agora entrega <@&42> na mensagem `123456789012345678`/);
  assert.deepEqual(fixture.transport.reactions, [{ channelID: '200', messageID: '123456789012345678', emoji: '🔥' }]);
  assert.deepEqual(await fixture.store.read((state) => state.variables[VAR]), {
    messages: {
      '123456789012345678': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });
  assert.deepEqual(fixture.errors, []);
});

test('a.reactionrole add recusa cargo acima da hierarquia antes de reagir ou salvar', async (t) => {
  const resources = baseResources();
  const fixture = bot({
    ...resources,
    roles: {
      ...resources.roles,
      async resolve(_g: string, query: string) {
        const id = query.replace(/<@&|>/g, '');
        if (id === '99') return role('99', 11);
        if (id === '42') return role('42', 5);
        throw new Error('nope');
      },
    },
  });
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole add 123 🔥 <@&99>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /está acima do meu maior cargo/);
  assert.equal(fixture.transport.reactions.length, 0);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('a.reactionrole add aceita link de mensagem com canal embutido', async (t) => {
  const fixture = bot(baseResources());
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole add https://web.fluxer.app/channels/100/201/123456789012345678 🔥 <@&42>'), 'success');
  assert.deepEqual(fixture.transport.reactions, [{ channelID: '201', messageID: '123456789012345678', emoji: '🔥' }]);
  assert.deepEqual(await fixture.store.read((state) => state.variables[VAR]), {
    messages: {
      '123456789012345678': { channelId: '201', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });
});

test('a.reactionrole add aceita canal explícito e emoji custom animado', async (t) => {
  const fixture = bot(baseResources());
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole add <#201> 123 <a:party:42> <@&42>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /<a:party:42> agora entrega <@&42>/);
  assert.deepEqual(fixture.transport.reactions, [{ channelID: '201', messageID: '123', emoji: '<a:party:42>' }]);
  assert.deepEqual(await fixture.store.read((state) => state.variables[VAR]), {
    messages: {
      '123': { channelId: '201', entries: [{ emoji: 'a:party:42', roleId: '42' }] },
    },
  });
});

test('a.reactionrole add recusa shortcode e duplicidade', async (t) => {
  const fixture = bot(baseResources());
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.reactionrole add 123 :fire: <@&42>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Não reconheci esse emoji/);
  assert.equal(fixture.transport.reactions.length, 0);

  await seedConfig(fixture, {
    messages: {
      '123': { channelId: '200', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.reactionrole add 123 🔥 <@&42>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /já está configurada/);
  assert.equal(fixture.transport.reactions.length, 0);
});

test('a.reactionrole remover desfaz a ligação e tira só a reação do bot', async (t) => {
  const removed: string[] = [];
  const resources = baseResources();
  const fixture = bot({
    ...resources,
    messages: {
      ...resources.messages,
      async removeReaction(channelID: string, messageID: string, emojiKey: string, userID?: string) {
        removed.push(`${channelID}:${messageID}:${emojiKey}:${userID ?? 'me'}`);
      },
    },
  });
  t.after(clean(fixture));
  await seedConfig(fixture, {
    messages: {
      '123': { channelId: '201', entries: [{ emoji: '🔥', roleId: '42' }] },
    },
  });

  assert.equal(await fixture.send('a.reactionrole remover 123 🔥'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não entrega mais cargo/);
  assert.deepEqual(removed, ['201:123:🔥:me']);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('a.reactionrole limpar remove todas as ligações da mensagem', async (t) => {
  const removed: string[] = [];
  const resources = baseResources();
  const fixture = bot({
    ...resources,
    messages: {
      ...resources.messages,
      async removeReaction(channelID: string, messageID: string, emojiKey: string) {
        removed.push(`${channelID}:${messageID}:${emojiKey}`);
      },
    },
  });
  t.after(clean(fixture));
  await seedConfig(fixture, {
    messages: {
      '123': {
        channelId: '200',
        entries: [
          { emoji: '🔥', roleId: '42' },
          { emoji: '✅', roleId: '43' },
        ],
      },
    },
  });

  assert.equal(await fixture.send('a.reactionrole limpar 123'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Foram removidas \*\*2\*\* ligações/);
  assert.deepEqual(removed, ['200:123:🔥', '200:123:✅']);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('a.reactionrole listar mostra a mensagem configurada em embed', async (t) => {
  const fixture = bot();
  t.after(clean(fixture));
  const config: ReactionRoleConfig = {
    messages: {
      '123': {
        channelId: '200',
        entries: [
          { emoji: '🔥', roleId: '42' },
          { emoji: 'vip:55', roleId: '43' },
        ],
      },
    },
  };
  setGuildReactionRolesCache('100', config);

  assert.equal(await fixture.send('a.reactionrole listar'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.title, '<:teamfill:1570190682222505987> Reaction roles');
  assert.match(embed?.description ?? '', /\*\*Mensagem\*\*: `123`/);
  assert.match(embed?.fields?.[0]?.value ?? '', /🔥 → <@&42>/);
  assert.match(embed?.fields?.[0]?.value ?? '', /<:vip:55> → <@&43>/);
});
