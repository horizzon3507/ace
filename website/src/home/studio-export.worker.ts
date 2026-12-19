/// <reference lib="webworker" />
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { ApngStreamEncoder } from "./apng-stream";
import { drawTimelineFrame } from "./studio-timeline";
import type { AnimatedExportCommand, AnimatedExportEvent } from "./studio-export-types";

type GifEncoder = ReturnType<typeof GIFEncoder>;
type Job = {
  readonly init: Extract<AnimatedExportCommand, { type: "init" }>;
  readonly context: OffscreenCanvasRenderingContext2D | null;
  readonly gif: GifEncoder | null;
  readonly apng: ApngStreamEncoder | null;
  index: number;
};

let job: Job | null = null;

function post(event: AnimatedExportEvent): void {
  const transfer = event && "chunk" in event && event.chunk
    ? [event.chunk.buffer as ArrayBuffer]
    : [];
  self.postMessage(event, transfer);
}

function encodeFrame(data: Uint8ClampedArray): void {
  if (!job) return;
  const { init, gif, apng } = job;
  let chunk: Uint8Array | undefined;
  if (gif) {
    const palette = quantize(data, 256, { format: "rgba4444", oneBitAlpha: true });
    const mapped = applyPalette(data, palette, "rgba4444");
    const transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0);
    gif.writeFrame(mapped, init.width, init.height, {
      palette,
      delay: init.delay,
      transparent: transparentIndex >= 0,
      transparentIndex: Math.max(0, transparentIndex),
    });
  } else {
    chunk = apng!.encodeFrame(data, job.index);
  }

  job.index += 1;
  post({ type: "progress", done: job.index, total: init.total, chunk });
  if (job.index !== init.total) return;
  const finalChunk = gif ? (gif.finish(), gif.bytes()) : apng!.end();
  post({ type: "complete", chunk: finalChunk });
  job = null;
}

self.onmessage = (event: MessageEvent<AnimatedExportCommand>) => {
  try {
    const command = event.data;
    if (command.type === "init") {
      const canvas = typeof OffscreenCanvas === "undefined"
        ? null
        : new OffscreenCanvas(command.width, command.height);
      const context = canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
      job = {
        init: command,
        context,
        gif: command.kind === "gif" ? GIFEncoder() : null,
        apng: command.kind === "apng"
          ? new ApngStreamEncoder(command.width, command.height, command.total, command.delay)
          : null,
        index: 0,
      };
      post({
        type: "ready",
        requiresFrames: !context,
        chunk: job.apng?.header,
      });
      return;
    }
    if (!job) throw new Error("Exportação não inicializada.");
    if (command.type === "frame") {
      encodeFrame(command.data);
      return;
    }
    if (!job.context) throw new Error("Frame de exportação ausente.");
    drawTimelineFrame(job.context, (job.index / job.init.total) * job.init.duration, {
      keyframes: job.init.keyframes,
      color: job.init.color,
      pose: job.init.pose,
      background: job.init.background,
    });
    const data = job.context.getImageData(0, 0, job.init.width, job.init.height).data;
    encodeFrame(data);
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
    job = null;
  }
};
