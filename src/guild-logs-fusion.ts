/**
 * Registro pequeno de fusão entre eventos de domínio e entradas de auditoria.
 *
 * Eventos de domínio que podem ser enriquecidos por uma entrada de auditoria
 * (ban/kick/saída/botadd/canal/cargo/webhook/pin) são agendados por um curto
 * atraso. Se a auditoria chegar antes do flush, o evento de domínio é
 * cancelado e apenas o log enriquecido sai. A janela é simétrica: uma entrada
 * de auditoria que chega depois de um log de domínio recente também é
 * suprimida para não duplicar.
 */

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

type PendingFusion = {
  readonly key: string;
  readonly kind: string;
  readonly guildId: string;
  readonly targetId?: string;
  readonly data: unknown;
  readonly flush: (data: unknown) => Promise<unknown> | unknown;
  timer?: ReturnType<typeof setTimeout>;
};

type RecentFusion = {
  readonly side?: FusionSide;
  readonly suppressed?: boolean;
  readonly at: number;
};

let fusionDelayMs = LOG_FUSION_DELAY_MS;
const pending = new Map<string, PendingFusion>();
const recent = new Map<string, RecentFusion>();
const inFlight = new Set<Promise<unknown>>();

function setLru<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

export function fusionKey(kind: string, guildId: string, targetId: string): string {
  return `${kind}:${guildId}:${targetId}`;
}

function readRecent(key: string): RecentFusion | undefined {
  const entry = recent.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.at > RECENT_FUSION_TTL_MS) {
    recent.delete(key);
    return undefined;
  }
  return entry;
}

/**
 * `true` quando a mesma chave já foi tratada do outro lado (ou suprimida).
 * O mesmo lado pode continuar registrando eventos próprios (ex.: vários
 * updates de auditoria na mesma chave).
 */
export function wasFusionLoggedByOther(key: string, side: FusionSide): boolean {
  const entry = readRecent(key);
  if (!entry) return false;
  if (entry.suppressed) return true;
  return entry.side !== undefined && entry.side !== side;
}

export function markFusionLogged(key: string, side: FusionSide): void {
  setLru(recent, key, { side, at: Date.now() }, MAX_RECENT_FUSIONS);
}

export function markFusionSuppressed(key: string): void {
  setLru(recent, key, { suppressed: true, at: Date.now() }, MAX_RECENT_FUSIONS);
}

function executeFusion(record: PendingFusion): Promise<unknown> {
  const promise = Promise.resolve()
    .then(() => record.flush(record.data))
    .then((result) => {
      if (result !== false) markFusionLogged(record.key, 'domain');
      return result;
    })
    .catch(() => false);
  inFlight.add(promise);
  void promise.finally(() => {
    inFlight.delete(promise);
  });
  return promise;
}

export function scheduleDomainFusion<T>(params: {
  readonly key: string;
  readonly kind: string;
  readonly guildId: string;
  readonly targetId?: string;
  readonly data: T;
  readonly flush: (data: T) => Promise<unknown> | unknown;
}): boolean {
  if (wasFusionLoggedByOther(params.key, 'domain')) return false;

  const existing = pending.get(params.key);
  if (existing?.timer) clearTimeout(existing.timer);
  if (existing) pending.delete(params.key);

  if (pending.size >= MAX_PENDING_FUSIONS) {
    const oldestKey = pending.keys().next().value;
    if (oldestKey !== undefined) {
      const oldest = pending.get(oldestKey);
      pending.delete(oldestKey);
      if (oldest) {
        if (oldest.timer) clearTimeout(oldest.timer);
        void executeFusion(oldest);
      }
    }
  }

  const record: PendingFusion = {
    key: params.key,
    kind: params.kind,
    guildId: params.guildId,
    ...(params.targetId !== undefined ? { targetId: params.targetId } : {}),
    data: params.data,
    flush: params.flush as (data: unknown) => Promise<unknown> | unknown,
  };
  pending.set(params.key, record);
  record.timer = setTimeout(() => {
    if (pending.get(record.key) !== record) return;
    pending.delete(record.key);
    record.timer = undefined;
    void executeFusion(record);
  }, fusionDelayMs);
  (record.timer as { unref?: () => void }).unref?.();
  return true;
}

export function peekPendingFusion(key: string): PendingFusion | undefined {
  return pending.get(key);
}

export function cancelPendingFusion(key: string): PendingFusion | undefined {
  const record = pending.get(key);
  if (!record) return undefined;
  if (record.timer) clearTimeout(record.timer);
  record.timer = undefined;
  pending.delete(key);
  return record;
}

/** Executa um registro que foi cancelado da fila (fallback quando o log de auditoria falha). */
export async function flushCancelledFusion(record: PendingFusion | undefined): Promise<unknown> {
  if (!record) return false;
  const result = await Promise.resolve().then(() => record.flush(record.data)).catch(() => false);
  if (result !== false) markFusionLogged(record.key, 'domain');
  return result;
}

/** Dispara imediatamente todas as fusões pendentes e aguarda o envio dos cards. */
export async function flushPendingFusion(): Promise<void> {
  const records = [...pending.values()];
  pending.clear();
  for (const record of records) {
    if (record.timer) clearTimeout(record.timer);
    record.timer = undefined;
    void executeFusion(record);
  }
  while (inFlight.size > 0) {
    await Promise.allSettled([...inFlight]);
  }
}

export function resetLogFusion(): void {
  for (const record of pending.values()) {
    if (record.timer) clearTimeout(record.timer);
  }
  pending.clear();
  recent.clear();
  inFlight.clear();
  fusionDelayMs = LOG_FUSION_DELAY_MS;
}

/** Exposto para testes que não usam timers falsos. */
export function setLogFusionDelayMs(ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  fusionDelayMs = ms;
}
