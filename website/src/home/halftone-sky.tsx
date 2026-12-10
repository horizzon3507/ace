import { type JSX, useEffect, useRef } from "react";
import {
  bayerQuantize,
  bayerThreshold,
  blueNoiseThreshold,
  fbm2,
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

type RgbaTuple = readonly [number, number, number, number];
type RgbTuple = readonly [number, number, number];

type DitherPalette = {
  readonly tones: readonly [RgbaTuple, RgbaTuple, RgbaTuple];
  readonly shimmer: RgbaTuple;
  readonly dissolve: RgbTuple;
};

const TAU = Math.PI * 2;
const CELL = 3;
const COARSE_STRIDE = 4;
const INV_COARSE_STRIDE = 1 / COARSE_STRIDE;
const FRAME_INTERVAL_MS = 66;
const MAX_DT_SECONDS = 0.15;
const DRIFT_X_SPEED = 0.018;
const DRIFT_Y_SPEED = 0.007;

/* Multi-level editorial ordered dither palettes: ice-sky -> luminous sky-white -> paper white (light),
   refined twilight silver-blue -> #090a0d ground dissolution (dark). */
const PALETTES: {
  readonly light: DitherPalette;
  readonly dark: DitherPalette;
} = {
  light: {
    tones: [
      [170, 214, 255, 108],
      [228, 243, 255, 176],
      [255, 255, 255, 236],
    ],
    shimmer: [170, 214, 255, 76],
    dissolve: [255, 255, 255],
  },
  dark: {
    tones: [
      [96, 152, 232, 74],
      [176, 208, 252, 118],
      [206, 226, 255, 152],
    ],
    shimmer: [96, 152, 232, 54],
    dissolve: [9, 10, 13],
  },
};

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function HalftoneSky({
  seed = 7,
  mode = "field",
  dark = false,
  className,
}: HalftoneSkyProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const preset: SkyPreset = mode;
    const palette: DitherPalette = dark ? PALETTES.dark : PALETTES.light;
    const [tone1, tone2, tone3] = palette.tones;
    const [shimmerR, shimmerG, shimmerB, shimmerA] = palette.shimmer;
    const [dissolveR, dissolveG, dissolveB] = palette.dissolve;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    let cols = 0;
    let rows = 0;
    let coarseCols = 0;
    let coarseRows = 0;
    let imageData: ImageData | null = null;
    let pixelBuffer32: Uint32Array | null = null;
    let waveAGrid = new Float32Array(0);
    let waveBGrid = new Float32Array(0);
    let cloudDensityGrid = new Float32Array(0);
    let cloudHighlightGrid = new Float32Array(0);
    let cloudMistGrid = new Float32Array(0);

    let time = 0;
    let lastRenderTs = 0;
    let rafId = 0;
    let isVisible = true;
    let isReducedMotion = reducedMotionQuery.matches;

    const syncSize = (): boolean => {
      const rect = canvas.getBoundingClientRect();
      const cssWidth = Math.max(1, Math.round(rect.width));
      const cssHeight = Math.max(1, Math.round(rect.height));
      const nextCols = Math.max(1, Math.ceil(cssWidth / CELL));
      const nextRows = Math.max(1, Math.ceil(cssHeight / CELL));

      if (nextCols === cols && nextRows === rows && imageData !== null) {
        return false;
      }

      cols = nextCols;
      rows = nextRows;
      canvas.width = cols;
      canvas.height = rows;

      imageData = context.createImageData(cols, rows);
      pixelBuffer32 = new Uint32Array(imageData.data.buffer);

      coarseCols = Math.ceil(cols / COARSE_STRIDE) + 1;
      coarseRows = Math.ceil(rows / COARSE_STRIDE) + 1;
      const coarseCount = coarseCols * coarseRows;
      waveAGrid = new Float32Array(coarseCount);
      waveBGrid = new Float32Array(coarseCount);
      cloudDensityGrid = new Float32Array(coarseCount);
      cloudHighlightGrid = new Float32Array(coarseCount);
      cloudMistGrid = new Float32Array(coarseCount);
      return true;
    };

    const renderFrame = (currentTime: number) => {
      if (cols <= 0 || rows <= 0 || !imageData || !pixelBuffer32) return;

      const data = imageData.data;
      pixelBuffer32.fill(0);

      const invCols = 1 / cols;
      const invRows = 1 / rows;
      const driftX = currentTime * DRIFT_X_SPEED;
      const driftY = currentTime * DRIFT_Y_SPEED;
      const seedB = (seed + 17) | 0;

      /* Evaluate the two low-frequency atmospheric drift waves on a 4-cell
         coarse grid and bilinearly interpolate per cell (<1e-4 error, 16x faster). */
      const aspect = cols / rows;
      for (let gy = 0; gy < coarseRows; gy += 1) {
        const cv = (gy * COARSE_STRIDE + 0.5) * invRows;
        const rowBase = gy * coarseCols;
        const yA = cv * 1.15 + driftY;
        const yB = cv * 2.1 + 4.3;

        for (let gx = 0; gx < coarseCols; gx += 1) {
          const cu = (gx * COARSE_STRIDE + 0.5) * invCols;
          const idx = rowBase + gx;
          waveAGrid[idx] = fbm2(cu * 1.45 + driftX, yA, seed, 2);
          waveBGrid[idx] = fbm2(cu * 2.6 - driftX * 0.6, yB, seedB, 2);

          /* Cumulus volume, sampled coarse and interpolated per cell. */
          const cloud = sampleCumulusField(
            cu,
            cv,
            aspect,
            currentTime,
            seed,
            preset,
          );
          cloudDensityGrid[idx] = cloud.density;
          cloudHighlightGrid[idx] = cloud.highlight;
          cloudMistGrid[idx] = cloud.mist;
        }
      }

      if (preset === "field") {
        const horizonPhaseShift = driftX * 2.2;

        for (let row = 0; row < rows; row += 1) {
          const v = (row + 0.5) * invRows;
          const gy = row >> 2;
          const fy = (row & 3) * INV_COARSE_STRIDE;
          const oneMinusFy = 1 - fy;
          const gRow0 = gy * coarseCols;
          const gRow1 = gRow0 + coarseCols;

          const dyCenter = (v - 0.42) / 0.28;
          const dyCenterSq = dyCenter * dyCenter;

          const verticalBase =
            (0.25 + 0.35 * smoothstep(0.04, 0.76, v)) *
            (1 - 0.35 * smoothstep(0.84, 0.96, v));
          const upperFade = v < 0.46 ? 1 - smoothstep(0.05, 0.46, v) : 0;
          const canDissolve = v > 0.5;
          const pixelRowOffset = row * cols;

          for (let col = 0; col < cols; col += 1) {
            const u = (col + 0.5) * invCols;
            const gx = col >> 2;
            const fx = (col & 3) * INV_COARSE_STRIDE;
            const oneMinusFx = 1 - fx;

            const i00 = gRow0 + gx;
            const i10 = i00 + 1;
            const i01 = gRow1 + gx;
            const i11 = i01 + 1;

            const wA0 = waveAGrid[i00] * oneMinusFx + waveAGrid[i10] * fx;
            const wA1 = waveAGrid[i01] * oneMinusFx + waveAGrid[i11] * fx;
            const waveA = wA0 * oneMinusFy + wA1 * fy;

            const wB0 = waveBGrid[i00] * oneMinusFx + waveBGrid[i10] * fx;
            const wB1 = waveBGrid[i01] * oneMinusFx + waveBGrid[i11] * fx;
            const waveB = wB0 * oneMinusFy + wB1 * fy;

            const cD0 =
              cloudDensityGrid[i00] * oneMinusFx + cloudDensityGrid[i10] * fx;
            const cD1 =
              cloudDensityGrid[i01] * oneMinusFx + cloudDensityGrid[i11] * fx;
            const cloudDensity = cD0 * oneMinusFy + cD1 * fy;

            const cH0 =
              cloudHighlightGrid[i00] * oneMinusFx +
              cloudHighlightGrid[i10] * fx;
            const cH1 =
              cloudHighlightGrid[i01] * oneMinusFx +
              cloudHighlightGrid[i11] * fx;
            const cloudHighlight = cH0 * oneMinusFy + cH1 * fy;

            const cM0 =
              cloudMistGrid[i00] * oneMinusFx + cloudMistGrid[i10] * fx;
            const cM1 =
              cloudMistGrid[i01] * oneMinusFx + cloudMistGrid[i11] * fx;
            const cloudMist = cM0 * oneMinusFy + cM1 * fy;

            const t8 = bayerThreshold(col, row, 8);
            const pIdx = (pixelRowOffset + col) * 4;

            /* Layer 2: Wide ordered Bayer 8x8 horizon dissolution across bottom 42%. */
            if (canDissolve) {
              const horizonWave =
                (waveA - 0.5) * 0.085 +
                Math.sin(u * TAU + horizonPhaseShift) * 0.014;
              const horizonProgress = smoothstep(0.56, 0.96, v + horizonWave);

              if (horizonProgress > 0) {
                const horizonCoverage =
                  horizonProgress * 0.65 +
                  srgbToLinear(horizonProgress) * 0.35;
                if (horizonCoverage > t8) {
                  data[pIdx] = dissolveR;
                  data[pIdx + 1] = dissolveG;
                  data[pIdx + 2] = dissolveB;
                  data[pIdx + 3] = Math.round(
                    196 + 59 * smoothstep(0.02, 0.55, horizonProgress),
                  );
                  continue;
                }
              }
            }

            /* Soft wide Gaussian calm behind center headline (0.46..1.0, never a hole). */
            const dxCenter = (u - 0.5) / 0.38;
            const centerCalm =
              1 - 0.54 * Math.exp(-(dxCenter * dxCenter + dyCenterSq));

            /* Layer 1: All-over spread atmospheric sky stipple. */
            const waveNorm = smoothstep(0.22, 0.78, 0.7 * waveA + 0.3 * waveB);
            const skyTone = verticalBase * (0.66 + 0.68 * waveNorm);
            const cloudTone =
              cloudDensity * (0.5 + 0.5 * cloudHighlight) + cloudMist * 0.12;
            const rawTone = clamp01(
              (skyTone * 0.92 + cloudTone * 0.26) * centerCalm,
            );
            const perceptualTone =
              rawTone * 0.48 + srgbToLinear(rawTone) * 0.52;
            const microJitter = (blueNoiseThreshold(col, row) - 0.5) * 0.05;
            const level = bayerQuantize(
              perceptualTone + microJitter,
              col,
              row,
              4,
              8,
            );

            if (level > 0) {
              const tone =
                level === 1 ? tone1 : level === 2 ? tone2 : tone3;
              data[pIdx] = tone[0];
              data[pIdx + 1] = tone[1];
              data[pIdx + 2] = tone[2];
              data[pIdx + 3] = tone[3];
              continue;
            }

            /* Layer 3: Subtle interleaved Bayer 8x8 cool-blue shimmer across upper 45%. */
            if (upperFade > 0) {
              const upperShimmer =
                upperFade * (0.14 + 0.16 * waveB) * (0.68 + 0.32 * centerCalm);
              const shimmerThreshold =
                bayerThreshold(col + 1, row, 8) * 0.88 +
                blueNoiseThreshold(col + 5, row + 3) * 0.12;
              if (upperShimmer > shimmerThreshold) {
                data[pIdx] = shimmerR;
                data[pIdx + 1] = shimmerG;
                data[pIdx + 2] = shimmerB;
                data[pIdx + 3] = shimmerA;
              }
            }
          }
        }
      } else {
        /* Mode "horizon" (Final CTA band): full-width diagonal ordered Bayer 8x8
           atmospheric dither, richer on upper/lower gradients and softly eased behind text. */
        const diagPhaseBase = seed * 0.31 - driftX * 2.2;

        for (let row = 0; row < rows; row += 1) {
          const v = (row + 0.5) * invRows;
          const gy = row >> 2;
          const fy = (row & 3) * INV_COARSE_STRIDE;
          const oneMinusFy = 1 - fy;
          const gRow0 = gy * coarseCols;
          const gRow1 = gRow0 + coarseCols;

          const dyCenter = (v - 0.48) / 0.3;
          const dyCenterSq = dyCenter * dyCenter;
          const edgeGradient =
            0.3 +
            0.34 * (1 - smoothstep(0.0, 0.38, v)) +
            0.4 * smoothstep(0.6, 1.0, v);
          const vDiag = v * 0.6 * TAU * 1.15 + diagPhaseBase;
          const pixelRowOffset = row * cols;

          for (let col = 0; col < cols; col += 1) {
            const u = (col + 0.5) * invCols;
            const gx = col >> 2;
            const fx = (col & 3) * INV_COARSE_STRIDE;
            const oneMinusFx = 1 - fx;

            const i00 = gRow0 + gx;
            const i10 = i00 + 1;
            const i01 = gRow1 + gx;
            const i11 = i01 + 1;

            const wA0 = waveAGrid[i00] * oneMinusFx + waveAGrid[i10] * fx;
            const wA1 = waveAGrid[i01] * oneMinusFx + waveAGrid[i11] * fx;
            const waveA = wA0 * oneMinusFy + wA1 * fy;

            const wB0 = waveBGrid[i00] * oneMinusFx + waveBGrid[i10] * fx;
            const wB1 = waveBGrid[i01] * oneMinusFx + waveBGrid[i11] * fx;
            const waveB = wB0 * oneMinusFy + wB1 * fy;

            const cD0 =
              cloudDensityGrid[i00] * oneMinusFx + cloudDensityGrid[i10] * fx;
            const cD1 =
              cloudDensityGrid[i01] * oneMinusFx + cloudDensityGrid[i11] * fx;
            const cloudDensity = cD0 * oneMinusFy + cD1 * fy;

            const cH0 =
              cloudHighlightGrid[i00] * oneMinusFx +
              cloudHighlightGrid[i10] * fx;
            const cH1 =
              cloudHighlightGrid[i01] * oneMinusFx +
              cloudHighlightGrid[i11] * fx;
            const cloudHighlight = cH0 * oneMinusFy + cH1 * fy;

            const cM0 =
              cloudMistGrid[i00] * oneMinusFx + cloudMistGrid[i10] * fx;
            const cM1 =
              cloudMistGrid[i01] * oneMinusFx + cloudMistGrid[i11] * fx;
            const cloudMist = cM0 * oneMinusFy + cM1 * fy;

            const dxCenter = (u - 0.5) / 0.36;
            const centerCalm =
              1 - 0.58 * Math.exp(-(dxCenter * dxCenter + dyCenterSq));

            const waveNorm = smoothstep(0.22, 0.78, 0.7 * waveA + 0.3 * waveB);
            const diagSweep =
              0.5 + 0.5 * Math.sin(u * 0.4 * TAU * 1.15 + vDiag);

            const skyTone =
              edgeGradient * (0.58 + 0.52 * waveNorm + 0.26 * diagSweep);
            const cloudTone =
              cloudDensity * (0.5 + 0.5 * cloudHighlight) + cloudMist * 0.12;
            const rawTone = clamp01(
              (skyTone * 0.9 + cloudTone * 0.22) * centerCalm,
            );
            const perceptualTone =
              rawTone * 0.48 + srgbToLinear(rawTone) * 0.52;
            const microJitter = (blueNoiseThreshold(col, row) - 0.5) * 0.05;
            const level = bayerQuantize(
              perceptualTone + microJitter,
              col,
              row,
              4,
              8,
            );

            if (level > 0) {
              const pIdx = (pixelRowOffset + col) * 4;
              const tone =
                level === 1 ? tone1 : level === 2 ? tone2 : tone3;
              data[pIdx] = tone[0];
              data[pIdx + 1] = tone[1];
              data[pIdx + 2] = tone[2];
              data[pIdx + 3] = tone[3];
            }
          }
        }
      }

      context.putImageData(imageData, 0, 0);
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
      if (syncSize()) {
        renderFrame(time);
      }
    };

    const handleVisibilityChange = () => {
      syncLoopState();
    };

    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      isReducedMotion = event.matches;
      if (isReducedMotion) {
        stopLoop();
        renderFrame(time);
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
    renderFrame(time);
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
      style={{ imageRendering: "pixelated" }}
      aria-hidden="true"
    />
  );
}
