import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MemoryStore, type Store } from 'yuzuha';

import { createGuildVariableStore } from '../src/guild-store.js';

describe('createGuildVariableStore', () => {
  it('lê, normaliza e faz cache de hits e misses (null) sem releitura no store', async () => {
    const rawValues = new Map<string, unknown>();
    let reads = 0;

    const fakeStore = {
      async readVariable(key: string) {
        reads += 1;
        return rawValues.get(key);
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'demo',
      normalize: (raw) => (typeof raw === 'string' && raw.trim() ? raw.trim() : undefined),
    });

    assert.equal(await gv.read(null), undefined);
    assert.equal(await gv.read('g-unbound'), undefined);

    gv.bind(fakeStore);
    rawValues.set(gv.variableKey('g-1'), '  ok  ');

    assert.equal(await gv.read('g-1'), 'ok');
    assert.equal(await gv.read('g-1'), 'ok');
    assert.equal(reads, 1);

    // Miss também fica em cache para evitar hits repetidos no store
    assert.equal(await gv.read('g-miss'), undefined);
    assert.equal(await gv.read('g-miss'), undefined);
    assert.equal(reads, 2);

    // Fallback via store.read quando readVariable não existe
    const mem = new MemoryStore();
    await mem.update((state) => {
      state.variables[gv.variableKey('g-mem')] = 'from-memory-store';
    });
    gv.bind(mem);
    gv.clearCache();
    assert.equal(await gv.read('g-mem'), 'from-memory-store');
  });

  it('faz coalescing de leituras concorrentes (inFlight) para o mesmo guildID', async () => {
    let reads = 0;
    let releaseRead!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });

    const fakeStore = {
      async readVariable() {
        reads += 1;
        await gate;
        return 'shared';
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'coalesce',
      normalize: (raw) => (typeof raw === 'string' ? raw : undefined),
    });
    gv.bind(fakeStore);

    const p1 = gv.read('g-1');
    const p2 = gv.read('g-1');
    const p3 = gv.read('g-1');
    releaseRead();

    assert.deepEqual(await Promise.all([p1, p2, p3]), ['shared', 'shared', 'shared']);
    assert.equal(reads, 1);
  });

  it('evicta entrada menos usada recentemente (LRU) ao exceder maxCache', async () => {
    const backing = new Map<string, string>();
    let reads = 0;

    const fakeStore = {
      async readVariable(key: string) {
        reads += 1;
        return backing.get(key);
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'lru',
      maxCache: 2,
      normalize: (raw) => (typeof raw === 'string' ? raw : undefined),
    });
    gv.bind(fakeStore);

    backing.set(gv.variableKey('g-1'), 'v1');
    backing.set(gv.variableKey('g-2'), 'v2');
    backing.set(gv.variableKey('g-3'), 'v3');

    assert.equal(await gv.read('g-1'), 'v1'); // [g-1]
    assert.equal(await gv.read('g-2'), 'v2'); // [g-1, g-2]
    assert.equal(await gv.read('g-1'), 'v1'); // promove g-1 -> [g-2, g-1]
    assert.equal(reads, 2);

    // Inserir g-3 evicta g-2 (mais antigo) e preserva g-1
    assert.equal(await gv.read('g-3'), 'v3'); // [g-1, g-3]
    assert.equal(reads, 3);

    assert.equal(await gv.read('g-1'), 'v1'); // hit
    assert.equal(reads, 3);

    assert.equal(await gv.read('g-2'), 'v2'); // miss (foi evictado)
    assert.equal(reads, 4);
  });

  it('descarta escrita de leitura antiga quando setCache ou clearCache ocorre mid-flight (epoch)', async () => {
    let releaseRead!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });
    let reads = 0;

    const fakeStore = {
      async readVariable() {
        reads += 1;
        await gate;
        return 'stale-value';
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'epoch',
      normalize: (raw) => (typeof raw === 'string' ? raw : undefined),
    });
    gv.bind(fakeStore);

    const inflight = gv.read('g-1');
    // setCache incrementa epoch enquanto a leitura ainda está em andamento
    gv.setCache('g-1', 'fresh-value');
    releaseRead();

    assert.equal(await inflight, 'stale-value');
    // O cache deve manter o valor mais recente e não ser sobrescrito pela leitura antiga
    assert.equal(await gv.read('g-1'), 'fresh-value');
    assert.equal(reads, 1);

    // Agora testa clearCache mid-flight
    let releaseRead2!: () => void;
    const gate2 = new Promise<void>((resolve) => {
      releaseRead2 = resolve;
    });
    let reads2 = 0;
    gv.bind({
      async readVariable() {
        reads2 += 1;
        if (reads2 === 1) {
          await gate2;
          return 'stale-before-clear';
        }
        return 'after-clear';
      },
    } as unknown as Store);
    gv.clearCache();

    const inflight2 = gv.read('g-2');
    gv.clearCache();
    releaseRead2();
    assert.equal(await inflight2, 'stale-before-clear');

    // Como o epoch mudou durante inflight2, o valor stale não foi cacheado
    assert.equal(await gv.read('g-2'), 'after-clear');
    assert.equal(reads2, 2);
  });

  it('troca de store invalida leitura pendente: leitura nova completa antes e antiga ainda retorna ao caller', async () => {
    let releaseOld!: () => void;
    const oldGate = new Promise<void>((resolve) => {
      releaseOld = resolve;
    });
    const oldStore = {
      async readVariable() {
        await oldGate;
        return 'old-value';
      },
    } as unknown as Store;
    let newReads = 0;
    const newStore = {
      async readVariable() {
        newReads += 1;
        return 'new-value';
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'rebind',
      normalize: (raw) => (typeof raw === 'string' ? raw : undefined),
    });
    gv.bind(oldStore);
    const oldCaller = gv.read('g-rebind');

    gv.bind(newStore);
    assert.equal(await gv.read('g-rebind'), 'new-value');
    assert.equal(newReads, 1);

    releaseOld();
    assert.equal(await oldCaller, 'old-value');
    assert.equal(await gv.read('g-rebind'), 'new-value');
    assert.equal(newReads, 1);
  });

  it('clearCache durante leitura pendente permite leitura fresca imediata sem perder o resultado do caller antigo', async () => {
    let releaseOld!: () => void;
    const oldGate = new Promise<void>((resolve) => {
      releaseOld = resolve;
    });
    let reads = 0;
    const store = {
      async readVariable() {
        reads += 1;
        if (reads === 1) {
          await oldGate;
          return 'pending-old';
        }
        return 'fresh-after-clear';
      },
    } as unknown as Store;

    const gv = createGuildVariableStore<string>({
      name: 'clear-pending',
      normalize: (raw) => (typeof raw === 'string' ? raw : undefined),
    });
    gv.bind(store);
    const oldCaller = gv.read('g-clear');
    gv.clearCache();

    assert.equal(await gv.read('g-clear'), 'fresh-after-clear');
    assert.equal(reads, 2);

    releaseOld();
    assert.equal(await oldCaller, 'pending-old');
    assert.equal(await gv.read('g-clear'), 'fresh-after-clear');
    assert.equal(reads, 2);
  });
});
