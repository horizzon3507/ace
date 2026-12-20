import { drawTimelineFrame } from "./studio-timeline";
import type {
  AnimatedExportEvent,
  AnimatedExportInit,
} from "./studio-export-types";

export function encodeAnimatedTimeline(
  init: AnimatedExportInit,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<BlobPart[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./studio-export.worker.ts", import.meta.url), {
      type: "module",
      name: "ace-studio-export",
    });
    const chunks: BlobPart[] = [];
    let localContext: CanvasRenderingContext2D | null = null;
    let localIndex = 0;
    let settled = false;

    const abort = () => fail(new DOMException("Exportação cancelada.", "AbortError"));
    const stop = () => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      stop();
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const postLocalFrame = () => {
      if (!localContext) return;
      drawTimelineFrame(localContext, (localIndex / init.total) * init.duration, {
        keyframes: init.keyframes,
        color: init.color,
        pose: init.pose,
        background: init.background,
      });
      const data = localContext.getImageData(0, 0, init.width, init.height).data;
      localIndex += 1;
      worker.postMessage({ type: "frame", data }, [data.buffer as ArrayBuffer]);
    };

    const onMessage = (event: MessageEvent<AnimatedExportEvent>) => {
      if (settled) return;
      const message = event.data;
      if ("chunk" in message && message.chunk) {
        chunks.push(message.chunk.buffer as ArrayBuffer);
      }
      if (message.type === "error") {
        fail(new Error(message.message));
        return;
      }
      if (message.type === "complete") {
        if (settled) return;
        settled = true;
        stop();
        resolve(chunks);
        return;
      }
      if (message.type === "ready") {
        if (message.requiresFrames) {
          const canvas = document.createElement("canvas");
          canvas.width = init.width;
          canvas.height = init.height;
          localContext = canvas.getContext("2d", { willReadFrequently: true });
          if (!localContext) {
            fail(new Error("Canvas indisponível."));
            return;
          }
          postLocalFrame();
        } else {
          worker.postMessage({ type: "next" });
        }
        return;
      }
      onProgress?.(message.done, message.total);
      if (message.done === message.total) return;
      if (localContext) postLocalFrame();
      else worker.postMessage({ type: "next" });
    };
    worker.onmessage = (event) => {
      try {
        onMessage(event);
      } catch (error) {
        fail(error);
      }
    };
    worker.onerror = (event) => fail(new Error(event.message || "Falha no worker de exportação."));
    worker.onmessageerror = () => fail(new Error("Resposta inválida do worker de exportação."));
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });
    try {
      worker.postMessage(init);
    } catch (error) {
      fail(error);
    }
  });
}
