import { LogCache } from './guild-logs-cache.js';

export const LOG_FUSION_DELAY_MS = 2_500;
const MAX_RECENT_FUSIONS = 256;
const RECENT_FUSION_TTL_MS = 10_000;
const MAX_PENDING_FUSIONS = 512;

export type FusionSide = 'domain' | 'audit';

export type LogFusionData = {
  readonly targetName?: string;
  readonly reason?: string | null;
  readonly channelId?: string;
};

type DomainFusion<T> = {
  readonly key: string;
  readonly kind: string;
  readonly guildId: string;
  readonly targetId?: string;
  readonly data: T;
  readonly flush: (data: T) => Promise<unknown> | unknown;
};

type PendingFusion = DomainFusion<unknown>;
type QueuedFusion = { record: PendingFusion; timer: NodeJS.Timeout };

let fusionDelayMs = LOG_FUSION_DELAY_MS;
const pending = new Map<string, QueuedFusion>();
const recent = new LogCache<{ side: FusionSide | 'suppressed'; at: number }>(MAX_RECENT_FUSIONS);
let inFlight = new Map<string, Promise<unknown>>();

export function fusionKey(kind: string, guildId: string, targetId: string): string {
  return `${kind}:${guildId}:${targetId}`;
}

export function wasFusionLoggedByOther(key: string, side: FusionSide): boolean {
  const entry = recent.get(key);
  if (!entry) return false;
  if (Date.now() - entry.at <= RECENT_FUSION_TTL_MS) return entry.side !== side;
  recent.delete(key);
  return false;
}

export function markFusionLogged(key: string, side: FusionSide): void {
  if (side === 'audit') cancelPendingFusion(key);
  recent.set(key, { side, at: Date.now() });
}

export function markFusionSuppressed(key: string): void {
  cancelPendingFusion(key);
  recent.set(key, { side: 'suppressed', at: Date.now() });
}

export function runFusion<T>(
  key: string,
  side: FusionSide,
  send: () => Promise<T> | T,
  suppressOnSuccess?: string,
): Promise<T | false> {
  const queue = inFlight;
  const previous = queue.get(key);
  const task = (previous ?? Promise.resolve()).then(async () => {
    if (queue !== inFlight || wasFusionLoggedByOther(key, side)) return false;
    const result = await send();
    if (result !== false && queue === inFlight) {
      markFusionLogged(key, side);
      if (suppressOnSuccess) markFusionSuppressed(suppressOnSuccess);
    }
    return result;
  }).catch(() => false as const).finally(() => {
    if (queue.get(key) === task) queue.delete(key);
    if (suppressOnSuccess && queue.get(suppressOnSuccess) === task) queue.delete(suppressOnSuccess);
  });
  queue.set(key, task);
  if (suppressOnSuccess && !queue.has(suppressOnSuccess)) queue.set(suppressOnSuccess, task);
  return task;
}

function executeFusion(record: PendingFusion): Promise<unknown> {
  return runFusion(record.key, 'domain', () => record.flush(record.data));
}

function expireFusion(record: PendingFusion): void {
  pending.delete(record.key);
  void executeFusion(record);
}

export function scheduleDomainFusion<T>(params: DomainFusion<T>): boolean {
  const { key } = params;
  if (wasFusionLoggedByOther(key, 'domain')) return false;

  cancelPendingFusion(key);
  if (pending.size >= MAX_PENDING_FUSIONS) {
    const oldest = pending.values().next().value!;
    clearTimeout(oldest.timer);
    expireFusion(oldest.record);
  }

  const record = params as PendingFusion;
  const timer = setTimeout(expireFusion, fusionDelayMs, record);
  timer.unref?.();
  pending.set(key, { record, timer });
  return true;
}

export function peekPendingFusion(key: string): PendingFusion | undefined {
  return pending.get(key)?.record;
}

export function cancelPendingFusion(key: string): PendingFusion | undefined {
  const queued = pending.get(key);
  if (!queued) return undefined;
  clearTimeout(queued.timer);
  pending.delete(key);
  return queued.record;
}

export async function flushCancelledFusion(record: PendingFusion | undefined): Promise<unknown> {
  return record ? executeFusion(record) : false;
}

export async function flushPendingFusion(): Promise<void> {
  while (pending.size || inFlight.size) {
    for (const { record, timer } of pending.values()) {
      clearTimeout(timer);
      void executeFusion(record);
    }
    pending.clear();
    await Promise.all(inFlight.values());
  }
}

export function resetLogFusion(): void {
  for (const { timer } of pending.values()) clearTimeout(timer);
  pending.clear();
  recent.clear();
  inFlight = new Map();
  fusionDelayMs = LOG_FUSION_DELAY_MS;
}

export function setLogFusionDelayMs(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  fusionDelayMs = ms;
}
