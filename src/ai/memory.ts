import type { JsonValue } from 'yuzuha';
import { logAiWarn } from '../metrics.js';
import { readVariable, updateVariables, valueOf } from '../variables.js';
import { completeChat } from './client.js';
import type { AiPool } from './pool.js';
import { sanitizeAssistantText } from './prompt.js';
import {
  DEFAULT_MEMORY_MEMO_TTL_MS,
  DEFAULT_MEMORY_SUMMARY_TTL_MS,
  loadAiConfig,
} from './config.js';
import {
  appendChannelTurn,
  clearChannelTurns,
  clearGuildTurns,
  clearUserTurns,
  getAiStore,
  getChannelTurns,
  rememberChannelGuild,
  trimChannelTurns,
} from './state.js';
import type {
  AiConfig,
  AiTurn,
  ChannelMemoryRecord,
  ChatMessage,
  MemoScope,
  ParsedMemo,
} from './types.js';

export const MAX_SUMMARY_CHARS = 900;
export const MAX_TURN_CHARS = 700;
export const MAX_MEMOS_PER_SCOPE = 20;
export const MAX_MEMO_FACT_CHARS = 180;
export const MEMORY_SCHEMA_VERSION = 1;
export const MEMORY_CHANNEL_PREFIX = 'ai_memory/channel/';

const MEMORY_VARIABLE_NAME = 'ai_memory';
const MEMOS_VARIABLE_NAME = 'ai_memos';
const MAX_REFERENCED_CHARS = 280;
const MAX_COMPACT_TURN_CHARS = 400;
const COMPACT_EXTRA_TURNS = 4;
const COMPACT_MAX_TOKENS = 260;
const COMPACT_TIMEOUT_MS = 12_000;

const BLOCKED_MEMO_RE =
  /(?:api[_-]?key|token|senha|password|secret|bearer\s+|sk-|tvly-|me\s+desrespeit|me\s+xing|revanche|vingan[çc]a)/i;

const COMPACT_SYSTEM_PROMPT = [
  'compacte o histórico do canal em 3 a 5 tópicos curtos, factuais e neutros em português do brasil, usando "- " e tudo em minúscula (exceto siglas técnicas e nomes próprios).',
  'mantenha fatos, decisões, nomes, preferências e pendências; descarte saudações, conversa fiada e tom formal de atendimento.',
  'responda só com os tópicos, sem título, sem negrito e sem introdução.',
].join('\n');

const SUMMARY_TITLE_PREFIX_RE =
  /^(?:resumo(?:\s+do\s+canal|\s+da\s+conversa)?|mem[oó]ria(?:\s+do\s+canal)?|contexto(?:\s+recente)?)\s*:?\s*\n+(?=-\s+)/i;

type CompactionJob = {
  guildId?: string | null;
  participants: Set<string>;
};

const compactingChannels = new Map<string, CompactionJob>();

const memoryKey = (channelId: string): string =>
  JSON.stringify(['global', 'ace', `${MEMORY_CHANNEL_PREFIX}${channelId}`]);

const legacyMemoryKey = (channelId: string): string =>
  JSON.stringify(['channel', channelId, MEMORY_VARIABLE_NAME]);

const memosKey = (scope: MemoScope, targetId: string): string =>
  JSON.stringify([scope, targetId, MEMOS_VARIABLE_NAME]);


let memoryPersistenceFailures = 0;

export function getMemoryPersistenceFailureCount(): number {
  return memoryPersistenceFailures;
}

function notePersistenceFailure(operation: string, error: unknown): void {
  memoryPersistenceFailures += 1;
  const detail = error instanceof Error ? error.message : String(error);
  logAiWarn(`memória: ${operation} falhou (${detail.slice(0, 120)})`);
}

function expiryFromTtl(ttlMs: number): number | null {
  return ttlMs > 0 ? Date.now() + ttlMs : null;
}

function channelMemoryPayload(record: ChannelMemoryRecord): JsonValue {
  return {
    schemaVersion: MEMORY_SCHEMA_VERSION,
    summary: truncateText(record.summary, MAX_SUMMARY_CHARS),
    updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : Date.now(),
    compactedCount:
      Number.isFinite(record.compactedCount) && record.compactedCount >= 0
        ? Math.trunc(record.compactedCount)
        : 0,
    ...(typeof record.guildId === 'string' && record.guildId.length > 0 ? { guildId: record.guildId } : {}),
    ...(Array.isArray(record.participantIds) && record.participantIds.length > 0
      ? { participantIds: [...new Set(record.participantIds)].slice(0, 100) }
      : {}),
  };
}

function memoListPayload(list: readonly string[]): JsonValue {
  return {
    schemaVersion: MEMORY_SCHEMA_VERSION,
    updatedAt: Date.now(),
    items: list.slice(-MAX_MEMOS_PER_SCOPE),
  };
}

function memoryChannelId(key: string): string | undefined {
  if (!key.includes(MEMORY_VARIABLE_NAME)) return;
  let parts: unknown;
  try {
    parts = JSON.parse(key);
  } catch {
    return;
  }
  if (!Array.isArray(parts) || parts.length !== 3) return;
  const [scope, subject, name] = parts;
  if (scope === 'channel' && name === MEMORY_VARIABLE_NAME && typeof subject === 'string') return subject;
  if (
    scope === 'global' &&
    subject === 'ace' &&
    typeof name === 'string' &&
    name.startsWith(MEMORY_CHANNEL_PREFIX)
  ) {
    return name.slice(MEMORY_CHANNEL_PREFIX.length);
  }
  return undefined;
}

function memoryRetention(): { summaryTtlMs: number; memoTtlMs: number } {
  const config = loadAiConfig();
  return {
    summaryTtlMs: config.memorySummaryTtlMs ?? DEFAULT_MEMORY_SUMMARY_TTL_MS,
    memoTtlMs: config.memoryMemoTtlMs ?? DEFAULT_MEMORY_MEMO_TTL_MS,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sliceSafe(text: string, maxLen: number): string {
  if (maxLen <= 0) return '';
  let end = Math.min(maxLen, text.length);
  const lastCode = text.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    end -= 1;
  }
  return text.slice(0, end);
}

function truncateText(text: string, maxChars: number): string {
  const trimmed = text.trim();
  if (maxChars <= 0) return '';
  if (trimmed.length <= maxChars) return trimmed;
  if (maxChars === 1) return '…';
  return `${sliceSafe(trimmed, maxChars - 1).trimEnd()}…`;
}

function parseMemoryRecord(raw: unknown): ChannelMemoryRecord | null {
  if (!isRecord(raw)) return null;
  const { summary, updatedAt, compactedCount, schemaVersion, guildId, participantIds } = raw;
  if (typeof schemaVersion === 'number' && schemaVersion > MEMORY_SCHEMA_VERSION) return null;
  if (typeof summary !== 'string') return null;
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return null;
  if (
    typeof compactedCount !== 'number' ||
    !Number.isFinite(compactedCount) ||
    compactedCount < 0
  ) {
    return null;
  }
  const participants = Array.isArray(participantIds)
    ? [...new Set(participantIds.filter((item): item is string => typeof item === 'string' && item.length > 0))].slice(0, 100)
    : [];
  return {
    summary: truncateText(summary, MAX_SUMMARY_CHARS),
    updatedAt,
    compactedCount: Math.trunc(compactedCount),
    ...(typeof guildId === 'string' && guildId.length > 0 ? { guildId } : {}),
    ...(participants.length > 0 ? { participantIds: participants } : {}),
  };
}

export async function readChannelSummary(channelId: string): Promise<ChannelMemoryRecord | null> {
  if (!channelId) return null;
  const store = getAiStore();
  if (!store) return null;

  const key = memoryKey(channelId);
  const legacyKey = legacyMemoryKey(channelId);
  try {
    const raw = await readVariable(store, key);
    if (raw !== undefined) return parseMemoryRecord(raw);

    const legacyRaw = await readVariable(store, legacyKey);
    const legacyParsed = parseMemoryRecord(legacyRaw);
    if (!legacyParsed) return null;

    try {
      return await updateVariables(store, vars => {
        const current = valueOf(vars, key);
        if (current !== undefined) return parseMemoryRecord(current);
        const latestLegacy = parseMemoryRecord(valueOf(vars, legacyKey));
        if (!latestLegacy) return null;
        vars.set(key, channelMemoryPayload(latestLegacy), expiryFromTtl(memoryRetention().summaryTtlMs));
        vars.delete(legacyKey);
        return latestLegacy;
      });
    } catch (error) {
      notePersistenceFailure('migrar resumo legado', error);
      return legacyParsed;
    }
  } catch (error) {
    notePersistenceFailure('ler resumo do canal', error);
    return null;
  }
}

export async function writeChannelSummary(
  channelId: string,
  record: ChannelMemoryRecord,
): Promise<void> {
  if (!channelId) return;
  const store = getAiStore();
  if (!store) return;

  try {
    await updateVariables(store, vars => {
      vars.set(memoryKey(channelId), channelMemoryPayload(record), expiryFromTtl(memoryRetention().summaryTtlMs));
      vars.delete(legacyMemoryKey(channelId));
    });
  } catch (error) {
    notePersistenceFailure('gravar resumo do canal', error);
  }
}

function formatTurnAsMessage(turn: AiTurn): ChatMessage {
  const content = truncateText(turn.content, MAX_TURN_CHARS);
  if (turn.role === 'user') {
    const author = turn.author?.trim();
    if (author && !content.startsWith(`[${author}]: `)) {
      return {
        role: 'user',
        content: truncateText(`[${author}]: ${content}`, MAX_TURN_CHARS),
      };
    }
    return { role: 'user', content };
  }
  return { role: 'assistant', content };
}

function formatCurrentUserMessage(params: {
  authorName: string;
  prompt: string;
  referencedContent?: string | null;
  referencedAuthor?: string | null;
}): string {
  const author = params.authorName.trim() || 'usuário';
  const promptText = truncateText(params.prompt, MAX_TURN_CHARS);
  const referenced = params.referencedContent?.trim();
  if (referenced) {
    const refAuthor = params.referencedAuthor?.trim() || 'mensagem anterior';
    const refSnippet = truncateText(referenced.replace(/\s+/g, ' '), MAX_REFERENCED_CHARS);
    return `[${author}]: [em resposta a ${refAuthor}]: "${refSnippet}"\n${promptText}`;
  }
  return `[${author}]: ${promptText}`;
}

export function parseMemos(raw: string): { cleanText: string; memos: ParsedMemo[] } {
  if (!raw.includes('[[memo:')) {
    return { cleanText: raw, memos: [] };
  }

  let clean = '';
  const memos: ParsedMemo[] = [];
  let cursor = 0;

  while (cursor < raw.length) {
    const start = raw.indexOf('[[memo:', cursor);
    if (start === -1) break;
    clean += raw.slice(cursor, start);
    const end = raw.indexOf(']]', start + 7);
    if (end === -1) {
      cursor = raw.length;
      break;
    }
    const inner = raw.slice(start + 7, end);
    const sep = inner.indexOf('|');
    if (sep !== -1) {
      const scopeRaw = inner.slice(0, sep).trim().toLowerCase();
      const factRaw = inner.slice(sep + 1).replace(/\s+/g, ' ').trim();
      if (scopeRaw === 'user' || scopeRaw === 'guild') {
        if (factRaw.length > 0 && !BLOCKED_MEMO_RE.test(factRaw)) {
          memos.push({
            scope: scopeRaw,
            fact: truncateText(factRaw, MAX_MEMO_FACT_CHARS),
          });
        }
      } else {
        clean += raw.slice(start, end + 2);
      }
    } else {
      clean += raw.slice(start, end + 2);
    }
    cursor = end + 2;
  }

  if (cursor < raw.length) {
    clean += raw.slice(cursor);
  }
  return {
    cleanText: clean.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
    memos,
  };
}


function parseMemoItems(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : isRecord(raw) &&
        (raw.schemaVersion === undefined ||
          (typeof raw.schemaVersion === 'number' && raw.schemaVersion <= MEMORY_SCHEMA_VERSION)) &&
        Array.isArray(raw.items)
      ? raw.items
      : [];
  const out: string[] = [];
  for (const item of source) {
    if (typeof item === 'string') {
      const clean = truncateText(item.replace(/\s+/g, ' '), MAX_MEMO_FACT_CHARS);
      if (clean.length > 0) out.push(clean);
    }
  }
  return out.slice(-MAX_MEMOS_PER_SCOPE);
}

async function readMemoList(scope: MemoScope, targetId: string | null | undefined): Promise<string[]> {
  if (!targetId) return [];
  const store = getAiStore();
  if (!store) return [];

  const key = memosKey(scope, targetId);
  try {
    const raw = await readVariable(store, key);
    const items = parseMemoItems(raw);
    if (Array.isArray(raw) && items.length > 0) {
      try {
        return await updateVariables(store, vars => {
          const latest = valueOf(vars, key);
          if (!Array.isArray(latest)) return parseMemoItems(latest);
          const latestItems = parseMemoItems(latest);
          if (latestItems.length > 0) {
            vars.set(key, memoListPayload(latestItems), expiryFromTtl(memoryRetention().memoTtlMs));
          }
          return latestItems;
        });
      } catch (error) {
        notePersistenceFailure('migrar memórias legadas', error);
      }
    }
    return items;
  } catch (error) {
    notePersistenceFailure('ler memórias', error);
    return [];
  }
}

export async function readUserMemos(userId: string): Promise<string[]> {
  return readMemoList('user', userId);
}

export async function readGuildMemos(guildId: string | null | undefined): Promise<string[]> {
  return readMemoList('guild', guildId);
}

async function deleteVariableKeys(keys: readonly string[], operation: string): Promise<void> {
  if (keys.length === 0) return;
  const store = getAiStore();
  if (!store) return;
  try {
    await updateVariables(store, vars => {
      for (const key of keys) vars.delete(key);
    });
  } catch (error) {
    notePersistenceFailure(operation, error);
    throw error;
  }
}

export async function clearChannelMemory(channelId: string): Promise<void> {
  if (!channelId) return;
  compactingChannels.delete(channelId);
  clearChannelTurns(channelId);
  await deleteVariableKeys(
    [memoryKey(channelId), legacyMemoryKey(channelId)],
    'apagar memória do canal',
  );
}

export async function clearUserMemos(userId: string): Promise<void> {
  if (!userId) return;
  await deleteVariableKeys([memosKey('user', userId)], 'apagar memórias do usuário');
}

async function clearScopedMemory(scope: MemoScope, id: string): Promise<void> {
  if (!id) return;
  for (const [channel, job] of compactingChannels) {
    if (scope === 'user' ? job.participants.has(id) : job.guildId === id) {
      compactingChannels.delete(channel);
    }
  }
  const store = getAiStore();
  if (!store) return;

  const memoKey = memosKey(scope, id);
  const operation = scope === 'user' ? 'apagar memória do usuário' : 'apagar memória do servidor';
  try {
    await store.update(state => {
      const remove = (key: string): void => {
        delete state.variables[key];
        if (state.variableExpirations) delete state.variableExpirations[key];
      };
      remove(memoKey);
      for (const key of Object.keys(state.variables)) {
        const channel = memoryChannelId(key);
        if (!channel) continue;
        const record = state.variables[key];
        if (!isRecord(record)) continue;
        const match = scope === 'user'
          ? Array.isArray(record.participantIds) && record.participantIds.includes(id)
          : record.guildId === id;
        if (!match) continue;
        compactingChannels.delete(channel);
        remove(key);
        if (key === memoryKey(channel)) remove(legacyMemoryKey(channel));
      }
    });
  } catch (error) {
    notePersistenceFailure(operation, error);
    throw error;
  }
}

export async function clearUserMemory(userId: string): Promise<void> {
  if (!userId) return;
  clearUserTurns(userId);
  await clearScopedMemory('user', userId);
}

export async function clearGuildMemos(guildId: string | null | undefined): Promise<void> {
  if (!guildId) return;
  await deleteVariableKeys([memosKey('guild', guildId)], 'apagar memórias do servidor');
}

export async function clearGuildMemory(guildId: string | null | undefined): Promise<void> {
  if (!guildId) return;
  clearGuildTurns(guildId);
  await clearScopedMemory('guild', guildId);
}

export async function saveParsedMemos(
  userId: string,
  guildId: string | null | undefined,
  memos: readonly ParsedMemo[],
): Promise<number> {
  if (memos.length === 0) return 0;
  const store = getAiStore();
  if (!store) return 0;
  const hasUserMemo = Boolean(userId) && memos.some(memo => memo.scope === 'user');
  const hasGuildMemo = Boolean(guildId) && memos.some(memo => memo.scope === 'guild');
  if (!hasUserMemo && !hasGuildMemo) return 0;
  const memoExpiresAt = expiryFromTtl(memoryRetention().memoTtlMs);

  try {
    return await updateVariables(store, vars => {
      let saved = 0;
      for (const scope of ['user', 'guild'] as const) {
        const target = scope === 'user' ? userId : guildId;
        if (!target || !memos.some(memo => memo.scope === scope)) continue;
        const key = memosKey(scope, target);
        const raw = valueOf(vars, key);
        if (isRecord(raw) && typeof raw.schemaVersion === 'number' && raw.schemaVersion > MEMORY_SCHEMA_VERSION) continue;
        const items = parseMemoItems(raw);
        const seen = new Set(items.map(item => item.toLowerCase()));
        const before = items.length;
        for (const memo of memos) {
          if (memo.scope !== scope) continue;
          const fact = truncateText(memo.fact.replace(/\s+/g, ' '), MAX_MEMO_FACT_CHARS);
          if (!fact || seen.has(fact.toLowerCase())) continue;
          seen.add(fact.toLowerCase());
          items.push(fact);
        }
        if (items.length > before) {
          saved += items.length - before;
          vars.set(key, memoListPayload(items), memoExpiresAt);
        }
      }
      return saved;
    });
  } catch (error) {
    notePersistenceFailure('gravar memórias', error);
    return 0;
  }
}

function filterTurnsForAuthor(turns: readonly AiTurn[], userId?: string): readonly AiTurn[] {
  if (!userId) return turns;
  const filtered: AiTurn[] = [];
  for (const turn of turns) {
    if (!turn.authorId || turn.authorId === userId) {
      filtered.push(turn);
    }
  }
  return filtered;
}

export async function buildConversationMessages(params: {
  channelId: string;
  authorName: string;
  userId?: string;
  guildId?: string | null;
  prompt: string;
  referencedContent?: string | null;
  referencedAuthor?: string | null;
  config: AiConfig;
  memoryEnabled?: boolean;
  now?: number;
}): Promise<{
  turns: readonly AiTurn[];
  summary: string | null;
  userMemos: readonly string[];
  guildMemos: readonly string[];
  historyMessages: ChatMessage[];
}> {
  if (params.memoryEnabled === false) {
    return {
      turns: [],
      summary: null,
      userMemos: [],
      guildMemos: [],
      historyMessages: [{ role: 'user', content: formatCurrentUserMessage(params) }],
    };
  }

  const now = params.now ?? Date.now();
  const [record, userMemos, guildMemos] = await Promise.all([
    readChannelSummary(params.channelId),
    params.userId ? readUserMemos(params.userId) : Promise.resolve<string[]>([]),
    params.guildId ? readGuildMemos(params.guildId) : Promise.resolve<string[]>([]),
  ]);
  const summary = record && record.summary.length > 0 ? record.summary : null;

  const recentTurns = getChannelTurns(params.channelId, params.config.memoryTtlMs, now);
  const authorTurns = filterTurnsForAuthor(recentTurns, params.userId);
  const maxTurns = Math.max(0, Math.floor(params.config.maxMemoryTurns));
  const turns = maxTurns > 0 ? authorTurns.slice(-maxTurns) : [];

  const historyMessages: ChatMessage[] = turns
    .filter((turn) => turn.content.trim().length > 0)
    .map(formatTurnAsMessage);

  historyMessages.push({
    role: 'user',
    content: formatCurrentUserMessage(params),
  });

  return {
    turns,
    summary,
    userMemos,
    guildMemos,
    historyMessages,
  };
}

function cleanCompactedSummary(raw: string): string {
  const sanitized = sanitizeAssistantText(raw).replace(SUMMARY_TITLE_PREFIX_RE, '').trim();
  return truncateText(sanitized, MAX_SUMMARY_CHARS);
}

async function compactChannelMemory(params: {
  channelId: string;
  guildId?: string | null;
  config: AiConfig;
  pool: AiPool;
  now: number;
}): Promise<void> {
  const { channelId, guildId, config, pool, now } = params;
  if (compactingChannels.has(channelId)) return;
  const token: CompactionJob = { guildId, participants: new Set<string>() };
  const activeStore = getAiStore();
  compactingChannels.set(channelId, token);
  const stillCurrent = (): boolean =>
    compactingChannels.get(channelId) === token && getAiStore() === activeStore;

  try {
    const removed = trimChannelTurns(channelId, config.maxMemoryTurns);
    if (removed.length === 0) return;
    for (const turn of removed) {
      if (turn.authorId) token.participants.add(turn.authorId);
    }
    const newParticipants = new Set(token.participants);

    const existing = await readChannelSummary(channelId);
    if (!stillCurrent()) return;
    if (!token.guildId && existing?.guildId) token.guildId = existing.guildId;
    for (const participant of existing?.participantIds ?? []) {
      token.participants.add(participant);
    }

    let includePreviousSummary = Boolean(existing && existing.summary.length > 0);
    let compactedCount = (existing?.compactedCount ?? 0) + removed.length;
    if (token.participants.size > 100) {
      if (newParticipants.size > 100) return;
      token.participants = newParticipants;
      includePreviousSummary = false;
      compactedCount = removed.length;
    }

    const transcript = removed
      .map((turn) => {
        const speaker = turn.role === 'user' ? turn.author?.trim() || 'usuário' : 'ace';
        const snippet = truncateText(turn.content.replace(/\s+/g, ' '), MAX_COMPACT_TURN_CHARS);
        return `- ${speaker}: ${snippet}`;
      })
      .join('\n');

    const userSections: string[] = [];
    if (existing && includePreviousSummary) {
      userSections.push(`resumo anterior:\n${existing.summary}`);
    }
    userSections.push(`turnos antigos:\n${transcript}`);

    const messages: readonly ChatMessage[] = [
      {
        role: 'system',
        content: COMPACT_SYSTEM_PROMPT,
      },
      {
        role: 'user',
        content: userSections.join('\n\n'),
      },
    ];

    const completion = await completeChat(pool, config, {
      profile: 'ultra_fast',
      messages,
      disableThinking: true,
      maxTokens: COMPACT_MAX_TOKENS,
      temperature: 0.2,
      timeoutMs: COMPACT_TIMEOUT_MS,
    });

    if (!stillCurrent()) return;
    const nextSummary = completion.content ? cleanCompactedSummary(completion.content) : '';
    if (!nextSummary) return;

    await writeChannelSummary(channelId, {
      summary: nextSummary,
      updatedAt: now,
      compactedCount,
      ...(token.guildId ? { guildId: token.guildId } : {}),
      ...(token.participants.size > 0 ? { participantIds: [...token.participants] } : {}),
    });
  } catch {
    // Compactação em background é best-effort e nunca deve propagar rejeição.
  } finally {
    if (compactingChannels.get(channelId) === token) compactingChannels.delete(channelId);
  }
}

export function recordTurnAndMaybeCompact(params: {
  channelId: string;
  guildId?: string | null;
  authorName: string;
  authorId?: string;
  userText: string;
  assistantText: string;
  config: AiConfig;
  pool: AiPool;
  now?: number;
}): void {
  const { channelId, guildId, authorName, authorId, userText, assistantText, config, pool } = params;
  if (!channelId) return;

  rememberChannelGuild(channelId, guildId);
  const now = params.now ?? Date.now();
  const maxMemoryTurns = Math.max(0, Math.floor(config.maxMemoryTurns));
  const threshold = maxMemoryTurns + COMPACT_EXTRA_TURNS;
  const maxStoredTurns = Math.max(1, maxMemoryTurns) + COMPACT_EXTRA_TURNS;

  const cleanUserText = truncateText(userText, MAX_TURN_CHARS);
  const cleanAssistantText = truncateText(assistantText, MAX_TURN_CHARS);
  const cleanAuthor = authorName.trim();

  let currentCount = 0;

  if (cleanUserText.length > 0) {
    const afterUser = appendChannelTurn(
      channelId,
      {
        role: 'user',
        ...(cleanAuthor.length > 0 ? { author: cleanAuthor } : {}),
        ...(authorId ? { authorId } : {}),
        content: cleanUserText,
        at: now,
      },
      maxStoredTurns,
    );
    currentCount = afterUser.length;
  }

  if (cleanAssistantText.length > 0) {
    const afterAssistant = appendChannelTurn(
      channelId,
      {
        role: 'assistant',
        ...(authorId ? { authorId } : {}),
        content: cleanAssistantText,
        at: now,
      },
      maxStoredTurns,
    );
    currentCount = afterAssistant.length;
  } else if (currentCount === 0) {
    currentCount = getChannelTurns(channelId, config.memoryTtlMs, now).length;
  }

  if (currentCount > threshold && !compactingChannels.has(channelId)) {
    void compactChannelMemory({
      channelId,
      ...(guildId ? { guildId } : {}),
      config,
      pool,
      now,
    }).catch(() => {
      // Garantir ausência de unhandledRejection em qualquer cenário.
    });
  }
}
