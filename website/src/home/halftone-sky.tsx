import { type JSX, useLayoutEffect, useRef } from "react";
import {
  bayerThreshold,
  blueNoiseThreshold,
  linearToSrgb,
  sampleCumulusField,
  smoothstep,
  srgbToLinear,
  type SkyPreset,
} from "./dither-engine";

export type HalftoneSkyProps = {
  readonly seed?: number;
  readonly mode?: "field" | "horizon";
  readonly dark?: boolean;
  readonly className?: string;
};

type TierColors = readonly [RgbaTuple, RgbaTuple, RgbaTuple, RgbaTuple];
type RgbaTuple = readonly [number, number, number, number];

type VeilBand = {
  readonly canvas: HTMLCanvasElement;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

const SQRT2 = Math.SQRT2;
const DESKTOP_BREAKPOINT = 768;
const DESKTOP_PITCH = 5.5;
const MOBILE_PITCH = 5;
const MIN_DOT_RADIUS = 0.45;
const MAX_RADIUS_RATIO = 0.46;
const VEIL_CELL = 2;
const FRAME_INTERVAL_MS = 55;
const MAX_DT_SECONDS = 0.15;
const LATTICE_OFFSET = 16384;
const INITIAL_TIER_FLOATS = 3072;
const CLOUD_COLS = 96;
const CLOUD_ROWS = 72;
const CLOUD_REFRESH_SECONDS = 0.4;

/* Four-tier tonal dot palettes: cool mist shadow -> cloud midtone -> crisp core -> sunlit/moonlit crown. */
const TIER_COLORS: { readonly light: TierColors; readonly dark: TierColors } = {
  light: [
    [169, 209, 255, 189],
    [216, 236, 255, 255],
    [242, 248, 255, 255],
    [255, 255, 255, 255],
  ],
  dark: [
    [88, 132, 196, 56],
    [128, 174, 232, 87],
    [186, 216, 250, 117],
    [226, 240, 255, 158],
  ],
};

/* Crisp 2px Bayer 8x8 dissolution veil colors: paper/dark-ground transition on hero, soft mist on CTA edges. */
const VEIL_RGBA: {
  readonly field: { readonly light: RgbaTuple; readonly dark: RgbaTuple };
  readonly horizon: { readonly light: RgbaTuple; readonly dark: RgbaTuple };
} = {
  field: {
    light: [255, 255, 255, 148],
    dark: [9, 10, 13, 172],
  },
  horizon: {
    light: [228, 242, 255, 68],
    dark: [122, 168, 228, 52],
  },
};

function createBayerBand(
  width: number,
  y: number,
  bandHeight: number,
  rgba: RgbaTuple,
  direction: "down" | "up",
  maxCoverage: number,
): VeilBand | null {
  const cols = Math.ceil(width / VEIL_CELL);
  const rows = Math.ceil(bandHeight / VEIL_CELL);
  if (cols <= 0 || rows <= 0) return null;

  const offscreen = document.createElement("canvas");
  offscreen.width = cols;
  offscreen.height = rows;
  const ctx = offscreen.getContext("2d");
  if (!ctx) return null;

  const image = ctx.createImageData(cols, rows);
  const { data } = image;
  const [r, g, b, a] = rgba;

  for (let cy = 0; cy < rows; cy += 1) {
    const progress = rows <= 1 ? 1 : cy / (rows - 1);
    const ramp = direction === "down" ? progress : 1 - progress;
    const coverage = smoothstep(0, 1, ramp) * maxCoverage;
    if (coverage <= 0.004) continue;

    const rowOffset = cy * cols;
    for (let cx = 0; cx < cols; cx += 1) {
      if (coverage > bayerThreshold(cx, cy, 8)) {
        const idx = (rowOffset + cx) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
  }

  ctx.putImageData(image, 0, 0);
  return {
    canvas: offscreen,
    y,
    width: cols * VEIL_CELL,
    height: rows * VEIL_CELL,
  };
}

function buildVeilBands(
  width: number,
  height: number,
  mode: SkyPreset,
  dark: boolean,
): VeilBand[] {
  if (width < VEIL_CELL || height < VEIL_CELL) return [];

  const bands: VeilBand[] = [];
  if (mode === "field") {
    const rgba = dark ? VEIL_RGBA.field.dark : VEIL_RGBA.field.light;
    const startY = Math.floor((height * 0.76) / VEIL_CELL) * VEIL_CELL;
    const band = createBayerBand(
      width,
      startY,
      height - startY,
      rgba,
      "down",
      0.84,
    );
    if (band) bands.push(band);
    return bands;
  }

  const rgba = dark ? VEIL_RGBA.horizon.dark : VEIL_RGBA.horizon.light;
  const edgeHeight = Math.ceil((height * 0.22) / VEIL_CELL) * VEIL_CELL;
  const topBand = createBayerBand(width, 0, edgeHeight, rgba, "up", 0.52);
  if (topBand) bands.push(topBand);

  const bottomY = Math.floor((height * 0.78) / VEIL_CELL) * VEIL_CELL;
  const bottomBand = createBayerBand(
    width,
    bottomY,
    height - bottomY,
    rgba,
    "down",
    0.52,
  );
  if (bottomBand) bands.push(bottomBand);

  return bands;
}

export function HalftoneSky({
  seed = 7,
  mode = "field",
  dark = false,
  className,
}: HalftoneSkyProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const preset: SkyPreset = mode;
    const colors: TierColors = dark ? TIER_COLORS.dark : TIER_COLORS.light;
    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const tierBufs: [Float32Array, Float32Array, Float32Array, Float32Array] = [
      new Float32Array(INITIAL_TIER_FLOATS),
      new Float32Array(INITIAL_TIER_FLOATS),
      new Float32Array(INITIAL_TIER_FLOATS),
      new Float32Array(INITIAL_TIER_FLOATS),
    ];
    const tierCounts: [number, number, number, number] = [0, 0, 0, 0];

    let width = 0;
    let height = 0;
    let dpr = 1;
    let veilBands: VeilBand[] = [];
    let imageData: ImageData | null = null;
    let pixels32: Uint32Array | null = null;
    let time = 0;
    let lastRenderTs = 0;
    let rafId = 0;
    let isVisible = true;
    let isReducedMotion = reducedMotionQuery.matches;

    /* Campo de cúmulos em grade: o relevo é de baixa frequência, então
       amostrar a cada 0,4s e interpolar por ponto mantém o desenho e evita
       recalcular o ruído em cada um dos milhares de pontos do dither. */
    const cloudDensity = new Float32Array(CLOUD_COLS * CLOUD_ROWS);
    const cloudHighlight = new Float32Array(CLOUD_COLS * CLOUD_ROWS);
    const cloudMist = new Float32Array(CLOUD_COLS * CLOUD_ROWS);
    let cloudGridTime = Number.NEGATIVE_INFINITY;
    let cloudGridAspect = 0;

    const refreshCloudGrid = (currentTime: number, aspect: number) => {
      cloudGridTime = currentTime;
      cloudGridAspect = aspect;
      for (let gy = 0; gy < CLOUD_ROWS; gy += 1) {
        const v = gy / (CLOUD_ROWS - 1);
        const rowOffset = gy * CLOUD_COLS;
        for (let gx = 0; gx < CLOUD_COLS; gx += 1) {
          const u = gx / (CLOUD_COLS - 1);
          const sample = sampleCumulusField(
            u,
            v,
            aspect,
            currentTime,
            seed,
            preset,
          );
          const index = rowOffset + gx;
          cloudDensity[index] = sample.density;
          cloudHighlight[index] = sample.highlight;
          cloudMist[index] = sample.mist;
        }
      }
    };

    const pushDot = (
      tier: 0 | 1 | 2 | 3,
      x: number,
      y: number,
      radius: number,
    ) => {
      let buf = tierBufs[tier];
      const offset = tierCounts[tier];
      if (offset + 3 > buf.length) {
        const grown = new Float32Array(Math.max(buf.length * 2, offset + 1536));
        grown.set(buf);
        buf = grown;
        tierBufs[tier] = buf;
      }
      buf[offset] = x;
      buf[offset + 1] = y;
      buf[offset + 2] = radius;
      tierCounts[tier] = offset + 3;
    };

    const syncSize = (): boolean => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width));
      const nextHeight = Math.max(1, Math.round(rect.height));
      /* Renderiza em 1x e deixa o CSS ampliar com image-rendering: pixelated.
         Mantém o dither nítido e evita rasterizar dezenas de milhares de
         círculos no dobro da resolução. */
      const nextDpr = 1;

      if (
        nextWidth === width &&
        nextHeight === height &&
        nextDpr === dpr
      ) {
        return false;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      imageData = context.createImageData(width, height);
      pixels32 = new Uint32Array(imageData.data.buffer);
      veilBands = buildVeilBands(width, height, preset, dark);
      return true;
    };

    const renderFrame = (currentTime: number, force = false) => {
      if (width <= 0 || height <= 0 || !imageData || !pixels32) return;

      const aspect = width / height;
      const gridStale =
        aspect !== cloudGridAspect ||
        Math.abs(currentTime - cloudGridTime) >= CLOUD_REFRESH_SECONDS;
      if (gridStale) refreshCloudGrid(currentTime, aspect);
      else if (!force) return;

      pixels32.fill(0);

      const pitch = width >= DESKTOP_BREAKPOINT ? DESKTOP_PITCH : MOBILE_PITCH;
      const colStep = pitch * SQRT2;
      const rowStep = colStep * 0.5;
      const maxRadius = pitch * MAX_RADIUS_RATIO;
      const radiusSpan = maxRadius - MIN_DOT_RADIUS;

      tierCounts[0] = 0;
      tierCounts[1] = 0;
      tierCounts[2] = 0;
      tierCounts[3] = 0;

      /* True 45-degree rotated halftone screen lattice:
         adjacent diagonal neighbors sit at exact distance `pitch`. */
      for (
        let row = 0, y = rowStep * 0.5;
        y < height + maxRadius;
        row += 1, y += rowStep
      ) {
        const v = Math.min(1, Math.max(0, y / height));
        const bottomAttenuation =
          preset === "field" ? 1 - 0.62 * smoothstep(0.9, 1.0, v) : 1;
        const rowShift = (row & 1) === 1 ? 0.5 : 0;
        const iBase = (row + 1) >> 1;
        const jBase = row >> 1;

        for (
          let col = 0, x = rowShift * colStep;
          x < width + maxRadius;
          col += 1, x += colStep
        ) {
          const u = Math.min(1, Math.max(0, x / width));
          const gridX = u * (CLOUD_COLS - 1);
          const gridY = v * (CLOUD_ROWS - 1);
          const gx0 = Math.floor(gridX);
          const gy0 = Math.floor(gridY);
          const gx1 = Math.min(CLOUD_COLS - 1, gx0 + 1);
          const gy1 = Math.min(CLOUD_ROWS - 1, gy0 + 1);
          const tx = gridX - gx0;
          const ty = gridY - gy0;
          const ci00 = gy0 * CLOUD_COLS + gx0;
          const ci10 = gy0 * CLOUD_COLS + gx1;
          const ci01 = gy1 * CLOUD_COLS + gx0;
          const ci11 = gy1 * CLOUD_COLS + gx1;
          const cw00 = (1 - tx) * (1 - ty);
          const cw10 = tx * (1 - ty);
          const cw01 = (1 - tx) * ty;
          const cw11 = tx * ty;
          const sampleDensity =
            cloudDensity[ci00] * cw00 +
            cloudDensity[ci10] * cw10 +
            cloudDensity[ci01] * cw01 +
            cloudDensity[ci11] * cw11;
          const sampleHighlight =
            cloudHighlight[ci00] * cw00 +
            cloudHighlight[ci10] * cw10 +
            cloudHighlight[ci01] * cw01 +
            cloudHighlight[ci11] * cw11;
          const sampleMist =
            cloudMist[ci00] * cw00 +
            cloudMist[ci10] * cw10 +
            cloudMist[ci01] * cw01 +
            cloudMist[ci11] * cw11;

          const density = sampleDensity * bottomAttenuation;
          if (density <= 0.02) continue;

          const li = iBase + col + LATTICE_OFFSET;
          const lj = jBase - col + LATTICE_OFFSET;
          const fringeGate = blueNoiseThreshold(li, lj);
          if (density <= fringeGate * 0.22) continue;

          const shapedDensity = Math.min(
            1,
            density + sampleMist * 0.06 * smoothstep(0.05, 0.35, density),
          );
          const radius =
            MIN_DOT_RADIUS + radiusSpan * Math.pow(shapedDensity, 0.78);

          /* Perceptual tonal grading in linear light space with subtle ordered boundary dither. */
          const linearBody = srgbToLinear(shapedDensity);
          const linearLight = srgbToLinear(sampleHighlight);
          const linearMist = srgbToLinear(sampleMist);
          const perceptualTone = linearToSrgb(
            Math.min(
              1,
              linearBody * 0.64 + linearLight * 0.3 + linearMist * 0.06,
            ),
          );
          const tierBias = (bayerThreshold(li, lj, 4) - 0.5) * 0.08;
          const shaded = perceptualTone + tierBias;

          let tier: 0 | 1 | 2 | 3;
          if (density > 0.62 && sampleHighlight > 0.55) {
            tier = 3;
          } else if (shaded > 0.66 || density > 0.76) {
            tier = 2;
          } else if (shaded > 0.42 || density > 0.44) {
            tier = 1;
          } else {
            tier = 0;
          }

          pushDot(tier, x, y, radius);
        }
      }

      /* Rasterização direta no ImageData: círculos nítidos em 1x, sem o custo
         de dezenas de milhares de arcos antialiasados no canvas. */
      for (let tier = 0; tier < 4; tier += 1) {
        const count = tierCounts[tier];
        if (count === 0) continue;
        const color = colors[tier];
        const packed =
          ((color[3] << 24) |
            (color[2] << 16) |
            (color[1] << 8) |
            color[0]) >>>
          0;
        const buf = tierBufs[tier];
        for (let k = 0; k < count; k += 3) {
          const cx = buf[k]!;
          const cy = buf[k + 1]!;
          const radius = buf[k + 2]! + 0.3;
          const radiusSq = radius * radius;
          const minX = Math.max(0, Math.floor(cx - radius));
          const maxX = Math.min(width - 1, Math.ceil(cx + radius));
          const minY = Math.max(0, Math.floor(cy - radius));
          const maxY = Math.min(height - 1, Math.ceil(cy + radius));
          for (let py = minY; py <= maxY; py += 1) {
            const dy = py + 0.5 - cy;
            const dySq = dy * dy;
            const rowOffset = py * width;
            for (let px = minX; px <= maxX; px += 1) {
              const dx = px + 0.5 - cx;
              if (dx * dx + dySq <= radiusSq) {
                pixels32[rowOffset + px] = packed;
              }
            }
          }
        }
      }

      context.putImageData(imageData, 0, 0);

      /* Cached crisp 2px Bayer 8x8 horizon / edge dissolution veil. */
      if (veilBands.length > 0) {
        context.imageSmoothingEnabled = false;
        for (const band of veilBands) {
          context.drawImage(
            band.canvas,
            0,
            band.y,
            band.width,
            band.height,
          );
        }
        context.imageSmoothingEnabled = true;
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastRenderTs = 0;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (isReducedMotion || !isVisible || document.hidden) return;

      if (lastRenderTs === 0) {
        lastRenderTs = now;
        renderFrame(time);
      } else {
        const elapsedMs = now - lastRenderTs;
        if (elapsedMs >= FRAME_INTERVAL_MS) {
          const dt = Math.min(MAX_DT_SECONDS, elapsedMs / 1000);
          time += dt;
          lastRenderTs = now;
          renderFrame(time);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoopState = () => {
      if (isReducedMotion || !isVisible || document.hidden) {
        stopLoop();
        return;
      }
      if (rafId === 0) {
        lastRenderTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (syncSize()) renderFrame(time, true);
    };

    const handleVisibilityChange = () => {
      syncLoopState();
    };

    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      isReducedMotion = event.matches;
      if (isReducedMotion) {
        stopLoop();
        renderFrame(time, true);
      } else {
        syncLoopState();
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          isVisible = entry ? entry.isIntersecting : true;
          syncLoopState();
        },
        { rootMargin: "80px 0px", threshold: 0 },
      );
      intersectionObserver.observe(canvas);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    reducedMotionQuery.addEventListener("change", handleReducedMotionChange);

    syncSize();
    renderFrame(time, true);
    syncLoopState();

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery.removeEventListener(
        "change",
        handleReducedMotionChange,
      );
    };
  }, [dark, mode, seed]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `halftone ${className}` : "halftone"}
      aria-hidden="true"
    />
  );
}
