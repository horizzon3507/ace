import { useEffect, useRef } from "react";

type HalftoneSkyProps = {
  readonly seed?: number;
  readonly mode?: "field" | "horizon";
  readonly dark?: boolean;
  readonly className?: string;
};

const TAU = Math.PI * 2;

const PALETTES = {
  light: {
    base: "rgba(255, 255, 255, 0.10)",
    dot: "rgba(255, 255, 255, 0.78)",
    core: "rgba(255, 255, 255, 0.97)",
  },
  dark: {
    base: "rgba(148, 188, 232, 0.06)",
    dot: "rgba(172, 205, 243, 0.34)",
    core: "rgba(218, 237, 255, 0.7)",
  },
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

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let total = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    value +=
      amplitude * noise2(x * frequency, y * frequency, seed + octave * 17);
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

export function HalftoneSky({
  seed = 7,
  mode = "field",
  dark = false,
  className,
}: HalftoneSkyProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const palette = dark ? PALETTES.dark : PALETTES.light;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let width = 0;
    let height = 0;
    let spacing = 10;
    let frame = 0;
    let lastDraw = 0;
    let stopped = false;
    let reduced = motionQuery.matches;
    const startedAt = performance.now();

    const draw = (clock: number) => {
      if (!width || !height) return;
      context.clearRect(0, 0, width, height);

      const baseRadius = Math.max(0.6, spacing * 0.075);
      context.fillStyle = palette.base;
      context.beginPath();
      for (let y = spacing * 0.5; y < height; y += spacing) {
        for (let x = spacing * 0.5; x < width; x += spacing) {
          context.moveTo(x + baseRadius, y);
          context.arc(x, y, baseRadius, 0, TAU);
        }
      }
      context.fill();

      let cloudStyle = "";
      const half = spacing * 0.5;
      for (let y = half; y < height; y += spacing) {
        const v = y / height;
        for (let x = half; x < width; x += spacing) {
          const u = x / width;

          const warpX =
            (fbm(u * 1.9 + 1.7, v * 1.6 + 3.1, seed + 17, 3) - 0.5) * 1.35;
          const warpY =
            (fbm(u * 1.7 + 7.3, v * 1.9 + 1.4, seed + 29, 3) - 0.5) * 0.8;

          const nx = u * 3.15 + warpX;
          const ny = v * 2.2 + warpY + clock * 0.014;

          const broad = fbm(nx, ny, seed, 5);
          const detail = fbm(u * 8.4 + 4.2, v * 8.4 + 9.7, seed + 41, 3);
          const patch = fbm(u * 2.3 + 12.3, v * 1.8 + 5.1, seed + 7, 2);

          const field = (broad * 0.74 + detail * 0.26) * (0.76 + patch * 0.42);

          let envelope: number;
          if (mode === "horizon") {
            envelope =
              smoothstep(0.56, 0.9, v) * (1 - smoothstep(0.98, 1.04, v) * 0.6);
          } else {
            envelope =
              smoothstep(0.02, 0.2, v) * (1 - smoothstep(0.5, 0.72, v));
          }

          let ink = smoothstep(0.5, 0.7, field);
          ink *= envelope;
          if (ink <= 0.012) continue;

          const radius =
            spacing * (0.075 + 0.415 * Math.pow(Math.min(1, ink), 0.62));
          const wanted = ink > 0.68 ? palette.core : palette.dot;
          if (wanted !== cloudStyle) {
            cloudStyle = wanted;
            context.fillStyle = wanted;
          }
          context.beginPath();
          context.arc(x, y, radius, 0, TAU);
          context.fill();
        }
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      spacing = width < 560 ? 8 : width < 1100 ? 9.5 : 11;
      draw(reduced ? 0 : (performance.now() - startedAt) / 1000);
    };

    const loop = (now: number) => {
      if (stopped || reduced) return;
      if (now - lastDraw >= 110) {
        draw((now - startedAt) / 1000);
        lastDraw = now;
      }
      frame = window.requestAnimationFrame(loop);
    };

    const start = () => {
      if (stopped || reduced || frame) return;
      frame = window.requestAnimationFrame(loop);
    };

    const stop = () => {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const onMotionChange = () => {
      reduced = motionQuery.matches;
      if (reduced) {
        stop();
        draw(0);
      } else {
        start();
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    start();

    motionQuery.addEventListener("change", onMotionChange);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      stop();
      observer.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
      document.removeEventListener("visibilitychange", onVisibility);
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
