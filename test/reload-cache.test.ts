import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareCommandsSnapshot, prepareRuntimeSnapshot } from '../src/dev-reload.js';

test('snapshot do runtime isola recargas em Bun sem query string', async (t) => {
  const root = resolve('.');
  const firstDir = await prepareRuntimeSnapshot(root, 'teste-a');
  const secondDir = await prepareRuntimeSnapshot(root, 'teste-b');
  t.after(() => rm(resolve(root, '.tmp', 'runtime'), { recursive: true, force: true }));

  const first = await import(pathToFileURL(resolve(firstDir, 'src/prefix.ts')).href) as { prefix: () => string };
  const second = await import(pathToFileURL(resolve(secondDir, 'src/prefix.ts')).href) as { prefix: () => string };
  assert.equal(typeof first.prefix, 'function');
  assert.notEqual(first, second);
  assert.notEqual(first.prefix, second.prefix);
});

test('snapshot do runtime também isola src/brand.ts', async (t) => {
  const root = resolve('.');
  const firstDir = await prepareRuntimeSnapshot(root, 'teste-c');
  const secondDir = await prepareRuntimeSnapshot(root, 'teste-d');
  t.after(() => rm(resolve(root, '.tmp', 'runtime'), { recursive: true, force: true }));

  const first = await import(pathToFileURL(resolve(firstDir, 'src/brand.ts')).href) as { brand: { primary: number } };
  const second = await import(pathToFileURL(resolve(secondDir, 'src/brand.ts')).href) as { brand: { primary: number } };
  assert.notEqual(first, second);
  assert.equal(first.brand.primary, second.brand.primary);
});

test('snapshot de comandos reescreve imports para o src/live.js original', async (t) => {
  const root = resolve('.');
  const commandsPath = await prepareCommandsSnapshot(root, resolve(root, 'commands'), 'teste-comandos');
  t.after(() => rm(resolve(root, '.tmp', 'commands'), { recursive: true, force: true }));

  const file = resolve(commandsPath, 'agente.ts');
  const content = await readFile(file, 'utf8');
  const match = content.match(/from '([^']*src\/live\.js)'/);
  assert.ok(match);
  assert.equal(resolve(dirname(file), match[1]!), resolve(root, 'src/live.js'));
  assert.equal(content.includes("'../src/"), false);
  const module = await import(pathToFileURL(file).href) as { default?: { name?: string } };
  assert.equal(module.default?.name, 'agente');
});
