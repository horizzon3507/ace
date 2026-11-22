import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import type { Payload } from 'yuzuha';
import logs from '../commands/logs.js';
import { emoji } from '../src/emoji.js';
import {
  bindGuildLogs,
  clearGuildLogsCache,
  guildLogsConfig,
  setGuildLogsCache,
} from '../src/guild-logs.js';
import {
  bindLogTransport,
  logChannelEvent,
  logGuildBan,
  logMemberJoin,
  logMemberLeave,
  logMemberUpdate,
  logMessageDelete,
  logMessageDeleteBulk,
  logMessageEdit,
  logModerationAction,
  logRoleEvent,
  logVoiceState,
  rememberMessageForLogs,
  resetGuildLogsRuntime,
} from '../src/guild-logs-engine.js';

const VAR = JSON.stringify(['guild', '100', 'logs']);

const channelResources: MockResourceOverrides = {
  channels: {
    async get(channelID: string) {
      if (channelID === '333333333333333333') {
        return {
          id: channelID,
          guildID: '100',
          name: 'call-geral',
          type: 2, // voz
          topic: null,
          nsfw: false,
          parentID: null,
          position: 0,
          slowmode: 0,
        };
      }
      return {
        id: channelID,
        guildID: '100',
        name: `canal-${channelID.slice(-2)}`,
        type: 0,
        topic: null,
        nsfw: false,
        parentID: null,
        position: 0,
        slowmode: 0,
      };
    },
  },
};

function makeBot(resources?: MockResourceOverrides) {
  const fixture = createTestBot({ prefix: 'a.', commands: [logs], emoji, resources });
  bindGuildLogs(fixture.store);
  return fixture;
}

const clean = (fixture: { destroy(): Promise<unknown> | unknown }) => () => {
  resetGuildLogsRuntime();
  clearGuildLogsCache();
  bindGuildLogs(undefined);
  return fixture.destroy();
};

test('a.logs exibe painel, define canal padrão, canais por categoria, toggles, ignorar, bots, testar e reset', async (t) => {
  const fixture = makeBot(channelResources);
  t.after(clean(fixture));

  // Painel inicial não configurado
  assert.equal(await fixture.send('a.logs'), 'success');
  const emptyCard = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(emptyCard?.description ?? '', /não configurado/);

  // Define canal padrão em um comando
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#111111111111111111>'), 'success');
  assert.deepEqual(await guildLogsConfig('100'), {
    enabled: true,
    channelId: '111111111111111111',
  });

  // Canal de voz é recusado como destino de logs
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#333333333333333333>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /canais de texto ou anúncios/);

  // Canal dedicado para moderação e desliga voz
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs moderacao <#222222222222222222>'), 'success');
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs voz off'), 'success');
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs ignorar <#444444444444444444>'), 'success');
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs bots on'), 'success');

  assert.deepEqual(await fixture.store.read((state) => state.variables[VAR]), {
    enabled: true,
    channelId: '111111111111111111',
    channels: { moderation: '222222222222222222' },
    disabled: ['voice'],
    ignoredChannels: ['444444444444444444'],
    ignoreBots: false,
  });

  // Painel atualizado reflete tudo
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs'), 'success');
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  const serialized = JSON.stringify(card);
  assert.match(serialized, /<#111111111111111111>/);
  assert.match(serialized, /<#222222222222222222> \(dedicado\)/);
  assert.match(serialized, /\*\*Voz\*\*: desligado/);
  assert.match(serialized, /<#444444444444444444>/);

  // Testar envia embed no canal de logs
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs testar'), 'success');
  const testSent = fixture.messages.find((m) => m.channelID === '222222222222222222');
  assert.ok(testSent, 'esperava mensagem de teste enviada no canal de logs');
  assert.match(testSent.payload.embeds?.[0]?.title ?? '', /Teste de logs/);

  // Off preserva config, reset remove tudo
  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs off'), 'success');
  assert.equal((await guildLogsConfig('100'))?.enabled, false);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs reset'), 'success');
  assert.equal(await guildLogsConfig('100'), undefined);
  assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
});

test('engine de logs registra mensagens (edit/delete/bulk), respeita anti-loop, canais ignorados e ignoreBots', async (t) => {
  const sent: { channelID: string; payload: Payload }[] = [];
  bindLogTransport({
    async send(channelID, payload) {
      sent.push({ channelID, payload });
    },
  });
  t.after(() => {
    resetGuildLogsRuntime();
    clearGuildLogsCache();
  });

  setGuildLogsCache('100', {
    enabled: true,
    channelId: '900000000000000001',
    ignoredChannels: ['900000000000000002'],
    ignoreBots: true,
  });

  // 1) Cacheia mensagem e loga edição
  rememberMessageForLogs({
    id: 'm1',
    guildId: '100',
    channelId: '500000000000000001',
    content: 'texto original',
    author: { id: 'u1', username: 'gabriel', bot: false },
  });
  assert.equal(
    await logMessageEdit(null, {
      id: 'm1',
      guildId: '100',
      channelId: '500000000000000001',
      content: 'texto editado @everyone',
      author: { id: 'u1', username: 'gabriel', bot: false },
    }),
    true,
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000001');
  assert.match(sent[0]!.payload.embeds?.[0]?.title ?? '', /Mensagem editada/);
  assert.equal(sent[0]!.payload.embeds?.[0]?.fields?.[0]?.value, 'texto original');
  assert.match(sent[0]!.payload.embeds?.[0]?.fields?.[1]?.value ?? '', /@\u200beveryone/);

  // 2) Edição sem mudança de conteúdo é ignorada
  assert.equal(
    await logMessageEdit(null, {
      id: 'm1',
      guildId: '100',
      channelId: '500000000000000001',
      content: 'texto editado @everyone',
      author: { id: 'u1', username: 'gabriel', bot: false },
    }),
    false,
  );

  // 3) Exclusão recupera snapshot em cache
  assert.equal(
    await logMessageDelete({
      id: 'm1',
      guildId: '100',
      channelId: '500000000000000001',
    }),
    true,
  );
  assert.equal(sent.length, 2);
  assert.match(sent[1]!.payload.embeds?.[0]?.title ?? '', /Mensagem apagada/);
  assert.match(sent[1]!.payload.embeds?.[0]?.fields?.[0]?.value ?? '', /texto editado/);

  // 4) Mensagem de bot é ignorada quando ignoreBots=true
  rememberMessageForLogs({
    id: 'm-bot',
    guildId: '100',
    channelId: '500000000000000001',
    content: 'sou bot',
    author: { id: 'b1', username: 'ace', bot: true },
  });
  assert.equal(await logMessageDelete({ id: 'm-bot', guildId: '100', channelId: '500000000000000001' }), false);

  // 5) Canal ignorado e próprio canal de log não geram evento (anti-loop)
  assert.equal(
    await logMessageDelete({ id: 'm-ign', guildId: '100', channelId: '900000000000000002', content: 'secreto' }),
    false,
  );
  assert.equal(
    await logMessageDelete({ id: 'm-self', guildId: '100', channelId: '900000000000000001', content: 'log' }),
    false,
  );

  // 6) Bulk delete lista quantidade e amostra
  rememberMessageForLogs({
    id: 'mb1',
    guildId: '100',
    channelId: '500000000000000001',
    content: 'flood 1',
    author: { id: 'u2', username: 'lucas', bot: false },
  });
  assert.equal(
    await logMessageDeleteBulk({ guildId: '100', channelId: '500000000000000001', ids: ['mb1', 'mb2'] }),
    true,
  );
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /\*\*2\*\* mensagem/);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.fields?.[0]?.value ?? '', /flood 1/);
});

test('engine de logs registra membros, moderação (com dedup de ban), servidor e voz nos canais certos', async (t) => {
  const sent: { channelID: string; payload: Payload }[] = [];
  bindLogTransport({
    async send(channelID, payload) {
      sent.push({ channelID, payload });
    },
  });
  t.after(() => {
    resetGuildLogsRuntime();
    clearGuildLogsCache();
  });

  setGuildLogsCache('100', {
    enabled: true,
    channelId: '800000000000000000',
    channels: {
      moderation: '800000000000000001',
      voice: '800000000000000002',
    },
  });

  // Membros: entrada, update (nick + cargo), saída
  assert.equal(await logMemberJoin({ guild: { id: '100' }, user: { id: 'u1', username: 'ana', bot: false } }), true);
  assert.equal(
    await logMemberUpdate(
      { guild: { id: '100' }, user: { id: 'u1', username: 'ana' }, nick: 'Ana', roles: ['10'] },
      { guild: { id: '100' }, user: { id: 'u1', username: 'ana' }, nick: 'Aninha', roles: ['10', '20'] },
    ),
    true,
  );
  assert.equal(
    await logMemberLeave({ guild: { id: '100' }, user: { id: 'u1', username: 'ana' }, roles: ['20'] }),
    true,
  );
  assert.equal(sent.length, 3);
  assert.equal(sent[0]!.channelID, '800000000000000000');
  assert.match(sent[1]!.payload.embeds?.[0]?.description ?? '', /Aninha/);
  assert.match(sent[1]!.payload.embeds?.[0]?.description ?? '', /<@&20>/);

  // Moderação via comando Ace + dedup no GuildBanAdd imediatamente depois
  assert.equal(
    await logModerationAction({
      guildId: '100',
      action: 'ban',
      moderatorId: 'mod1',
      moderatorName: 'Gabriel',
      targetId: 'u9',
      targetLabel: 'Spammer',
      reason: 'flood',
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '800000000000000001');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /flood/);

  // Evento do gateway para o mesmo ban não duplica
  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u9', username: 'Spammer' } }, 'ban'), false);
  // Ban manual (outro usuário) passa normalmente
  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u10', username: 'Outro' }, reason: 'regra 1' }, 'ban'), true);

  // Servidor: canal + cargo
  assert.equal(await logChannelEvent('create', { id: 'c1', guildId: '100', name: 'avisos' }), true);
  assert.equal(
    await logRoleEvent('update', {
      oldRole: { id: 'r1', guildId: '100', name: 'VIP', color: 0x111111 },
      role: { id: 'r1', guildId: '100', name: 'Super VIP', color: 0xff0000 },
    }),
    true,
  );

  // Voz: entrar -> trocar -> sair (vai pro canal dedicado de voz)
  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: 'v1' }), true);
  assert.equal(sent.at(-1)?.channelID, '800000000000000002');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Entrou em canal de voz/);

  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: 'v2' }), true);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Trocou de canal de voz/);

  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: null }), true);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Saiu de canal de voz/);
});
