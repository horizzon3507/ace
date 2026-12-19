type AnimationTask = (now: number) => void;

type ScheduledTask = {
  readonly intervalMs: number;
  lastRun: number;
};

const tasks = new Map<AnimationTask, ScheduledTask>();
let frame = 0;

function start(): void {
  if (frame !== 0 || tasks.size === 0 || document.hidden) return;
  frame = requestAnimationFrame(pump);
}

function pump(now: number): void {
  frame = 0;
  if (document.hidden) return;
  for (const [task, scheduled] of [...tasks]) {
    if (!tasks.has(task)) continue;
    if (
      scheduled.intervalMs > 0 &&
      scheduled.lastRun !== 0 &&
      now - scheduled.lastRun < scheduled.intervalMs
    ) {
      continue;
    }
    scheduled.lastRun = now;
    task(now);
    if (tasks.get(task) === scheduled) tasks.delete(task);
  }
  start();
}

export function scheduleAnimation(
  task: AnimationTask,
  intervalMs = 0,
): void {
  const existing = tasks.get(task);
  tasks.set(task, {
    intervalMs,
    lastRun: existing?.lastRun ?? 0,
  });
  start();
}

export function cancelAnimation(task: AnimationTask): void {
  tasks.delete(task);
  if (tasks.size === 0 && frame !== 0) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    start();
  });
}
