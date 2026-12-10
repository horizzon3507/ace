import { useEffect, useRef, type JSX } from "react";
import { bayerQuantize, fbm2, smoothstep } from "./dither-engine";

export type PixelMosaicVariant = "specimen" | "band";

export type PixelMosaicProps = {
  readonly seed?: number;
  readonly dark?: boolean;
  readonly variant?: PixelMosaicVariant;
  readonly className?: string;
};

const PALETTES = {
  light: ["#f8fbff", "#e2f0ff", "#b8d9ff", "#6aa8ff", "#256ef5"],
  dark: ["#0a0e16", "#121a2a", "#1c2c48", "#2f5388", "#5b8fe0"],
} as const;

const VARIANT_METRICS = {
  specimen: { cell: 8, gap: 1 },
  band: { cell: 6, gap: 1 },
} as const;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function PixelMosaic({
  seed = 11,
  dark = false,
  variant = "specimen",
  className,
}: PixelMosaicProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const palette = dark ? PALETTES.dark : PALETTES.light;
    const { cell, gap } = VARIANT_METRICS[variant];

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
      const pixelHeight = Math.max(1, Math.round(rect.height * dpr));

      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, pixelWidth, pixelHeight);

      const cellPx = Math.max(2, Math.round(cell * dpr));
      const gapPx = Math.max(1, Math.round(gap * dpr));
      const stepPx = cellPx + gapPx;

      const columns = Math.ceil(pixelWidth / stepPx);
      const rows = Math.ceil(pixelHeight / stepPx);
      const aspect = Math.min(2.4, Math.max(0.75, pixelWidth / pixelHeight));

      let lastFill = "";

      for (let row = 0; row < rows; row += 1) {
        const v = row / Math.max(1, rows - 1);
        const y = Math.floor(row * stepPx);

        for (let col = 0; col < columns; col += 1) {
          const u = col / Math.max(1, columns - 1);
          const x = Math.floor(col * stepPx);
          const nx = u * 2.6 * aspect;
          const ny = v * 2.6;

          let color: string | null = null;

          if (variant === "specimen") {
            const billow = fbm2(nx + 1.4, ny + 0.9, seed, 3);
            const wisp = fbm2(nx * 2.15 + 5.7, ny * 2.15 + 3.2, seed + 19, 2);
            const cloud = smoothstep(0.34, 0.72, billow * 0.78 + wisp * 0.22);
            const ramp = 0.58 * u + 0.42 * v;
            const value = clamp01(ramp * 0.58 + (1 - cloud) * 0.56 - 0.08);
            const level = bayerQuantize(value, col, row, palette.length, 4);
            color = palette[level] ?? palette[0];
          } else {
            const fade = smoothstep(0.08, 0.96, v);
            const drift = fbm2(nx * 1.6 + 2.3, ny * 1.4 + 1.1, seed + 7, 3);
            const density = clamp01(
              fade * (0.72 + drift * 0.48) - (1 - fade) * 0.14,
            );
            const level = bayerQuantize(
              density,
              col,
              row,
              palette.length + 1,
              4,
            );
            if (level > 0) {
              color = palette[level - 1] ?? palette[0];
            }
          }

          if (!color) continue;
          if (color !== lastFill) {
            context.fillStyle = color;
            lastFill = color;
          }
          context.fillRect(x, y, cellPx, cellPx);
        }
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();

    return () => observer.disconnect();
  }, [dark, seed, variant]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `pixel-mosaic ${className}` : "pixel-mosaic"}
      aria-hidden="true"
    />
  );
}
