import { SDK, type Embed } from 'yuzuha';

import { markAgentMessage } from './state.js';
import type { AiAttachment, AiMessageLike, SourceLink } from './types.js';

export type AgentReplyPayload = {
  readonly progress?: Progress | undefined;
  readonly footer?: string | undefined;
  readonly text: string;
  readonly embeds?: readonly Embed[];
  readonly files?: readonly AiAttachment[];
};

export function formatMetricsFooter(tokens: number, elapsedMs: number): string {
  const seconds = elapsedMs / 1000;
  const parts = tokens > 0 ? [`${tokens} tok`] : [];
  if (tokens > 0 && seconds > 0) parts.push(`${Math.round(tokens / seconds)} tk/s`);
  return `-# ${[...parts, `${seconds.toFixed(1)}s`].join(' · ')}`;
}

export type Progress = {
  id?: string;
  edit(payload: object): Promise<unknown>;
  delete?(): Promise<unknown>;
};

export async function startProgress(message: AiMessageLike): Promise<Progress | undefined> {
  const sent = await safeReply(message, '-# ⏳ pensando…') as Progress | undefined;
  if (typeof sent?.edit === 'function') return sent;
  await sent?.delete?.().catch(() => {});
  return undefined;
}

const FLUXER_MESSAGE_CEILING = 2_000;
const MESSAGE_FLAG_SUPPRESS_EMBEDS = SDK.MessageFlags.SuppressEmbeds;
const DEFAULT_CHUNK_LIMIT = 1_950;
const MAX_FOOTER_SOURCES = 3;
const MAX_SOURCE_LABEL_CHARS = 48;
const HTTP_URL_RE = /^https?:\/\//i;

function sliceSafeEnd(text: string, maxLen: number): number {
  const end = Math.min(maxLen, text.length);
  if (end > 0) {
    const lastCode = text.charCodeAt(end - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      return end === 1 ? 2 : end - 1;
    }
  }
  return end;
}

export function extractSentMessageId(sent: unknown): string | null {
  if (typeof sent !== 'object' || sent === null) return null;
  const id = (sent as { id?: unknown }).id;
  return typeof id === 'string' && id.trim().length > 0 ? id : null;
}

export function formatSourceLabel(source: SourceLink): string {
  const cleaned = source.title
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[[\]()]/g, '')
    .trim();
  if (cleaned.length > 0) {
    return cleaned.length > MAX_SOURCE_LABEL_CHARS
      ? `${cleaned.slice(0, sliceSafeEnd(cleaned, MAX_SOURCE_LABEL_CHARS - 1)).trimEnd()}…`
      : cleaned;
  }
  try {
    return new URL(source.url).hostname.replace(/^www\./i, '');
  } catch {
    return 'fonte';
  }
}

export function formatSourcesFooter(sources: readonly SourceLink[]): string {
  const links: string[] = [];
  for (const source of sources) {
    const url = source.url.trim();
    if (!HTTP_URL_RE.test(url)) continue;
    const safeUrl = url.replace(/[()<>\s]/g, (ch) => ch === '(' ? '%28' : ch === ')' ? '%29' : encodeURIComponent(ch));
    links.push(`[${formatSourceLabel(source)}](${safeUrl})`);
    if (links.length >= MAX_FOOTER_SOURCES) break;
  }
  if (links.length === 0) return '';
  return `-# Fontes: ${links.join(' · ')}`;
}

export async function safeReply(
  message: AiMessageLike,
  payload:
    | string
    | {
        content?: string;
        embeds?: SDK.EmbedBuilder[];
        files?: SDK.AttachmentBuilder[];
        allowedMentions?: Record<string, unknown>;
      },
): Promise<unknown> {
  try {
    return await message.reply(payload, { ping: false });
  } catch {
    return undefined;
  }
}

export function splitReplyChunks(text: string, limit = DEFAULT_CHUNK_LIMIT): string[] {
  const normalized = text.trim();
  if (normalized.length === 0) return [];

  const safeLimit = Math.max(
    1,
    Math.min(FLUXER_MESSAGE_CEILING, Math.floor(Number.isFinite(limit) ? limit : DEFAULT_CHUNK_LIMIT)),
  );
  if (normalized.length <= safeLimit) {
    return [normalized];
  }

  const chunks: string[] = [];
  const minPreferredBreak = Math.floor(safeLimit * 0.3);
  let remaining = normalized;

  while (remaining.length > safeLimit) {
    const maxEnd = sliceSafeEnd(remaining, safeLimit);
    const window = remaining.slice(0, maxEnd);

    const splitAt = ['\n\n', '\n', ' ']
      .map((separator) => window.lastIndexOf(separator))
      .find((index) => index >= minPreferredBreak) ?? -1;
    if (splitAt > 0) {
      const piece = remaining.slice(0, splitAt).trimEnd();
      if (piece) chunks.push(piece);
      remaining = remaining.slice(splitAt).trimStart();
    } else {
      chunks.push(window);
      remaining = remaining.slice(maxEnd);
    }
  }

  const tail = remaining.trim();
  if (tail.length > 0) {
    chunks.push(tail);
  }

  return chunks;
}

export function toFluxerEmbed(item: Embed): SDK.EmbedBuilder {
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
    builder.setImage(
      item.image.description === undefined
        ? item.image.url
        : { url: item.image.url, description: item.image.description },
    );
  }
  if (item.thumbnail) {
    builder.setThumbnail(
      item.thumbnail.description === undefined
        ? item.thumbnail.url
        : { url: item.thumbnail.url, description: item.thumbnail.description },
    );
  }
  return builder;
}

export function toFluxerAttachment(file: AiAttachment): SDK.AttachmentBuilder {
  const { data } = file;
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return new SDK.AttachmentBuilder(bytes, {
    name: file.name,
    ...(file.description ? { description: file.description } : {}),
  });
}

export async function sendAgentReply(
  message: AiMessageLike,
  reply: AgentReplyPayload,
): Promise<void> {
  const fluxerEmbeds = (reply.embeds ?? []).map(toFluxerEmbed);
  const fluxerFiles = (reply.files ?? []).map(toFluxerAttachment);
  const hasAttachments = fluxerEmbeds.length > 0 || fluxerFiles.length > 0;
  const suppressUnfurls = fluxerEmbeds.length === 0 ? { flags: MESSAGE_FLAG_SUPPRESS_EMBEDS } : {};

  const chunks = splitReplyChunks(reply.text);
  if (reply.footer) {
    const last = chunks.at(-1);
    if (last && last.length + 1 + reply.footer.length <= FLUXER_MESSAGE_CEILING) {
      chunks[chunks.length - 1] = `${last}\n${reply.footer}`;
    } else chunks.push(reply.footer);
  }
  if (!chunks.length && hasAttachments) chunks.push('');
  for (const [i, chunk] of chunks.entries()) {
    const attach = i === 0 && hasAttachments;
    const payload = attach || /https?:\/\//i.test(chunk)
      ? {
          ...(chunk ? { content: chunk } : {}),
          ...suppressUnfurls,
          ...(attach && fluxerEmbeds.length ? { embeds: fluxerEmbeds } : {}),
          ...(attach && fluxerFiles.length ? { files: fluxerFiles } : {}),
        }
      : chunk;
    if (i === 0 && reply.progress) {
      try {
        await reply.progress.edit(typeof payload === 'string' ? { content: payload } : payload);
        if (reply.progress.id) markAgentMessage(reply.progress.id);
        continue;
      } catch {
        await reply.progress.delete?.().catch(() => {});
      }
    }
    const sentId = extractSentMessageId(await message.reply(payload, { ping: false }));
    if (sentId) markAgentMessage(sentId);
  }
}
