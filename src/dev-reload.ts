import { watch, type FSWatcher } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Yuzuha } from 'yuzuha';
import { emit, explain } from './cli-util.js';
import { emoji } from './emoji.js';
import { applyEnvPlan, planEnv } from './env-file.js';
import { installRuntime, runtimeFromModules } from './live.js';
import { classifyChange, RUNTIME_FILES, type ReloadKind } from './watch-plan.js';

let reloadSeq = 0;

function missingExport(file: string, name: string): Error {
  return new Error(`${file} não exportou '${name}'.`);
}

export async function refreshRuntime(root: string): Promise<void> {
  reloadSeq += 1;
  const stamp = `${Date.now().toString(36)}${reloadSeq.toString(36)}`;
  const load = (file: string) => import(`${pathToFileURL(resolve(root, file)).href}?ace=${stamp}`);
  const modules = Object.fromEntries(await Promise.all(RUNTIME_FILES.map(async (file) => [file, await load(file)] as const)));
  const resolveMod = modules['src/resolve.ts'] as typeof import('./resolve.js');
  const { bindModeration } = modules['src/punish.ts'] as typeof import('./punish.js');
  const { emoji: nextEmoji } = modules['src/emoji.ts'] as typeof import('./emoji.js');
  const { brand } = modules['src/brand.ts'] as typeof import('./brand.js');
  for (const [file, mod, name] of [
    ['src/resolve.ts', resolveMod, 'resolveTarget'],
    ['src/resolve.ts', resolveMod, 'resolveBanTarget'],
    ['src/resolve.ts', resolveMod, 'moderationReason'],
    ['src/punish.ts', { bindModeration }, 'bindModeration'],
  ] as const) {
    if (typeof (mod as Record<string, unknown>)[name] !== 'function') throw missingExport(file, name);
  }
  if (!nextEmoji || typeof nextEmoji !== 'object') throw missingExport('src/emoji.ts', 'emoji');
  for (const [key, value] of Object.entries(nextEmoji)) {
    if (typeof value !== 'string' || value.length === 0) {
      throw new Error(`src/emoji.ts: 'emoji.${key}' não é texto.`);
    }
  }
  if (!brand) throw missingExport('src/brand.ts', 'brand');
  const runModeration = bindModeration(resolveMod);
  if (typeof runModeration !== 'function') {
    throw new Error('src/punish.ts: bindModeration() não devolveu função.');
  }
  installRuntime(runtimeFromModules(Object.values(modules), runModeration, brand));
  Object.assign(emoji, nextEmoji);
}

export function relativeChange(root: string, filename: string): string | undefined {
  const absolute = isAbsolute(filename) ? filename : join(root, filename);
  const rel = relative(root, absolute);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return undefined;
  return rel;
}

export function watchProject(root: string, commandsPath: string, onFiles: (files: string[]) => Promise<void>): { close(): Promise<void> } {
  const commandsDir = relative(root, commandsPath);
  let closed = false;
  let timer: NodeJS.Timeout | undefined;
  let chain = Promise.resolve();
  const pending = new Set<string>();
  const watchers = new Map<string, FSWatcher>();
  const trees = new Set([join(root, 'src'), commandsPath]);
  function observe(dir: string): void {
    watchers.get(dir)?.close();
    try {
      const watcher = watch(dir, { recursive: dir !== root }, (event, filename) => {
        if (closed || !filename) return;
        const path = join(dir, filename);
        if (dir === root && event === 'rename' && trees.has(path)) observe(path);
        const file = relativeChange(root, path);
        if (!file || classifyChange(file, commandsDir) === 'ignore') return;
        pending.add(file);
        clearTimeout(timer);
        timer = setTimeout(() => {
          const batch = [...pending];
          pending.clear();
          chain = chain.then(async () => {
            if (!closed) await onFiles(batch);
          }).catch((error: unknown) => emit('erro', explain(error)));
        }, 150);
      });
      watcher.on('error', (error) => {
        if (!closed) emit('erro', `observador caiu em ${dir}: ${explain(error)}`);
      });
      watchers.set(dir, watcher);
    } catch (error) {
      emit('erro', `não deu para observar ${dir}. Reinicie para aplicar. ${explain(error)}`);
    }
  }
  observe(root);
  for (const dir of trees) observe(dir);
  return {
    async close() {
      closed = true;
      clearTimeout(timer);
      for (const watcher of watchers.values()) watcher.close();
      await Promise.race([chain, new Promise<void>((done) => setTimeout(done, 3_000).unref())]);
    },
  };
}

export async function applyChanges(root: string, bot: Yuzuha, commandsPath: string, shellEnv: ReadonlySet<string>, filenames: string[]): Promise<void> {
  const files = new Set<string>();
  for (let i = 0; i < filenames.length; i += 1) {
    const rel = relativeChange(root, filenames[i]!);
    if (rel) files.add(rel);
  }
  const commandsDir = relative(root, commandsPath);
  const kinds = new Map<ReloadKind, string[]>();
  for (const file of files) {
    const kind = classifyChange(file, commandsDir);
    let list = kinds.get(kind);
    if (!list) {
      list = [];
      kinds.set(kind, list);
    }
    list.push(file);
  }
  const envFiles = kinds.get('env') ?? [];
  if (envFiles.length) {
    try {
      const plan = planEnv(await readFile(join(root, '.env'), 'utf8'), process.env, shellEnv);
      applyEnvPlan(plan, process.env);
      if (plan.prefix) emit('prefixo', plan.prefix);
      const keys = plan.assignments.filter((item) => item.key !== 'PREFIX').map((item) => item.key);
      if (keys.length) emit('env', keys.join(', '));
      if (plan.tokenChanged) emit('token', 'FLUXER_BOT_TOKEN mudou no .env. Este processo segue com o token anterior. Reinicie para aplicar.');
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? error.code : undefined;
      if (code === 'ENOENT') emit('env', 'o .env sumiu — nada mudou.');
      else emit('erro', explain(error));
    }
  }
  const runtimeFiles = kinds.get('runtime') ?? [];
  if (runtimeFiles.length) {
    try {
      await refreshRuntime(root);
      emit('runtime', runtimeFiles.join(', '));
    } catch (error) {
      emit('erro', `${runtimeFiles.join(', ')}\n${explain(error)}`);
    }
  }
  if (kinds.has('commands')) {
    try {
      await bot.reload(commandsPath);
      const names = bot.listCommands().filter((command) => !command.hidden).map((command) => command.name).sort();
      emit('comandos', names.length ? names.join(', ') : 'nenhum');
    } catch (error) {
      emit('erro', explain(error));
    }
  }
  const restart = kinds.get('restart') ?? [];
  if (restart.length) emit('config', `reinicie o dev para aplicar: ${restart.join(', ')}`);
}
