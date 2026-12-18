import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

export const INSTANCE_LOCK_FILE = 'ace.instance.lock';

export interface InstanceLockOptions {
  dataDir?: string;
  env?: Readonly<NodeJS.ProcessEnv>;
  pid?: number;
}

export interface InstanceLockHandle {
  release: () => Promise<void>;
  path: string;
}

export class InstanceLockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InstanceLockError';
  }
}

interface LockInfo {
  pid: number;
  startedAt: string;
}

/** @external Mesma resolução de `defaultDataPath('ace')` do yuzuha (node_modules/yuzuha/dist/infrastructure/storage/paths.js): `${XDG_DATA_HOME:-~/.local/share}/yuzuha/ace/state.json`. XDG_DATA_HOME só é aceito quando absoluto; senão cai no fallback. */
export function resolveInstanceDataDir(env: Readonly<NodeJS.ProcessEnv> = process.env): string {
  const configured = env.XDG_DATA_HOME;
  const dataHome = configured && isAbsolute(configured) ? configured : join(homedir(), '.local', 'share');
  return join(dataHome, 'yuzuha', 'ace');
}

function parseLock(content: string): { pid: number } | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const pid = (parsed as { pid?: unknown }).pid;
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return null;
    return { pid };
  } catch {
    return null;
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ESRCH') return false;
    // @external EPERM (ou outro código inesperado): o processo existe, só não dá para sinalizar.
    return true;
  }
}

async function createLockExclusive(path: string, content: string): Promise<boolean> {
  const temp = `${path}.${randomUUID()}`;
  try {
    await writeFile(temp, content, { flag: 'wx', mode: 0o600 });
    // @external Publica o PID completo: um lock vazio seria tratado como obsoleto por outra instância.
    await link(temp, path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  } finally {
    await unlink(temp).catch(() => undefined);
  }
}

function createHandle(path: string, original: string): InstanceLockHandle {
  return {
    path,
    release: async () => {
      let content: string;
      try {
        content = await readFile(path, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        return;
      }
      if (content !== original) return;
      await unlink(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    },
  };
}

export async function acquireInstanceLock(options: InstanceLockOptions = {}): Promise<InstanceLockHandle> {
  const env = options.env ?? process.env;
  const pid = options.pid ?? process.pid;
  const dir = options.dataDir ?? resolveInstanceDataDir(env);
  const path = join(dir, INSTANCE_LOCK_FILE);

  if (env.ACE_INSTANCE_LOCK === '0') {
    return { path, release: async () => undefined };
  }

  await mkdir(dir, { recursive: true, mode: 0o700 });
  const info: LockInfo = { pid, startedAt: new Date().toISOString() };
  const serialized = `${JSON.stringify({ ...info, id: randomUUID() })}\n`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (await createLockExclusive(path, serialized)) {
      return createHandle(path, serialized);
    }

    let content = '';
    try {
      content = await readFile(path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const parsed = content ? parseLock(content) : null;
    if (parsed?.pid === pid) {
      return createHandle(path, content);
    }
    if (parsed && isProcessAlive(parsed.pid)) {
      throw new InstanceLockError(
        `outra instância do Ace já está rodando (PID ${parsed.pid}). ` +
          'O state.json do yuzuha é single-writer e não pode ser compartilhado entre processos; ' +
          `encerre a instância antiga antes de subir de novo (lock: ${path}).`,
      );
    }
    if (attempt > 0) {
      throw new InstanceLockError(
        `não foi possível adquirir o lock de instância em ${path}: ` +
          'outro processo recriou o arquivo durante a checagem. Tente novamente.',
      );
    }
    await unlink(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  throw new InstanceLockError(`não foi possível adquirir o lock de instância em ${path}.`);
}
