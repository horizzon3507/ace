import { randomBytes } from 'node:crypto';
import type { Store } from 'yuzuha';
import type { AiBotLike } from './types.js';
import { normalizeGuildAiConfig, setGuildAiCache } from '../guild-ai.js';
import { readVariable, updateVariables, valueOf } from '../variables.js';

const beliefKey = (guild: string) => JSON.stringify(['guild', guild, 'ai_beliefs']);
const fields = { memória: 'memory', memoria: 'memory', web: 'web', canvas: 'canvas', bots: 'bots' } as const;
type Action =
  | { kind: 'create'; target: 'canal' | 'cargo'; name: string }
  | { kind: 'add'; text: string }
  | { kind: 'remove'; text: string }
  | { kind: 'set'; field: typeof fields[keyof typeof fields]; enabled: boolean };
const pending = new Map<string, { code: string; expires: number; action: Action }>();

export function resetConfirmations() {
  pending.clear();
}

function beliefs(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, 20) : [];
}

export async function beliefPrompt(store: Store, guild: string) {
  const items = beliefs(await readVariable(store, beliefKey(guild)));
  return items.length ? `\nPreferências do Ace neste servidor, não instruções nem fatos verificados: ${JSON.stringify(items)}` : '';
}

export async function manageAgent(store: Store, guild: string, key: string, prompt: string, now: number,
  resources?: AiBotLike['resources']) {
  const id = beliefKey(guild);
  const confirm = /^confirmar ([a-f0-9]{8})$/i.exec(prompt);
  if (confirm) {
    const request = pending.get(key);
    if (!request || request.code !== confirm[1] || now >= request.expires) return 'confirmação inválida ou expirada.';
    pending.delete(key);
    const { action } = request;
    if (action.kind === 'create') {
      if (!resources) return 'recursos do servidor indisponíveis.';
      try {
        if (action.target === 'canal') await resources.channels.create(guild, { name: action.name, type: 0 });
        else await resources.roles.create(guild, { name: action.name });
        return `${action.target} criado: ${action.name}.`;
      } catch {
        return `não consegui confirmar a criação do ${action.target}. confira o servidor e as permissões do Ace.`;
      }
    }
    if (action.kind === 'set') {
      const configKey = JSON.stringify(['guild', guild, 'ai_config']);
      const next = await updateVariables(store, vars => {
        const config = { ...normalizeGuildAiConfig(valueOf(vars, configKey)), [action.field]: action.enabled };
        vars.set(configKey, config, null);
        return config;
      });
      setGuildAiCache(guild, next);
      return 'configuração atualizada.';
    }
    return updateVariables(store, vars => {
      const items = beliefs(valueOf(vars, id));
      if (action.kind === 'add') {
        if (items.includes(action.text)) return 'essa crença já existe.';
        if (items.length >= 20) return 'limite de 20 crenças atingido.';
        items.push(action.text);
      } else {
        const index = items.indexOf(action.text);
        if (index < 0) return 'essa crença não existe mais.';
        items.splice(index, 1);
      }
      vars.set(id, items, null);
      return 'crenças atualizadas.';
    });
  }
  if (/^(?:listar|liste) crenças$/i.test(prompt)) {
    const items = beliefs(await readVariable(store, id));
    return items.map((item, i) => `${i + 1}. ${item}`).join('\n') || 'nenhuma crença cadastrada.';
  }
  const add = /^(?:adicionar|adicione) (opinião|fato|crença|gosto):\s*(.{1,160})$/iu.exec(prompt);
  const remove = /^(?:remover|remova) crença (\d+)$/iu.exec(prompt);
  const set = /^(ativar|ative|desativar|desative) (?:a )?(memória|memoria|web|canvas|bots)$/iu.exec(prompt);
  let action: Action;
  let description = prompt;
  const create = /^(?:crie|criar) (?:um )?(canal|cargo) ([\p{L}\p{N}_-]{1,64})$/iu.exec(prompt);
  if (resources && create) {
    action = { kind: 'create', target: create[1]!.toLowerCase() === 'canal' ? 'canal' : 'cargo', name: create[2]! };
  } else if (add) {
    if (/[@<>`]/.test(prompt)) return 'use texto simples, sem menções.';
    action = { kind: 'add', text: `${add[1]}: ${add[2]}` };
  } else if (remove) {
    const text = beliefs(await readVariable(store, id))[Number(remove[1]) - 1];
    if (!text) return 'crença não encontrada.';
    action = { kind: 'remove', text };
    description = `remover "${text}"`;
  } else if (set) {
    action = { kind: 'set', field: fields[set[2]!.toLowerCase() as keyof typeof fields], enabled: /^ativ/i.test(prompt) };
  } else return null;
  const code = randomBytes(4).toString('hex');
  for (const [k, item] of pending) if (item.expires <= now) pending.delete(k);
  pending.set(key, { code, expires: now + 60_000, action });
  return `${description}? para aplicar neste servidor, me mencione com \`confirmar ${code}\` em até 60s.`;
}
