import { cleanReason, type ResolvedMember, type ResolvedBan } from 'yuzuha';
import type { AceContext } from './context.js';

const SNOWFLAKE = /^\d{5,}$/;
const MENTION = /^<@!?(\d+)>$/;
const DISCRIM_SUFFIX_RE = /#\d{1,6}$/;

export function normalizeArg(raw?: string): string {
  return (raw ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function resolveAlias<T>(aliases: Readonly<Record<string, T>>, raw?: string): T | undefined {
  const key = normalizeArg(raw);
  return Object.hasOwn(aliases, key) ? aliases[key] : undefined;
}

export type TargetResult =
  | { status: 'found'; id: string; label?: string }
  | { status: 'none' }
  | { status: 'missing'; query: string }
  | { status: 'ambiguous'; query: string };

function targetResult(resolved: ResolvedMember | ResolvedBan, token: string): TargetResult {
  switch (resolved.status) {
    case 'found': return { status: 'found', id: resolved.id, label: resolved.label };
    case 'ambiguous': return { status: 'ambiguous', query: token };
    case 'missing': return { status: 'missing', query: resolved.query || token };
  }
}

export async function resolveTarget(ctx: AceContext, _guildID: string, tokens: readonly string[]): Promise<TargetResult> {
  const token = tokens[0];
  if (!token) return { status: 'none' };
  // @external Tag legada user#0001: o resolver nativo não conhece discrim — busca pelo nome.
  const query = token.includes('#') ? token.replace(DISCRIM_SUFFIX_RE, '') || token : token;
  return targetResult(await ctx.members.resolve(query), token);
}

export async function resolveBanTarget(ctx: AceContext, _guildID: string, tokens: readonly string[]): Promise<TargetResult> {
  const token = tokens[0];
  return token ? targetResult(await ctx.members.resolveBan(token), token) : { status: 'none' };
}

export type AssetTarget =
  | { status: 'found'; id: string }
  | { status: 'invalid' }
  | { status: 'missing'; query: string }
  | { status: 'ambiguous'; query: string };

export async function resolveAssetTarget(ctx: AceContext): Promise<AssetTarget> {
  if (!ctx.message.guildID) {
    const resolved = await ctx.members.resolveUser(ctx.tokens[0], { default: 'author' });
    return resolved.status === 'found'
      ? { status: 'found', id: resolved.id }
      : { status: 'invalid' };
  }
  const target = await resolveTarget(ctx, ctx.message.guildID, ctx.tokens);
  switch (target.status) {
    case 'found': return { status: 'found', id: target.id };
    case 'none': return { status: 'found', id: ctx.authorID };
    case 'missing': {
      /* @external Avatar/info aceitam usuário global: menção/ID sem membro segue found e quem busca (embed/info) cai pro users.user com a mensagem própria. */
      const token = ctx.tokens[0] ?? '';
      const id = MENTION.exec(token)?.[1] ?? (SNOWFLAKE.test(token) ? token : undefined);
      return id ? { status: 'found', id } : target;
    }
    default: return target;
  }
}

export function moderationReason(ctx: AceContext, skip = 1): string {
  return cleanReason(ctx.tokens.slice(skip).join(' ')) || 'Sem motivo informado.';
}

export function targetUserID(ctx: AceContext): string {
  const firstToken = ctx.tokens[0];
  const first = firstToken ? MENTION.exec(firstToken)?.[1] : undefined;
  if (first) return first;
  if (ctx.message.mentions[0]) return ctx.message.mentions[0];
  for (let i = 0; i < ctx.tokens.length; i += 1) {
    const token = ctx.tokens[i]!;
    if (SNOWFLAKE.test(token)) return token;
  }
  return ctx.authorID;
}
