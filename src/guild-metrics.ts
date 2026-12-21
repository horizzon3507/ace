import { embed, type Store, type VariableAccess, type Payload } from 'yuzuha';
import { brand } from './brand.js';
import { guildBeta } from './guild-beta.js';
import { createGuildVariableStore } from './guild-store.js';
import { readVariable, updateVariables, valueOf } from './variables.js';
import {
  addBucket, brtOffset, dateLabel, dayMs, emptyBucket, labels, localDay, metrics, metricsSettings, summarize,
  type History, type Metric, type MetricsConfig, type MetricsReport,
} from './metrics-model.js';

export const metricsConfig = createGuildVariableStore({ name: 'metrics', normalize: metricsSettings });
const indexKey = JSON.stringify(['global', 'ace', 'metrics_schedule']);
const historyKey = (id: string) => JSON.stringify(['guild', id, 'metrics_history']);
const deliveryKey = (id: string) => JSON.stringify(['guild', id, 'metrics_delivery']);
type Schedule = Record<string, number>;
type Delivery = { lastSent?: number; failed?: boolean };
type Send = (channel: string, payload: Payload) => Promise<unknown>;

export function periodStart(day: number, frequency: MetricsConfig['frequency']) {
  const date = new Date(day * dayMs);
  return frequency === 'weekly' ? day - (date.getUTCDay() + 6) % 7 : day - date.getUTCDate() + 1;
}

function nextDue(day: number, frequency: MetricsConfig['frequency']) {
  const start = periodStart(day, frequency);
  const date = new Date(start * dayMs);
  const next = frequency === 'weekly' ? (start + 7) * dayMs : date.setUTCMonth(date.getUTCMonth() + 1);
  return next + brtOffset + 9 * 3_600_000;
}

export function scheduleMetrics(vars: VariableAccess, id: string, config: MetricsConfig, now = Date.now()) {
  const schedule = { ...valueOf(vars, indexKey) as Schedule };
  if (config.frequency === 'off') delete schedule[id];
  else schedule[id] = nextDue(localDay(now), config.frequency);
  vars.set(indexKey, schedule, null);
  vars.delete(deliveryKey(id));
}

function trim(days: History, today: number) {
  for (const key of Object.keys(days)) if (+key <= today - 90 || +key > today) delete days[key];
  return days;
}

export async function metricsReport(store: Store, id: string, now = Date.now()): Promise<MetricsReport> {
  const [history, index, status] = await Promise.all(
    [historyKey(id), indexKey, deliveryKey(id)].map(key => readVariable(store, key)),
  );
  const today = localDay(now);
  const delivery = status as Delivery | undefined;
  return {
    days: trim({ ...history as History }, today), today, next: (index as Schedule)?.[id] ?? null,
    lastSent: delivery?.lastSent ?? null, failed: delivery?.failed ?? false,
  };
}

export function recap(days: History, start: number, end: number, weekly: boolean) {
  const { total, busiest, peak } = summarize(days, start, end);
  const count = (n: number) => n.toLocaleString('pt-BR');
  return embed({
    color: brand.primary,
    title: `Retrospectiva ${weekly ? 'semanal' : 'mensal'} · ${dateLabel(start)} a ${dateLabel(end - 1)}`,
    description: [
      `**${count(total.messages)}** mensagens · **${count(total.joins)}** entradas · **${count(total.leaves)}** saídas`,
      ...(peak !== null && busiest !== null ? [
        `Pico às **${peak}h** de Brasília (${count(total.hours[peak])} mensagens nessa hora ao longo do período).`,
        `Dia mais ativo em **${dateLabel(busiest)}**, com ${count(days[busiest].messages)} mensagens.`,
      ] : []),
    ].join('\n'),
    fields: [
      { name: 'Canais', value: `${total.created} criados · ${total.updated} alterados · ${total.deleted} excluídos` },
      { name: 'Sistemas', value: metrics.slice(6).filter(key => total[key])
        .map(key => `${labels[key]} · **${count(total[key])}**`).join('\n') || 'Sem registros.' },
    ],
    footer: { text: 'Somente eventos observados pelo Ace com a coleta ativa.' },
  });
}

export class GuildMetrics {
  private pending = new Map<string, History>();
  private seen = new Set<string>();
  private records = new Set<Promise<void>>();
  private flushing?: Promise<void>;
  private publishing?: Promise<void>;

  constructor(private store: Store, private send: Send) {}

  record(id: string, key: Metric, at = Date.now(), messageId?: string) {
    const task = this.collect(id, key, at, messageId).finally(() => this.records.delete(task));
    this.records.add(task);
    return task;
  }

  async drain() {
    await Promise.allSettled([...this.records, this.publishing]);
    await this.flush();
  }

  private async collect(id: string, key: Metric, at: number, messageId?: string) {
    if (!(await metricsConfig.read(id))?.enabled || !await guildBeta(id)) return;
    if (messageId) {
      const key = id + ':' + messageId;
      if (this.seen.has(key)) return;
      this.seen.add(key);
      if (this.seen.size > 8192) this.seen.delete(this.seen.values().next().value!);
    }
    const days = this.pending.get(id) ?? {};
    const bucket = days[localDay(at)] ??= emptyBucket();
    bucket[key]++;
    if (key === 'messages') bucket.hours[new Date(at - brtOffset).getUTCHours()]++;
    this.pending.set(id, days);
  }

  flush(now = Date.now()): Promise<void> {
    if (this.flushing) return this.flushing.then(() => this.flush(now));
    if (!this.pending.size) return Promise.resolve();
    const batch = this.pending;
    this.pending = new Map();
    this.flushing = updateVariables(this.store, vars => {
      for (const [id, delta] of batch) {
        const key = historyKey(id);
        const days = structuredClone((valueOf(vars, key) ?? {}) as History);
        for (const [day, counts] of Object.entries(delta)) addBucket(days[day] ??= emptyBucket(), counts);
        vars.set(key, trim(days, localDay(now)), now + 90 * dayMs);
      }
    }).catch(error => {
      for (const [id, delta] of batch) {
        const days = this.pending.get(id) ?? {};
        for (const [day, counts] of Object.entries(delta)) addBucket(days[day] ??= emptyBucket(), counts);
        this.pending.set(id, days);
      }
      throw error;
    }).finally(() => { this.flushing = undefined; });
    return this.flushing;
  }

  publish(now = Date.now()) {
    return this.publishing ??= this.run(now).finally(() => { this.publishing = undefined; });
  }

  private async run(now: number) {
    await this.flush(now);
    const schedule = await readVariable(this.store, indexKey) as Schedule | undefined;
    for (const [id, due] of Object.entries(schedule ?? {})) {
      if (due > now || !await guildBeta(id)) continue;
      const config = await metricsConfig.read(id);
      if (!config?.enabled || config.frequency === 'off') continue;
      const end = periodStart(localDay(now - 9 * 3_600_000), config.frequency);
      const start = periodStart(end - 1, config.frequency);
      const report = await metricsReport(this.store, id, now);
      if (report.next !== due || config !== await metricsConfig.read(id)) continue;
      let failed = false;
      try {
        await this.send(config.channelId, { embeds: [recap(report.days, start, end, config.frequency === 'weekly')] });
      } catch (error) {
        failed = true;
        console.error('Retrospectiva', id, error);
      }
      await updateVariables(this.store, vars => {
        const current = { ...valueOf(vars, indexKey) as Schedule };
        if (current[id] !== due) return;
        current[id] = failed ? now + 15 * 60_000 : nextDue(end, config.frequency);
        vars.set(indexKey, current, null);
        vars.set(deliveryKey(id), { failed, lastSent: failed ? report.lastSent : now }, null);
      });
    }
  }
}

let engine: GuildMetrics | undefined;
let flushTimer: ReturnType<typeof setInterval> | undefined;
let sendTimer: ReturnType<typeof setInterval> | undefined;

export function track(id: string | null | undefined, key: Metric, at?: number, messageId?: string) {
  if (id) void engine?.record(id, key, at, messageId).catch(console.error);
}

export function startGuildMetrics(store: Store, send: Send) {
  metricsConfig.bind(store);
  clearInterval(flushTimer);
  clearInterval(sendTimer);
  const active = engine = new GuildMetrics(store, send);
  flushTimer = setInterval(() => void active.flush().catch(console.error), 5000);
  sendTimer = setInterval(() => void active.publish().catch(console.error), 60_000);
  flushTimer.unref?.();
  sendTimer.unref?.();
}

export async function stopGuildMetrics() {
  clearInterval(flushTimer);
  clearInterval(sendTimer);
  const active = engine;
  engine = undefined;
  await active?.drain();
}
