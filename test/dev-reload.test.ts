import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Yuzuha } from 'yuzuha';
import { applyChanges } from '../src/dev-reload.js';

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

test('applyChanges recarrega comandos por snapshot único compatível com Bun', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ace-reload-commands-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const commandsPath = join(dir, 'commands');
  mkdirSync(commandsPath, { recursive: true });
  writeFileSync(join(commandsPath, 'ping.ts'), 'export default { name: "ping", run() {} }\n', 'utf8');

  const loads: Array<{ path: string; replace: boolean }> = [];
  const fakeBot = {
    async load(path: string, replace: boolean) { loads.push({ path, replace }); },
    listCommands() { return [{ name: 'ping', hidden: false }]; },
  } as unknown as Yuzuha;

  await applyChanges(dir, fakeBot, commandsPath, new Set(), [join(commandsPath, 'ping.ts')]);
  assert.equal(loads.length, 1);
  assert.equal(loads[0]!.replace, true);
  assert.notEqual(loads[0]!.path, commandsPath);
  assert.match(loads[0]!.path, /\.tmp\/commands\//);
});
