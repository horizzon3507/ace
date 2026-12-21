import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import { brand } from '../src/brand.js';
import { emoji } from '../src/emoji.js';
import { prefix } from '../src/prefix.js';
import ping from '../commands/ping.js';
import uptime from '../commands/uptime.js';
import setprefix from '../commands/setprefix.js';
import ajuda from '../commands/ajuda.js';
import guildicon from '../commands/guildicon.js';
import avatar from '../commands/avatar.js';
import userbanner from '../commands/userbanner.js';
import guildbanner from '../commands/guildbanner.js';
import kick from '../commands/kick.js';
import ban from '../commands/ban.js';
import userinfo from '../commands/userinfo.js';
import guildinfo from '../commands/guildinfo.js';
import clear from '../commands/clear.js';
import purge from '../commands/purge.js';
import timeout from '../commands/timeout.js';
import unban from '../commands/unban.js';
import lock from '../commands/lock.js';
import unlock from '../commands/unlock.js';
import softban from '../commands/softban.js';
import emojidump from '../commands/emojidump.js';
import emojilist from '../commands/emojilist.js';
import iddrop from '../commands/iddrop.js';
import stickerdump from '../commands/stickerdump.js';
import changelog from '../commands/changelog.js';
import novato from '../commands/novato.js';
import privateCmd from '../commands/private.js';
import unprivateCmd from '../commands/unprivate.js';
import descriptionCmd from '../commands/description.js';

const commands = [ping, uptime, setprefix, ajuda, guildicon, avatar, userbanner, guildbanner, kick, ban, userinfo, guildinfo, clear, purge, timeout, unban];

function bot(resources?: MockResourceOverrides) {
  return createTestBot({ prefix: 'a.', commands, emoji, resources });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('PREFIX define o prefixo e cai em a. quando falta', (t) => {
  const previous = process.env.PREFIX;
  t.after(() => { previous === undefined ? delete process.env.PREFIX : process.env.PREFIX = previous; });
  delete process.env.PREFIX;
  assert.equal(prefix(), 'a.');
  process.env.PREFIX = '  zz.  ';
  assert.equal(prefix(), 'zz.');
  process.env.PREFIX = '   ';
  assert.equal(prefix(), 'a.');
  process.env.PREFIX = 'a b';
  assert.equal(prefix(), 'a.');
});

test('ping responde a latência', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.ping'), 'success');
  const message = fixture.messages.at(-1)?.payload;
  assert.equal(message?.embeds, undefined);
  assert.equal(message?.content, '<:globefill:1566571242956263426> Pong! A minha conexão com este servidor está **incrível** (12ms)...');
});

test('ping sem amostra avisa em vez de inventar latência', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());
  fixture.transport.ping = -1;

  assert.equal(await fixture.send('a.ping'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /sem amostras de latência/);
});

test('ping degrada a qualificação conforme a latência sobe', async (t) => {
  for (const [ping, status] of [[40, 'incrível'], [100, 'normal'], [200, 'razoável'], [400, 'péssima']] as const) {
    const fixture = bot();
    t.after(() => fixture.destroy());
    fixture.transport.ping = ping;
    assert.equal(await fixture.send('a.ping'), 'success');
    assert.match(fixture.messages.at(-1)?.payload.content ?? '', new RegExp(`está \\*\\*${status}\\*\\* \\(${ping}ms\\)`));
  }
});

test('mensagem sem o prefixo é ignorada', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('!ping'), 'ignored');
  assert.equal(fixture.messages.length, 0);
});

test('ajuda pagina as categorias com uma página cada', async (t) => {
  const queue: string[] = [];
  const waiters: (() => void)[] = [];
  const push = (emoji: string) => { queue.push(emoji); waiters.shift()?.(); };
  const fixture = bot({
    collectors: {
      awaitReaction: async () => {
        while (queue.length === 0) await new Promise<void>((resolve) => waiters.push(resolve));
        return { userID: 'u1', emoji: queue.shift()!, messageID: '1' };
      },
    },
    messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.ajuda'), 'success');
  const home = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(home?.title, '<:home4fill:1570905409848344576> Ace');
  assert.match(home?.description ?? '', /^Heey, eu me chamo Ace!/);
  assert.match(home?.description ?? '', /capacidades agênticas/);
  assert.match(home?.description ?? '', /inteligência artificial/);
  assert.doesNotMatch(home?.description ?? '', /<:dot:/);
  assert.deepEqual(home?.fields?.map((field) => field.name), ['Prefixo', 'Comandos', 'Versão', 'Sistemas']);
  assert.equal(home?.fields?.slice(0, 3)?.every((field) => field.inline === true), true);
  assert.equal(home?.fields?.[0]?.value, 'a.');
  assert.equal(home?.fields?.[1]?.value, String(fixture.bot.listCommands().filter((command) => !command.hidden).length));
  assert.equal(home?.fields?.[2]?.value, '1.0 (Alpha)');
  for (const field of home?.fields ?? []) assert.doesNotMatch(field.name, /<:/);
  assert.equal(home?.footer?.text, 'Página 1 de 5 — Sobre mim');
  assert.deepEqual(fixture.transport.reactions.map((reaction) => reaction.emoji), [
    '<:arrowrightfill:1566639126151700482>',
  ]);

  push('arrowrightfill');
  await flush();
  const page1 = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page1?.title, '<:userforbidfill:1566644852504932352> Moderação');
  assert.equal(page1?.description, undefined);
  assert.equal(page1?.footer?.text, 'Página 2 de 5 — Confira meus comandos');

  push('arrowrightfill');
  await flush();
  const page2 = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page2?.title, `${emoji.shield} Configuração`);
  assert.equal(page2?.description, undefined);
  assert.equal(page2?.footer?.text, 'Página 3 de 5 — Confira meus comandos');

  push('arrowrightfill');
  await flush();
  const page3 = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page3?.title, '<:information2fill:1566640356991184896> Informações');
  assert.equal(page3?.description, undefined);
  assert.equal(page3?.footer?.text, 'Página 4 de 5 — Confira meus comandos');

  push('arrowrightfill');
  await flush();
  const page4 = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page4?.title, '<:globefill:1566571242956263426> Utilidades');
  assert.equal(page4?.footer?.text, 'Página 5 de 5 — Confira meus comandos');

  const listed = [page1, page2, page3, page4].flatMap((page) =>
    (page?.fields ?? []).map((field) => /`a\.(\w+)`$/.exec(field.name)?.[1] ?? ''));
  for (const command of fixture.bot.listCommands().filter((item) => !item.hidden)) {
    const count = listed.filter((name) => name === command.name).length;
    assert.equal(count, 1, `ajuda listou ${command.name} ${count}x`);
  }
  for (const field of [page1, page2, page3, page4].flatMap((page) => page?.fields ?? [])) {
    assert.equal(field.inline, true);
    assert.ok(field.value, 'ajuda listou comando sem descrição');
  }
  const reacted = fixture.transport.reactions.map((reaction) => reaction.emoji);
  assert.ok(reacted.includes('<:arrowrightfill:1566639126151700482>'));
  assert.ok(!reacted.includes('<:home4fill:1570905409848344576>'));
  assert.doesNotMatch(listed.join(' '), /hello/);
  assert.deepEqual(fixture.errors, []);
});

const idlePaginator = {
  collectors: { awaitReaction: async () => null },
  messages: { removeReaction: async () => undefined, clearReactions: async () => undefined },
};

test('ajuda apresenta Sistemas como exclusivos do painel', async t => {
  const fixture = createTestBot({ prefix: 'a.', commands, emoji, resources: idlePaginator });
  t.after(() => fixture.destroy());
  await fixture.send('a.ajuda');
  const systems = fixture.messages.at(-1)?.payload.embeds?.[0]?.fields?.find(field => field.name === 'Sistemas');
  assert.match(systems?.value ?? '', /Métricas/);
  assert.match(systems?.value ?? '', /cargos por atividade.*apenas no .*dashboard/i);
});

test('ajuda agrupa os comandos de canal na categoria Servidor', async (t) => {
  const fixture = createTestBot({
    prefix: 'a.', commands: [privateCmd, unprivateCmd, descriptionCmd, ajuda], emoji, resources: idlePaginator,
  });
  t.after(() => fixture.destroy());
  await fixture.send('a.ajuda 2');
  const page = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(page?.title, `${emoji.settings} Servidor`);
  assert.deepEqual(page?.fields?.map(field => field.name), [
    `${emoji.lock} \`a.private\``,
    `${emoji.unlock} \`a.unprivate\``,
    `${emoji.stickyNote} \`a.description\``,
  ]);
});

test('ajuda abre direto na página pedida', async (t) => {
  const fixture = bot(idlePaginator);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.ajuda 3'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.title, `${emoji.shield} Configuração`);
  assert.equal(embed?.footer?.text, 'Página 3 de 5 — Confira meus comandos');
  assert.deepEqual(fixture.transport.reactions.map((reaction) => reaction.emoji), [
    '<:arrowleftfill:1566639260100997120>',
    '<:arrowrightfill:1566639126151700482>',
  ]);
  assert.deepEqual(fixture.errors, []);
});

test('ajuda na última página não arma a seta de avançar', async (t) => {
  const fixture = bot(idlePaginator);
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.ajuda 5'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.title, '<:globefill:1566571242956263426> Utilidades');
  assert.equal(embed?.footer?.text, 'Página 5 de 5 — Confira meus comandos');
  assert.deepEqual(fixture.transport.reactions.map((reaction) => reaction.emoji), [
    '<:arrowleftfill:1566639260100997120>',
  ]);
});

test('ajuda recusa página fora do intervalo', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());

  for (const arg of ['0', '6', 'abc']) {
    fixture.clock.advance(3_000);
    assert.equal(await fixture.send(`a.ajuda ${arg}`), 'success');
    const content = fixture.messages.at(-1)?.payload.content ?? '';
    assert.match(content, /Essa página não existe! O ajuda vai de 1 a 5/, `a.ajuda ${arg}`);
  }
});

test('guildicon exibe o ícone do servidor', async (t) => {
  const fixture = bot({
    users: {
      async guild(guildID: string) {
        return {
          id: guildID,
          name: 'Comunidade Fluxer',
          ownerID: '1',
          iconURL: 'https://cdn.fluxer.app/icons/server.png',
          bannerURL: null,
          memberCount: 100,
          createdTimestamp: 0,
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.guildicon'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.color, brand.primary);
  assert.equal(embed?.author?.name, 'Ícone de Comunidade Fluxer');
  assert.equal(embed?.author?.iconURL, 'https://cdn.fluxer.app/icons/server.png');
  assert.equal(embed?.image?.url, 'https://cdn.fluxer.app/icons/server.png?size=4096');
});

test('os examples do metadata nunca levam prefixo', () => {
  const all = [ajuda, ping, uptime, setprefix, guildicon, avatar, userbanner, guildbanner,
    kick, ban, userinfo, guildinfo, clear, purge, timeout, unban,
    lock, unlock, softban, emojidump, emojilist, iddrop, stickerdump, changelog, novato,
    privateCmd, unprivateCmd, descriptionCmd];
  for (const command of all) {
    for (const ex of command.examples ?? []) {
      assert.doesNotMatch(ex, /^a\./, `${command.name}: exemplo ${ex} ainda leva prefixo`);
    }
  }
});

test('guildavatar segue como alias de guildicon', async (t) => {
  const fixture = bot({
    users: {
      async guild(guildID: string) {
        return {
          id: guildID,
          name: 'Sem Imagem',
          ownerID: '1',
          iconURL: null,
          bannerURL: null,
          memberCount: 5,
          createdTimestamp: 0,
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.guildavatar'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não possui um ícone configurado/);
});

test('guildbanner exibe o banner sem ícone no author', async (t) => {
  const fixture = bot({
    users: {
      async guild(guildID: string) {
        return {
          id: guildID,
          name: 'Comunidade Fluxer',
          ownerID: '1',
          iconURL: 'https://cdn.fluxer.app/icons/server.png',
          bannerURL: 'https://cdn.fluxer.app/banners/server.png',
          memberCount: 5,
          createdTimestamp: 0,
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.guildbanner'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.author?.name, 'Banner de Comunidade Fluxer');
  assert.equal(embed?.author?.iconURL, undefined);
  assert.equal(embed?.image?.url, 'https://cdn.fluxer.app/banners/server.png?size=4096');
});

const glacial = {
  id: '2',
  username: 'glacial',
  displayName: 'Glacial',
  bot: false,
  avatarURL: null,
  bannerURL: null,
  createdTimestamp: 0,
  nickname: 'Glacial',
  joinedTimestamp: 0,
  roles: [] as string[],
  permissions: '0',
  timedOutUntil: null,
};

test('kick expulsa por menção e mostra motivo e ID', async (t) => {
  const fixture = bot({
    users: {
      async member() {
        return glacial;
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.kick <@2> spam'), 'success');
  const content = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /<:logoutboxfill:1566645144776605696> \*\*Glacial\*\* foi expulso do servidor\./);
  assert.match(content, /-# ╰ Motivo: spam \| ID: 2$/);
  assert.equal(fixture.transport.actions.at(-1)?.action, 'kick');
  assert.equal(fixture.transport.actions.at(-1)?.targetID, '2');
});

test('ban resolve glacial#0001 e mostra motivo e ID', async (t) => {
  const fixture = bot({
    users: {
      async searchMembers() {
        return {
          members: [{ userID: '2', username: 'glacial', displayName: 'Glacial', nickname: null }],
          total: 1,
          hasMore: false,
          indexing: false,
        };
      },
      async member() {
        return glacial;
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.ban glacial#0001 spam'), 'success');
  const content = fixture.messages.at(-1)?.payload.content ?? '';
  assert.match(content, /<:userforbidfill:1566644852504932352> \*\*Glacial\*\* foi banido do servidor\./);
  assert.match(content, /-# ╰ Motivo: spam \| ID: 2$/);
  assert.equal(fixture.transport.actions.at(-1)?.action, 'ban');
  assert.equal(fixture.transport.actions.at(-1)?.targetID, '2');
  assert.equal(fixture.transport.actions.at(-1)?.reason, 'spam');
});

const animatedMember = (id: string) => ({
  id,
  username: 'glacial',
  displayName: 'Glacial',
  bot: false,
  avatarURL: `https://cdn.fluxer.app/avatars/${id}/a_ab12.png?size=1024`,
  bannerURL: null,
  createdTimestamp: 0,
  nickname: 'Glacial',
  joinedTimestamp: 0,
  roles: [] as string[],
  permissions: '0',
  timedOutUntil: null,
});

test('avatar sem argumento mostra o autor e anima asset a_', async (t) => {
  const fixture = bot({
    users: {
      async member(_guildID: string, userID: string) {
        return animatedMember(userID);
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.avatar'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.image?.url, 'https://cdn.fluxer.app/avatars/1/a_ab12.gif?size=4096');
  assert.equal(embed?.author?.name, 'Avatar de Glacial');
  assert.equal(embed?.thumbnail, undefined);
  assert.deepEqual(fixture.errors, []);
});

test('avatar resolve membro por nome no servidor', async (t) => {
  const fixture = bot({
    users: {
      async searchMembers() {
        return {
          members: [{ userID: '2', username: 'glacial', displayName: 'Glacial', nickname: null }],
          total: 1,
          hasMore: false,
          indexing: false,
        };
      },
      async member(_guildID: string, userID: string) {
        return animatedMember(userID);
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.avatar glacial'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.image?.url, 'https://cdn.fluxer.app/avatars/2/a_ab12.gif?size=4096');
});

test('avatar avisa quando falta imagem', async (t) => {
  const fixture = bot({
    users: {
      async member(_guildID: string, userID: string) {
        return { ...animatedMember(userID), avatarURL: null };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.avatar'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não possui um avatar configurado/);
});

test('avatar na DM pede menção ou ID', async (t) => {
  const fixture = bot();
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.avatar alguém', { guildID: '' }), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /Por favor, me informe o usuário por menção/);
});

const bannerProfile = (bannerURL: string | null) => ({
  pronouns: null, bio: null, banner: null, bannerURL,
  accentColor: null, bannerColor: null, theme: null, mutualGuildIDs: [], connectedAccounts: [],
});

test('userbanner usa o banner global mesmo quando o serverProfile aponta para a rota de servidor', async (t) => {
  const fixture = bot({
    users: {
      async profile(userID: string) {
        return {
          user: animatedMember(userID),
          member: animatedMember(userID),
          globalProfile: bannerProfile(`https://fluxerusercontent.com/banners/${userID}/a_b456.gif`),
          serverProfile: bannerProfile(`https://fluxerusercontent.com/guilds/100/users/${userID}/banners/a_b456.gif`),
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.userbanner'), 'success');
  const embed = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.equal(embed?.image?.url, 'https://fluxerusercontent.com/banners/1/a_b456.gif?size=4096');
  assert.equal(embed?.author?.name, 'Banner de Glacial');
});

test('userbanner prefere o banner de servidor do membro', async (t) => {
  const member = (id: string) => ({
    ...animatedMember(id),
    banner: 'srv1',
    bannerURL: `https://fluxerusercontent.com/guilds/100/users/${id}/banners/srv1.png`,
  });
  const fixture = bot({
    users: {
      async profile(userID: string) {
        return {
          user: animatedMember(userID),
          member: member(userID),
          globalProfile: bannerProfile(`https://fluxerusercontent.com/banners/${userID}/a_b456.gif`),
          serverProfile: null,
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.userbanner'), 'success');
  assert.equal(
    fixture.messages.at(-1)?.payload.embeds?.[0]?.image?.url,
    'https://fluxerusercontent.com/guilds/100/users/1/banners/srv1.png?size=4096',
  );
});

test('userbanner cai para o membro quando o perfil falha', async (t) => {
  const fixture = bot({
    users: {
      async profile() {
        throw Object.assign(new Error('perfil indisponível'), { status: 403 });
      },
      async member(_guildID: string, userID: string) {
        return { ...animatedMember(userID), bannerURL: `https://fluxerusercontent.com/banners/${userID}/b1.png` };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.userbanner'), 'success');
  assert.equal(fixture.messages.at(-1)?.payload.embeds?.[0]?.image?.url, 'https://fluxerusercontent.com/banners/1/b1.png?size=4096');
});

test('userbanner avisa quando falta banner', async (t) => {
  const fixture = bot({
    users: {
      async profile(userID: string) {
        return {
          user: animatedMember(userID),
          member: animatedMember(userID),
          globalProfile: bannerProfile(null),
          serverProfile: bannerProfile(null),
        };
      },
    },
  });
  t.after(() => fixture.destroy());

  assert.equal(await fixture.send('a.userbanner'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não possui um banner configurado/);
});


test('todos os metadados de comandos estao congelados', () => {
  const all = [ajuda, ping, uptime, setprefix, guildicon, avatar, userbanner, guildbanner,
    kick, ban, userinfo, guildinfo, clear, purge, timeout, unban,
    lock, unlock, softban, emojidump, emojilist, iddrop, stickerdump, changelog, novato,
    privateCmd, unprivateCmd, descriptionCmd];
  for (const command of all) {
    if (command.aliases) assert.equal(Object.isFrozen(command.aliases), true, `${command.name}.aliases`);
    if (command.examples) assert.equal(Object.isFrozen(command.examples), true, `${command.name}.examples`);
    if (command.permissions) assert.equal(Object.isFrozen(command.permissions), true, `${command.name}.permissions`);
    if (command.botPermissions) assert.equal(Object.isFrozen(command.botPermissions), true, `${command.name}.botPermissions`);
    if (command.checks) assert.equal(Object.isFrozen(command.checks), true, `${command.name}.checks`);
  }
});
