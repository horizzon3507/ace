import { embed } from 'yuzuha';
import type { Embed, EmbedField } from 'yuzuha';
import { brand } from '../../brand.js';
import type { ToolDefinition, ToolExecutionContext, ToolResult } from '../types.js';

const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 4096;
const MAX_AUTHOR_NAME_LENGTH = 256;
const MAX_FOOTER_TEXT_LENGTH = 2048;
const MAX_FIELD_NAME_LENGTH = 256;
const MAX_FIELD_VALUE_LENGTH = 1024;
const MAX_FIELDS = 25;
const MAX_EMBED_TOTAL_CHARS = 6000;
const MAX_URL_LENGTH = 2048;
const MAX_COLOR_INT = 0xffffff;

const MASS_MENTION_RE = /@(everyone|here)/gi;
const HEX_6_RE = /^(?:#|0x)?([0-9a-f]{6})$/i;
const HEX_3_RE = /^(?:#|0x)?([0-9a-f]{3})$/i;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const WHITESPACE_RE = /\s/;

const BRAND_COLOR_ALIASES: Readonly<Record<string, number>> = Object.freeze({
  // Tokens oficiais de src/brand.ts
  primary: brand.primary,
  primarydeep: brand.primaryDeep,
  primarylight: brand.primaryLight,
  eyes: brand.eyes,
  background: brand.background,
  online: brand.online,
  onlinetext: brand.onlineText,
  error: brand.error,
  unstable: brand.unstable,
  canary: brand.canary,

  // Apelidos em pt-BR e sinônimos comuns
  ace: brand.primary,
  azul: brand.primary,
  padrao: brand.primary,
  default: brand.primary,
  blue: brand.primary,
  info: brand.primary,

  azulescuro: brand.primaryDeep,
  deep: brand.primaryDeep,

  azulclaro: brand.primaryLight,
  light: brand.primaryLight,

  branco: brand.eyes,
  olhos: brand.eyes,
  white: brand.eyes,

  escuro: brand.background,
  preto: brand.background,
  fundo: brand.background,
  ink: brand.background,
  dark: brand.background,
  black: brand.background,

  verde: brand.online,
  sucesso: brand.online,
  ok: brand.online,
  green: brand.online,
  success: brand.online,

  verdetexto: brand.onlineText,

  vermelho: brand.error,
  erro: brand.error,
  offline: brand.error,
  falha: brand.error,
  perigo: brand.error,
  red: brand.error,
  danger: brand.error,

  cinza: brand.unstable,
  instavel: brand.unstable,
  neutro: brand.unstable,
  neutral: brand.unstable,
  gray: brand.unstable,
  grey: brand.unstable,

  laranja: brand.canary,
  aviso: brand.canary,
  alerta: brand.canary,
  orange: brand.canary,
  warn: brand.canary,
  warning: brand.canary,
});

function normalizeColorKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, '');
}

/** Resolve um token da marca, apelido pt-BR, hex (#RRGGBB/#RGB/0xRRGGBB) ou inteiro 24-bit. */
export function resolveBrandColor(input?: string | number): number {
  if (typeof input === 'number') {
    if (Number.isInteger(input) && input >= 0 && input <= MAX_COLOR_INT) {
      return input;
    }
    return brand.primary;
  }

  if (typeof input !== 'string') {
    return brand.primary;
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return brand.primary;
  }

  const normalizedKey = normalizeColorKey(trimmed);
  const tokenColor = BRAND_COLOR_ALIASES[normalizedKey];
  if (tokenColor !== undefined) {
    return tokenColor;
  }

  const hex6 = HEX_6_RE.exec(trimmed);
  if (hex6?.[1]) {
    return Number.parseInt(hex6[1], 16);
  }

  const hex3 = HEX_3_RE.exec(trimmed);
  if (hex3?.[1]) {
    const [r, g, b] = hex3[1];
    return Number.parseInt(`${r}${r}${g}${g}${b}${b}`, 16);
  }

  return brand.primary;
}

function sliceWithoutBrokenSurrogate(text: string, end: number): string {
  if (end <= 0) return '';
  if (end >= text.length) return text;
  const lastCode = text.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return text.slice(0, end - 1);
  }
  return text.slice(0, end);
}

/** Neutraliza menções em massa (@everyone/@here) e trunca com segurança no limite indicado. */
export function sanitizeEmbedText(value: string, maxLen: number): string {
  if (maxLen <= 0) return '';

  const sanitized = value
    .replace(/\0/g, '')
    .replace(MASS_MENTION_RE, '@\u200b$1');

  if (sanitized.length <= maxLen) {
    return sanitized;
  }

  if (maxLen === 1) {
    return sliceWithoutBrokenSurrogate(sanitized, 1);
  }

  return `${sliceWithoutBrokenSurrogate(sanitized, maxLen - 1)}…`;
}

type UrlValidationResult =
  | { readonly ok: true; readonly url?: string }
  | { readonly ok: false; readonly error: string };

function validateEmbedUrl(raw: unknown, fieldName: string): UrlValidationResult {
  if (raw === undefined || raw === null) {
    return { ok: true };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldName} deve ser uma URL http(s) válida.` };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true };
  }
  if (trimmed.length > MAX_URL_LENGTH || CONTROL_CHAR_RE.test(trimmed)) {
    return { ok: false, error: `${fieldName} contém uma URL inválida.` };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: `${fieldName} deve ser uma URL http(s) válida.` };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: `${fieldName} aceita apenas URLs http:// ou https://.` };
  }
  if (!parsed.hostname) {
    return { ok: false, error: `${fieldName} deve apontar para um host válido.` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: `${fieldName} não pode conter credenciais na URL.` };
  }

  return { ok: true, url: WHITESPACE_RE.test(trimmed) ? parsed.href : trimmed };
}

function readOptionalText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const sanitized = sanitizeEmbedText(trimmed, maxLen);
  return sanitized || undefined;
}

function formatHexColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function buildSummary(built: Embed, color: number): string {
  const parts: string[] = [`cor ${formatHexColor(color)}`];
  if (built.title) {
    parts.push(`título "${sanitizeEmbedText(built.title, 60)}"`);
  }
  if (built.description) {
    parts.push(`descrição (${built.description.length} caracteres)`);
  }
  if (built.fields?.length) {
    parts.push(`${built.fields.length} ${built.fields.length === 1 ? 'campo' : 'campos'}`);
  }
  if (built.image) {
    parts.push('imagem');
  }
  if (built.thumbnail) {
    parts.push('miniatura');
  }
  return `Embed criado (${parts.join(', ')}).`;
}

function parseFields(raw: unknown): { readonly ok: true; readonly fields: EmbedField[] } | { readonly ok: false; readonly error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, fields: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'O parâmetro fields deve ser uma lista de campos.' };
  }

  const parsed: EmbedField[] = [];
  for (const item of raw.slice(0, MAX_FIELDS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const name = readOptionalText(record['name'], MAX_FIELD_NAME_LENGTH);
    if (!name) {
      continue;
    }
    const inline = typeof record['inline'] === 'boolean' ? record['inline'] : undefined;
    const rawValue = typeof record['value'] === 'string' ? record['value'].trim() : '';
    const value = rawValue ? sanitizeEmbedText(rawValue, MAX_FIELD_VALUE_LENGTH) : '';

    if (!value && inline !== true) {
      continue;
    }

    const field: EmbedField = inline === undefined ? { name, value } : { name, value, inline };
    parsed.push(field);
  }

  return { ok: true, fields: parsed };
}

export const embedTool: ToolDefinition = {
  name: 'create_embed',
  schema: {
    type: 'function',
    function: {
      name: 'create_embed',
      description:
        'Cria um embed formatado para enviar na resposta do Fluxer. Use quando o usuário pedir um embed, card, aviso estruturado, resumo visual ou lista organizada em campos.',
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            maxLength: MAX_TITLE_LENGTH,
            description: 'Título do embed (máx. 256 caracteres).',
          },
          description: {
            type: 'string',
            maxLength: MAX_DESCRIPTION_LENGTH,
            description: 'Descrição principal do embed em Markdown (máx. 4096 caracteres).',
          },
          color: {
            type: 'string',
            description:
              'Cor da barra lateral em hex #RRGGBB ou token da marca: primary, canary, online, error, unstable, primaryDeep, primaryLight, background, eyes, onlineText.',
          },
          url: {
            type: 'string',
            description: 'URL http(s) clicável associada ao título.',
          },
          author_name: {
            type: 'string',
            maxLength: MAX_AUTHOR_NAME_LENGTH,
            description: 'Nome exibido no cabeçalho de autor (máx. 256 caracteres).',
          },
          author_icon_url: {
            type: 'string',
            description: 'URL http(s) do ícone do autor (exige author_name).',
          },
          footer_text: {
            type: 'string',
            maxLength: MAX_FOOTER_TEXT_LENGTH,
            description: 'Texto exibido no rodapé do embed (máx. 2048 caracteres).',
          },
          footer_icon_url: {
            type: 'string',
            description: 'URL http(s) do ícone do rodapé (exige footer_text).',
          },
          thumbnail_url: {
            type: 'string',
            description: 'URL http(s) da miniatura exibida no canto superior direito.',
          },
          image_url: {
            type: 'string',
            description: 'URL http(s) da imagem principal do embed.',
          },
          timestamp: {
            type: 'boolean',
            description: 'Se true, inclui o horário atual (ISO-8601) no rodapé.',
          },
          fields: {
            type: 'array',
            maxItems: MAX_FIELDS,
            description: 'Até 25 campos estruturados no embed.',
            items: {
              type: 'object',
              properties: {
                name: {
                  type: 'string',
                  maxLength: MAX_FIELD_NAME_LENGTH,
                  description: 'Título do campo (1 a 256 caracteres).',
                },
                value: {
                  type: 'string',
                  maxLength: MAX_FIELD_VALUE_LENGTH,
                  description: 'Conteúdo do campo (máx. 1024 caracteres).',
                },
                inline: {
                  type: 'boolean',
                  description: 'Se true, posiciona o campo lado a lado com outros campos inline.',
                },
              },
              required: ['name', 'value'],
              additionalProperties: false,
            },
          },
        },
        additionalProperties: false,
      },
    },
  },
  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    const urlCheck = validateEmbedUrl(args['url'], 'url');
    if (!urlCheck.ok) return { ok: false, error: urlCheck.error };

    const thumbnailCheck = validateEmbedUrl(args['thumbnail_url'], 'thumbnail_url');
    if (!thumbnailCheck.ok) return { ok: false, error: thumbnailCheck.error };

    const imageCheck = validateEmbedUrl(args['image_url'], 'image_url');
    if (!imageCheck.ok) return { ok: false, error: imageCheck.error };

    const authorIconCheck = validateEmbedUrl(args['author_icon_url'], 'author_icon_url');
    if (!authorIconCheck.ok) return { ok: false, error: authorIconCheck.error };

    const footerIconCheck = validateEmbedUrl(args['footer_icon_url'], 'footer_icon_url');
    if (!footerIconCheck.ok) return { ok: false, error: footerIconCheck.error };

    const fieldsResult = parseFields(args['fields']);
    if (!fieldsResult.ok) return { ok: false, error: fieldsResult.error };

    const rawTitle = readOptionalText(args['title'], MAX_TITLE_LENGTH);
    const rawDescription = readOptionalText(args['description'], MAX_DESCRIPTION_LENGTH);
    const rawAuthorName = readOptionalText(args['author_name'], MAX_AUTHOR_NAME_LENGTH);
    const rawFooterText = readOptionalText(args['footer_text'], MAX_FOOTER_TEXT_LENGTH);

    if (!rawTitle && !rawDescription && fieldsResult.fields.length === 0) {
      return {
        ok: false,
        error: 'Informe pelo menos title, description ou fields não vazio para criar o embed.',
      };
    }

    const rawColor = args['color'];
    const color = resolveBrandColor(
      typeof rawColor === 'string' || typeof rawColor === 'number' ? rawColor : undefined,
    );

    let remaining = MAX_EMBED_TOTAL_CHARS;
    const draft: Embed = { color };

    if (rawTitle) {
      draft.title = sanitizeEmbedText(rawTitle, Math.min(MAX_TITLE_LENGTH, remaining));
      remaining -= draft.title.length;
    }

    if (rawAuthorName && remaining > 0) {
      const name = sanitizeEmbedText(rawAuthorName, Math.min(MAX_AUTHOR_NAME_LENGTH, remaining));
      if (name) {
        draft.author = authorIconCheck.url ? { name, iconURL: authorIconCheck.url } : { name };
        remaining -= name.length;
      }
    }

    if (rawDescription && remaining > 0) {
      draft.description = sanitizeEmbedText(rawDescription, Math.min(MAX_DESCRIPTION_LENGTH, remaining));
      remaining -= draft.description.length;
    }

    if (fieldsResult.fields.length > 0 && remaining > 0) {
      const budgetedFields: EmbedField[] = [];
      for (const field of fieldsResult.fields) {
        const needed = field.name.length + field.value.length;
        if (needed <= remaining) {
          budgetedFields.push(field);
          remaining -= needed;
          continue;
        }
        if (field.name.length < remaining) {
          const maxValue = remaining - field.name.length;
          const truncatedValue = sanitizeEmbedText(field.value, maxValue);
          if (truncatedValue || field.inline === true) {
            budgetedFields.push(
              field.inline === undefined
                ? { name: field.name, value: truncatedValue }
                : { name: field.name, value: truncatedValue, inline: field.inline },
            );
            remaining -= field.name.length + truncatedValue.length;
          }
        }
        break;
      }
      if (budgetedFields.length > 0) {
        draft.fields = budgetedFields;
      }
    }

    if (rawFooterText && remaining > 0) {
      const text = sanitizeEmbedText(rawFooterText, Math.min(MAX_FOOTER_TEXT_LENGTH, remaining));
      if (text) {
        draft.footer = footerIconCheck.url ? { text, iconURL: footerIconCheck.url } : { text };
        remaining -= text.length;
      }
    }

    if (urlCheck.url) {
      draft.url = urlCheck.url;
    }
    if (thumbnailCheck.url) {
      draft.thumbnail = { url: thumbnailCheck.url };
    }
    if (imageCheck.url) {
      draft.image = { url: imageCheck.url };
    }
    if (args['timestamp'] === true) {
      const nowMs = ctx.now ? ctx.now() : Date.now();
      draft.timestamp = new Date(nowMs).toISOString();
    }

    try {
      const built = embed(draft);
      return {
        ok: true,
        data: {
          created: true,
          summary: buildSummary(built, color),
        },
        embeds: [built],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível montar o embed.';
      return { ok: false, error: message };
    }
  },
};
