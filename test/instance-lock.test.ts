import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  acquireInstanceLock,
  INSTANCE_LOCK_FILE,
  InstanceLockError,
  resolveInstanceDataDir,
} from '../src/instance-lock.js';

async function tempDir(t: TestContext): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'ace-instance-lock-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function liveChildPid(t: TestContext): Promise<number> {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill('SIGKILL');
      await once(child, 'exit');
    }
  });
  if (child.pid === undefined) throw new Error('processo filho sem pid');
  await once(child, 'spawn');
  return child.pid;
}

async function exitedPid(): Promise<number> {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore' });
  const pid = child.pid;
  await once(child, 'exit');
  if (pid === undefined) throw new Error('processo filho sem pid');
  return pid;
}

test('acquire cria o lock com o PID atual e release remove', async (t) => {
  const dir = await tempDir(t);
  const handle = await acquireInstanceLock({ dataDir: dir });
  assert.equal(handle.path, join(dir, INSTANCE_LOCK_FILE));
  assert.equal(existsSync(handle.path), true);

  const content = JSON.parse(await readFile(handle.path, 'utf8')) as { pid: number; startedAt: string };
  assert.equal(content.pid, process.pid);
  assert.equal(Number.isFinite(Date.parse(content.startedAt)), true);

  await handle.release();
  assert.equal(existsSync(handle.path), false);
  await handle.release();
  assert.equal(existsSync(handle.path), false);
});

test('segundo acquire com PID vivo de outro processo lança erro', async (t) => {
  const dir = await tempDir(t);
  const pid = await liveChildPid(t);
  const path = join(dir, INSTANCE_LOCK_FILE);
  await writeFile(path, JSON.stringify({ pid, startedAt: new Date().toISOString() }), 'utf8');

  await assert.rejects(
    acquireInstanceLock({ dataDir: dir }),
    (error: unknown) => {
      assert.ok(error instanceof InstanceLockError);
      assert.match(error.message, new RegExp(`PID ${pid}`));
      assert.match(error.message, /outra instância do Ace/);
      assert.match(error.message, /single-writer/);
      return true;
    },
  );
  const content = JSON.parse(await readFile(path, 'utf8')) as { pid: number };
  assert.equal(content.pid, pid);
});

test('lock com o PID do próprio processo é tratado como já adquirido', async (t) => {
  const dir = await tempDir(t);
  const first = await acquireInstanceLock({ dataDir: dir });
  const second = await acquireInstanceLock({ dataDir: dir });
  assert.equal(second.path, first.path);
  assert.equal(existsSync(first.path), true);
  await second.release();
  assert.equal(existsSync(first.path), false);
  await first.release();
});

test('lock com PID morto é substituído com sucesso', async (t) => {
  const dir = await tempDir(t);
  const deadPid = await exitedPid();
  const path = join(dir, INSTANCE_LOCK_FILE);
  await writeFile(path, JSON.stringify({ pid: deadPid, startedAt: new Date().toISOString() }), 'utf8');

  const handle = await acquireInstanceLock({ dataDir: dir });
  const content = JSON.parse(await readFile(handle.path, 'utf8')) as { pid: number };
  assert.equal(content.pid, process.pid);
  await handle.release();
});

test('release antigo não apaga uma nova aquisição do mesmo PID', async (t) => {
  const dir = await tempDir(t);
  const first = await acquireInstanceLock({ dataDir: dir });
  await first.release();
  const second = await acquireInstanceLock({ dataDir: dir });
  await first.release();
  assert.ok(existsSync(second.path));
  await second.release();
});

test('conteúdo inválido é tratado como obsoleto', async (t) => {
  const dir = await tempDir(t);
  const path = join(dir, INSTANCE_LOCK_FILE);
  const invalids = [
    'isto não é json',
    '{}',
    JSON.stringify({ pid: '123' }),
    JSON.stringify({ pid: 0 }),
    JSON.stringify([123]),
    '',
  ];
  for (const content of invalids) {
    await writeFile(path, content, 'utf8');
    const handle = await acquireInstanceLock({ dataDir: dir });
    const parsed = JSON.parse(await readFile(handle.path, 'utf8')) as { pid: number };
    assert.equal(parsed.pid, process.pid);
    await handle.release();
  }
});

test('release não remove o lock se o arquivo foi substituído por outro PID', async (t) => {
  const dir = await tempDir(t);
  const handle = await acquireInstanceLock({ dataDir: dir });
  const other = JSON.stringify({ pid: 987654321, startedAt: new Date().toISOString() });
  await writeFile(handle.path, other, 'utf8');

  await handle.release();
  assert.equal(existsSync(handle.path), true);
  assert.equal(await readFile(handle.path, 'utf8'), other);
});

test('ACE_INSTANCE_LOCK=0 desliga o guard', async (t) => {
  const dir = await tempDir(t);
  const previous = process.env.ACE_INSTANCE_LOCK;
  t.after(() => {
    if (previous === undefined) delete process.env.ACE_INSTANCE_LOCK;
    else process.env.ACE_INSTANCE_LOCK = previous;
  });
  process.env.ACE_INSTANCE_LOCK = '0';

  const handle = await acquireInstanceLock({ dataDir: dir });
  assert.equal(handle.path, join(dir, INSTANCE_LOCK_FILE));
  assert.equal(existsSync(handle.path), false);
  await handle.release();
  assert.equal(existsSync(handle.path), false);
});

test('resolução do diretório acompanha XDG_DATA_HOME absoluto do yuzuha', async (t) => {
  assert.equal(resolveInstanceDataDir({ XDG_DATA_HOME: '/tmp/dados' }), join('/tmp/dados', 'yuzuha', 'ace'));
  const fallback = join(homedir(), '.local', 'share', 'yuzuha', 'ace');
  assert.equal(resolveInstanceDataDir({ XDG_DATA_HOME: 'relativo' }), fallback);
  assert.equal(resolveInstanceDataDir({}), fallback);

  const root = await tempDir(t);
  const handle = await acquireInstanceLock({ env: { XDG_DATA_HOME: root } });
  assert.equal(handle.path, join(root, 'yuzuha', 'ace', INSTANCE_LOCK_FILE));
  assert.equal(existsSync(handle.path), true);
  await handle.release();
  assert.equal(existsSync(handle.path), false);
});
