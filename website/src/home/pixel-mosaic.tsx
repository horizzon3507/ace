import { useEffect, useRef } from "react";

type PixelMosaicProps = {
  readonly seed?: number;
  readonly dark?: boolean;
  readonly className?: string;
};

const PALETTES = {
  light: { strong: "#9ccbf0", soft: "#cfeafd" },
  dark: { strong: "#315778", soft: "#1a3854" },
} as const;

function hash2(ix: number, iy: number, seed: number): number {
  let h =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    value +=
      amplitude * noise2(x * frequency, y * frequency, seed + octave * 19);
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return value / total;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function PixelMosaic({
  seed = 11,
  dark = false,
  className,
}: PixelMosaicProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const palette = dark ? PALETTES.dark : PALETTES.light;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);

      const cell = width < 640 ? 8 : 10;
      const columns = Math.ceil(width / cell);
      const rows = Math.ceil(height / cell);

      for (let row = 0; row < rows; row += 1) {
        const v = row / Math.max(1, rows - 1);
        for (let column = 0; column < columns; column += 1) {
          const u = column / Math.max(1, columns - 1);
          const grain = fbm(u * 4.2 + 1.8, v * 5.6 + 2.2, seed, 3);
          const billow = fbm(u * 2.1 + 6.4, v * 2.8 + 7.1, seed + 13, 2);
          const horizon = 1 - smoothstep(0.05, 1, v);
          const density =
            Math.max(0, grain - 0.34) * 1.55 * (0.3 + horizon * 0.85) +
            (billow - 0.5) * 0.34;

          const alpha = Math.min(0.78, Math.max(0, density) * (0.55 + horizon * 0.7));
          if (alpha < 0.035) continue;

          context.globalAlpha = alpha;
          context.fillStyle = grain > 0.54 ? palette.strong : palette.soft;
          context.fillRect(column * cell, row * cell, cell - 1, cell - 1);
        }
      }
      context.globalAlpha = 1;
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();

    return () => observer.disconnect();
  }, [dark, seed]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `pixel-mosaic ${className}` : "pixel-mosaic"}
      aria-hidden="true"
    />
  );
}
