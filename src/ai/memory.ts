import { completeChat } from './client.js';
import type { AiPool } from './pool.js';
import {
  appendChannelTurn,
  getAiStore,
  getChannelTurns,
  trimChannelTurns,
} from './state.js';
import type { AiConfig, AiTurn, ChannelMemoryRecord, ChatMessage } from './types.js';

export const MAX_SUMMARY_CHARS = 1_200;
export const MAX_TURN_CHARS = 1_200;

const MEMORY_VARIABLE_NAME = 'ai_memory';
const MAX_REFERENCED_CHARS = 280;
const MAX_COMPACT_TURN_CHARS = 400;
const COMPACT_EXTRA_TURNS = 4;
const COMPACT_MAX_TOKENS = 260;
const COMPACT_TIMEOUT_MS = 12_000;

const compactingChannels = new Set<string>();

const memoryKey = (channelId: string): string =>
  JSON.stringify(['channel', channelId, MEMORY_VARIABLE_NAME]);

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

export async function buildConversationMessages(params: {
  channelId: string;
  authorName: string;
  prompt: string;
  referencedContent?: string | null;
  referencedAuthor?: string | null;
  config: AiConfig;
  now?: number;
}): Promise<{
  turns: readonly AiTurn[];
  summary: string | null;
  historyMessages: ChatMessage[];
}> {
  const now = params.now ?? Date.now();
  const record = await readChannelSummary(params.channelId);
  const summary = record && record.summary.length > 0 ? record.summary : null;

  const recentTurns = getChannelTurns(params.channelId, params.config.memoryTtlMs, now);
  const maxTurns = Math.max(0, Math.floor(params.config.maxMemoryTurns));
  const turns = maxTurns > 0 ? recentTurns.slice(-maxTurns) : [];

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
    historyMessages,
  };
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
      userSections.push(`Resumo anterior:\n${existing.summary}`);
    }
    userSections.push(`Turnos antigos a incorporar:\n${transcript}`);

    const messages: readonly ChatMessage[] = [
      {
        role: 'system',
        content: [
          'Você compacta a memória de conversa de um canal.',
          'Escreva um resumo factual em 3 a 5 tópicos curtos em português do Brasil (usando "- ").',
          'Mantenha fatos, decisões, nomes, preferências e assuntos pendentes; descarte saudações e conversa fiada.',
          'Responda apenas com os tópicos, sem título nem introdução.',
        ].join('\n'),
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

    const nextSummary = completion.content ? truncateText(completion.content, MAX_SUMMARY_CHARS) : '';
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
  userText: string;
  assistantText: string;
  config: AiConfig;
  pool: AiPool;
  now?: number;
}): void {
  const { channelId, authorName, userText, assistantText, config, pool } = params;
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
