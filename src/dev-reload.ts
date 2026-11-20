import { watch, type FSWatcher } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Yuzuha } from 'yuzuha';
import { emit, explain } from './cli-util.js';
import { emoji } from './emoji.js';
import { applyEnvPlan, planEnv } from './env-file.js';
import { installRuntime } from './live.js';
import { classifyChange, RUNTIME_FILES, type ReloadKind } from './watch-plan.js';

let reloadSeq = 0;

function missingExport(file: string, name: string): Error {
  return new Error(`${file} não exportou '${name}'.`);
}

export async function refreshRuntime(root: string): Promise<void> {
  reloadSeq += 1;
  const stamp = `${Date.now().toString(36)}${reloadSeq.toString(36)}`;
  const load = (file: string) => import(`${pathToFileURL(resolve(root, file)).href}?ace=${stamp}`);
  const [mention, prefixMod, brandMod, joinMod, punishMod, resolveMod, emojiMod, lockMod, formatMod, embedMod, purgeMod, infoMod, dumpMod, paginatorMod, changelogMod, aiAgentMod] = await Promise.all(RUNTIME_FILES.map(load)) as [
    typeof import('./mention.js'),
    typeof import('./prefix.js'),
    typeof import('./brand.js'),
    typeof import('./join-role.js'),
    typeof import('./punish.js'),
    typeof import('./resolve.js'),
    typeof import('./emoji.js'),
    typeof import('./channel-lock.js'),
    typeof import('./format.js'),
    typeof import('./embed.js'),
    typeof import('./purge.js'),
    typeof import('./info.js'),
    typeof import('./emoji-dump.js'),
    typeof import('./paginator.js'),
    typeof import('./changelog.js'),
    typeof import('./ai/agent.js'),
  ];
  if (typeof mention.mentionMessage !== 'function') throw missingExport('src/mention.ts', 'mentionMessage');
  if (typeof mention.isBareMention !== 'function') throw missingExport('src/mention.ts', 'isBareMention');
  if (typeof mention.unknownCommandMessage !== 'function') throw missingExport('src/mention.ts', 'unknownCommandMessage');
  if (typeof prefixMod.prefix !== 'function') throw missingExport('src/prefix.ts', 'prefix');
  if (!brandMod.brand) throw missingExport('src/brand.ts', 'brand');
  if (typeof joinMod.grantJoinRole !== 'function') throw missingExport('src/join-role.ts', 'grantJoinRole');
  if (typeof resolveMod.resolveTarget !== 'function') throw missingExport('src/resolve.ts', 'resolveTarget');
  if (typeof resolveMod.moderationReason !== 'function') throw missingExport('src/resolve.ts', 'moderationReason');
  if (typeof resolveMod.targetUserID !== 'function') throw missingExport('src/resolve.ts', 'targetUserID');
  if (typeof resolveMod.resolveBanTarget !== 'function') throw missingExport('src/resolve.ts', 'resolveBanTarget');
  if (typeof resolveMod.resolveAssetTarget !== 'function') throw missingExport('src/resolve.ts', 'resolveAssetTarget');
  if (typeof punishMod.bindModeration !== 'function') throw missingExport('src/punish.ts', 'bindModeration');
  if (!emojiMod.emoji || typeof emojiMod.emoji !== 'object') throw missingExport('src/emoji.ts', 'emoji');
  for (const [key, value] of Object.entries(emojiMod.emoji)) {
    if (typeof value !== 'string' || value.length === 0) {
      throw new Error(`src/emoji.ts: 'emoji.${key}' não é texto.`);
    }
  }
  const runModeration = punishMod.bindModeration({ resolveTarget: resolveMod.resolveTarget, resolveBanTarget: resolveMod.resolveBanTarget, moderationReason: resolveMod.moderationReason });
  if (typeof runModeration !== 'function') {
    throw new Error('src/punish.ts: bindModeration() não devolveu função.');
  }
  if (typeof lockMod.runChannelLock !== 'function') throw missingExport('src/channel-lock.ts', 'runChannelLock');
  if (typeof formatMod.formatStamp !== 'function') throw missingExport('src/format.ts', 'formatStamp');
  if (typeof formatMod.formatDayStamp !== 'function') throw missingExport('src/format.ts', 'formatDayStamp');
  if (typeof formatMod.formatAge !== 'function') throw missingExport('src/format.ts', 'formatAge');
  if (typeof embedMod.replyUserAsset !== 'function') throw missingExport('src/embed.ts', 'replyUserAsset');
  if (typeof embedMod.replyGuildAsset !== 'function') throw missingExport('src/embed.ts', 'replyGuildAsset');
  if (typeof purgeMod.runPurge !== 'function') throw missingExport('src/purge.ts', 'runPurge');
  if (typeof infoMod.replyUserInfo !== 'function') throw missingExport('src/info.ts', 'replyUserInfo');
  if (typeof infoMod.replyGuildInfo !== 'function') throw missingExport('src/info.ts', 'replyGuildInfo');
  if (typeof dumpMod.replyEmojiDump !== 'function') throw missingExport('src/emoji-dump.ts', 'replyEmojiDump');
  if (typeof dumpMod.replyEmojiList !== 'function') throw missingExport('src/emoji-dump.ts', 'replyEmojiList');
  if (typeof dumpMod.replyEmojiIdDrop !== 'function') throw missingExport('src/emoji-dump.ts', 'replyEmojiIdDrop');
  if (typeof dumpMod.replyStickerDump !== 'function') throw missingExport('src/emoji-dump.ts', 'replyStickerDump');
  if (typeof paginatorMod.startPaginator !== 'function') throw missingExport('src/paginator.ts', 'startPaginator');
  if (typeof changelogMod.replyChangelog !== 'function') throw missingExport('src/changelog.ts', 'replyChangelog');
  if (typeof aiAgentMod.handleAiMessage !== 'function') throw missingExport('src/ai/agent.ts', 'handleAiMessage');
  installRuntime({
    prefix: prefixMod.prefix,
    mentionMessage: mention.mentionMessage,
    isBareMention: mention.isBareMention,
    unknownCommandMessage: mention.unknownCommandMessage,
    grantJoinRole: joinMod.grantJoinRole,
    runModeration,
    runChannelLock: lockMod.runChannelLock,
    targetUserID: resolveMod.targetUserID,
    resolveTarget: resolveMod.resolveTarget,
    resolveBanTarget: resolveMod.resolveBanTarget,
    resolveAssetTarget: resolveMod.resolveAssetTarget,
    moderationReason: resolveMod.moderationReason,
    formatStamp: formatMod.formatStamp,
    formatDayStamp: formatMod.formatDayStamp,
    formatAge: formatMod.formatAge,
    replyUserInfo: infoMod.replyUserInfo,
    replyGuildInfo: infoMod.replyGuildInfo,
    replyUserAsset: embedMod.replyUserAsset,
    replyGuildAsset: embedMod.replyGuildAsset,
    runPurge: purgeMod.runPurge,
    replyEmojiDump: dumpMod.replyEmojiDump,
    replyEmojiList: dumpMod.replyEmojiList,
    replyEmojiIdDrop: dumpMod.replyEmojiIdDrop,
    replyStickerDump: dumpMod.replyStickerDump,
    replyChangelog: changelogMod.replyChangelog,
    startPaginator: paginatorMod.startPaginator,
    handleAiMessage: aiAgentMod.handleAiMessage,
    brand: brandMod.brand,
  });
  // Quem importa emoji segura a referência do módulo original: muta in-place só
  // depois do install, para uma falha acima não deixar os emojis meio-trocados.
  Object.assign(emoji, emojiMod.emoji);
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
  let watcher: FSWatcher;
  try {
    watcher = watch(root, { recursive: true }, (_event, filename) => {
      if (closed || !filename) return;
      const file = relativeChange(root, filename.toString());
      if (!file || classifyChange(file, commandsDir) === 'ignore') return;
      pending.add(file);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const batch = [...pending];
        pending.clear();
        chain = chain.then(async () => {
          if (!closed) await onFiles(batch);
        }).catch((error: unknown) => {
          emit('erro', explain(error));
        });
      }, 150);
    });
  } catch (error) {
    emit('erro', `não deu para observar a pasta. Reinicie para aplicar. ${explain(error)}`);
    return { async close() { closed = true; } };
  }
  watcher.on('error', (error) => {
    if (!closed) emit('erro', `observador caiu — a recarga parou. Reinicie para aplicar. ${explain(error)}`);
  });
  return {
    async close() {
      closed = true;
      clearTimeout(timer);
      watcher.close();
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
