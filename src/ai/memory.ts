import { completeChat } from './client.js';
import type { AiPool } from './pool.js';
import { sanitizeAssistantText } from './prompt.js';
import {
  appendChannelTurn,
  clearChannelTurns,
  getAiStore,
  getChannelTurns,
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

const compactingChannels = new Set<string>();

const memoryKey = (channelId: string): string =>
  JSON.stringify(['channel', channelId, MEMORY_VARIABLE_NAME]);

const memosKey = (scope: MemoScope, targetId: string): string =>
  JSON.stringify([scope, targetId, MEMOS_VARIABLE_NAME]);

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
  const { summary, updatedAt, compactedCount } = raw;
  if (typeof summary !== 'string') return null;
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return null;
  if (
    typeof compactedCount !== 'number' ||
    !Number.isFinite(compactedCount) ||
    compactedCount < 0
  ) {
    return null;
  }
  return {
    summary: truncateText(summary, MAX_SUMMARY_CHARS),
    updatedAt,
    compactedCount: Math.trunc(compactedCount),
  };
}

export async function readChannelSummary(channelId: string): Promise<ChannelMemoryRecord | null> {
  if (!channelId) return null;
  const store = getAiStore();
  if (!store) return null;

  const key = memoryKey(channelId);
  try {
    const raw = store.readVariable
      ? await store.readVariable(key, Date.now)
      : await store.read((state) => {
          if (!Object.hasOwn(state.variables, key)) return undefined;
          const expiry = state.variableExpirations?.[key];
          if (expiry !== undefined && expiry <= Date.now()) return undefined;
          return state.variables[key];
        });
    return parseMemoryRecord(raw);
  } catch {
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

  const payload = {
    summary: truncateText(record.summary, MAX_SUMMARY_CHARS),
    updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : Date.now(),
    compactedCount:
      Number.isFinite(record.compactedCount) && record.compactedCount >= 0
        ? Math.trunc(record.compactedCount)
        : 0,
  };
  const key = memoryKey(channelId);

  try {
    if (store.updateVariables) {
      await store.updateVariables((variables) => {
        variables.set(key, payload, null);
      });
    } else {
      await store.update((state) => {
        state.variables[key] = payload;
        if (state.variableExpirations) {
          delete state.variableExpirations[key];
        }
      });
    }
  } catch {
    // Persistência de resumo é best-effort; falhas do store não devem interromper o fluxo.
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

async function readMemoList(scope: MemoScope, targetId: string | null | undefined): Promise<string[]> {
  if (!targetId) return [];
  const store = getAiStore();
  if (!store) return [];

  const key = memosKey(scope, targetId);
  try {
    const raw = store.readVariable
      ? await store.readVariable(key, Date.now)
      : await store.read((state) => {
          if (!Object.hasOwn(state.variables, key)) return undefined;
          const expiry = state.variableExpirations?.[key];
          if (expiry !== undefined && expiry <= Date.now()) return undefined;
          return state.variables[key];
        });
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string') {
        const clean = truncateText(item.replace(/\s+/g, ' '), MAX_MEMO_FACT_CHARS);
        if (clean.length > 0) out.push(clean);
      }
    }
    return out.slice(-MAX_MEMOS_PER_SCOPE);
  } catch {
    return [];
  }
}

async function writeMemoList(
  scope: MemoScope,
  targetId: string,
  list: readonly string[],
): Promise<void> {
  const store = getAiStore();
  if (!store) return;

  const trimmed = list
    .map((item) => truncateText(item.replace(/\s+/g, ' '), MAX_MEMO_FACT_CHARS))
    .filter((item) => item.length > 0)
    .slice(-MAX_MEMOS_PER_SCOPE);
  const key = memosKey(scope, targetId);

  try {
    if (store.updateVariables) {
      await store.updateVariables((variables) => {
        variables.set(key, trimmed, null);
      });
    } else {
      await store.update((state) => {
        state.variables[key] = trimmed;
        if (state.variableExpirations) {
          delete state.variableExpirations[key];
        }
      });
    }
  } catch {
    // Persistência de memórias é best-effort.
  }
}

export async function readUserMemos(userId: string): Promise<string[]> {
  return readMemoList('user', userId);
}

export async function readGuildMemos(guildId: string | null | undefined): Promise<string[]> {
  return readMemoList('guild', guildId);
}

async function deleteVariableKey(key: string): Promise<void> {
  const store = getAiStore();
  if (!store) return;
  try {
    if (store.updateVariables) {
      await store.updateVariables((variables) => {
        variables.delete(key);
      });
    } else {
      await store.update((state) => {
        delete state.variables[key];
        if (state.variableExpirations) {
          delete state.variableExpirations[key];
        }
      });
    }
  } catch {
    // Limpeza de memória é best-effort.
  }
}

export async function clearChannelMemory(channelId: string): Promise<void> {
  if (!channelId) return;
  clearChannelTurns(channelId);
  await deleteVariableKey(memoryKey(channelId));
}

export async function clearUserMemos(userId: string): Promise<void> {
  if (!userId) return;
  await deleteVariableKey(memosKey('user', userId));
}

export async function clearGuildMemos(guildId: string | null | undefined): Promise<void> {
  if (!guildId) return;
  await deleteVariableKey(memosKey('guild', guildId));
}

export async function saveParsedMemos(
  userId: string,
  guildId: string | null | undefined,
  memos: readonly ParsedMemo[],
): Promise<number> {
  if (memos.length === 0) return 0;

  const userFacts: string[] = [];
  const guildFacts: string[] = [];
  for (const memo of memos) {
    if (memo.scope === 'user') userFacts.push(memo.fact);
    else if (memo.scope === 'guild' && guildId) guildFacts.push(memo.fact);
  }

  let saved = 0;

  const mergeAndSave = async (
    scope: MemoScope,
    targetId: string,
    incoming: readonly string[],
  ): Promise<void> => {
    if (incoming.length === 0) return;
    const current = await readMemoList(scope, targetId);
    const seen = new Set(current.map((item) => item.toLowerCase()));
    const next = [...current];
    let added = 0;
    for (const fact of incoming) {
      const normalized = fact.toLowerCase();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      next.push(fact);
      added += 1;
    }
    if (added > 0) {
      await writeMemoList(scope, targetId, next.slice(-MAX_MEMOS_PER_SCOPE));
      saved += added;
    }
  };

  const tasks: Promise<void>[] = [];
  if (userId && userFacts.length > 0) {
    tasks.push(mergeAndSave('user', userId, userFacts));
  }
  if (guildId && guildFacts.length > 0) {
    tasks.push(mergeAndSave('guild', guildId, guildFacts));
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  return saved;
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
  now?: number;
}): Promise<{
  turns: readonly AiTurn[];
  summary: string | null;
  userMemos: readonly string[];
  guildMemos: readonly string[];
  historyMessages: ChatMessage[];
}> {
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
  config: AiConfig;
  pool: AiPool;
  now: number;
}): Promise<void> {
  const { channelId, config, pool, now } = params;
  if (compactingChannels.has(channelId)) return;
  compactingChannels.add(channelId);

  try {
    const removed = trimChannelTurns(channelId, config.maxMemoryTurns);
    if (removed.length === 0) return;

    const existing = await readChannelSummary(channelId);
    const transcript = removed
      .map((turn) => {
        const speaker = turn.role === 'user' ? turn.author?.trim() || 'usuário' : 'ace';
        const snippet = truncateText(turn.content.replace(/\s+/g, ' '), MAX_COMPACT_TURN_CHARS);
        return `- ${speaker}: ${snippet}`;
      })
      .join('\n');

    const userSections: string[] = [];
    if (existing && existing.summary.length > 0) {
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

    const nextSummary = completion.content ? cleanCompactedSummary(completion.content) : '';
    if (!nextSummary) return;

    await writeChannelSummary(channelId, {
      summary: nextSummary,
      updatedAt: now,
      compactedCount: (existing?.compactedCount ?? 0) + removed.length,
    });
  } catch {
    // Compactação em background é best-effort e nunca deve propagar rejeição.
  } finally {
    compactingChannels.delete(channelId);
  }
}

export function recordTurnAndMaybeCompact(params: {
  channelId: string;
  authorName: string;
  authorId?: string;
  userText: string;
  assistantText: string;
  config: AiConfig;
  pool: AiPool;
  now?: number;
}): void {
  const { channelId, authorName, authorId, userText, assistantText, config, pool } = params;
  if (!channelId) return;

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
      config,
      pool,
      now,
    }).catch(() => {
      // Garantir ausência de unhandledRejection em qualquer cenário.
    });
  }
}
