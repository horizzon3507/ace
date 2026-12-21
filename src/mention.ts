import { emoji } from './emoji.js';

const DASHBOARD_URL = 'https://tryace.site/#/dashboard';
const dashboardSystems = new Set([
  'logs', 'log', 'audit', 'auditoria', 'modlog', 'modlogs', 'registro', 'registros', 'setlogs',
  'agente', 'agent', 'ia', 'ai', 'botia', 'configagente', 'agenteconfig', 'aiinfo',
  'autorole', 'joinrole', 'autocargo', 'autojoinrole',
  'reactionrole', 'reactionroles', 'rr', 'cargoreacao', 'cargoporreacao', 'cargosporreacao', 'reacao', 'reactions',
  'ticket', 'tickets', 'convite', 'invite', 'sistemas',
]);
const FIRST_TOKEN_RE = /^(\S+)/;
const REGEXP_SPECIAL_RE = /[.*+?^${}()|[\]\\]/g;
const MAX_REGEX_CACHE = 64;
const mentionRegexCache = new Map<string, RegExp>();
const knownNamesCache = new WeakMap<readonly string[], Set<string>>();

export function getMentionRegex(selfId: string): RegExp {
  let re = mentionRegexCache.get(selfId);
  if (!re) {
    if (mentionRegexCache.size >= MAX_REGEX_CACHE) {
      const oldest = mentionRegexCache.keys().next().value;
      if (oldest !== undefined) mentionRegexCache.delete(oldest);
    }
    re = new RegExp(`<@!?${selfId.replace(REGEXP_SPECIAL_RE, '\\$&')}>`, 'g');
    mentionRegexCache.set(selfId, re);
  }
  return re;
}

function getKnownSet(names: readonly string[]): Set<string> {
  let set = knownNamesCache.get(names);
  if (!set) {
    set = new Set<string>();
    for (let i = 0; i < names.length; i += 1) {
      set.add(names[i]!.toLowerCase());
    }
    knownNamesCache.set(names, set);
  }
  return set;
}

export function mentionMessage(commandPrefix: string): string {
  return `${emoji.happy} Heey! Me chamo **Ace**. Sou uma aplicação **multifuncional** para o Fluxer. Saiba mais usando \`${commandPrefix}ajuda\` e [abra o dashboard](${DASHBOARD_URL}) para me adicionar ao servidor.`;
}

export function unknownCommandMessage(content: string, commandPrefix: string, names: readonly string[]): string | undefined {
  if (!commandPrefix || content.length <= commandPrefix.length || !content.startsWith(commandPrefix)) return undefined;
  const rest = content.slice(commandPrefix.length).trim();
  if (!rest) return undefined;
  const name = FIRST_TOKEN_RE.exec(rest)?.[1]?.toLowerCase();
  if (!name) return undefined;
  if (getKnownSet(names).has(name)) return undefined;
  if (dashboardSystems.has(name)) {
    return `**Sistemas** · Logs, convite do Ace, agente, cargos por reação, tickets e autorole estão disponíveis apenas no [dashboard](${DASHBOARD_URL}).`;
  }
  return `${emoji.unhappy} Infelizmente, eu **não consegui encontrar nenhum comando** com este nome.\n-# ╰ Psst, você pode usar \`${commandPrefix}ajuda\` para ver meus comandos...`;
}

export function stripMention(content: string, selfId: string): string {
  return content.replaceAll(getMentionRegex(selfId), '').trim();
}

export function isBareMention(content: string, selfId: string, mentioned: boolean): boolean {
  if (!mentioned) return false;
  return stripMention(content, selfId).length === 0;
}
