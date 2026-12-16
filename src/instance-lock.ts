import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

/** Nome do arquivo de lock dentro do diretório de dados do Ace. */
export const INSTANCE_LOCK_FILE = 'ace.instance.lock';

export interface InstanceLockOptions {
  /** Diretório de dados do Ace (injetável em testes). Padrão: resolução do yuzuha. */
  dataDir?: string;
  env?: Readonly<NodeJS.ProcessEnv>;
  /** PID gravado no lock (injetável em testes). Padrão: process.pid. */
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

/**
 * Mesma resolução de `defaultDataPath('ace')` do yuzuha
 * (node_modules/yuzuha/dist/infrastructure/storage/paths.js):
 * `${XDG_DATA_HOME:-~/.local/share}/yuzuha/ace/state.json`.
 * XDG_DATA_HOME só é aceito quando absoluto; senão cai no fallback.
 */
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
    // EPERM (ou outro código inesperado): o processo existe, só não dá para sinalizar.
    return true;
  }
}

async function createLockExclusive(path: string, info: LockInfo): Promise<boolean> {
  let handle;
  try {
    handle = await open(path, 'wx', 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
  try {
    await handle.writeFile(`${JSON.stringify(info)}\n`, 'utf8');
  } catch (error) {
    await handle.close().catch(() => undefined);
    await unlink(path).catch(() => undefined);
    throw error;
  }
  await handle.close();
  return true;
}

function createHandle(path: string, pid: number): InstanceLockHandle {
  return {
    path,
    release: async () => {
      let content: string;
      try {
        content = await readFile(path, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        // Ilegível: não dá para confirmar que é nosso, então não apaga.
        return;
      }
      const parsed = parseLock(content);
      if (!parsed || parsed.pid !== pid) return;
      await unlink(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    },
  };
}

/**
 * Guard de instância única: o JsonStore do yuzuha é single-writer, então dois
 * processos no mesmo state.json corrompem dados. O lock é um arquivo com o PID
 * do dono; locks de processos mortos são substituídos automaticamente.
 */
export async function acquireInstanceLock(options: InstanceLockOptions = {}): Promise<InstanceLockHandle> {
  const env = options.env ?? process.env;
  const pid = options.pid ?? process.pid;
  const dir = options.dataDir ?? resolveInstanceDataDir(env);
  const path = join(dir, INSTANCE_LOCK_FILE);

  // Escape hatch deliberado: ACE_INSTANCE_LOCK=0 desliga o guard para cenários
  // controlados (testes/ferramentas). Sem o guard, dois processos no mesmo
  // state.json podem corromper os dados, porque o JsonStore é single-writer.
  if (env.ACE_INSTANCE_LOCK === '0') {
    return { path, release: async () => undefined };
  }

  await mkdir(dir, { recursive: true, mode: 0o700 });
  const info: LockInfo = { pid, startedAt: new Date().toISOString() };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (await createLockExclusive(path, info)) {
      return createHandle(path, pid);
    }

    let content = '';
    try {
      content = await readFile(path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      // Ilegível: tratado como obsoleto abaixo, igual a conteúdo inválido.
    }
    const parsed = content ? parseLock(content) : null;
    if (parsed?.pid === pid) {
      // Já é o nosso PID (re-adquirido): segue com o mesmo arquivo.
      return createHandle(path, pid);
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
    // PID morto ou conteúdo inválido/ilegível: remove o lock obsoleto e tenta uma vez.
    await unlink(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  throw new InstanceLockError(`não foi possível adquirir o lock de instância em ${path}.`);
}
