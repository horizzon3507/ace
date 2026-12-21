export type MetricsConfig = {
  enabled: boolean;
  frequency: 'off' | 'weekly' | 'monthly';
  channelId: string;
};

export const metricsOff: MetricsConfig = { enabled: false, frequency: 'off', channelId: '' };

export function metricsSettings(raw: unknown): MetricsConfig | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { enabled, frequency, channelId } = raw as MetricsConfig;
  if (typeof enabled !== 'boolean' || typeof channelId !== 'string') return;
  if (frequency === 'off') return { ...metricsOff, enabled };
  if (!enabled) return;
  if ((frequency === 'weekly' || frequency === 'monthly') && /^\d{1,20}$/.test(channelId)) {
    return { enabled, frequency, channelId };
  }
  return undefined;
}

export const labels = {
  messages: 'Mensagens',
  joins: 'Entradas',
  leaves: 'Saídas',
  created: 'Canais criados',
  updated: 'Canais alterados',
  deleted: 'Canais excluídos',
  commands: 'Comandos executados',
  moderation: 'Ações de moderação do Ace',
  opened: 'Tickets abertos',
  closed: 'Tickets encerrados',
  autorole: 'Autorole aplicado',
  newbie: 'Cargo de novato concedido',
  activity: 'Cargos por atividade concedidos',
  reactions: 'Cargos por reação concedidos',
  removals: 'Cargos por reação removidos',
  settings: 'Alterações no painel',
};

export type Metric = keyof typeof labels;
export const metrics = Object.keys(labels) as Metric[];
export type Bucket = { hours: number[] } & Record<Metric, number>;
export type History = Record<string, Bucket>;
export type MetricsReport = {
  days: History;
  today: number;
  next: number | null;
  lastSent: number | null;
  failed: boolean;
};

export const dayMs = 86_400_000;
export const brtOffset = 10_800_000;
export const localDay = (ms: number) => Math.floor((ms - brtOffset) / dayMs);
export const dateLabel = (day: number) => new Date(day * dayMs).toLocaleDateString('pt-BR', {
  day: '2-digit', month: '2-digit', timeZone: 'UTC',
});

export function emptyBucket(): Bucket {
  return {
    messages: 0, joins: 0, leaves: 0, created: 0, updated: 0, deleted: 0,
    commands: 0, moderation: 0, opened: 0, closed: 0, autorole: 0, newbie: 0, activity: 0, reactions: 0, removals: 0, settings: 0,
    hours: Array(24).fill(0),
  };
}

export function addBucket(total: Bucket, bucket: Bucket) {
  for (const key of metrics) total[key] += bucket[key] ?? 0;
  bucket.hours.forEach((n, hour) => total.hours[hour] += n);
}

export function summarize(days: History, start: number, end: number) {
  const total = emptyBucket();
  let busiest: number | null = null;
  for (let day = start; day < end; day++) {
    const bucket = days[day];
    if (!bucket) continue;
    addBucket(total, bucket);
    if (bucket.messages > (busiest === null ? 0 : days[busiest].messages)) busiest = day;
  }
  const peak = total.messages ? total.hours.indexOf(Math.max(...total.hours)) : null;
  return { total, busiest, peak };
}
