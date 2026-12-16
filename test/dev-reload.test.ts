import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Yuzuha } from 'yuzuha';
import { applyChanges, refreshRuntime } from '../src/dev-reload.js';
import { brand, mentionMessage, prefix, unknownCommandMessage } from '../src/live.js';

test('applyChanges aplica .env e recarrega comandos quando modificado', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ace-reload-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prevExtra = process.env.ACE_TEST_VAR;
  t.after(() => {
    if (prevExtra === undefined) delete process.env.ACE_TEST_VAR;
    else process.env.ACE_TEST_VAR = prevExtra;
  });

  writeFileSync(join(dir, '.env'), 'ACE_TEST_VAR=ok123\n', 'utf8');
  let reloaded = false;
  const fakeBot = {
    async reload() { reloaded = true; },
    listCommands() { return [{ name: 'ping', hidden: false }]; },
  } as unknown as Yuzuha;

  await applyChanges(dir, fakeBot, join(dir, 'commands'), new Set(), [join(dir, '.env')]);
  assert.equal(process.env.ACE_TEST_VAR, 'ok123');
  assert.equal(reloaded, false);
});


test('refreshRuntime recarrega módulos reais duas vezes mantendo referências estáveis', async (t) => {
  const previousPrefix = process.env.PREFIX;
  t.after(() => {
    if (previousPrefix === undefined) delete process.env.PREFIX;
    else process.env.PREFIX = previousPrefix;
  });
  const capturedPrefix = prefix;
  const stableBrand = brand;
  process.env.PREFIX = 'r1.';
  await refreshRuntime(process.cwd());
  process.env.PREFIX = 'r2.';
  await refreshRuntime(process.cwd());
  assert.equal(capturedPrefix(), 'r2.');
  assert.equal(prefix(), 'r2.');
  assert.equal(brand, stableBrand);
  assert.match(mentionMessage('r2.'), /Ace/);
  assert.match(unknownCommandMessage('r2.inexistente', 'r2.', []) ?? '', /não consegui encontrar/);
  assert.equal(unknownCommandMessage('r2.ajuda', 'r2.', ['ajuda']), undefined);
});
