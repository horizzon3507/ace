import { type JSX, useLayoutEffect, useRef } from "react";
import { bayerQuantize, smoothstep } from "./dither-engine";

export type DitherBandVariant = "fade-down" | "fade-up" | "ridge";

export type DitherBandProps = {
  readonly dark?: boolean;
  readonly variant?: DitherBandVariant;
  readonly accent?: boolean;
  /** "body" lights the editorial rails; "default" keeps the CTA foot look. */
  readonly tone?: "default" | "body";
  readonly className?: string;
};

type DitherPalette = {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly alphas: readonly [number, number, number, number];
};

const CELL_SIZE = 2;
const QUANTIZATION_LEVELS = 4;
const BAYER_SIZE = 8;

const PALETTES = {
  neutralLight: { r: 148, g: 158, b: 174, alphas: [0, 34, 74, 128] },
  neutralDark: { r: 148, g: 163, b: 184, alphas: [0, 26, 56, 98] },
  accentLight: { r: 43, g: 120, b: 255, alphas: [0, 28, 64, 112] },
  accentDark: { r: 96, g: 165, b: 250, alphas: [0, 24, 52, 94] },
  neutralBodyLight: { r: 107, g: 106, b: 99, alphas: [0, 30, 64, 110] },
  accentBodyLight: { r: 100, g: 141, b: 229, alphas: [0, 28, 60, 104] },
  neutralBodyDark: { r: 154, g: 152, b: 144, alphas: [0, 26, 58, 96] },
  accentBodyDark: { r: 123, g: 160, b: 236, alphas: [0, 26, 56, 94] },
} as const satisfies Record<string, DitherPalette>;

function resolvePalette(
  dark: boolean,
  accent: boolean,
  tone: "default" | "body",
): DitherPalette {
  if (tone === "body") {
    if (!dark) {
      return accent ? PALETTES.accentBodyLight : PALETTES.neutralBodyLight;
    }
    return accent ? PALETTES.accentBodyDark : PALETTES.neutralBodyDark;
  }
  if (accent) {
    return dark ? PALETTES.accentDark : PALETTES.accentLight;
  }
  return dark ? PALETTES.neutralDark : PALETTES.neutralLight;
}

function sampleVerticalDensity(variant: DitherBandVariant, v: number): number {
  switch (variant) {
    case "fade-down":
      return 0.04 + 0.74 * smoothstep(0.02, 1, v);
    case "fade-up":
      return 0.78 * smoothstep(0.04, 1, 1 - v);
    case "ridge": {
      const centerProximity = 1 - Math.abs(v * 2 - 1);
      return 0.58 * smoothstep(0.04, 1, centerProximity);
    }
  }
}

function sampleHorizontalModulation(
  variant: DitherBandVariant,
  u: number,
): number {
  const railProximity = smoothstep(0, 1, Math.abs(u * 2 - 1));
  if (variant === "ridge") {
    return 0.94 + 0.06 * railProximity;
  }
  return 0.9 + 0.12 * railProximity;
}

export function DitherBand({
  dark = false,
  variant = "fade-down",
  accent = false,
  tone = "default",
  className,
}: DitherBandProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const palette = resolvePalette(dark, accent, tone);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);

      const columns = Math.max(1, Math.ceil(width / CELL_SIZE));
      const rows = Math.max(1, Math.ceil(height / CELL_SIZE));

      canvas.width = columns;
      canvas.height = rows;

      const imageData = context.createImageData(columns, rows);
      const data = imageData.data;
      const { r, g, b, alphas } = palette;

      const horizontalWeights = new Float32Array(columns);
      for (let column = 0; column < columns; column += 1) {
        const u = columns <= 1 ? 0.5 : column / (columns - 1);
        horizontalWeights[column] = sampleHorizontalModulation(variant, u);
      }

      let offset = 0;
      for (let row = 0; row < rows; row += 1) {
        const v = rows <= 1 ? 1 : row / (rows - 1);
        const verticalDensity = sampleVerticalDensity(variant, v);

        for (let column = 0; column < columns; column += 1) {
          const density = Math.min(
            1,
            Math.max(0, verticalDensity * horizontalWeights[column]!),
          );
          const level = bayerQuantize(
            density,
            column,
            row,
            QUANTIZATION_LEVELS,
            BAYER_SIZE,
          );
          const clampedLevel = level < 0 ? 0 : level > 3 ? 3 : level;
          const alpha = alphas[clampedLevel]!;

          if (alpha > 0) {
            data[offset] = r;
            data[offset + 1] = g;
            data[offset + 2] = b;
            data[offset + 3] = alpha;
          }

          offset += 4;
        }
      }

      context.putImageData(imageData, 0, 0);
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();

    return () => {
      observer.disconnect();
    };
  }, [dark, variant, accent, tone]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `dither ${className}` : "dither"}
      aria-hidden="true"
    />
  );
}
