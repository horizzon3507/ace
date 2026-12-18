import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { aceBrandHex } from "@/brand/ace-brand";
import { AceButton } from "@/brand/ace-ui";
import { copyText } from "@/lib/clipboard";
import {
  ACE_EXPRESSION_IDS,
  ACE_EXPRESSION_LABEL,
  ACE_EXPRESSION_USAGE,
  ACE_STUDIO_STATES,
  ACE_STUDIO_STATE_LABEL,
  ACE_STUDIO_STATE_USAGE,
  AceStudioSvg,
  aceEyePaths,
  type AceExpressionId,
  type AceGazeMode,
  type AcePoseId,
  type AceStudioState,
} from "./ace-studio";
import "./uitests.css";

const STUDIO_COLORS: readonly { readonly label: string; readonly hex: string }[] = [
  { label: "Ace Blue", hex: aceBrandHex.blue },
  { label: "Canary", hex: aceBrandHex.canary },
  { label: "Online", hex: aceBrandHex.online },
  { label: "Erro", hex: aceBrandHex.error },
  { label: "Instável", hex: aceBrandHex.unstable },
];

const STUDIO_EXPRESSION_IDS = ACE_EXPRESSION_IDS.filter((id) => id !== "working");

const GAZE_OPTIONS: readonly (readonly [string, AceGazeMode])[] = [
  ["Automático", "auto"],
  ["Mouse", "mouse"],
  ["Manual", "man"],
];

const POSE_OPTIONS: readonly (readonly [string, AcePoseId])[] = [
  ["Assinatura", "ass"],
  ["Frontal", "fro"],
];

type StudioGesture = "none" | "breathe" | "excited" | "sleepy";
const GESTURE_OPTIONS: readonly (readonly [string, StudioGesture])[] = [
  ["Padrão", "none"],
  ["Respirar", "breathe"],
  ["Feliz", "excited"],
  ["Dorminhoco", "sleepy"],
];

type StageBg = "transp" | "dark" | "light" | "custom";
const STAGE_BG_OPTIONS: readonly (readonly [string, StageBg])[] = [
  ["Transparente", "transp"],
  ["Escuro", "dark"],
  ["Claro", "light"],
  ["Cor", "custom"],
];

type FormatId = "avatar" | "emoji" | "banner" | "square" | "horizontal" | "vertical";
type Format = { readonly id: FormatId; readonly label: string; readonly width: number; readonly height: number };
const FORMATS: readonly Format[] = [
  { id: "avatar", label: "Avatar 512×512", width: 512, height: 512 },
  { id: "emoji", label: "Emoji 128×128", width: 128, height: 128 },
  { id: "banner", label: "Banner 1000×500", width: 1000, height: 500 },
  { id: "square", label: "Quadrado 1080×1080", width: 1080, height: 1080 },
  { id: "horizontal", label: "Horizontal 1920×1080", width: 1920, height: 1080 },
  { id: "vertical", label: "Vertical 1080×1920", width: 1080, height: 1920 },
];

type Keyframe = {
  readonly id: number;
  readonly t: number;
  readonly expr: AceExpressionId;
  readonly gx: number;
  readonly gy: number;
};

type TimelineFrame = { readonly expr: AceExpressionId; readonly gx: number; readonly gy: number };

const SAMPLE_FPS = 12;
const VIDEO_FPS = 15;

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function sampleKeyframes(frames: readonly Keyframe[], t: number): TimelineFrame {
  if (frames.length === 0) return { expr: "normal", gx: 0, gy: 0 };
  let lo = 0;
  let hi = frames.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (frames[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  const current = frames[Math.max(0, lo - 1)];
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível carregar o SVG."));
    img.src = src;
  });
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Falha ao exportar a imagem."))), type, quality);
  });
}

export function AceStudioPanel() {
  const [expression, setExpression] = useState<AceExpressionId>("normal");
  const [studioState, setStudioState] = useState<AceStudioState>("idle");
  const [gestureMode, setGestureMode] = useState<StudioGesture>("none");
  const [studioColor, setStudioColor] = useState<string>(aceBrandHex.blue);
  const [pose, setPose] = useState<AcePoseId>("ass");
  const [gazeMode, setGazeMode] = useState<AceGazeMode>("auto");
  const [gaze, setGaze] = useState<readonly [number, number]>([0, 0]);
  const [stageBg, setStageBg] = useState<StageBg>("transp");
  const [bgCustom, setBgCustom] = useState("#171717");
  const [stageSize, setStageSize] = useState(450);
  const [formatId, setFormatId] = useState<FormatId>("square");
  const [exportScale, setExportScale] = useState(1);
  const [blink, setBlink] = useState(true);
  const [blinkAt, setBlinkAt] = useState(0);
  const [blinkHeld, setBlinkHeld] = useState(false);
  const [lookSpeed, setLookSpeed] = useState<"slow" | "normal" | "fast">("normal");
  const [duration, setDuration] = useState(4);
  const [loop, setLoop] = useState(true);
  const [keyframes, setKeyframes] = useState<readonly Keyframe[]>([
    { id: 1, t: 0, expr: "normal", gx: 0, gy: 0 },
  ]);
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [timelineLive, setTimelineLive] = useState<TimelineFrame | null>(null);
  const [toast, setToast] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const nextKeyframeId = useRef(2);
  const toastTimer = useRef<number | null>(null);

  const format = FORMATS.find((item) => item.id === formatId) ?? FORMATS[3]!;
  const gesture = gestureMode === "excited" ? "excited" : gestureMode === "sleepy" ? "sleepy" : null;
  const breathe = gestureMode === "breathe";
  const liveExpression = timelineLive?.expr ?? expression;
  const liveGaze: readonly [number, number] = timelineLive ? [timelineLive.gx, timelineLive.gy] : gaze;
  const liveGazeMode: AceGazeMode = playing ? "man" : gazeMode;
  const sortedKeyframes = useMemo(() => [...keyframes].sort((a, b) => a.t - b.t), [keyframes]);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (!playing) {
      setTimelineLive(null);
      return;
    }
    const started = performance.now();
    let raf = 0;
    const tick = () => {
      const elapsed = (performance.now() - started) / 1000;
      const t = loop ? elapsed % duration : Math.min(duration, elapsed);
      setPlayhead(t);
      setTimelineLive(sampleKeyframes(sortedKeyframes, t));
      if (!loop && elapsed >= duration) {
        setPlaying(false);
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    setTimelineLive(sampleKeyframes(sortedKeyframes, 0));
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [playing, loop, duration, sortedKeyframes]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 1800);
  }, []);

  const setStudioGaze = useCallback((next: readonly [number, number]) => {
    setGaze((prev) => (prev[0] === next[0] && prev[1] === next[1] ? prev : next));
  }, []);

  const copyColor = useCallback(async () => {
    if (await copyText(studioColor)) notify(`Cor ${studioColor} copiada`);
  }, [studioColor, notify]);

  const resolveBg = useCallback((): string | null => {
    if (stageBg === "dark") return "#171717";
    if (stageBg === "light") return "#ffffff";
    if (stageBg === "custom") return bgCustom;
    return null;
  }, [stageBg, bgCustom]);

  const updateKeyframe = (id: number, patch: Partial<Omit<Keyframe, "id">>) => {
    setKeyframes((prev) => prev.map((frame) => (frame.id === id ? { ...frame, ...patch } : frame)));
  };

  const addKeyframe = () => {
    setKeyframes((prev) => [
      ...prev,
      {
        id: nextKeyframeId.current++,
        t: Math.min(duration, playhead),
        expr: liveExpression,
        gx: liveGaze[0],
        gy: liveGaze[1],
      },
    ]);
  };

  const removeKeyframe = (id: number) => {
    setKeyframes((prev) => (prev.length > 1 ? prev.filter((frame) => frame.id !== id) : prev));
  };

  function drawTimelineFrame(ctx: CanvasRenderingContext2D, t: number) {
    const { width, height } = ctx.canvas;
    const background = resolveBg();
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
    const { expr, gx, gy } = sampleKeyframes(sortedKeyframes, t);
    const side = Math.min(width, height);
    ctx.save();
    ctx.translate((width - side) / 2, (height - side) / 2);
    ctx.scale(side / 100, side / 100);
    ctx.fillStyle = studioColor;
    ctx.beginPath();
    ctx.arc(50, 50, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = aceBrandHex.eye;
    for (const path of aceEyePaths(expr, pose, [gx, gy])) ctx.fill(new Path2D(path));
    ctx.restore();
  }

  const buildLiveSvg = useCallback(
    (width: number, height: number) => {
      const source = stageRef.current?.querySelector("svg");
      if (!source) return null;
      const clone = source.cloneNode(true) as SVGSVGElement;
      const side = Math.min(width, height);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("x", String((width - side) / 2));
      clone.setAttribute("y", String((height - side) / 2));
      clone.setAttribute("width", String(side));
      clone.setAttribute("height", String(side));
      clone.removeAttribute("class");
      const background = resolveBg();
      const rect = background ? `<rect width="${width}" height="${height}" fill="${background}"/>` : "";
      const inner = new XMLSerializer().serializeToString(clone);
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rect}${inner}</svg>`;
    },
    [resolveBg],
  );

  const exportCurrent = async (kind: "svg" | "png" | "webp") => {
    setBusy(true);
    try {
      const width = Math.round(format.width * exportScale);
      const height = Math.round(format.height * exportScale);
      const svg = buildLiveSvg(width, height);
      if (!svg) throw new Error("Palco não encontrado.");
      const base = `ace-${liveExpression}-${width}x${height}`;
      if (kind === "svg") {
        downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${base}.svg`);
        setStatus(`SVG ${width}×${height} exportado.`);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível.");
      const img = await loadImage(svgDataUrl(svg));
      ctx.drawImage(img, 0, 0, width, height);
      const type = kind === "png" ? "image/png" : "image/webp";
      const blob = await canvasToBlob(canvas, type, 0.95);
      downloadBlob(blob, `${base}.${kind}`);
      setStatus(`${kind.toUpperCase()} ${width}×${height} exportado.`);
    } catch (error) {
      setStatus(`Falha ao exportar: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const exportSheet = async () => {
    setBusy(true);
    try {
      const cell = 240;
      const cols = 4;
      const rows = Math.ceil(STUDIO_EXPRESSION_IDS.length / cols);
      const width = cols * cell;
      const height = rows * cell;
      const scale = (cell * 0.36) / 44;
      const background = resolveBg();
      const body = STUDIO_EXPRESSION_IDS.map((id, index) => {
        const cx = (index % cols) * cell + cell / 2;
        const cy = Math.floor(index / cols) * cell + cell / 2;
        const paths = aceEyePaths(id, "fro", [0, 0], 1, 0);
        return `<g transform="translate(${cx - 50 * scale} ${cy - 50 * scale}) scale(${scale})"><circle cx="50" cy="50" r="44" fill="${studioColor}"/>${paths
          .map((d) => `<path d="${d}" fill="#F1F1F1"/>`)
          .join("")}</g>`;
      }).join("");
      const rect = background ? `<rect width="${width}" height="${height}" fill="${background}"/>` : "";
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rect}${body}</svg>`;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível.");
      const img = await loadImage(svgDataUrl(svg));
      ctx.drawImage(img, 0, 0, width, height);
      const blob = await canvasToBlob(canvas, "image/png");
      downloadBlob(blob, "ace-folha.png");
      setStatus(`Folha ${width}×${height} exportada.`);
    } catch (error) {
      setStatus(`Falha ao exportar: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const exportTimeline = async (kind: "gif" | "apng" | "video") => {
    setBusy(true);
    try {
      const width = Math.round(format.width * exportScale);
      const height = Math.round(format.height * exportScale);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: kind !== "video" });
      if (!ctx) throw new Error("Canvas indisponível.");
      const fps = kind === "video" ? VIDEO_FPS : SAMPLE_FPS;
      const total = Math.max(1, Math.round(duration * fps));
      const base = `ace-${liveExpression}-${width}x${height}`;

      if (kind === "video") {
        if (typeof MediaRecorder === "undefined") throw new Error("MediaRecorder indisponível neste navegador.");
        const mime = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"]
          .find((type) => MediaRecorder.isTypeSupported(type));
        if (!mime) throw new Error("Gravação de vídeo não suportada neste navegador.");
        const stream = canvas.captureStream(fps);
        try {
          const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data);
          };
          const stopped = new Promise<void>((resolve) => {
            recorder.onstop = () => resolve();
          });
          recorder.start();
          const start = performance.now();
          for (let index = 0; index < total; index += 1) {
            drawTimelineFrame(ctx, (index / total) * duration);
            await sleep(Math.max(0, start + (index + 1) * 1000 / fps - performance.now()));
          }
          recorder.stop();
          await stopped;
          const extension = mime.startsWith("video/mp4") ? "mp4" : "webm";
          downloadBlob(new Blob(chunks, { type: mime }), `${base}.${extension}`);
          setStatus(`Vídeo ${extension.toUpperCase()} ${width}×${height} exportado.`);
        } finally {
          stream.getTracks().forEach((track) => track.stop());
        }
        return;
      }

      const delay = Math.round(1000 / fps);
      const pixels = (index: number) => {
        drawTimelineFrame(ctx, (index / total) * duration);
        return ctx.getImageData(0, 0, width, height).data;
      };
      let output: BlobPart;
      if (kind === "gif") {
        const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
        const gif = GIFEncoder();
        for (let index = 0; index < total; index += 1) {
          const data = pixels(index);
          const palette = quantize(data, 256, { format: "rgba4444", oneBitAlpha: true });
          const mapped = applyPalette(data, palette, "rgba4444");
          const transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0);
          gif.writeFrame(mapped, width, height, {
            palette,
            delay,
            transparent: transparentIndex >= 0,
            transparentIndex: Math.max(0, transparentIndex),
          });
          await sleep(0);
        }
        gif.finish();
        output = gif.bytes() as BlobPart;
      } else {
        const { default: UPNG } = await import("upng-js");
        const frames: ArrayBuffer[] = [];
        for (let index = 0; index < total; index += 1) {
          frames.push(pixels(index).buffer as ArrayBuffer);
          await sleep(0);
        }
        output = UPNG.encode(frames, width, height, 0, new Array(total).fill(delay));
      }
      downloadBlob(new Blob([output], { type: `image/${kind}` }), `${base}.${kind}`);
      setStatus(`${kind.toUpperCase()} ${width}×${height} exportado (${total} quadros).`);
    } catch (error) {
      setStatus(`Falha ao exportar: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const copyConfig = async () => {
    const config = {
      expression: liveExpression,
      state: studioState,
      color: studioColor,
      pose,
      gaze: liveGaze,
      blink,
      breathe,
      gesture: gestureMode,
      speed: lookSpeed,
      format: { width: format.width, height: format.height, scale: exportScale },
      background: stageBg === "custom" ? bgCustom : stageBg,
      duration,
      loop,
      keyframes: sortedKeyframes,
    };
    if (await copyText(JSON.stringify(config, null, 2))) notify("Configuração copiada");
  };

  const ratio = format.width / format.height;
  const stageStyle: CSSProperties = {
    aspectRatio: `${format.width} / ${format.height}`,
    maxWidth: ratio >= 1 ? "100%" : `${Math.round(480 * ratio)}px`,
    marginInline: "auto",
    ...(stageBg === "custom" ? { background: bgCustom } : {}),
  };
  const stageBgAttr = stageBg === "custom" ? undefined : stageBg;

  return (
    <>
      <div className="uit-studio">
        <div className="uit-stage-col">
          <div className="uit-stage" data-bg={stageBgAttr} style={stageStyle} ref={stageRef}>
            <AceStudioSvg
              expression={liveExpression}
              color={studioColor}
              gazeMode={liveGazeMode}
              gaze={liveGaze}
              blinkAt={blinkAt}
              blinkHeld={blinkHeld}
              pose={pose}
              blink={blink}
              breathe={breathe}
              gesture={gesture}
              lookSpeed={lookSpeed}
              state={studioState}
              size={stageSize}
              onGazeChange={playing ? undefined : setStudioGaze}
            />
          </div>
          <div className="uit-studio-info">
            <b>{studioState === "idle" ? ACE_EXPRESSION_LABEL[liveExpression] : ACE_STUDIO_STATE_LABEL[studioState]}</b>
            <span>
              {studioState === "idle"
                ? ACE_EXPRESSION_USAGE[liveExpression]
                : ACE_STUDIO_STATE_USAGE[studioState]}
            </span>
            <span className="uit-studio-info-hex">{studioColor}</span>
          </div>
          {playing && <p className="uit-field-hint">Reproduzindo {playhead.toFixed(1)}s / {duration.toFixed(1)}s</p>}
        </div>

        <div className="uit-panel">
          <fieldset className="uit-group">
            <legend>Estados</legend>
            <div className="uit-studio-chips" role="group" aria-label="Estado do Ace">
              {ACE_STUDIO_STATES.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={studioState === id}
                  onClick={() => setStudioState(id)}
                >
                  {ACE_STUDIO_STATE_LABEL[id]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Aparência</legend>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-expression-label">Expressão</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-expression-label">
                {STUDIO_EXPRESSION_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={liveExpression === id}
                    onClick={() => setExpression(id)}
                  >
                    {ACE_EXPRESSION_LABEL[id]}
                  </button>
                ))}
              </div>
            </div>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-color-label">Cor da esfera</span>
              <div className="uit-color-row">
                <div className="uit-studio-cols" role="group" aria-labelledby="uit-studio-color-label">
                  {STUDIO_COLORS.map((color) => (
                    <button
                      key={color.hex}
                      type="button"
                      className="uit-studio-col"
                      title={`${color.label} ${color.hex}`}
                      aria-label={`${color.label} ${color.hex}`}
                      aria-pressed={studioColor.toLowerCase() === color.hex.toLowerCase()}
                      style={{ background: color.hex }}
                      onClick={() => setStudioColor(color.hex)}
                    />
                  ))}
                </div>
                <input
                  className="uit-color-input"
                  type="color"
                  value={studioColor}
                  aria-label="Cor personalizada da esfera"
                  onChange={(event) => setStudioColor(event.target.value)}
                />
                <input
                  className="uit-input uit-input-hex"
                  type="text"
                  value={studioColor}
                  aria-label="Hex da esfera"
                  onChange={(event) => setStudioColor(event.target.value)}
                />
                <AceButton variant="outline" size="sm" onClick={() => void copyColor()}>
                  Copiar cor
                </AceButton>
              </div>
            </div>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-bg-label">Fundo</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-bg-label">
                {STAGE_BG_OPTIONS.map(([label, id]) => (
                  <button key={id} type="button" aria-pressed={stageBg === id} onClick={() => setStageBg(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {stageBg === "custom" && (
                <input
                  className="uit-color-input"
                  type="color"
                  value={bgCustom}
                  aria-label="Cor personalizada do fundo"
                  onChange={(event) => setBgCustom(event.target.value)}
                />
              )}
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Palco</legend>

            <div className="uit-field">
              <span className="uit-field-label">Formato</span>
              <div className="uit-studio-chips" role="group" aria-label="Formato de exportação">
                {FORMATS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={formatId === item.id}
                    onClick={() => setFormatId(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="uit-field">
              <label className="uit-field-label" htmlFor="uit-studio-size">Tamanho no palco</label>
              <div className="uit-studio-manual">
                <label>
                  <input
                    id="uit-studio-size"
                    type="range"
                    min={200}
                    max={700}
                    step={10}
                    value={stageSize}
                    onChange={(event) => setStageSize(Number(event.target.value))}
                  />
                  <span className="uit-studio-hex">{stageSize}px</span>
                </label>
              </div>
            </div>

            <div className="uit-field">
              <span className="uit-field-label">Pose</span>
              <div className="uit-studio-chips" role="group" aria-label="Pose">
                {POSE_OPTIONS.map(([label, id]) => (
                  <button key={id} type="button" aria-pressed={pose === id} onClick={() => setPose(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Gesto e olhar</legend>
            <div className="uit-studio-chips" role="group" aria-label="Gesto do Ace">
              {GESTURE_OPTIONS.map(([label, id]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={gestureMode === id}
                  onClick={() => setGestureMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-gaze-label">Modo</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-gaze-label">
                {GAZE_OPTIONS.map(([label, id]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={gazeMode === id}
                    onClick={() => setGazeMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="uit-studio-manual">
                <label>
                  Horizontal
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={gaze[0]}
                    disabled={gazeMode !== "man"}
                    onChange={(event) => setGaze((prev) => [Number(event.target.value), prev[1]])}
                    aria-label="Olhar horizontal"
                  />
                </label>
                <label>
                  Vertical
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={gaze[1]}
                    disabled={gazeMode !== "man"}
                    onChange={(event) => setGaze((prev) => [prev[0], Number(event.target.value)])}
                    aria-label="Olhar vertical"
                  />
                </label>
              </div>
              {gazeMode === "mouse" && (
                <p className="uit-field-hint">Mova o cursor pela página — o Ace acompanha.</p>
              )}
              {gazeMode === "man" && (
                <p className="uit-field-hint">Arraste no palco ou use as setas do teclado — o olhar segue.</p>
              )}
            </div>

            <div className="uit-field">
              <span className="uit-field-label">Velocidade do olhar</span>
              <div className="uit-studio-chips" role="group" aria-label="Velocidade do olhar">
                {([["Lento", "slow"], ["Normal", "normal"], ["Rápido", "fast"]] as const).map(([label, id]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={lookSpeed === id}
                    onClick={() => setLookSpeed(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="uit-studio-toggles">
              <label>
                <input type="checkbox" checked={blink} onChange={(event) => setBlink(event.target.checked)} />
                Piscar automático
              </label>
              <span className="uit-studio-blink-actions">
                <AceButton size="sm" variant="outline" onClick={() => setBlinkAt(performance.now())}>
                  Piscar agora
                </AceButton>
                <AceButton
                  size="sm"
                  variant={blinkHeld ? "solid" : "outline"}
                  onClick={() => setBlinkHeld((value) => !value)}
                  aria-pressed={blinkHeld}
                >
                  {blinkHeld ? "Soltar piscada" : "Segurar piscada"}
                </AceButton>
              </span>
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Movimento</legend>
            <div className="uit-field-row">
              <label className="uit-field-label" htmlFor="uit-studio-duration">Duração (s)</label>
              <input
                id="uit-studio-duration"
                className="uit-input uit-input-number"
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                value={duration}
                onChange={(event) => setDuration(Math.max(0.5, Math.min(30, Number(event.target.value) || 0.5)))}
              />
              <label className="uit-check">
                <input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} />
                Loop
              </label>
              <AceButton size="sm" variant="outline" onClick={() => setPlaying((value) => !value)}>
                {playing ? "Pausar" : "Reproduzir"}
              </AceButton>
              <AceButton size="sm" variant="outline" onClick={addKeyframe}>
                Adicionar keyframe
              </AceButton>
            </div>

            <div className="uit-timeline">
              {sortedKeyframes.map((frame) => (
                <div key={frame.id} className="uit-kf-row">
                  <label>
                    <span>t (s)</span>
                    <input
                      className="uit-input uit-input-number"
                      type="number"
                      min={0}
                      max={duration}
                      step={0.1}
                      value={frame.t}
                      onChange={(event) =>
                        updateKeyframe(frame.id, {
                          t: Math.max(0, Math.min(duration, Number(event.target.value) || 0)),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Expressão</span>
                    <select
                      className="uit-input"
                      value={frame.expr}
                      onChange={(event) =>
                        updateKeyframe(frame.id, { expr: event.target.value as AceExpressionId })
                      }
                    >
                      {STUDIO_EXPRESSION_IDS.map((id) => (
                        <option key={id} value={id}>
                          {ACE_EXPRESSION_LABEL[id]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Olhar X</span>
                    <input
                      className="uit-input uit-input-number"
                      type="number"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={frame.gx}
                      onChange={(event) =>
                        updateKeyframe(frame.id, {
                          gx: Math.max(-1, Math.min(1, Number(event.target.value) || 0)),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Olhar Y</span>
                    <input
                      className="uit-input uit-input-number"
                      type="number"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={frame.gy}
                      onChange={(event) =>
                        updateKeyframe(frame.id, {
                          gy: Math.max(-1, Math.min(1, Number(event.target.value) || 0)),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="uit-kf-remove"
                    aria-label="Remover keyframe"
                    disabled={keyframes.length === 1}
                    onClick={() => removeKeyframe(frame.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Exportar</legend>
            <div className="uit-field">
              <span className="uit-field-label">Escala</span>
              <div className="uit-studio-chips" role="group" aria-label="Escala de exportação">
                {([1, 2, 3] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={exportScale === value}
                    onClick={() => setExportScale(value)}
                  >
                    {value}×
                  </button>
                ))}
              </div>
            </div>
            <div className="uit-export-row">
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportCurrent("svg")}>
                SVG
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportCurrent("png")}>
                PNG
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportCurrent("webp")}>
                WebP
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportTimeline("gif")}>
                GIF
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportTimeline("apng")}>
                APNG
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportTimeline("video")}>
                Vídeo
              </AceButton>
              <AceButton size="sm" variant="outline" disabled={busy} onClick={() => void exportSheet()}>
                Folha PNG
              </AceButton>
              <AceButton size="sm" variant="outline" onClick={() => void copyConfig()}>
                Copiar JSON
              </AceButton>
            </div>
            {status && <p className="uit-field-hint" role="status">{status}</p>}
          </fieldset>
        </div>
      </div>
      <div className={`uit-toast${toast ? " on" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
