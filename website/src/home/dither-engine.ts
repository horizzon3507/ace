export type SkyPreset = "field" | "horizon";

export type CloudSample = {
  readonly density: number;
  readonly highlight: number;
  readonly mist: number;
};

/** Exact Bayer (1973) recursive 4x4 ordered threshold matrix (ranks 0..15). */
export const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Exact Bayer (1973) recursive 8x8 ordered threshold matrix (ranks 0..63). */
export const BAYER_8X8: readonly (readonly number[])[] = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

const BAYER_4X4_FLAT = new Uint8Array([
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
]);

const BAYER_8X8_FLAT = new Uint8Array([
  0, 32, 8, 40, 2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
]);

/**
 * Deterministic 16x16 torus-wrapped Ulichney (1993) Void-and-Cluster blue noise
 * rank tile (bijection 0..255, high/low PSD ratio > 43x).
 */
const BLUE_NOISE_16X16 = new Uint8Array([
  176, 9, 245, 159, 29, 70, 165, 105, 192, 243, 100, 66, 170, 247, 55, 83,
  33, 111, 77, 213, 121, 196, 237, 24, 153, 5, 214, 34, 148, 11, 120, 219,
  201, 135, 44, 183, 13, 96, 45, 131, 73, 118, 178, 87, 225, 187, 69, 157,
  91, 248, 149, 226, 65, 143, 210, 175, 221, 57, 251, 139, 50, 103, 240, 18,
  177, 59, 23, 107, 168, 255, 80, 15, 95, 163, 25, 197, 2, 167, 126, 40,
  110, 212, 84, 194, 1, 124, 35, 189, 236, 42, 127, 99, 216, 79, 195, 230,
  10, 161, 132, 234, 51, 206, 156, 109, 141, 208, 67, 238, 150, 32, 56, 142,
  220, 68, 37, 171, 102, 75, 242, 61, 7, 85, 185, 17, 115, 172, 250, 92,
  180, 114, 246, 16, 217, 138, 22, 182, 229, 166, 137, 53, 223, 74, 123, 26,
  49, 202, 145, 86, 158, 41, 203, 97, 119, 28, 253, 104, 199, 8, 190, 155,
  224, 6, 64, 193, 108, 249, 71, 152, 48, 209, 76, 160, 43, 144, 241, 89,
  136, 106, 239, 31, 174, 14, 125, 235, 3, 188, 130, 20, 215, 101, 63, 30,
  205, 162, 82, 129, 218, 60, 198, 169, 93, 62, 244, 90, 179, 228, 122, 173,
  72, 21, 227, 46, 151, 88, 113, 38, 222, 116, 164, 36, 140, 52, 0, 254,
  39, 186, 117, 200, 4, 181, 252, 19, 146, 184, 12, 233, 78, 191, 154, 98,
  232, 147, 58, 94, 231, 133, 54, 211, 81, 47, 134, 204, 112, 27, 207, 128,
]);

const INV_UINT32_RANGE = 1 / 4294967296;

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function bayerThreshold(x: number, y: number, size: 4 | 8 = 8): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  if (size === 4) {
    const ix = ((fx % 4) + 4) % 4;
    const iy = ((fy % 4) + 4) % 4;
    const rank = BAYER_4X4_FLAT[(iy << 2) | ix] ?? 0;
    return (rank + 0.5) / 16;
  }
  const ix = ((fx % 8) + 8) % 8;
  const iy = ((fy % 8) + 8) % 8;
  const rank = BAYER_8X8_FLAT[(iy << 3) | ix] ?? 0;
  return (rank + 0.5) / 64;
}

export function blueNoiseThreshold(x: number, y: number): number {
  const ix = ((Math.floor(x) % 16) + 16) % 16;
  const iy = ((Math.floor(y) % 16) + 16) % 16;
  const rank = BLUE_NOISE_16X16[(iy << 4) | ix] ?? 0;
  return (rank + 0.5) / 256;
}

export function srgbToLinear(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function bayerQuantize(
  value: number,
  x: number,
  y: number,
  levels: number,
  size: 4 | 8 = 8,
): number {
  const count = Math.floor(levels);
  if (count <= 1) return 0;

  const maxLevel = count - 1;
  const v = clamp01(value);
  const scaled = v * maxLevel;
  const base = Math.floor(scaled);
  if (base >= maxLevel) return maxLevel;

  const frac = scaled - base;
  const threshold = bayerThreshold(x, y, size);
  return frac > threshold ? base + 1 : base;
}

function hash2(ix: number, iy: number, seed: number): number {
  let h =
    (Math.imul(ix, 374761393) +
      Math.imul(iy, 668265263) +
      Math.imul(seed, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) * INV_UINT32_RANGE;
}

function valueNoise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  // C2-continuous Perlin quintic fade
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);

  const ab = a + (b - a) * u;
  const cd = c + (d - c) * u;
  return ab + (cd - ab) * v;
}

/**
 * Multi-octave 2D fractal Brownian motion with quintic-interpolated value noise
 * and per-octave 3-4-5 orthogonal rotation to suppress axis-aligned artifacts.
 * Normalized to [0, 1].
 */
export function fbm2(
  x: number,
  y: number,
  seed: number,
  octaves = 4,
): number {
  const count = octaves < 1 ? 1 : Math.floor(octaves);
  const baseSeed = seed | 0;

  let px = x;
  let py = y;
  let sum = 0;
  let amp = 0.5;
  let norm = 0;

  for (let i = 0; i < count; i += 1) {
    sum += amp * valueNoise2(px, py, (baseSeed + i * 1013) | 0);
    norm += amp;
    amp *= 0.5;
    // Rotate by (0.8, -0.6; 0.6, 0.8) and scale by lacunarity 2.02
    const nx = (px * 0.8 - py * 0.6) * 2.02 + 13.7;
    const ny = (px * 0.6 + py * 0.8) * 2.02 + 29.3;
    px = nx;
    py = ny;
  }

  return clamp01(sum / norm);
}

/**
 * Evaluates the macro cumulus composition mask (0..1) at (u, v) using warped
 * coordinates (wu, wv) so cloud silhouettes and clear-sky valleys part naturally.
 */
function evaluateFieldEnvelope(wu: number, wv: number): number {
  // Left shoulder sweeping cumulus bank (u ~ 0.0-0.32, v ~ 0.14-0.72)
  const leftSlopeY = 0.44 - (0.32 - wu) * 0.18;
  const leftX = 1 - smoothstep(0.06, 0.38, wu);
  const leftTop = smoothstep(0.08, 0.28, wv + (wu - 0.12) * 0.16);
  const leftFloor = 1 - smoothstep(0.60, 0.75, wv);
  const leftCoreY = Math.exp(
    -Math.pow((wv - leftSlopeY) / 0.24, 2) * 1.15,
  );
  const leftBank = leftX * leftTop * leftFloor * (0.42 + 0.72 * leftCoreY);

  // Right shoulder sweeping cumulus bank (u ~ 0.68-1.0, v ~ 0.10-0.68)
  const rightSlopeY = 0.40 - (wu - 0.68) * 0.22;
  const rightX = smoothstep(0.62, 0.94, wu);
  const rightTop = smoothstep(0.05, 0.24, wv + (0.86 - wu) * 0.18);
  const rightFloor = 1 - smoothstep(0.56, 0.72, wv);
  const rightCoreY = Math.exp(
    -Math.pow((wv - rightSlopeY) / 0.23, 2) * 1.15,
  );
  const rightBank = rightX * rightTop * rightFloor * (0.45 + 0.75 * rightCoreY);

  // Lower horizontal cloud shelves rising near lower-left and lower-right (v ~ 0.64-0.92)
  const shelfBand = smoothstep(0.58, 0.73, wv) * (1 - smoothstep(0.84, 0.99, wv));
  const shelfLeft = 1 - smoothstep(0.18, 0.48, wu);
  const shelfRight = smoothstep(0.52, 0.84, wu);
  const shelfCenterWhisper = 0.16 * (1 - Math.abs(wu - 0.5) * 2);
  const lowerShelf =
    shelfBand * Math.min(1, Math.max(shelfLeft, shelfRight) * 0.86 + shelfCenterWhisper);

  // High wispy cirrus near top corners
  const topBand = smoothstep(0.0, 0.06, wv) * (1 - smoothstep(0.14, 0.27, wv));
  const topFlanks = Math.max(
    1 - smoothstep(0.10, 0.36, wu),
    smoothstep(0.64, 0.90, wu),
  );
  const cirrus = topBand * topFlanks * 0.58;

  const combined = Math.max(leftBank, rightBank, lowerShelf, cirrus);

  // Natural clear-sky valley in the center (u ~ 0.28-0.72, v ~ 0.20-0.66)
  const vx = (wu - 0.5) / 0.24;
  const vy = (wv - 0.43) / 0.235;
  const valleyDist = Math.sqrt(vx * vx + vy * vy);
  const valleyGate = smoothstep(0.62, 1.24, valleyDist);

  return clamp01(combined * (0.04 + 0.96 * valleyGate));
}

/**
 * Evaluates the macro horizon composition mask (0..1) for the Final CTA sky:
 * sweeping horizontal cumulus deck across lower half & rising flanks, with clear
 * upper-center sky for headline and buttons.
 */
function evaluateHorizonEnvelope(wu: number, wv: number): number {
  const leftRise = 1 - smoothstep(0.02, 0.30, wu);
  const rightRise = smoothstep(0.70, 0.98, wu);
  const flankRise = Math.max(leftRise, rightRise);

  const deckStart = 0.56 - flankRise * 0.24;
  const deckTop = smoothstep(deckStart - 0.08, deckStart + 0.18, wv);
  const deckBody = deckTop * (0.86 + 0.24 * smoothstep(0.62, 0.90, wv));

  const flankTower =
    flankRise *
    smoothstep(0.24, 0.46, wv) *
    (1 - smoothstep(0.78, 0.98, wv)) *
    0.92;

  const highWisp =
    Math.max(1 - smoothstep(0.05, 0.22, wu), smoothstep(0.78, 0.95, wu)) *
    (1 - smoothstep(0.08, 0.20, wv)) *
    0.34;

  const combined = Math.max(deckBody, flankTower, highWisp);

  // Clear upper-center sky (u ~ 0.22-0.78, v ~ 0.18-0.60) for CTA readability
  const vx = (wu - 0.5) / 0.30;
  const vy = (wv - 0.37) / 0.25;
  const valleyDist = Math.sqrt(vx * vx + vy * vy);
  const valleyGate = smoothstep(0.58, 1.18, valleyDist);

  return clamp01(combined * (0.03 + 0.97 * valleyGate));
}

/**
 * Samples a volumetric, two-stage domain-warped cumulus cloud field at normalized
 * viewport coordinates (u, v) in [0, 1].
 */
export function sampleCumulusField(
  u: number,
  v: number,
  aspect: number,
  time: number,
  seed: number,
  preset: SkyPreset,
): CloudSample {
  const safeAspect = aspect > 0.1 ? aspect : 1;
  const baseSeed = seed | 0;

  // Silky atmospheric advection: gentle horizontal drift + slow internal billow
  const driftX = time * 0.012;
  const billowT = time * 0.004;

  // Aspect-corrected sky coordinates
  const sx = u * safeAspect * 1.15 - driftX;
  const sy = v * 1.35;

  // Stage 1 domain warp: large sweeping convective displacement
  const qx = fbm2(sx * 1.25 + 1.7 + billowT * 0.65, sy * 1.35 + 3.1 - billowT * 0.35, baseSeed + 17, 2);
  const qy = fbm2(sx * 1.25 + 5.9 - billowT * 0.30, sy * 1.35 + 8.3 + billowT * 0.55, baseSeed + 41, 2);

  // Warped screen coordinates for organic cloud-bank silhouettes & parted valley edges
  const wu = u + (qx - 0.5) * 0.11;
  const wv = v + (qy - 0.5) * 0.085;

  const envelope =
    preset === "horizon"
      ? evaluateHorizonEnvelope(wu, wv)
      : evaluateFieldEnvelope(wu, wv);

  // Fast path: deep clear-sky valley where neither cloud nor mist can exist
  if (envelope < 0.03) {
    return { density: 0, highlight: 0.35, mist: 0 };
  }

  // Stage 2 domain warp: billowy cauliflower puff turbulence
  const wx = sx + (qx - 0.5) * 0.72;
  const wy = sy + (qy - 0.5) * 0.54;
  const rx = fbm2(wx * 2.15 + 2.3, wy * 2.25 + 4.7 + billowT * 0.85, baseSeed + 79, 2);
  const ry = fbm2(wx * 2.15 + 7.1, wy * 2.25 + 1.3 - billowT * 0.50, baseSeed + 113, 2);

  // Doubly-warped cloud volume coordinates
  const fx = wx + (rx - 0.5) * 0.40;
  const fy = wy + (ry - 0.5) * 0.32;

  // Primary cloud body + bulbous cauliflower crown modulation
  const bodyNoise = fbm2(fx * 2.55, fy * 2.85, baseSeed + 157, 3);
  const puffRaw = fbm2(fx * 4.8 + 9.4, fy * 5.2 + 2.8, baseSeed + 211, 2);
  const cauliflower = 1 - Math.abs(puffRaw * 2 - 1);

  const sculpted = bodyNoise * 0.76 + cauliflower * 0.24;
  const rawField = envelope * (0.48 + 0.92 * sculpted) - 0.22;
  const density = smoothstep(0.02, 0.64, rawField);

  // Atmospheric mist halo: wider soft envelope around cumulus flanks + wispy cirrus
  const mistField = envelope * (0.42 + 0.86 * bodyNoise) - 0.08;
  const mistBase = smoothstep(0.0, 0.55, mistField);
  const mist = clamp01(mistBase * (0.55 + 0.45 * (1 - density * 0.65)));

  if (density < 0.004) {
    return { density: 0, highlight: 0.45, mist };
  }

  // Directional sunlight probe: offset upward-left (u - 0.015, v - 0.03)
  const sunDu = -0.015;
  const sunDv = -0.03;
  const sunEnv =
    preset === "horizon"
      ? evaluateHorizonEnvelope(wu + sunDu, wv + sunDv)
      : evaluateFieldEnvelope(wu + sunDu, wv + sunDv);

  const sunBody = fbm2(
    (fx + sunDu * safeAspect * 1.15) * 2.55,
    (fy + sunDv * 1.35) * 2.85,
    baseSeed + 157,
    2,
  );
  const sunRaw = sunEnv * (0.48 + 0.92 * (sunBody * 0.78 + cauliflower * 0.22)) - 0.22;
  const sunDensity = smoothstep(0.02, 0.64, sunRaw);

  // Positive slope => exposed top-left crown; negative slope => shadowed base
  const slope = density - sunDensity;
  const directionalLight = smoothstep(-0.24, 0.20, slope);

  // Altitude & convective base shading
  const baseShade =
    preset === "horizon"
      ? 1 - smoothstep(0.56, 0.95, wv)
      : 1 - smoothstep(0.40, 0.78, wv);

  const crownBoost = smoothstep(0.45, 0.95, cauliflower) * 0.16;
  const highlight = clamp01(
    0.15 + directionalLight * 0.62 + baseShade * 0.18 + crownBoost * (0.4 + 0.6 * directionalLight),
  );

  return { density, highlight, mist };
}
