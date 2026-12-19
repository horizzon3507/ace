import { aceBrandHex } from "@/brand/ace-brand";
import {
  aceEyePaths,
  type AceExpressionId,
  type AcePoseId,
} from "./ace-studio";

export type Keyframe = {
  readonly id: number;
  readonly t: number;
  readonly expr: AceExpressionId;
  readonly gx: number;
  readonly gy: number;
};

export type TimelineFrame = {
  readonly expr: AceExpressionId;
  readonly gx: number;
  readonly gy: number;
};

export type TimelineRenderOptions = {
  readonly keyframes: readonly Keyframe[];
  readonly color: string;
  readonly pose: AcePoseId;
  readonly background: string | null;
};

type TimelineCanvasContext =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

export function sampleKeyframes(
  frames: readonly Keyframe[],
  t: number,
): TimelineFrame {
  if (frames.length === 0) return { expr: "normal", gx: 0, gy: 0 };
  let lo = 0;
  let hi = frames.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (frames[mid]!.t <= t) lo = mid + 1;
    else hi = mid;
  }
  const current = frames[Math.max(0, lo - 1)]!;
  const next = frames[lo];
  let gx = current.gx;
  let gy = current.gy;
  if (next && next.t > current.t) {
    const f = Math.min(1, Math.max(0, (t - current.t) / (next.t - current.t)));
    gx = current.gx + (next.gx - current.gx) * f;
    gy = current.gy + (next.gy - current.gy) * f;
  }
  return { expr: current.expr, gx, gy };
}

export function exportDimensions(
  width: number,
  height: number,
  scale: number,
): { readonly width: number; readonly height: number } {
  if (![width, height, scale].every((value) => Number.isFinite(value) && value > 0)) {
    throw new Error("Dimensões de exportação inválidas.");
  }
  const result = {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
  if (!Number.isSafeInteger(result.width) || !Number.isSafeInteger(result.height)) {
    throw new Error("Dimensões de exportação excedem o limite numérico.");
  }
  return result;
}

export function timelineFrameCount(duration: number, fps: number): number {
  return Math.max(1, Math.round(duration * fps));
}

export function drawTimelineFrame(
  ctx: TimelineCanvasContext,
  t: number,
  options: TimelineRenderOptions,
): void {
  const { width, height } = ctx.canvas;
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }
  const { expr, gx, gy } = sampleKeyframes(options.keyframes, t);
  const side = Math.min(width, height);
  ctx.save();
  ctx.translate((width - side) / 2, (height - side) / 2);
  ctx.scale(side / 100, side / 100);
  ctx.fillStyle = options.color;
  ctx.beginPath();
  ctx.arc(50, 50, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = aceBrandHex.eye;
  for (const path of aceEyePaths(expr, options.pose, [gx, gy])) {
    ctx.fill(new Path2D(path));
  }
  ctx.restore();
}
