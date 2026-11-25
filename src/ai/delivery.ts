import { SDK, type Embed } from 'yuzuha';

import { markAgentMessage } from './state.js';
import type { AiAttachment, AiMessageLike, SourceLink } from './types.js';

export type AgentReplyPayload = {
  readonly text: string;
  readonly embeds?: readonly Embed[];
  readonly files?: readonly AiAttachment[];
};

const FLUXER_MESSAGE_CEILING = 2_000;
const DEFAULT_CHUNK_LIMIT = 1_950;
const MAX_FOOTER_SOURCES = 3;
const MAX_SOURCE_LABEL_CHARS = 48;
const HTTP_URL_RE = /^https?:\/\//i;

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
      ? `${cleaned.slice(0, MAX_SOURCE_LABEL_CHARS - 1).trimEnd()}…`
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
    const safeUrl = url.replace(/[)<>]/g, (ch) => encodeURIComponent(ch));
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
  return new SDK.AttachmentBuilder(Buffer.from(file.data), {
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
  const trimmedText = reply.text.trim();

  if (trimmedText.length === 0 && hasAttachments) {
    const sent = await message.reply(
      {
        ...(fluxerEmbeds.length > 0 ? { embeds: fluxerEmbeds } : {}),
        ...(fluxerFiles.length > 0 ? { files: fluxerFiles } : {}),
      },
      { ping: false },
    );
    const sentId = extractSentMessageId(sent);
    if (sentId) markAgentMessage(sentId);
    return;
  }

  const chunks = splitReplyChunks(trimmedText);
  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i]!;
    const sent =
      i === 0 && hasAttachments
        ? await message.reply(
            {
              content: chunk,
              ...(fluxerEmbeds.length > 0 ? { embeds: fluxerEmbeds } : {}),
              ...(fluxerFiles.length > 0 ? { files: fluxerFiles } : {}),
            },
            { ping: false },
          )
        : await message.reply(chunk, { ping: false });
    const sentId = extractSentMessageId(sent);
    if (sentId) markAgentMessage(sentId);
  }
}
