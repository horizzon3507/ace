interface VideoExportOptions {
  canvas: HTMLCanvasElement;
  draw: (time: number) => void;
  duration: number;
  total: number;
  delay: number;
  fps: number;
  signal: AbortSignal;
  onProgress: (done: number, total: number) => void;
}

function abortError() {
  return new DOMException("Exportação cancelada.", "AbortError");
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    const cancel = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      reject(abortError());
    };
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function recordVideoTimeline({
  canvas,
  draw,
  duration,
  total,
  delay,
  fps,
  signal,
  onProgress,
}: VideoExportOptions) {
  const stream = canvas.captureStream(fps);
  let recorder: MediaRecorder | null = null;
  const timers = new AbortController();
  const cancelTimers = () => timers.abort();
  signal.addEventListener("abort", cancelTimers, { once: true });
  if (signal.aborted) timers.abort();
  try {
    const mime = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"].find(
      (type) => MediaRecorder.isTypeSupported(type),
    );
    if (!mime) throw new Error("Gravação de vídeo não suportada neste navegador.");
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const activeRecorder = recorder;
    const chunks: Blob[] = [];
    const stopped = new Promise<void>((resolve, reject) => {
      activeRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      activeRecorder.onstop = () => resolve();
      activeRecorder.onerror = () => reject(new Error("Falha durante a gravação do vídeo."));
    });
    recorder.start();
    const startedAt = performance.now();
    let failure: unknown = null;
    try {
      for (let index = 0; index < total; index += 1) {
        if (signal.aborted) throw abortError();
        draw((index / total) * duration);
        onProgress(index + 1, total);
        await Promise.race([
          wait((index + 1) * delay - (performance.now() - startedAt), timers.signal),
          stopped.then(() => {
            throw new Error("A gravação foi interrompida antes do fim.");
          }),
        ]);
      }
    } catch (error) {
      failure = error;
    } finally {
      if (recorder.state !== "inactive") recorder.stop();
    }
    try {
      await stopped;
    } catch (error) {
      failure ??= error;
    }
    if (failure) throw failure;
    if (signal.aborted) throw abortError();
    return {
      blob: new Blob(chunks, { type: mime }),
      extension: mime.startsWith("video/mp4") ? "mp4" : "webm",
    };
  } finally {
    timers.abort();
    signal.removeEventListener("abort", cancelTimers);
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
    }
    stream.getTracks().forEach((track) => track.stop());
  }
}
