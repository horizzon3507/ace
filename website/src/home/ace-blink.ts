export const BLINK_MS = 240;

export function blinkWeight(elapsed: number): number {
  if (elapsed <= 0 || elapsed >= BLINK_MS) return 0;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * elapsed / BLINK_MS);
}
