import { SDK, type Embed } from 'yuzuha';

import { emoji } from '../emoji.js';
import { logAiTurn, logAiWarn } from '../metrics.js';
import { prefix } from '../prefix.js';
import { completeChat } from './client.js';
import { loadAiConfig } from './config.js';
import {
  buildConversationMessages,
  parseMemos,
  recordTurnAndMaybeCompact,
  saveParsedMemos,
} from './memory.js';
import {
  buildSearchFallbackAnswer,
  buildSystemPrompt,
  claimsSearchUnavailable,
  sanitizeAssistantText,
} from './prompt.js';
import { routeRequest } from './router.js';
import {
  admitConversation,
  checkAiRateLimit,
  getSharedPool,
  isAgentMessage,
  isDuplicateMessage,
  markAgentMessage,
} from './state.js';
import { executeToolCalls, getToolSchemas } from './tools/index.js';
import type {
  AiBotLike,
  AiMessageLike,
  ChatMessage,
  SourceLink,
  ToolExecutionContext,
} from './types.js';

export type AiTrigger = 'mention' | 'reply' | 'dm';

export type ExtractedAiPrompt = {
  readonly prompt: string;
  readonly trigger: AiTrigger;
};

export type HandleAiMessageOptions = {
  readonly commandPrefix?: string;
  readonly env?: Readonly<NodeJS.ProcessEnv>;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
};

const FLUXER_MESSAGE_CEILING = 2_000;
const DEFAULT_CHUNK_LIMIT = 1_950;
const TYPING_REFRESH_MS = 7_000;
const MAX_EMBEDS_PER_REPLY = 4;
const MAX_FOOTER_SOURCES = 3;
const MAX_SOURCE_LABEL_CHARS = 48;
const MAX_MENTION_REGEX_CACHE = 64;

const BARE_MENTION_MARKER = 'Heey! Me chamo **Ace**';
const UNKNOWN_COMMAND_MARKER = 'não consegui encontrar nenhum comando';
const URL_PRESENCE_RE = /https?:\/\//i;
const HTTP_URL_RE = /^https?:\/\//i;
const REGEXP_SPECIAL_RE = /[.*+?^${}()|[\]\\]/g;

const mentionRegexCache = new Map<string, RegExp>();

function escapeRegExp(value: string): string {
  return value.replace(REGEXP_SPECIAL_RE, '\\$&');
}

function getMentionRegex(selfId: string): RegExp {
  let re = mentionRegexCache.get(selfId);
  if (!re) {
    if (mentionRegexCache.size >= MAX_MENTION_REGEX_CACHE) {
      const oldest = mentionRegexCache.keys().next().value;
      if (oldest !== undefined) mentionRegexCache.delete(oldest);
    }
    re = new RegExp(`<@!?${escapeRegExp(selfId)}>`, 'g');
    mentionRegexCache.set(selfId, re);
  }
  return re;
}

function sliceSafeEnd(text: string, maxLen: number): number {
  let end = Math.min(maxLen, text.length);
  if (end > 1) {
    const lastCode = text.charCodeAt(end - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      end -= 1;
    }
  }
  return Math.max(1, end);
}

function extractSentMessageId(sent: unknown): string | null {
  if (typeof sent !== 'object' || sent === null) return null;
  const id = (sent as { id?: unknown }).id;
  return typeof id === 'string' && id.trim().length > 0 ? id : null;
}

function formatSourceLabel(source: SourceLink): string {
  const cleaned = source.title
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[[\]()]/g, '')
    .trim();
  if (cleaned.length > 0) {
    return cleaned.length > MAX_SOURCE_LABEL_CHARS
      ? `${cleaned.slice(0, MAX_SOURCE_LABEL_CHARS - 1).trimEnd()}…`
      : cleaned;
  }
  try {
    return new URL(source.url).hostname.replace(/^www\./i, '');
  } catch {
    return 'fonte';
  }
}

function formatSourcesFooter(sources: readonly SourceLink[]): string {
  const links: string[] = [];
  for (const source of sources) {
    const url = source.url.trim();
    if (!HTTP_URL_RE.test(url)) continue;
    const safeUrl = url.replace(/[)<>]/g, (ch) => encodeURIComponent(ch));
    links.push(`[${formatSourceLabel(source)}](${safeUrl})`);
    if (links.length >= MAX_FOOTER_SOURCES) break;
  }
  if (links.length === 0) return '';
  return `-# Fontes: ${links.join(' · ')}`;
}

async function safeReply(
  message: AiMessageLike,
  payload: string | { content?: string; embeds?: SDK.EmbedBuilder[]; allowedMentions?: Record<string, unknown> },
): Promise<unknown> {
  try {
    return await message.reply(payload, { ping: false });
  } catch {
    return undefined;
  }
}

export function extractAiPrompt(
  message: AiMessageLike,
  selfId: string,
  commandPrefix: string,
): ExtractedAiPrompt | null {
  if (!selfId || message.author.bot) return null;

  const rawContent = message.content ?? '';
  const trimmed = rawContent.trim();
  if (trimmed.length === 0) return null;

  if (
    commandPrefix.length > 0 &&
    (rawContent.startsWith(commandPrefix) || trimmed.startsWith(commandPrefix))
  ) {
    return null;
  }

  const mentionRe = getMentionRegex(selfId);
  const withoutMentions = rawContent.replace(mentionRe, '');
  const hasMentionToken = withoutMentions !== rawContent;
  const mentionedInList =
    message.mentions === undefined
      ? hasMentionToken
      : message.mentions.some((user) => user.id === selfId);

  if (hasMentionToken && mentionedInList) {
    const prompt = withoutMentions.trim();
    if (prompt.length === 0) {
      return null;
    }
    return { prompt, trigger: 'mention' };
  }

  const ref = message.referencedMessage;
  if (ref && ref.author?.id === selfId) {
    const isTracked = Boolean(ref.id && isAgentMessage(ref.id));
    const refContent = ref.content?.trim() ?? '';
    const isStaticNotice =
      refContent.includes(BARE_MENTION_MARKER) || refContent.includes(UNKNOWN_COMMAND_MARKER);
    if (isTracked || !isStaticNotice) {
      return { prompt: trimmed, trigger: 'reply' };
    }
  }

  const guildId = message.guildId ?? message.guildID ?? null;
  if (!guildId) {
    return { prompt: trimmed, trigger: 'dm' };
  }

  return null;
}

export function splitReplyChunks(text: string, limit = DEFAULT_CHUNK_LIMIT): string[] {
  const normalized = text.trim();
  if (normalized.length === 0) return [];

  const safeLimit = Math.max(1, Math.min(FLUXER_MESSAGE_CEILING, Math.floor(limit)));
  if (normalized.length <= safeLimit) {
    return [normalized];
  }

  const chunks: string[] = [];
  const minPreferredBreak = Math.floor(safeLimit * 0.3);
  let remaining = normalized;

  while (remaining.length > safeLimit) {
    const maxEnd = sliceSafeEnd(remaining, safeLimit);
    const window = remaining.slice(0, maxEnd);

    let splitAt = -1;
    let skipChars = 0;

    const paraBreak = window.lastIndexOf('\n\n');
    if (paraBreak >= minPreferredBreak) {
      splitAt = paraBreak;
      skipChars = 2;
    } else {
      const lineBreak = window.lastIndexOf('\n');
      if (lineBreak >= minPreferredBreak) {
        splitAt = lineBreak;
        skipChars = 1;
      } else {
        const spaceBreak = window.lastIndexOf(' ');
        if (spaceBreak >= minPreferredBreak) {
          splitAt = spaceBreak;
          skipChars = 1;
        }
      }
    }

    if (splitAt > 0) {
      const piece = remaining.slice(0, splitAt).trimEnd();
      if (piece.length > 0) {
        chunks.push(piece);
      }
      remaining = remaining.slice(splitAt + skipChars).trimStart();
    } else {
      const piece = remaining.slice(0, maxEnd);
      if (piece.length > 0) {
        chunks.push(piece);
      }
      remaining = remaining.slice(maxEnd);
    }
  }

  const tail = remaining.trim();
  if (tail.length > 0) {
    chunks.push(tail);
  }

  return chunks;
}

function toFluxerEmbed(item: Embed): SDK.EmbedBuilder {
  const builder = new SDK.EmbedBuilder();
  if (item.url !== undefined) builder.setURL(item.url);
  if (item.title !== undefined) builder.setTitle(item.title);
  if (item.description !== undefined) builder.setDescription(item.description);
  if (item.color !== undefined) builder.setColor(item.color);
  if (item.timestamp !== undefined) builder.setTimestamp(new Date(item.timestamp));
  if (item.author) {
    builder.setAuthor({
      name: item.author.name,
      ...(item.author.url === undefined ? {} : { url: item.author.url }),
      ...(item.author.iconURL === undefined ? {} : { iconURL: item.author.iconURL }),
    });
  }
  if (item.fields && item.fields.length > 0) builder.setFields(...item.fields);
  if (item.footer) {
    builder.setFooter({
      text: item.footer.text,
      ...(item.footer.iconURL === undefined ? {} : { iconURL: item.footer.iconURL }),
    });
  }
  if (item.image) {
    builder.setImage(item.image.description === undefined ? item.image.url : { url: item.image.url, description: item.image.description });
  }
  if (item.thumbnail) {
    builder.setThumbnail(item.thumbnail.description === undefined ? item.thumbnail.url : { url: item.thumbnail.url, description: item.thumbnail.description });
  }
  return builder;
}

function maxTokensForProfile(profile: string, cap: number): number {
  if (profile === 'ultra_fast') return Math.min(cap, 160);
  if (profile === 'fast') return Math.min(cap, 420);
  if (profile === 'agent') return Math.min(cap, 520);
  return cap;
}

export async function handleAiMessage(
  message: AiMessageLike,
  bot: AiBotLike,
  options?: HandleAiMessageOptions,
): Promise<boolean> {
  const selfId = bot.client.user?.id;
  if (!selfId) return false;

  const config = loadAiConfig(options?.env);
  if (!config.enabled) return false;

  const commandPrefix = options?.commandPrefix ?? prefix();
  const extracted = extractAiPrompt(message, selfId, commandPrefix);
  if (!extracted) return false;

  const guildId = message.guildId ?? message.guildID ?? null;
  if (extracted.trigger === 'dm' && !config.allowDms) return false;

  const isOwner = Boolean(bot.owners?.includes(message.author.id));
  if (config.ownersOnly && !isOwner) return false;

  const nowFn = options?.now ?? Date.now;
  const nowMs = nowFn();
  if (isDuplicateMessage(message.id, nowMs)) return false;

  const admission = admitConversation({
    userId: message.author.id,
    maxConcurrentAuthors: config.maxConcurrentAuthors,
  });
  if (!admission.admitted) {
    const notice =
      admission.reason === 'flood'
        ? `${emoji.unhappy} calma aí, já tô respondendo tua última mensagem...`
        : `${emoji.unhappy} tô respondendo ${config.maxConcurrentAuthors} pessoas ao mesmo tempo agora, espera um segundinho e manda de novo.`;
    logAiWarn(
      admission.reason === 'flood'
        ? `flood bloqueado (${message.author.username ?? message.author.id})`
        : `fila cheia (${admission.activeAuthors}/${config.maxConcurrentAuthors} ativos)`,
    );
    await safeReply(message, notice);
    return true;
  }

  const releaseSlot = admission.release;

  const rateLimit = checkAiRateLimit({
    userId: message.author.id,
    guildId,
    isOwner,
    config,
    now: nowMs,
  });
  if (!rateLimit.allowed) {
    releaseSlot();
    const secs = Math.max(1, Math.ceil(rateLimit.retryAfterMs / 1_000));
    const notice =
      rateLimit.scope === 'guild'
        ? `${emoji.unhappy} Muitas mensagens por aqui agora — aguarde ${secs}s antes de falar comigo de novo.`
        : `${emoji.unhappy} Calma lá — aguarde ${secs}s antes de falar comigo de novo.`;
    logAiWarn(`rate limit (${rateLimit.scope}, ${secs}s)`);
    await safeReply(message, notice);
    return true;
  }

  const channelId =
    message.channelId ??
    message.channelID ??
    (guildId ? `guild:${guildId}:${message.author.id}` : `dm:${message.author.id}`);

  let typingTimer: ReturnType<typeof setInterval> | undefined;
  const turnStartedAt = performance.now();

  try {
    if (typeof message.channel?.sendTyping === 'function') {
      const triggerTyping = (): void => {
        void message.channel?.sendTyping?.().catch(() => {});
      };
      triggerTyping();
      typingTimer = setInterval(triggerTyping, TYPING_REFRESH_MS);
      typingTimer.unref?.();
    }

    const hasReferencedMessage = Boolean(message.referencedMessage?.content?.trim());
    const decision = routeRequest(extracted.prompt, { hasReferencedMessage });

    const authorName =
      message.author.globalName?.trim() ||
      message.author.username?.trim() ||
      message.author.id;
    const referencedAuthor =
      message.referencedMessage?.author?.globalName?.trim() ||
      message.referencedMessage?.author?.username?.trim() ||
      null;

    const conversation = await buildConversationMessages({
      channelId,
      authorName,
      userId: message.author.id,
      guildId,
      prompt: extracted.prompt,
      referencedContent: message.referencedMessage?.content ?? null,
      referencedAuthor,
      config,
      now: nowMs,
    });

    const tools = getToolSchemas(decision.tools);
    const hasTools = tools.length > 0;
    const hasWebTools =
      decision.tools.includes('web_search') || decision.tools.includes('fetch_page');

    const systemPrompt = buildSystemPrompt({
      now: new Date(nowMs),
      hasTools,
      hasWebTools,
      memorySummary: conversation.summary,
      userMemos: conversation.userMemos,
      guildMemos: conversation.guildMemos,
      authorName,
    });

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...conversation.historyMessages,
    ];

    const pool = getSharedPool(config, {
      ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      ...(options?.now ? { now: options.now } : {}),
      onWarn: logAiWarn,
    });

    const toolCtx: ToolExecutionContext = {
      config,
      channelId,
      guildId,
      userId: message.author.id,
      ...(options?.now ? { now: options.now } : {}),
      ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    };

    const collectedEmbeds: Embed[] = [];
    const collectedSources: SourceLink[] = [];
    const seenSourceUrls = new Set<string>();
    const toolTimings: { readonly name: string; readonly ms: number; readonly ok: boolean }[] = [];
    const maxToolSteps = Math.max(0, Math.floor(config.maxToolSteps));

    let finalText = '';
    let lastModel = config.models[decision.profile];
    let lastAccountIndex = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalNeurons = 0;
    let hasUsage = false;
    let firstTtftMs: number | undefined;
    let totalGenMs = 0;
    let hasStreamed = false;

    const stepMaxTokens = maxTokensForProfile(decision.profile, config.maxCompletionTokens);

    for (let step = 0; step <= maxToolSteps; step += 1) {
      const canUseTools = hasTools && step < maxToolSteps;
      const stepTemperature = canUseTools && step === 0 ? 0.35 : 0.72;
      const result = await completeChat(pool, config, {
        profile: decision.profile,
        messages,
        ...(canUseTools ? { tools } : {}),
        disableThinking: decision.disableThinking,
        maxTokens: stepMaxTokens,
        temperature: stepTemperature,
        timeoutMs: config.requestTimeoutMs,
      });

      lastModel = result.model;
      lastAccountIndex = result.accountIndex;
      if (result.usage?.promptTokens !== undefined) {
        totalInputTokens += result.usage.promptTokens;
        hasUsage = true;
      }
      if (result.usage?.completionTokens !== undefined) {
        totalOutputTokens += result.usage.completionTokens;
        hasUsage = true;
      }
      if (result.usage?.neurons !== undefined) {
        totalNeurons += result.usage.neurons;
      }
      if (result.ttftMs !== undefined && firstTtftMs === undefined) {
        firstTtftMs = result.ttftMs;
      }
      if (result.genMs !== undefined) {
        totalGenMs += result.genMs;
      }
      if (result.streamed) {
        hasStreamed = true;
      }

      if (result.toolCalls.length > 0 && canUseTools) {
        messages.push({
          role: 'assistant',
          content: result.content ?? '',
          tool_calls: result.toolCalls,
        });

        const executed = await executeToolCalls(result.toolCalls, decision.tools, toolCtx);
        messages.push(...executed.messages);
        toolTimings.push(...executed.timings);

        for (const item of executed.embeds) {
          if (collectedEmbeds.length >= MAX_EMBEDS_PER_REPLY) break;
          collectedEmbeds.push(item);
        }

        for (const source of executed.sources) {
          const url = source.url.trim();
          if (url.length === 0 || seenSourceUrls.has(url)) continue;
          seenSourceUrls.add(url);
          collectedSources.push(source);
        }

        continue;
      }

      finalText = result.content ?? '';
      break;
    }

    const parsedMemos = parseMemos(finalText);
    if (parsedMemos.memos.length > 0) {
      void saveParsedMemos(message.author.id, guildId, parsedMemos.memos).catch(() => {});
    }

    let cleanedText = sanitizeAssistantText(parsedMemos.cleanText);

    if (collectedSources.length > 0 && claimsSearchUnavailable(cleanedText)) {
      cleanedText = buildSearchFallbackAnswer(collectedSources);
    }

    if (collectedSources.length > 0 && !URL_PRESENCE_RE.test(cleanedText)) {
      const footer = formatSourcesFooter(collectedSources);
      if (footer.length > 0) {
        cleanedText = cleanedText.length > 0 ? `${cleanedText}\n\n${footer}` : footer;
      }
    }

    if (cleanedText.length === 0 && collectedEmbeds.length === 0) {
      cleanedText = `${emoji.unhappy} Não consegui responder agora. Tente novamente em instantes.`;
    }

    const fluxerEmbeds = collectedEmbeds.map(toFluxerEmbed);

    if (cleanedText.length === 0 && fluxerEmbeds.length > 0) {
      const sent = await message.reply({ embeds: fluxerEmbeds }, { ping: false });
      const sentId = extractSentMessageId(sent);
      if (sentId) markAgentMessage(sentId);
    } else {
      const chunks = splitReplyChunks(cleanedText);
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i]!;
        const sent =
          i === 0 && fluxerEmbeds.length > 0
            ? await message.reply({ content: chunk, embeds: fluxerEmbeds }, { ping: false })
            : await message.reply(chunk, { ping: false });
        const sentId = extractSentMessageId(sent);
        if (sentId) markAgentMessage(sentId);
      }
    }

    logAiTurn({
      profile: decision.profile,
      model: lastModel,
      accountIndex: lastAccountIndex,
      ...(hasUsage && totalInputTokens > 0 ? { inputTokens: totalInputTokens } : {}),
      ...(hasUsage && totalOutputTokens > 0 ? { outputTokens: totalOutputTokens } : {}),
      ...(totalNeurons > 0 ? { neurons: totalNeurons } : {}),
      inputChars: extracted.prompt.length,
      outputChars: cleanedText.length,
      ...(firstTtftMs !== undefined ? { ttftMs: firstTtftMs } : {}),
      ...(totalGenMs > 0 ? { genMs: totalGenMs } : {}),
      totalMs: Math.max(1, performance.now() - turnStartedAt),
      ...(toolTimings.length > 0 ? { tools: toolTimings } : {}),
      author: authorName,
      streamed: hasStreamed,
    });

    try {
      recordTurnAndMaybeCompact({
        channelId,
        authorName,
        authorId: message.author.id,
        userText: extracted.prompt,
        assistantText: cleanedText.length > 0 ? cleanedText : '[embed enviado]',
        config,
        pool,
        now: nowFn(),
      });
    } catch {
      // Memória é best-effort e não deve invalidar uma resposta já enviada.
    }

    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    logAiWarn(`erro no turno (${Math.round(performance.now() - turnStartedAt)}ms): ${detail.slice(0, 180)}`);
    await safeReply(
      message,
      `${emoji.unhappy} Não consegui responder agora. Tente novamente em instantes.`,
    );
    return true;
  } finally {
    if (typingTimer !== undefined) {
      clearInterval(typingTimer);
    }
    releaseSlot();
  }
}
