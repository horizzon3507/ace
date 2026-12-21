import { track } from './guild-metrics.js';
import type { RolesResources, Store } from 'yuzuha';
import { activityRules, type ActivityRule } from './activity-rules.js';
import { guildBeta } from './guild-beta.js';
import { createGuildVariableStore } from './guild-store.js';
import { readVariable, updateVariables, valueOf } from './variables.js';

export const activityConfig = createGuildVariableStore({ name: 'activity_roles', normalize: activityRules });

const indexKey = JSON.stringify(['global', 'ace', 'activity_guilds']);
const stateKey = (id: string) => JSON.stringify(['guild', id, 'activity_state']);
const dayOf = (ms: number) => Math.floor((ms - 3 * 3_600_000) / 86_400_000);
type Stats = { daily: number; peak: number; recent: number[]; last: number };
type State = {
  day: number;
  members: Record<string, Stats>;
  grants: Record<string, 'existing' | 'pending' | 'granted'>;
};
type Resources = {
  roles: Pick<RolesResources, 'add' | 'remove'>;
  users: { member(guild: string, user: string): Promise<{ roles: string[] }> };
};
type Event = { user: string; time: number; left?: boolean };

function desiredRoles(state: State, rules: ActivityRule[]): Set<string> {
  const desired = new Set<string>();
  const entries = Object.entries(state.members);
  if (rules.some(rule => rule.metric === 'top')) {
    entries.sort(([a, x], [b, y]) => y.daily - x.daily || x.last - y.last || a.localeCompare(b));
  }
  entries.forEach(([user, stats], i) => {
    for (const { metric, threshold, roleId } of rules) {
      if (metric === 'top' ? i < threshold : stats[metric] >= threshold) desired.add(user + ':' + roleId);
    }
  });
  return desired;
}

export class ActivityRoles {
  private seen = new Set<string>();
  private pending = new Map<string, Event[]>();
  private days = new Map<string, number>();
  private retry = new Map<string, number>();
  private running = new Map<string, Promise<void>>();

  constructor(private store: Store, private resources: Resources) {}

  async restore() {
    const ids = await readVariable(this.store, indexKey);
    if (Array.isArray(ids)) for (const id of ids) if (typeof id === 'string') this.refresh(id);
  }

  refresh(id: string) {
    if (!this.pending.has(id)) this.pending.set(id, []);
  }

  async record(id: string, user: string, time = Date.now(), messageId?: string) {
    if (!/^\d+$/.test(id) || !/^\d+$/.test(user)) return;
    if (!(await activityConfig.read(id))?.length || !(await guildBeta(id))) return;
    if (messageId) {
      if (this.seen.has(messageId)) return;
      if (this.seen.size >= 10_000) this.seen.delete(this.seen.values().next().value!);
      this.seen.add(messageId);
    }
    this.refresh(id);
    this.pending.get(id)!.push({ user, time });
  }

  async leave(id: string, user: string) {
    if (!(await activityConfig.read(id))?.length && !this.days.has(id)) return;
    this.refresh(id);
    this.pending.get(id)!.push({ user, time: Date.now(), left: true });
  }

  async flush(now = Date.now()) {
    for (const [id, day] of this.days) if (day !== dayOf(now)) this.refresh(id);
    for (const [id, due] of this.retry) if (due <= now) this.refresh(id);
    for (const [id, events] of this.pending) {
      if (this.running.has(id)) continue;
      this.pending.delete(id);
      this.retry.delete(id);
      const task = this.sync(id, events, now).catch(error => {
        console.error('Cargos por atividade', id, error);
        this.refresh(id);
        this.pending.set(id, events.concat(this.pending.get(id)!));
      }).finally(() => this.running.delete(id));
      this.running.set(id, task);
    }
    await Promise.all(this.running.values());
  }

  private async save(id: string, state: State) {
    const active = Object.keys(state.members).length || Object.keys(state.grants).length;
    await updateVariables(this.store, vars => {
      const key = stateKey(id);
      const existed = !!vars.get(key);
      if (active) vars.set(key, state, null);
      else vars.delete(key);
      if (existed === Boolean(active)) return;
      const ids = valueOf(vars, indexKey);
      const next = Array.isArray(ids) ? ids.filter(item => item !== id) : [];
      if (active) next.push(id);
      vars.set(indexKey, next, null);
    });
    if (active) this.days.set(id, state.day);
    else this.days.delete(id);
  }

  private async sync(id: string, events: Event[], now: number) {
    const rules = await guildBeta(id) ? await activityConfig.read(id) ?? [] : [];
    const day = dayOf(now);
    const saved = await readVariable(this.store, stateKey(id)) as State | undefined;
    const state: State = saved ? structuredClone(saved) : { day, members: {}, grants: {} };
    if (state.day !== day || !rules.length) {
      state.day = day;
      state.members = {};
    }
    for (const { user, time, left } of events.sort((a, b) => a.time - b.time)) {
      if (left) {
        delete state.members[user];
        for (const key of Object.keys(state.grants)) if (key.startsWith(user + ':')) delete state.grants[key];
        continue;
      }
      if (!rules.length || dayOf(time) !== day) continue;
      const stats = state.members[user] ??= { daily: 0, peak: 0, recent: [], last: time };
      stats.daily++;
      stats.last = time;
      stats.recent = stats.recent.filter(t => time - t < 600_000);
      stats.recent.push(time);
      stats.peak = Math.max(stats.peak, stats.recent.length);
    }
    const desired = desiredRoles(state, rules);
    const current = new Map<string, string[]>();
    for (const key of desired) {
      if (key in state.grants) continue;
      const [user, role] = key.split(':');
      try {
        const roles = current.get(user) ?? (await this.resources.users.member(id, user)).roles;
        current.set(user, roles);
        state.grants[key] = roles.includes(role) ? 'existing' : 'pending';
      } catch (error) {
        if (missing(error)) {
          delete state.members[user];
          this.refresh(id);
        } else this.defer(id, key, now, error);
      }
    }
    await this.save(id, state);
    events.length = 0;
    let changed = false;
    for (const [key, status] of Object.entries(state.grants)) {
      const [user, role] = key.split(':');
      try {
        if (!desired.has(key)) {
          if (status !== 'existing') await this.resources.roles.remove(id, user, role);
          delete state.grants[key];
        } else if (status === 'pending') {
          await this.resources.roles.add(id, user, role);
          track(id, 'activity');
          state.grants[key] = 'granted';
        } else continue;
        changed = true;
      } catch (error) {
        if (missing(error) || (status === 'pending' && desired.has(key))) {
          delete state.grants[key];
          changed = true;
        }
        if (!missing(error)) this.defer(id, key, now, error);
      }
    }
    if (changed) await this.save(id, state);
  }

  private defer(id: string, key: string, now: number, error: unknown) {
    this.retry.set(id, now + 60_000);
    console.error('Cargos por atividade', id, key, error);
  }

  async drain() {
    await Promise.all(this.running.values());
    await this.flush();
  }
}

function missing(error: unknown) {
  const detail = error as { status?: number; code?: string } | undefined;
  return detail?.status === 404 || detail?.code === 'ROLE_NOT_FOUND' || detail?.code === 'MEMBER_NOT_FOUND';
}

let engine: ActivityRoles | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

export function startActivityRoles(store: Store, resources: Resources) {
  activityConfig.bind(store);
  const active = new ActivityRoles(store, resources);
  engine = active;
  void active.restore().catch(console.error);
  clearInterval(timer);
  timer = setInterval(() => void active.flush(), 5_000);
  timer.unref?.();
  return active;
}

export function refreshActivityRoles(id: string) {
  engine?.refresh(id);
}

export async function stopActivityRoles() {
  clearInterval(timer);
  await engine?.drain();
  engine = undefined;
}
