import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as nextTick } from 'node:timers/promises';
import { MemoryStore, SQLiteStore, type Store } from 'yuzuha';
import {
  buildConversationMessages,
  clearChannelMemory,
  clearGuildMemory,
  clearUserMemory,
  readChannelSummary,
  readGuildMemos,
  readUserMemos,
  recordTurnAndMaybeCompact,
  saveParsedMemos,
  writeChannelSummary,
} from '../src/ai/memory.js';
import { loadAiConfig } from '../src/ai/config.js';
import { AiPool } from '../src/ai/pool.js';
import {
  appendChannelTurn,
  bindAiStore,
  clearGuildTurns,
  getChannelTurns,
  rememberChannelGuild,
  resetAiState,
} from '../src/ai/state.js';

const ENV_KEYS = ['ACE_AI_MEMORY_SUMMARY_TTL_MS', 'ACE_AI_MEMORY_MEMO_TTL_MS'] as const;

function snapshotEnv(): Record<string, string | undefined> {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot: Record<string, string | undefined>): void {
  for (const key of ENV_KEYS) {
    if (snapshot[key] === undefined) delete process.env[key];
    else process.env[key] = snapshot[key];
  }
}

async function useStore(t: test.TestContext): Promise<MemoryStore> {
  const store = new MemoryStore();
  bindAiStore(store);
  t.after(async () => {
    resetAiState();
    await (store as { close?: () => Promise<void> }).close?.();
  });
  return store;
}

test('memória persistida usa schema versionado e TTL real no Store', async (t) => {
  const env = snapshotEnv();
  t.after(() => restoreEnv(env));
  process.env.ACE_AI_MEMORY_SUMMARY_TTL_MS = '5000';
  process.env.ACE_AI_MEMORY_MEMO_TTL_MS = '7000';
  const store = await useStore(t);

  await writeChannelSummary('ch-retention', {
    summary: '- resumo versionado',
    updatedAt: 1_700_000_000_000,
    compactedCount: 3,
    guildId: 'guild-1',
  });
  await saveParsedMemos('user-1', 'guild-1', [{ scope: 'user', fact: 'prefere respostas curtas' }]);

  const summaryKey = JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-retention']);
  const memoKey = JSON.stringify(['user', 'user-1', 'ai_memos']);
  const summaryEntry = await store.readVariableEntry?.(summaryKey, Date.now);
  const memoEntry = await store.readVariableEntry?.(memoKey, Date.now);

  assert.equal((summaryEntry?.value as { schemaVersion?: number }).schemaVersion, 1);
  assert.equal((summaryEntry?.value as { guildId?: string }).guildId, 'guild-1');
  assert.ok(summaryEntry?.expiresAt && summaryEntry.expiresAt > Date.now());
  assert.equal((memoEntry?.value as { schemaVersion?: number }).schemaVersion, 1);
  assert.ok(memoEntry?.expiresAt && memoEntry.expiresAt > Date.now());
});

test('resumo legado é migrado para a chave versionada nova e removido da chave antiga', async (t) => {
  const store = await useStore(t);
  const legacyKey = JSON.stringify(['channel', 'ch-legacy', 'ai_memory']);
  await store.update((state) => {
    state.variables[legacyKey] = {
      summary: '- contexto legado',
      updatedAt: 1_700_000_000_000,
      compactedCount: 2,
    };
  });

  const migrated = await readChannelSummary('ch-legacy');
  assert.equal(migrated?.summary, '- contexto legado');

  const newKey = JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-legacy']);
  const keys = await store.read((state) => Object.keys(state.variables));
  assert.equal(keys.includes(newKey), true);
  assert.equal(keys.includes(legacyKey), false);
});

test('clearUserMemory apaga memos, turnos do autor e resumos participativos; clearChannelMemory não deixa legado ressurgir', async (t) => {
  const store = await useStore(t);
  await saveParsedMemos('user-privacy', null, [{ scope: 'user', fact: 'usa vim' }]);
  appendChannelTurn('ch-user', { role: 'user', authorId: 'user-privacy', content: 'segredo pessoal', at: Date.now() }, 10);
  appendChannelTurn('ch-user', { role: 'assistant', authorId: 'user-privacy', content: 'resposta', at: Date.now() }, 10);
  appendChannelTurn('ch-user', { role: 'user', authorId: 'other-user', content: 'outra pessoa', at: Date.now() }, 10);
  await writeChannelSummary('ch-user', {
    summary: '- resumo misto',
    updatedAt: Date.now(),
    compactedCount: 1,
    participantIds: ['user-privacy'],
  });

  await clearUserMemory('user-privacy');
  assert.deepEqual(await readUserMemos('user-privacy'), []);
  assert.deepEqual(
    getChannelTurns('ch-user', 60_000).map((turn) => turn.authorId),
    ['other-user'],
  );
  assert.equal(await readChannelSummary('ch-user'), null);

  const legacyKey = JSON.stringify(['channel', 'ch-clear', 'ai_memory']);
  await store.update((state) => {
    state.variables[legacyKey] = { summary: '- legado', updatedAt: 1, compactedCount: 0 };
  });
  await clearChannelMemory('ch-clear');
  assert.equal(await readChannelSummary('ch-clear'), null);
});

test('clearGuildMemory apaga memos do servidor e resumos de canais associados à guild', async (t) => {
  await useStore(t);
  rememberChannelGuild('ch-guild', 'guild-privacy');
  appendChannelTurn('ch-guild', { role: 'user', authorId: 'u', content: 'oi', at: Date.now() }, 10);
  await saveParsedMemos('u', 'guild-privacy', [{ scope: 'guild', fact: 'reunião sexta' }]);
  await writeChannelSummary('ch-guild', {
    summary: '- resumo da guild',
    updatedAt: Date.now(),
    compactedCount: 1,
    guildId: 'guild-privacy',
  });
  await writeChannelSummary('ch-other', {
    summary: '- resumo de outra guild',
    updatedAt: Date.now(),
    compactedCount: 1,
    guildId: 'other-guild',
  });

  await clearGuildMemory('guild-privacy');
  assert.deepEqual(await readGuildMemos('guild-privacy'), []);
  assert.equal(await readChannelSummary('ch-guild'), null);
  assert.equal((await readChannelSummary('ch-other'))?.summary, '- resumo de outra guild');
  assert.equal(getChannelTurns('ch-guild', 60_000).length, 0);
});


test('memos legadas em array são migradas para payload versionado sem perder itens', async (t) => {
  const store = await useStore(t);
  const key = JSON.stringify(['user', 'user-legacy-memos', 'ai_memos']);
  await store.update(state => {
    state.variables[key] = ['  primeira   memória  ', 'segunda memória'];
  });

  assert.deepEqual(await readUserMemos('user-legacy-memos'), ['primeira memória', 'segunda memória']);
  const migrated = await store.read(state => state.variables[key]);
  assert.equal(Array.isArray(migrated), false);
  assert.equal((migrated as { schemaVersion?: number }).schemaVersion, 1);
  assert.deepEqual((migrated as { items?: string[] }).items, ['primeira memória', 'segunda memória']);
});

test('saveParsedMemos serializa 8 escritas concorrentes nos dois escopos e deduplica caixa/espaços', async (t) => {
  await useStore(t);

  const results = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      saveParsedMemos('user-concurrent', 'guild-concurrent', [
        { scope: 'user', fact: `prefere tema ${index}` },
        { scope: 'user', fact: `  PREFERE   TEMA ${index}  ` },
        { scope: 'guild', fact: `reunião guild ${index}` },
        { scope: 'guild', fact: ` REUNIÃO   GUILD ${index} ` },
      ]),
    ),
  );

  assert.deepEqual(results, Array(8).fill(2));
  const userMemos = await readUserMemos('user-concurrent');
  const guildMemos = await readGuildMemos('guild-concurrent');
  assert.equal(userMemos.length, 8);
  assert.equal(guildMemos.length, 8);
  assert.equal(new Set(userMemos.map(item => item.toLowerCase())).size, 8);
  assert.equal(new Set(guildMemos.map(item => item.toLowerCase())).size, 8);
  assert.equal(userMemos.some(item => /\s{2,}/.test(item)), false);
});

test('saveParsedMemos retorna 0 sem store ou quando a persistência rejeita', async (t) => {
  bindAiStore(undefined);
  t.after(() => resetAiState());
  assert.equal(await saveParsedMemos('user-x', 'guild-x', [{ scope: 'user', fact: 'sem store' }]), 0);

  const rejectingStore = {
    async read(): Promise<never> {
      throw new Error('read indisponível');
    },
    async update(): Promise<never> {
      throw new Error('update indisponível');
    },
  } as unknown as Store;
  bindAiStore(rejectingStore);
  assert.equal(await saveParsedMemos('user-x', 'guild-x', [{ scope: 'user', fact: 'não salva' }]), 0);
});

test('falha na migração de resumo legado mantém o registro original e ainda retorna o legado legível', async (t) => {
  const legacyKey = JSON.stringify(['channel', 'ch-failing-migration', 'ai_memory']);
  const newKey = JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-failing-migration']);
  const state = {
    schema: 2 as const,
    variables: {
      [legacyKey]: { summary: '- legado preservado', updatedAt: 1, compactedCount: 0 },
    },
    cases: {},
    schedules: [],
  };
  const failingStore = {
    async read<T>(reader: (input: typeof state) => T): Promise<T> {
      return reader(state);
    },
    async update(): Promise<never> {
      throw new Error('somente leitura');
    },
  } as unknown as Store;
  bindAiStore(failingStore);
  t.after(() => resetAiState());

  assert.equal((await readChannelSummary('ch-failing-migration'))?.summary, '- legado preservado');
  assert.equal(state.variables[legacyKey] !== undefined, true);
  assert.equal(state.variables[newKey], undefined);
});

test('clearGuildMemory percorre >100 registros sem apagar chaves não relacionadas nem TTLs', async (t) => {
  const store = await useStore(t);
  for (let index = 0; index < 105; index += 1) {
    await writeChannelSummary(`ch-fallback-${index}`, {
      summary: `- resumo ${index}`,
      updatedAt: 1_700_000_000_000 + index,
      compactedCount: 1,
      guildId: index % 2 === 0 ? 'guild-clear' : 'guild-other',
    });
  }
  const unrelatedMemoryKey = JSON.stringify(['user', 'ace', 'ai_memory/channel/ch-fallback-0']);
  const unrelatedPlainKey = JSON.stringify(['global', 'ace', 'unrelated']);
  const unrelatedMemoKey = JSON.stringify(['guild', 'guild-other', 'ai_memos']);
  const ttl = Date.now() + 60_000;
  await store.update(state => {
    state.variables[unrelatedMemoryKey] = { summary: '- escopo errado', updatedAt: 1, compactedCount: 0, guildId: 'guild-clear' };
    state.variables[unrelatedPlainKey] = 'não mexer';
    state.variables[unrelatedMemoKey] = { schemaVersion: 1, updatedAt: 1, items: ['outra guild'] };
    state.variableExpirations ??= {};
    state.variableExpirations[unrelatedPlainKey] = ttl;
  });

  await saveParsedMemos('u-clear', 'guild-clear', [{ scope: 'guild', fact: 'apagar isto' }]);
  await clearGuildMemory('guild-clear');

  const variables = await store.read(state => state.variables);
  for (let index = 0; index < 105; index += 2) {
    assert.equal(variables[JSON.stringify(['global', 'ace', `ai_memory/channel/ch-fallback-${index}`])], undefined);
  }
  assert.equal(variables[JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-fallback-1'])] !== undefined, true);
  assert.equal(variables[unrelatedMemoryKey] !== undefined, true);
  assert.equal(variables[unrelatedPlainKey], 'não mexer');
  assert.equal(variables[unrelatedMemoKey] !== undefined, true);
  assert.equal(await store.read(state => state.variableExpirations?.[unrelatedPlainKey]), ttl);
});

test('SQLiteStore limpa >100 registros e linhas somente legadas em uma única transação preservando TTLs alheios', async (t) => {
  const store = new SQLiteStore(':memory:');
  bindAiStore(store);
  t.after(async () => {
    resetAiState();
    await store.close();
  });

  for (let index = 0; index < 105; index += 1) {
    await writeChannelSummary(`ch-sqlite-${index}`, {
      summary: `- resumo ${index}`,
      updatedAt: 1_700_000_000_000 + index,
      compactedCount: 1,
      guildId: index % 2 === 0 ? 'guild-sql-clear' : 'guild-sql-other',
    });
  }
  const targetKey = JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-sqlite-0']);
  const targetLegacyKey = JSON.stringify(['channel', 'ch-sqlite-0', 'ai_memory']);
  const unrelatedKey = JSON.stringify(['global', 'ace', 'unrelated-sqlite']);
  const ttl = Date.now() + 60_000;
  const onlyLegacyKey = JSON.stringify(['channel', 'only-legacy', 'ai_memory']);
  await store.updateVariables?.(vars => {
    vars.set(targetLegacyKey, { summary: '- legado alvo', updatedAt: 1, compactedCount: 0, guildId: 'guild-sql-clear' }, null);
    vars.set(onlyLegacyKey, { summary: 'legado', updatedAt: 1, compactedCount: 1, guildId: 'guild-sql-clear' }, null);
    vars.set(unrelatedKey, 'preservar', ttl);
  });

  assert.notEqual(await store.readVariable(targetLegacyKey, Date.now), undefined);
  assert.notEqual(await store.readVariable(onlyLegacyKey, Date.now), undefined);

  await clearGuildMemory('guild-sql-clear');

  assert.equal(await store.readVariable(targetKey, Date.now), undefined);
  assert.equal(await store.readVariable(targetLegacyKey, Date.now), undefined);
  assert.equal(await store.readVariable(onlyLegacyKey, Date.now), undefined);
  assert.equal(await store.readVariable(JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-sqlite-2']), Date.now), undefined);
  assert.equal(await store.readVariable(JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-sqlite-104']), Date.now), undefined);
  assert.notEqual(await store.readVariable(JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-sqlite-1']), Date.now), undefined);
  assert.notEqual(await store.readVariable(JSON.stringify(['global', 'ace', 'ai_memory/channel/ch-sqlite-103']), Date.now), undefined);
  assert.equal((await store.readVariableEntry?.(unrelatedKey, Date.now))?.expiresAt, ttl);
});


for (const scenario of [
  { mode: 'channel', clearId: undefined, expected: null },
  { mode: 'user-match', clearId: 'user-compact', expected: null },
  { mode: 'user-unrelated', clearId: 'other-user', expected: '- resumo ressurgido' },
  { mode: 'guild-match', clearId: 'guild-compact', expected: null },
  { mode: 'guild-unrelated', clearId: 'other-guild', expected: '- resumo ressurgido' },
] as const) {
  test(`limpeza ${scenario.mode} durante compactação ${scenario.expected === null ? 'invalida' : 'preserva'} o trabalho pendente`, async (t) => {
    await useStore(t);
    const config = loadAiConfig({
      CF_ACCOUNT_ID: 'acc',
      CF_API_TOKEN: 'tok',
      ACE_AI_MAX_MEMORY_TURNS: '1',
    });
    let releaseFetch!: () => void;
    let markFetchCalled!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFetch = resolve;
    });
    const fetchCalled = new Promise<void>((resolve) => {
      markFetchCalled = resolve;
    });
    const fetchImpl: typeof fetch = async () => {
      markFetchCalled();
      await gate;
      return new Response(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: '- resumo ressurgido' } }],
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const pool = new AiPool(config, { fetchImpl, now: () => 1_700_000_000_000 });
    const channelId = `ch-compact-${scenario.mode}`;

    for (let index = 1; index <= 3; index += 1) {
      recordTurnAndMaybeCompact({
        channelId,
        guildId: 'guild-compact',
        authorName: 'Gabriel',
        authorId: 'user-compact',
        userText: `pergunta ${index}`,
        assistantText: `resposta ${index}`,
        config,
        pool,
        now: 1_700_000_000_000 + index,
      });
    }

    await fetchCalled;
    if (scenario.mode === 'channel') await clearChannelMemory(channelId);
    else if (scenario.mode.startsWith('user')) await clearUserMemory(scenario.clearId!);
    else await clearGuildMemory(scenario.clearId!);
    releaseFetch();
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.equal((await readChannelSummary(channelId))?.summary ?? null, scenario.expected);
  });
}

test('falha na limpeza é registrada e propagada para não confirmar exclusão que falhou', async (t) => {
  const failingStore = {
    async read<T>(reader: (state: never) => T): Promise<T> {
      return reader(undefined as never);
    },
    async update(): Promise<never> {
      throw new Error('limpeza indisponível');
    },
  } as unknown as Store;
  bindAiStore(failingStore);
  t.after(() => resetAiState());

  await assert.rejects(clearUserMemory('user-delete-fails'), /limpeza indisponível/);
});

test('gravar sem ler antes não compacta conversas expiradas nem altera snapshots anteriores', async (t) => {
  await useStore(t);
  const config = loadAiConfig({
    CF_ACCOUNT_ID: 'acc',
    CF_API_TOKEN: 'tok',
    ACE_AI_MEMORY_TTL_MS: '100',
    ACE_AI_MAX_MEMORY_TURNS: '1',
  });
  let requests = 0;
  const pool = new AiPool(config, { fetchImpl: async () => {
    requests++;
    return Response.json({ choices: [{ message: { content: '- resumo' } }] });
  } });
  const record = (now: number) => recordTurnAndMaybeCompact({
    channelId: 'ch', guildId: 'guild', authorName: 'A', userText: `pergunta ${now}`,
    assistantText: 'resposta', now, config, pool,
  });
  record(0);
  const snapshot = getChannelTurns('ch', 100, 1);
  record(1);
  record(101);
  await nextTick();
  assert.equal(requests, 0);
  assert.deepEqual(snapshot.map(turn => turn.content), ['pergunta 0', 'resposta']);
  assert.deepEqual(getChannelTurns('ch', 100, 101).map(turn => turn.content), ['pergunta 101', 'resposta']);
});

test('metadados de guild compartilham a vida LRU dos turnos do canal', async (t) => {
  await useStore(t);
  const now = Date.now();
  for (let index = 0; index < 500; index += 1) {
    const channelId = `ch-lru-${index}`;
    rememberChannelGuild(channelId, index < 250 ? 'guild-first' : 'guild-second');
    appendChannelTurn(channelId, { role: 'user', authorId: 'u', content: `turno ${index}`, at: now }, 10);
  }

  assert.equal(getChannelTurns('ch-lru-0', 60_000, now).length, 1);
  rememberChannelGuild('ch-lru-500', 'guild-second');
  appendChannelTurn('ch-lru-500', { role: 'user', authorId: 'u', content: 'turno 500', at: now }, 10);
  clearGuildTurns('guild-first');

  assert.equal(getChannelTurns('ch-lru-0', 60_000, now).length, 0);
});

test('buildConversationMessages com memoryEnabled=false não faz leituras no store e só inclui a mensagem atual', async (t) => {
  const base = new MemoryStore();
  let reads = 0;
  const countingStore = {
    read: base.read.bind(base),
    update: base.update.bind(base),
    readVariable: (key: string, now: () => number) => {
      reads += 1;
      return base.readVariable(key, now);
    },
    readVariableEntry: (key: string, now: () => number) => {
      reads += 1;
      return base.readVariableEntry(key, now);
    },
  } as unknown as Store;
  bindAiStore(countingStore);
  t.after(async () => {
    resetAiState();
    await (base as { close?: () => Promise<void> }).close?.();
  });

  const result = await buildConversationMessages({
    channelId: 'ch-no-reads',
    authorName: 'Gabriel',
    userId: 'user-no-reads',
    guildId: 'guild-no-reads',
    prompt: 'não leia memória',
    config: loadAiConfig({ CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' }),
    memoryEnabled: false,
  });

  assert.equal(reads, 0);
  assert.deepEqual(result.turns, []);
  assert.equal(result.summary, null);
  assert.deepEqual(result.userMemos, []);
  assert.deepEqual(result.guildMemos, []);
  assert.deepEqual(result.historyMessages, [{ role: 'user', content: '[Gabriel]: não leia memória' }]);
});
