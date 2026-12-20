import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Yuzuha } from 'yuzuha';
import { applyChanges, refreshRuntime, watchProject } from '../src/dev-reload.js';
import { brand, mentionMessage, prefix, unknownCommandMessage } from '../src/live.js';

test('watchProject agrupa mudanças de raiz, runtime e comandos sem recarregar pelo site', { timeout: 3000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ace-watch-'));
  const files = ['.env.canary', 'src/ai/agent.ts', 'commands/admin/ping.ts', 'website/src/index.ts', '.env'];
  for (const dir of ['src/ai', 'commands/admin', 'website/src']) mkdirSync(join(root, dir), { recursive: true });
  let deliver!: (changes: string[]) => void;
  const batch = new Promise<string[]>((resolve) => { deliver = resolve; });
  const watcher = watchProject(root, join(root, 'commands'), async (changes) => deliver(changes));
  t.after(async () => {
    await watcher.close();
    rmSync(root, { recursive: true, force: true });
  });
  for (const file of files) writeFileSync(join(root, file), 'changed');
  assert.deepEqual((await batch).sort(), files.slice(0, 3).sort());
});

test('applyChanges lê apenas .env.canary no dev', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ace-reload-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prevExtra = process.env.ACE_TEST_VAR;
  t.after(() => {
    if (prevExtra === undefined) delete process.env.ACE_TEST_VAR;
    else process.env.ACE_TEST_VAR = prevExtra;
  });

  writeFileSync(join(dir, '.env'), 'ACE_TEST_VAR=prod\n', 'utf8');
  writeFileSync(join(dir, '.env.canary'), 'ACE_TEST_VAR=ok123\n', 'utf8');
  let reloaded = false;
  const fakeBot = {
    async reload() { reloaded = true; },
    listCommands() { return [{ name: 'ping', hidden: false }]; },
  } as unknown as Yuzuha;

  await applyChanges(dir, fakeBot, join(dir, 'commands'), new Set(), [join(dir, '.env')]);
  assert.equal(process.env.ACE_TEST_VAR, prevExtra);
  await applyChanges(dir, fakeBot, join(dir, 'commands'), new Set(), [join(dir, '.env.canary')]);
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

test('applyChanges recarrega comandos por snapshot único de módulos ESM', async (t) => {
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
