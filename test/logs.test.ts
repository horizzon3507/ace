import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestBot, type MockResourceOverrides } from 'yuzuha/testing';
import type { Payload } from 'yuzuha';
import logs from '../commands/logs.js';
import { emoji } from '../src/emoji.js';
import { handleAuditLogEntry } from '../src/guild-logs-audit.js';
import { flushPendingFusion } from '../src/guild-logs-fusion.js';
import {
  bindGuildLogs,
  clearGuildLogsCache,
  guildLogsConfig,
  setGuildLogsCache,
} from '../src/guild-logs.js';
import {
  bindLogTransport,
  logChannelEvent,
  logChannelPinsUpdate,
  logEmojisUpdate,
  logGuildBan,
  logGuildUpdate,
  logInviteCreate,
  logInviteDelete,
  logMemberJoin,
  logMemberLeave,
  logMemberUpdate,
  logMessageDelete,
  logMessageDeleteBulk,
  logMessageEdit,
  logModerationAction,
  logRoleEvent,
  logStickersUpdate,
  logVoiceState,
  logWebhooksUpdate,
  rememberMessageForLogs,
  resetGuildLogsRuntime,
} from '../src/guild-logs-engine.js';
import { setGuildBetaCache } from '../src/guild-beta.js';

const VAR = JSON.stringify(['guild', '100', 'logs']);

const channelResources: MockResourceOverrides = {
  channels: {
    async get(channelID: string) {
      if (channelID === '333333333333333333') {
        return {
          id: channelID,
          guildID: '100',
          name: 'call-geral',
          type: 2,
          topic: null,
          nsfw: false,
          parentID: null,
          position: 0,
          slowmode: 0,
        };
      }
      if (channelID === '555555555555555555') {
        return {
          id: channelID,
          guildID: '100',
          name: 'fórum',
          type: 15,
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
  setGuildBetaCache('100', true);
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

test('a.logs não encaminha registros para canais inacessíveis ou de outro servidor', async (t) => {
  const fixture = makeBot({
    channels: {
      async get(id) {
        if (id === '9') throw new Error('inacessível');
        return { ...await channelResources.channels!.get!(id), guildID: '101' };
      },
    },
  });
  t.after(clean(fixture));

  for (const input of ['a.logs <#9>', 'a.logs mensagens <#8>']) {
    assert.equal(await fixture.send(input), 'success');
    assert.match(fixture.messages.at(-1)?.payload.content ?? '', /não encontrei o canal/);
    assert.equal(await fixture.store.read((state) => state.variables[VAR]), undefined);
    await fixture.tick(3_100);
  }
});

test('a.logs exibe painel, define canal padrão, canais por categoria, toggles, ignorar, bots, testar e reset', async (t) => {
  const fixture = makeBot(channelResources);
  t.after(clean(fixture));

  assert.equal(await fixture.send('a.logs'), 'success');
  const emptyCard = fixture.messages.at(-1)?.payload.embeds?.[0];
  assert.match(emptyCard?.description ?? '', /não configurado/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#111111111111111111>'), 'success');
  assert.deepEqual(await guildLogsConfig('100'), {
    enabled: true,
    channelId: '111111111111111111',
  });

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#333333333333333333>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /definido para <#333333333333333333>/);
  assert.deepEqual(await guildLogsConfig('100'), {
    enabled: true,
    channelId: '333333333333333333',
  });

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#555555555555555555>'), 'success');
  assert.match(fixture.messages.at(-1)?.payload.content ?? '', /canais de texto, anúncios ou de voz/);
  assert.equal((await guildLogsConfig('100'))?.channelId, '333333333333333333');

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs <#111111111111111111>'), 'success');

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

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs'), 'success');
  const card = fixture.messages.at(-1)?.payload.embeds?.[0];
  const serialized = JSON.stringify(card);
  assert.match(serialized, /<#111111111111111111>/);
  assert.match(serialized, /<#222222222222222222> \(dedicado\)/);
  assert.match(serialized, /\*\*Voz\*\*: desligado/);
  assert.match(serialized, /<#444444444444444444>/);

  await fixture.tick(3_100);
  assert.equal(await fixture.send('a.logs testar'), 'success');
  const testSent = fixture.messages.find((m) => m.channelID === '222222222222222222');
  assert.ok(testSent, 'esperava mensagem de teste enviada no canal de logs');
  assert.match(testSent.payload.embeds?.[0]?.title ?? '', /Teste de logs/);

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

  rememberMessageForLogs({
    id: 'm-bot',
    guildId: '100',
    channelId: '500000000000000001',
    content: 'sou bot',
    author: { id: 'b1', username: 'ace', bot: true },
  });
  assert.equal(await logMessageDelete({ id: 'm-bot', guildId: '100', channelId: '500000000000000001' }), false);

  assert.equal(
    await logMessageDelete({ id: 'm-ign', guildId: '100', channelId: '900000000000000002', content: 'secreto' }),
    false,
  );
  assert.equal(
    await logMessageDelete({ id: 'm-self', guildId: '100', channelId: '900000000000000001', content: 'log' }),
    false,
  );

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
  await flushPendingFusion();
  assert.equal(sent.length, 3);
  assert.equal(sent[0]!.channelID, '800000000000000000');
  assert.match(sent[1]!.payload.embeds?.[0]?.description ?? '', /Aninha/);
  assert.match(sent[1]!.payload.embeds?.[0]?.description ?? '', /<@&20>/);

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

  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u9', username: 'Spammer' } }, 'ban'), false);
  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u10', username: 'Outro' }, reason: 'regra 1' }, 'ban'), true);

  assert.equal(await logChannelEvent('create', { id: 'c1', guildId: '100', name: 'avisos' }), true);
  assert.equal(
    await logRoleEvent('update', {
      oldRole: { id: 'r1', guildId: '100', name: 'VIP', color: 0x111111 },
      role: { id: 'r1', guildId: '100', name: 'Super VIP', color: 0xff0000 },
    }),
    true,
  );

  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: 'v1' }), true);
  assert.equal(sent.at(-1)?.channelID, '800000000000000002');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Entrou em canal de voz/);

  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: 'v2' }), true);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Trocou de canal de voz/);

  assert.equal(await logVoiceState({ guild_id: '100', user_id: 'u5', channel_id: null }), true);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Saiu de canal de voz/);
});

test('engine de logs onda 1: diffs completos, timeout, voz, convites, emojis, servidor, threads, pins e webhooks', async (t) => {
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
    channelId: '700000000000000000',
    channels: {
      server: '700000000000000003',
      messages: '700000000000000002',
      voice: '700000000000000001',
    },
  });

  assert.equal(
    await logChannelEvent(
      'update',
      {
        id: 'c1',
        guildId: '100',
        name: 'geral',
        type: 0,
        topic: null,
        rateLimitPerUser: 0,
        nsfw: false,
        parentId: null,
        position: 0,
      },
      {
        id: 'c1',
        guildId: '100',
        name: 'geral',
        type: 0,
        topic: null,
        rateLimitPerUser: 10,
        nsfw: true,
        parentId: 'cat1',
        position: 2,
      },
    ),
    true,
  );
  await flushPendingFusion();
  let desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.equal(sent.at(-1)?.channelID, '700000000000000003');
  assert.match(desc, /Modo lento.*desativado.*10s/);
  assert.match(desc, /NSFW.*não.*sim/);
  assert.match(desc, /Categoria.*<#cat1>/);
  assert.match(desc, /Posição.*0.*2/);

  const permsOld = String((1n << 11n) | (1n << 6n));
  const permsNew = String((1n << 11n) | (1n << 13n));
  assert.equal(
    await logRoleEvent('update', {
      oldRole: {
        id: 'r1',
        guildId: '100',
        name: 'Membro',
        color: 0,
        permissions: permsOld,
        hoist: false,
        mentionable: false,
        position: 1,
      },
      role: {
        id: 'r1',
        guildId: '100',
        name: 'Membro',
        color: 0,
        permissions: permsNew,
        hoist: true,
        mentionable: true,
        position: 3,
      },
    }),
    true,
  );
  await flushPendingFusion();
  desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.match(desc, /Permissões adicionadas.*Gerenciar mensagens/);
  assert.match(desc, /Permissões removidas.*Adicionar reações/);
  assert.match(desc, /Exibido separadamente.*não.*sim/);
  assert.match(desc, /Mencionável.*não.*sim/);
  assert.match(desc, /Posição.*1.*3/);

  assert.equal(
    await logRoleEvent('update', {
      oldRole: { id: 'r2', guildId: '100', name: 'Mod', color: 0, permissions: { bitfield: 0n } },
      role: { id: 'r2', guildId: '100', name: 'Mod', color: 0, permissions: { bitfield: 1n << 40n } },
    }),
    true,
  );
  await flushPendingFusion();
  assert.match(
    sent.at(-1)?.payload.embeds?.[0]?.description ?? '',
    /Permissões adicionadas.*Moderar membros/,
  );

  const future = new Date(Date.now() + 60 * 60 * 1000);
  assert.equal(
    await logMemberUpdate(
      {
        guild: { id: '100' },
        user: { id: 'u1', username: 'ana' },
        nick: null,
        roles: [],
        communicationDisabledUntil: null,
      },
      {
        guild: { id: '100' },
        user: { id: 'u1', username: 'ana' },
        nick: null,
        roles: [],
        communicationDisabledUntil: future,
      },
    ),
    true,
  );
  desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.match(desc, /Timeout aplicado/);
  assert.match(desc, /1 hora/);
  assert.equal(
    await logMemberUpdate(
      {
        guild: { id: '100' },
        user: { id: 'u1', username: 'ana' },
        nick: null,
        roles: [],
        communicationDisabledUntil: future,
      },
      {
        guild: { id: '100' },
        user: { id: 'u1', username: 'ana' },
        nick: null,
        roles: [],
        communicationDisabledUntil: null,
      },
    ),
    true,
  );
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /Timeout removido/);

  assert.equal(
    await logVoiceState({ guild_id: '100', user_id: 'u6', channel_id: 'v1', self_mute: false, self_stream: false }),
    true,
  );
  const afterJoin = sent.length;
  assert.equal(
    await logVoiceState({ guild_id: '100', user_id: 'u6', channel_id: 'v1', self_mute: false, self_stream: false }),
    false,
  );
  assert.equal(sent.length, afterJoin);
  assert.equal(
    await logVoiceState({ guild_id: '100', user_id: 'u6', channel_id: 'v1', self_mute: true, self_stream: false }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '700000000000000001');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /silenciou-se/);
  const afterMute = sent.length;
  assert.equal(
    await logVoiceState({ guild_id: '100', user_id: 'u6', channel_id: 'v1', self_mute: true, self_stream: false }),
    false,
  );
  assert.equal(sent.length, afterMute);
  assert.equal(
    await logVoiceState({ guild_id: '100', user_id: 'u6', channel_id: 'v1', self_mute: true, self_stream: true }),
    true,
  );
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /iniciou transmissão/i);

  assert.equal(
    await logInviteCreate({
      code: 'abc123',
      guildSnapshot: { id: '100' },
      channelSnapshot: { id: 'c9' },
      inviter: { id: 'u1', username: 'ana' },
      maxUses: 5,
      maxAge: 3600,
      temporary: true,
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '700000000000000003');
  desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Convite criado/);
  assert.match(desc, /abc123/);
  assert.match(desc, /<#c9>/);
  assert.match(desc, /ana/);
  assert.match(desc, /1h/);
  assert.equal(await logInviteDelete({ code: 'abc123', guildId: '100', channelId: 'c9' }), true);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Convite removido/);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /abc123/);

  const beforeEmoji = sent.length;
  assert.equal(
    await logEmojisUpdate({
      guildId: '100',
      emojis: [
        { id: 'e1', name: 'feliz' },
        { id: 'e2', name: 'triste' },
      ],
    }),
    false,
  );
  assert.equal(sent.length, beforeEmoji);
  assert.equal(
    await logEmojisUpdate({
      guildId: '100',
      emojis: [
        { id: 'e1', name: 'muito_feliz' },
        { id: 'e3', name: 'novo' },
      ],
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '700000000000000003');
  desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.match(desc, /Emojis adicionados.*novo/);
  assert.match(desc, /Emojis removidos.*triste/);
  assert.match(desc, /Emojis renomeados.*feliz.*muito_feliz/);

  assert.equal(await logStickersUpdate({ guildId: '100', stickers: [{ id: 's1', name: 'gato' }] }), false);
  assert.equal(
    await logStickersUpdate({
      guildId: '100',
      stickers: [
        { id: 's1', name: 'gato' },
        { id: 's2', name: 'cachorro' },
      ],
    }),
    true,
  );
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /Figurinhas adicionadas.*cachorro/);

  assert.equal(
    await logGuildUpdate(
      { id: '100', name: 'Ace', icon: null, afkTimeout: 300, systemChannelId: null },
      { id: '100', name: 'Ace Nova', icon: 'iconhash', afkTimeout: 600, systemChannelId: 'c5' },
    ),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '700000000000000003');
  desc = sent.at(-1)?.payload.embeds?.[0]?.description ?? '';
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Servidor atualizado/);
  assert.match(desc, /Nome.*Ace.*Ace Nova/);
  assert.match(desc, /Ícone.*definido/);
  assert.match(desc, /Tempo AFK.*5min.*10min/);
  assert.match(desc, /Canal de sistema.*<#c5>/);

  assert.equal(await logChannelEvent('create', { id: 't1', guildId: '100', name: 'discussão', type: 11 }), true);
  await flushPendingFusion();
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Thread criada/);
  assert.equal(
    await logChannelEvent(
      'update',
      { id: 't1', guildId: '100', name: 'discussão', type: 11 },
      { id: 't1', guildId: '100', name: 'assunto', type: 11 },
    ),
    true,
  );
  await flushPendingFusion();
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Thread atualizada/);
  assert.equal(await logChannelEvent('delete', { id: 't1', guildId: '100', name: 'assunto', type: 11 }), true);
  await flushPendingFusion();
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Thread removida/);

  assert.equal(
    await logChannelPinsUpdate({ guildId: '100', channelId: 'c7', lastPinTimestamp: '2026-01-01T00:00:00.000Z' }),
    true,
  );
  await flushPendingFusion();
  assert.equal(sent.at(-1)?.channelID, '700000000000000002');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Mensagens fixadas atualizadas/);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /<#c7>/);

  assert.equal(await logWebhooksUpdate({ guildId: '100', channelId: 'c7' }), true);
  await flushPendingFusion();
  assert.equal(sent.at(-1)?.channelID, '700000000000000003');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.title ?? '', /Webhooks do canal atualizados/);
});

function bindAuditTestTransport(t: { after(fn: () => unknown): void }): { channelID: string; payload: Payload }[] {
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
    channelId: '900000000000000000',
    channels: {
      moderation: '900000000000000001',
      members: '900000000000000002',
      messages: '900000000000000003',
      server: '900000000000000004',
    },
  });
  return sent;
}

test('edições parciais seguidas de exclusão preservam conteúdo e anexos sem recriar a mensagem', async (t) => {
  const sent = bindAuditTestTransport(t);
  rememberMessageForLogs({
    id: 'm', guildId: '100', channelId: '11', content: 'primeira',
    author: { id: '2', username: 'Ana' }, attachments: [{ filename: 'comprovante.txt' }],
  });
  await Promise.all([
    logMessageEdit(null, { id: 'm', content: 'segunda' }),
    logMessageEdit(null, { id: 'm', content: 'terceira' }),
    logMessageDelete({ id: 'm' }),
  ]);
  const cards = sent.map(({ payload }) => payload.embeds![0]!);
  assert.deepEqual(cards.map(card => card.fields?.[0]?.value), ['primeira', 'segunda', 'terceira']);
  assert.match(cards[2]!.fields![1]!.value, /comprovante\.txt/);
  assert.match(cards[2]!.description!, /Ana/);
  assert.equal(await logMessageDelete({ id: 'm' }), false);
});

test('a amostra em massa respeita ignoreBots sem ocultar as mensagens seguintes', async (t) => {
  const sent = bindAuditTestTransport(t);
  const ids = ['1', '2', '3', '4', '5', '6'];
  for (const ignoreBots of [true, false]) {
    setGuildLogsCache('100', { enabled: true, channelId: '20', ignoreBots });
    for (const id of ids) {
      const bot = id !== '6';
      rememberMessageForLogs({ id, guildId: '100', channelId: '11', author: { bot }, content: bot ? 'automática' : 'humana' });
    }
    await logMessageDeleteBulk({ guildId: '100', channelId: '11', ids });
    const sample = sent.at(-1)!.payload.embeds![0]!.fields![0]!.value;
    assert.equal(sample.includes('automática'), !ignoreBots);
    assert.equal(sample.includes('humana'), ignoreBots);
    assert.equal(await logMessageDelete({ id: '6' }), false);
  }
});

test('a auditoria e o evento do canal não duplicam envios concorrentes em nenhuma ordem', async (t) => {
  const sent = bindAuditTestTransport(t);
  const audit = (targetId: string) => handleAuditLogEntry({ guild_id: '100', action_type: 10, target_id: targetId, user_id: 'mod' });
  const create = (id: string) => logChannelEvent('create', { guildId: '100', id, name: 'novo' });
  await Promise.all([audit('21'), create('21'), flushPendingFusion()]);
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.payload.embeds![0]!.description!, /<@mod>/);

  await create('22');
  await Promise.all([flushPendingFusion(), audit('22')]);
  assert.equal(sent.length, 2);
  assert.match(sent[1]!.payload.embeds![0]!.description!, /<#22>/);
  assert.doesNotMatch(sent[1]!.payload.embeds![0]!.description!, /<@mod>/);
});

test('a falha do envio de auditoria mantém a saída de domínio como alternativa', async (t) => {
  const sent = bindAuditTestTransport(t);
  setGuildLogsCache('100', { enabled: true, channels: { members: '12' } });
  await logMemberLeave({ guild: { id: '100' }, user: { id: '7', username: 'Ana' } });
  assert.equal(await handleAuditLogEntry({ guildId: '100', actionType: 20, targetId: '7' }), false);
  await flushPendingFusion();
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '12');
  assert.match(sent[0]!.payload.embeds![0]!.description!, /Ana/);
});

test('uma auditoria interrompida não envia a saída pendente ao próximo transporte', async (t) => {
  bindAuditTestTransport(t);
  await logMemberLeave({ guild: { id: '100' }, user: { id: '7' } });
  const audit = handleAuditLogEntry({ guildId: '100', actionType: 20, targetId: '7' });
  resetGuildLogsRuntime();
  const next = bindAuditTestTransport(t);
  assert.equal(await audit, false);
  await flushPendingFusion();
  assert.deepEqual(next, []);
});

test('kick e softban via comando cancelam eventos de domínio já enfileirados', async (t) => {
  const sent = bindAuditTestTransport(t);
  await logMemberLeave({ guild: { id: '100' }, user: { id: '7' } });
  await logModerationAction({ guildId: '100', action: 'kick', targetId: '7', moderatorId: 'mod' });
  await logGuildBan({ guildId: '100', user: { id: '8' } }, 'ban');
  await logGuildBan({ guildId: '100', user: { id: '8' } }, 'unban');
  await logModerationAction({ guildId: '100', action: 'softban', targetId: '8', moderatorId: 'mod' });
  await flushPendingFusion();
  assert.equal(sent.length, 2);
  assert.match(sent[0]!.payload.embeds![0]!.title!, /expulso/);
  assert.match(sent[1]!.payload.embeds![0]!.title!, /Softban/);
});

test('eventos repetidos renovam o prazo da fusão e enviam a versão mais recente', async (t) => {
  const sent = bindAuditTestTransport(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const channel = { guildId: '100', id: '123', name: 'antes' };
  await logChannelEvent('update', channel, { ...channel, name: 'meio' });
  t.mock.timers.tick(2_000);
  await logChannelEvent('update', channel, { ...channel, name: 'final' });
  t.mock.timers.tick(500);
  await logChannelEvent('update', channel, { ...channel, name: 'último' });
  t.mock.timers.tick(2_500);
  await flushPendingFusion();
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.payload.embeds![0]!.description!, /último/);
});

test('o relatório distingue a troca de ícone e conta só as alterações visíveis', async (t) => {
  const sent = bindAuditTestTransport(t);
  await handleAuditLogEntry({
    guild_id: '100', action_type: 31, target_id: '11',
    changes: [
      { key: 'icon_hash', old_value: 'a', new_value: 'b' },
      { key: 'banner_hash', old_value: 'x', new_value: 'x' },
      ...Array.from({ length: 7 }, (_, i) => ({ key: `campo${i}`, old_value: i, new_value: i + 1 })),
    ],
  });
  const description = sent[0]!.payload.embeds![0]!.description!;
  assert.match(description, /Ícone.*atualizado/);
  assert.match(description, /\+2 outras alterações/);
  assert.doesNotMatch(description, /Banner|campo5/);
});

test('audit onda 2: ban externo funde com a auditoria em um único log com ator e motivo', async (t) => {
  const sent = bindAuditTestTransport(t);

  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u1', username: 'Alvo' } }, 'ban'), true);
  assert.equal(sent.length, 0);

  assert.equal(
    await handleAuditLogEntry({
      id: 'a-ban',
      actionType: 22,
      userId: 'mod1',
      targetId: 'u1',
      reason: 'flood',
      options: {},
      changes: [],
      guildId: '100',
    }),
    true,
  );

  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000001');
  const card = sent[0]!.payload.embeds?.[0];
  assert.match(card?.title ?? '', /Membro banido/);
  assert.match(card?.description ?? '', /<@mod1>/);
  assert.match(card?.description ?? '', /<@u1>/);
  assert.match(card?.description ?? '', /flood/);

  await flushPendingFusion();
  assert.equal(sent.length, 1);
});

test('audit onda 2: ban externo sem auditoria sai pelo flush após o atraso', async (t) => {
  const sent = bindAuditTestTransport(t);
  const timers = t.mock.timers;
  timers.enable({ apis: ['setTimeout'] });
  t.after(() => timers.reset());

  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u2', username: 'SemAudit' } }, 'ban'), true);
  assert.equal(sent.length, 0);
  timers.tick(2_500);
  await flushPendingFusion();

  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000001');
  assert.match(sent[0]!.payload.embeds?.[0]?.title ?? '', /Membro banido/);
  assert.match(sent[0]!.payload.embeds?.[0]?.description ?? '', /<@u2>/);
});

test('audit onda 2: ban via comando Ace não duplica domínio nem auditoria', async (t) => {
  const sent = bindAuditTestTransport(t);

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
  assert.equal(sent.length, 1);

  assert.equal(await logGuildBan({ guildId: '100', user: { id: 'u9', username: 'Spammer' } }, 'ban'), false);
  assert.equal(
    await handleAuditLogEntry({
      id: 'a-cmd-ban',
      actionType: 22,
      userId: 'bot1',
      targetId: 'u9',
      reason: 'flood',
      options: {},
      changes: [],
      guildId: '100',
    }, { botId: 'bot1' }),
    false,
  );
  await flushPendingFusion();
  assert.equal(sent.length, 1);
});

test('audit onda 2: MemberRemove seguido de kick vira um único log de expulso com ator', async (t) => {
  const sent = bindAuditTestTransport(t);

  assert.equal(
    await logMemberLeave({ guild: { id: '100' }, user: { id: 'u3', username: 'Kickado' }, roles: ['20'] }),
    true,
  );
  assert.equal(sent.length, 0);

  assert.equal(
    await handleAuditLogEntry({
      id: 'a-kick',
      actionType: 20,
      userId: 'mod1',
      targetId: 'u3',
      reason: 'spam',
      options: {},
      changes: [],
      guildId: '100',
    }),
    true,
  );

  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000001');
  const card = sent[0]!.payload.embeds?.[0];
  assert.match(card?.title ?? '', /Membro expulso/);
  assert.match(card?.description ?? '', /<@mod1>/);
  assert.match(card?.description ?? '', /<@u3>/);
  assert.match(card?.description ?? '', /spam/);

  await flushPendingFusion();
  assert.equal(sent.length, 1);
});

test('audit onda 2: MemberRemove sem auditoria loga saída normal após o atraso', async (t) => {
  const sent = bindAuditTestTransport(t);
  const timers = t.mock.timers;
  timers.enable({ apis: ['setTimeout'] });
  t.after(() => timers.reset());

  assert.equal(
    await logMemberLeave({ guild: { id: '100' }, user: { id: 'u4', username: 'Saiu' }, roles: [] }),
    true,
  );
  assert.equal(sent.length, 0);
  timers.tick(2_500);
  await flushPendingFusion();

  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000002');
  assert.match(sent[0]!.payload.embeds?.[0]?.title ?? '', /Membro saiu do servidor/);
  assert.match(sent[0]!.payload.embeds?.[0]?.description ?? '', /<@u4>/);
});

test('audit onda 2: MemberRemove seguido de ban (audit 22) não loga saída', async (t) => {
  const sent = bindAuditTestTransport(t);

  assert.equal(
    await logMemberLeave({ guild: { id: '100' }, user: { id: 'u5', username: 'Banido' }, roles: [] }),
    true,
  );
  assert.equal(
    await handleAuditLogEntry({
      id: 'a-ban-leave',
      actionType: 22,
      userId: 'mod1',
      targetId: 'u5',
      reason: 'regra',
      options: {},
      changes: [],
      guildId: '100',
    }),
    true,
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.channelID, '900000000000000001');
  assert.match(sent[0]!.payload.embeds?.[0]?.title ?? '', /Membro banido/);

  await flushPendingFusion();
  assert.equal(sent.length, 1);
  assert.doesNotMatch(JSON.stringify(sent), /Membro saiu do servidor/);
});

test('audit onda 2: prune, pin, member update (timeout) e entrada sem guildId', async (t) => {
  const sent = bindAuditTestTransport(t);

  assert.equal(
    await handleAuditLogEntry({
      id: 'a-prune',
      actionType: 21,
      userId: 'mod1',
      targetId: null,
      reason: 'limpeza',
      options: { members_removed: '7', delete_member_days: '30' },
      changes: [],
      guildId: '100',
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '900000000000000001');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /Membros removidos.*7/);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /30/);

  assert.equal(
    await handleAuditLogEntry({
      id: 'a-pin',
      actionType: 74,
      userId: 'mod1',
      targetId: null,
      reason: null,
      options: { channel_id: 'chan1', message_id: 'msg1' },
      changes: [],
      guildId: '100',
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '900000000000000003');
  const pinCard = sent.at(-1)?.payload.embeds?.[0];
  assert.match(pinCard?.title ?? '', /Mensagem fixada/);
  assert.match(pinCard?.description ?? '', /<@mod1>/);
  assert.match(pinCard?.description ?? '', /<#chan1>/);
  assert.match(pinCard?.description ?? '', /msg1/);

  const beforeTimeout = sent.length;
  assert.equal(
    await handleAuditLogEntry({
      id: 'a-timeout-only',
      actionType: 24,
      userId: 'mod1',
      targetId: 'u6',
      reason: null,
      options: {},
      changes: [{ key: 'communication_disabled_until', oldValue: null, newValue: '2026-12-31T00:00:00.000Z' }],
      guildId: '100',
    }),
    false,
  );
  assert.equal(sent.length, beforeTimeout);

  assert.equal(
    await handleAuditLogEntry({
      id: 'a-member-update',
      actionType: 24,
      userId: 'mod1',
      targetId: 'u6',
      reason: 'ajuste',
      options: {},
      changes: [
        { key: 'nick', oldValue: 'Ana', newValue: 'Aninha' },
        { key: 'communication_disabled_until', oldValue: null, newValue: '2026-12-31T00:00:00.000Z' },
      ],
      guildId: '100',
    }),
    true,
  );
  assert.equal(sent.at(-1)?.channelID, '900000000000000002');
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /Apelido.*Ana.*Aninha/);
  assert.match(sent.at(-1)?.payload.embeds?.[0]?.description ?? '', /Timeout/);

  const beforeNoGuild = sent.length;
  assert.equal(
    await handleAuditLogEntry({
      id: 'a-no-guild',
      actionType: 22,
      userId: 'mod1',
      targetId: 'u7',
      reason: null,
      options: {},
      changes: [],
      guildId: null,
    }),
    false,
  );
  assert.equal(sent.length, beforeNoGuild);
});
