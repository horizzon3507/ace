import type { Store } from 'yuzuha';
import { createGuildVariableStore } from './guild-store.js';
import { updateVariables } from './variables.js';

export type Ticket = { channelId: string; userId: string; roleId: string; createdAt: number };
export type Tickets = { roleId: string | null; open: Ticket[] };
export class TicketError extends Error {}

function isId(id: unknown): id is string {
  return typeof id === 'string' && /^\d+$/.test(id);
}

const tickets = createGuildVariableStore<Tickets>({
  name: 'tickets',
  normalize(raw) {
    if (raw == null) return undefined;
    const state = raw as Tickets;
    if ((state.roleId !== null && !isId(state.roleId)) || !Array.isArray(state.open) ||
      !state.open.every(t => isId(t?.channelId) && isId(t.userId) && isId(t.roleId) && Number.isFinite(t.createdAt))) {
      throw new TicketError('Não consegui ler os tickets deste servidor.');
    }
    return state;
  },
});

let store: Store | undefined;
const pending = new Map<string, Promise<unknown>>();

export function bindTickets(next: Store | undefined): void {
  store = next;
  tickets.bind(next);
}

export async function readTickets(guildId: string): Promise<Tickets> {
  return await tickets.read(guildId) ?? { roleId: null, open: [] };
}

export async function isTicketChannel(guildId: string, channelId: string): Promise<boolean> {
  return (await tickets.read(guildId))?.open.some(ticket => ticket.channelId === channelId) ?? false;
}

async function change<T>(guildId: string, run: (state: Tickets, save: (next: Tickets) => Promise<Tickets>) => Promise<T>): Promise<T> {
  const active = store;
  if (!active) throw new TicketError('O armazenamento de tickets está indisponível.');
  const save = async (next: Tickets) => {
    await updateVariables(active, vars => vars.set(tickets.variableKey(guildId), next, null));
    tickets.setCache(guildId, next);
    return next;
  };
  const start = async () => run(await readTickets(guildId), save);
  const previous = pending.get(guildId);
  const task = previous ? previous.then(start, start) : start();
  pending.set(guildId, task);
  try {
    return await task;
  } finally {
    if (pending.get(guildId) === task) pending.delete(guildId);
  }
}

export function configureTickets(guildId: string, roleId: string | null): Promise<Tickets> {
  return change(guildId, async (state, save) => {
    if (roleId !== null && (!isId(roleId) || roleId === guildId)) throw new TicketError('Escolha um cargo de suporte válido.');
    return save({ ...state, roleId });
  });
}

export function openTicket(guildId: string, userId: string, create: (roleId: string) => Promise<string>, rollback: (channelId: string) => Promise<void>): Promise<Ticket> {
  return change(guildId, async (state, save) => {
    const existing = state.open.find(t => t.userId === userId);
    if (existing) return existing;
    const { roleId } = state;
    if (!roleId) throw new TicketError('Os tickets estão desativados neste servidor.');
    const channelId = await create(roleId);
    const ticket = { channelId, userId, roleId, createdAt: Date.now() };
    try {
      await save({ roleId, open: [...state.open, ticket] });
    } catch (error) {
      await rollback(channelId);
      throw error;
    }
    return ticket;
  });
}

export function closeTicket(guildId: string, channelId: string, remove: (ticket: Ticket) => Promise<void>): Promise<Tickets> {
  return change(guildId, async (state, save) => {
    const ticket = state.open.find(t => t.channelId === channelId);
    if (!ticket) throw new TicketError('Não há ticket aberto neste canal.');
    await remove(ticket);
    return save({ ...state, open: state.open.filter(t => t !== ticket) });
  });
}

export function forgetDeletedChannel(guildId: string, channelId: string): Promise<void> {
  return change(guildId, async (state, save) => {
    if (state.open.some(t => t.channelId === channelId)) {
      await save({ ...state, open: state.open.filter(t => t.channelId !== channelId) });
    }
  });
}
