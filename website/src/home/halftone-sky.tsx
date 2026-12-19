import { type JSX, useEffect, useRef } from "react";
import { sampleCumulusField } from "./dither-engine";

export type HalftoneSkyProps = {
  readonly seed?: number;
  readonly mode?: "field" | "horizon";
  readonly dark?: boolean;
  readonly className?: string;
};

const DESKTOP_BREAKPOINT = 768;
const DESKTOP_PITCH = 5.5;
const MOBILE_PITCH = 5;
const MAX_DPR = 1.5;
const FRAME_MS = 1000 / 30;
const CELL_FRAME_SECONDS = 1 / 10;
const SQRT_HALF = Math.SQRT1_2;

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const HEADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_seed;
uniform float u_mode;
uniform float u_dark;
uniform float u_pitch;

float saturate(float x) {
  return clamp(x, 0.0, 1.0);
}

const mat2 ROTATE_45 = mat2(0.70710678, -0.70710678, 0.70710678, 0.70710678);
const mat2 UNROTATE_45 = mat2(0.70710678, 0.70710678, -0.70710678, 0.70710678);

vec2 cellUv(vec2 cell) {
  vec2 center = UNROTATE_45 * ((cell + 0.5) * u_pitch);
  return vec2(center.x / u_resolution.x, 1.0 - center.y / u_resolution.y);
}
`;

const CLOUD = `
float g_aspect;
float g_k;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(i + u_seed);
  float b = hash12(i + vec2(1.0, 0.0) + u_seed);
  float c = hash12(i + vec2(0.0, 1.0) + u_seed);
  float d = hash12(i + vec2(1.0, 1.0) + u_seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    norm += amp;
    amp *= 0.5;
    p = rot * p * 2.02 + vec2(13.7, 29.3);
  }
  return sum / norm;
}

float smin(float a, float b, float k) {
  float h = saturate(0.5 + 0.5 * (b - a) / k);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}

// Hemispherical bumps around drifting Worley points: 1 on a dome crown, 0 between domes.
float domes(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float nearest = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 cell = vec2(float(x), float(y));
      vec2 point = hash22(i + cell + u_seed * 0.37);
      point = 0.5 + 0.36 * sin(u_time * 0.09 + 6.2831853 * point);
      vec2 delta = cell + point - f;
      nearest = min(nearest, dot(delta, delta));
    }
  }
  return sqrt(saturate(1.0 - nearest * 1.35));
}

vec2 windPos(vec2 p) {
  return (p + vec2(-u_time * 0.011, 0.0)) / g_k;
}

vec2 at(float x, float y) {
  return vec2(x * g_aspect, y);
}

float lobe(vec2 p, vec2 c, float r, float id) {
  float h1 = hash12(vec2(id * 7.13, u_seed * 0.71 + 1.3));
  float h2 = hash12(vec2(u_seed * 1.37 + 2.9, id * 3.11));
  vec2 jitter = (vec2(h1, h2) - 0.5) * vec2(0.06, 0.035) * g_k;
  float breathe = 1.0 + 0.03 * sin(u_time * 0.14 + id * 2.1);
  return length(p - c - jitter) - r * g_k * (0.9 + 0.2 * h2) * breathe;
}

float baseLine(vec2 p, float y) {
  return y + (valueNoise(vec2(p.x * 7.0 / g_k - u_time * 0.02, 4.0)) - 0.5) * 0.018 * g_k;
}

float fieldShape(vec2 p, float billow) {
  float k = 0.05 * g_k;

  float upperLeft = lobe(p, at(0.02, 0.35), 0.19, 1.0);
  upperLeft = smin(upperLeft, lobe(p, at(0.12, 0.27), 0.14, 2.0), k);
  upperLeft = smin(upperLeft, lobe(p, at(0.19, 0.40), 0.09, 3.0), k);
  upperLeft = smin(upperLeft, lobe(p, at(0.06, 0.14), 0.11, 4.0), k);
  upperLeft = smin(upperLeft, lobe(p, at(0.16, 0.46), 0.07, 5.0), k);
  upperLeft = smax(upperLeft - billow, p.y - baseLine(p, 0.535), 0.025 * g_k);

  float upperRight = lobe(p, at(0.98, 0.31), 0.20, 11.0);
  upperRight = smin(upperRight, lobe(p, at(0.88, 0.25), 0.13, 12.0), k);
  upperRight = smin(upperRight, lobe(p, at(0.82, 0.37), 0.085, 13.0), k);
  upperRight = smin(upperRight, lobe(p, at(0.94, 0.11), 0.11, 14.0), k);
  upperRight = smin(upperRight, lobe(p, at(0.85, 0.44), 0.065, 15.0), k);
  upperRight = smax(upperRight - billow, p.y - baseLine(p, 0.505), 0.025 * g_k);

  float lowerLeft = lobe(p, at(0.05, 0.92), 0.21, 21.0);
  lowerLeft = smin(lowerLeft, lobe(p, at(0.20, 0.99), 0.16, 22.0), k);
  lowerLeft = smin(lowerLeft, lobe(p, at(0.32, 1.05), 0.13, 23.0), k);
  lowerLeft = smin(lowerLeft, lobe(p, at(0.0, 0.75), 0.12, 24.0), k);
  lowerLeft -= billow;

  float lowerRight = lobe(p, at(0.95, 0.90), 0.21, 31.0);
  lowerRight = smin(lowerRight, lobe(p, at(0.80, 0.98), 0.16, 32.0), k);
  lowerRight = smin(lowerRight, lobe(p, at(0.68, 1.05), 0.12, 33.0), k);
  lowerRight = smin(lowerRight, lobe(p, at(1.0, 0.73), 0.12, 34.0), k);
  lowerRight -= billow;

  return min(min(upperLeft, upperRight), min(lowerLeft, lowerRight));
}

float horizonShape(vec2 p, float billow) {
  float k = 0.055 * g_k;
  float spacing = 0.2 * g_k;
  float deck = 8.0;
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    float cx = -0.1 + fi * spacing;
    if (cx > g_aspect + 0.15) break;
    float u = cx / g_aspect;
    float flank = max(1.0 - smoothstep(0.04, 0.30, u), smoothstep(0.70, 0.96, u));
    float h = hash12(vec2(fi * 1.91, u_seed + 5.3));
    float r = mix(0.12, 0.2, h) * (1.0 + flank * 0.35);
    float cy = mix(1.0, 0.72, flank) + (h - 0.5) * 0.06;
    deck = smin(deck, lobe(p, vec2(cx, cy), r, fi + 40.0), k);
  }
  deck = smin(deck, lobe(p, at(0.03, 0.47), 0.15, 80.0), k);
  deck = smin(deck, lobe(p, at(0.97, 0.44), 0.16, 81.0), k);
  return deck - billow;
}

float valleyGate(vec2 uv) {
  vec2 valley = u_mode > 0.5
    ? vec2((uv.x - 0.5) / 0.3, (uv.y - 0.4) / 0.27)
    : vec2((uv.x - 0.5) / 0.27, (uv.y - 0.49) / 0.3);
  return smoothstep(0.72, 1.18, length(valley));
}

float cloudDensity(vec2 p, float detail) {
  vec2 w = windPos(p);
  float b1 = domes(w * 4.6);
  float b2 = domes(w * 9.8 + vec2(3.1, 1.7));
  float b3 = detail > 0.5 ? domes(w * 21.0 + vec2(7.7, 2.9)) : 0.5;
  float billow = ((b1 - 0.5) * 0.55 + (b2 - 0.5) * 0.3 + (b3 - 0.5) * 0.15) * 0.12 * g_k;

  float d = u_mode > 0.5 ? horizonShape(p, billow) : fieldShape(p, billow);
  float density = smoothstep(0.012 * g_k, -0.085 * g_k, d);

  if (detail > 0.5) {
    float tatter = fbm(w * 7.0 + vec2(1.3, 8.1));
    float wisp = smoothstep(0.065 * g_k, 0.0, d + (tatter - 0.5) * 0.09 * g_k);
    density = max(density, wisp * smoothstep(0.38, 0.72, tatter) * 0.42);

    vec2 uv = vec2(p.x / g_aspect, p.y);
    vec2 far = vec2(w.x * 0.9 + 7.0, p.y * 2.4 + 2.0);
    float distant = smoothstep(0.58, 0.84, fbm(far * 2.2))
      * smoothstep(0.06, 0.2, uv.y) * (1.0 - smoothstep(0.3, 0.5, uv.y))
      * smoothstep(0.16, 0.34, abs(uv.x - 0.5));
    density = max(density, distant * 0.24);
  }

  return density * valleyGate(vec2(p.x / g_aspect, p.y));
}

vec2 cloudSample(vec2 uv, float aspect) {
  g_aspect = aspect;
  g_k = clamp(aspect / 1.75, 0.55, 1.2);
  vec2 p = vec2(uv.x * aspect, uv.y);

  float density = cloudDensity(p, 1.0);
  if (density <= 0.002) return vec2(0.0);

  vec2 sun = normalize(vec2(-0.35, -1.0));
  float occ = 0.0;
  for (int i = 1; i <= 5; i++) {
    float fi = float(i);
    float t = (0.008 + fi * fi * 0.006) * g_k;
    occ += cloudDensity(p + sun * t, 0.0) * (1.0 - fi * 0.12);
  }
  float transmittance = exp(-occ * 0.95);

  // Sun-facing slopes of each dome catch light, so the billows read as volume.
  vec2 w = windPos(p);
  vec2 ws = windPos(p + sun * 0.03 * g_k);
  float relief =
    (domes(w * 4.6) - domes(ws * 4.6)) * 0.6 +
    (domes(w * 9.8 + vec2(3.1, 1.7)) - domes(ws * 9.8 + vec2(3.1, 1.7))) * 0.4;

  float rim = (1.0 - smoothstep(0.0, 0.55, density)) * transmittance;
  float light = 0.1 + transmittance * 0.72 + relief * (0.9 + 1.1 * transmittance) + rim * 0.14;
  return vec2(density, saturate(light));
}
`;

const CELL_MAIN = `
uniform vec2 u_cellOffset;

void main() {
  vec2 cell = floor(gl_FragCoord.xy) + u_cellOffset;
  vec2 sampleCloud = cloudSample(cellUv(cell), u_resolution.x / max(u_resolution.y, 1.0));
  gl_FragColor = vec4(sampleCloud, 0.0, 1.0);
}
`;

const DOT_MAIN = `
uniform sampler2D u_cells;
uniform vec2 u_cellOffset;
uniform vec2 u_cellSize;

vec2 cellData(vec2 cell) {
#ifdef DIRECT
  return cloudSample(cellUv(cell), u_resolution.x / max(u_resolution.y, 1.0));
#else
  return texture2D(u_cells, (cell - u_cellOffset + 0.5) / u_cellSize).xy;
#endif
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float bayer4(vec2 p) {
  vec2 cell = floor(mod(p, 4.0));
  float index = cell.y * 4.0 + cell.x;
  float v = 0.0;
  if (index < 0.5) v = 0.0; else if (index < 1.5) v = 8.0; else if (index < 2.5) v = 2.0; else if (index < 3.5) v = 10.0;
  else if (index < 4.5) v = 12.0; else if (index < 5.5) v = 4.0; else if (index < 6.5) v = 14.0; else if (index < 7.5) v = 6.0;
  else if (index < 8.5) v = 3.0; else if (index < 9.5) v = 11.0; else if (index < 10.5) v = 1.0; else if (index < 11.5) v = 9.0;
  else if (index < 12.5) v = 15.0; else if (index < 13.5) v = 7.0; else if (index < 14.5) v = 13.0; else v = 5.0;
  return (v + 0.5) / 16.0;
}

float bayer8(vec2 p) {
  vec2 c = floor(mod(p, 8.0));
  vec2 lo = floor(c * 0.5);
  vec2 hi = c - lo * 2.0;
  float a = bayer4(lo);
  float quadrant = hi.y * 2.0 + hi.x;
  float rank = floor(a * 16.0) * 4.0 + quadrant;
  return (rank + 0.5) / 64.0;
}

vec4 rampColor(float tone) {
  // Light mode prints blue ink on a pale sky, so the crown stops at a pale blue
  // that stays visible instead of fading to paper white.
  vec4 l0 = vec4(0.08, 0.33, 0.93, 0.66);
  vec4 l1 = vec4(0.24, 0.50, 0.98, 0.82);
  vec4 l2 = vec4(0.46, 0.66, 1.0, 0.9);
  vec4 l3 = vec4(0.66, 0.80, 1.0, 0.95);
  vec4 d0 = vec4(0.24, 0.38, 0.66, 0.62);
  vec4 d1 = vec4(0.50, 0.64, 0.88, 0.80);
  vec4 d2 = vec4(0.80, 0.88, 1.0, 0.94);
  vec4 d3 = vec4(0.97, 0.98, 1.0, 1.0);
  vec4 c0 = mix(l0, d0, u_dark);
  vec4 c1 = mix(l1, d1, u_dark);
  vec4 c2 = mix(l2, d2, u_dark);
  vec4 c3 = mix(l3, d3, u_dark);
  vec4 lower = mix(c0, c1, smoothstep(0.0, 0.48, tone));
  vec4 upper = mix(c2, c3, smoothstep(0.72, 1.0, tone));
  return mix(lower, upper, smoothstep(0.42, 0.78, tone));
}

vec4 veilColor(float amount, vec2 fragCoord) {
  vec3 lightField = vec3(1.0, 1.0, 1.0);
  vec3 darkField = vec3(0.035, 0.039, 0.051);
  vec3 lightHorizon = vec3(0.894, 0.949, 1.0);
  vec3 darkHorizon = vec3(0.478, 0.659, 0.894);
  vec3 rgb = u_mode > 0.5 ? mix(lightHorizon, darkHorizon, u_dark) : mix(lightField, darkField, u_dark);
  float maxAlpha = u_mode > 0.5 ? 0.27 : mix(0.58, 0.675, u_dark);
  float coverage = amount * (u_mode > 0.5 ? 0.52 : 0.84);
  float alpha = bayer8(fragCoord) < coverage ? maxAlpha : 0.0;
  return vec4(rgb, alpha);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 rotated = ROTATE_45 * frag;
  vec2 cell = floor(rotated / u_pitch);

  vec2 sampleCloud = cellData(cell);
  float density = sampleCloud.x;
  float noise = ign(cell + u_seed * 17.0);
  if (density < 0.2 && density < noise * 0.2) {
    density = 0.0;
  }

  float bayerBias = (bayer4(cell) - 0.5) * 0.055;
  float tone = saturate(0.08 + density * 0.24 + sampleCloud.y * 0.8 + bayerBias);

  // Dot size encodes brightness, so shaded bellies thin out and let the sky through.
  float ink = tone * smoothstep(0.0, 0.32, density);
  vec2 local = fract(rotated / u_pitch) - 0.5;
  float dist = length(local);
  float radius = mix(0.1, 0.52, pow(saturate(ink), 0.65));
  float aa = max(1.15 / u_pitch, 0.055);
  float coverage = smoothstep(radius + aa, radius - aa, dist);
  vec4 dotColor = rampColor(tone);
  float dotAlpha = dotColor.a * coverage * step(0.002, density);
  vec4 color = vec4(dotColor.rgb * dotAlpha, dotAlpha);

  float v01 = 1.0 - frag.y / u_resolution.y;
  float veilAmount = 0.0;
  if (u_mode < 0.5) {
    veilAmount = smoothstep(0.76, 1.0, v01);
  } else {
    veilAmount = max(1.0 - smoothstep(0.0, 0.22, v01), smoothstep(0.78, 1.0, v01));
  }
  vec4 veil = veilColor(veilAmount, frag);
  vec3 veilPremult = veil.rgb * veil.a;
  color = vec4(veilPremult + color.rgb * (1.0 - veil.a), veil.a + color.a * (1.0 - veil.a));

  gl_FragColor = color;
}
`;

const CELL_SHADER = HEADER + CLOUD + CELL_MAIN;
const DOT_SHADER = HEADER + DOT_MAIN;
const DIRECT_DOT_SHADER = "#define DIRECT 1\n" + HEADER + CLOUD + DOT_MAIN;

const UNIFORM_NAMES = [
  "u_resolution",
  "u_time",
  "u_seed",
  "u_mode",
  "u_dark",
  "u_pitch",
  "u_cellOffset",
  "u_cellSize",
  "u_cells",
] as const;

type UniformName = (typeof UNIFORM_NAMES)[number];

type ProgramInfo = {
  readonly program: WebGLProgram;
  readonly shaders: readonly WebGLShader[];
  readonly position: number;
  readonly uniforms: Record<UniformName, WebGLUniformLocation | null>;
};

type CellTarget = {
  readonly texture: WebGLTexture;
  readonly framebuffer: WebGLFramebuffer;
  cols: number;
  rows: number;
};

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  fragmentSource: string,
): ProgramInfo | null {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return null;
  }
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return null;
  }
  const uniforms = Object.fromEntries(
    UNIFORM_NAMES.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<UniformName, WebGLUniformLocation | null>;
  return {
    program,
    shaders: [vertexShader, fragmentShader],
    position: gl.getAttribLocation(program, "a_position"),
    uniforms,
  };
}

function deleteProgram(gl: WebGLRenderingContext, info: ProgramInfo | null) {
  if (!info) return;
  gl.deleteProgram(info.program);
  for (const shader of info.shaders) gl.deleteShader(shader);
}

function createCellTarget(gl: WebGLRenderingContext): CellTarget | null {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  const complete =
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!complete) {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
    return null;
  }
  return { texture, framebuffer, cols: 1, rows: 1 };
}

function renderCanvasFallback(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  seed: number,
  mode: "field" | "horizon",
  dark: boolean,
) {
  context.clearRect(0, 0, width, height);
  const pitch = width >= DESKTOP_BREAKPOINT ? 11 : 10;
  const aspect = width / Math.max(height, 1);
  context.fillStyle = dark
    ? "rgba(150, 190, 245, 0.48)"
    : "rgba(95, 150, 248, 0.52)";
  for (let y = pitch * 0.5; y < height; y += pitch) {
    for (let x = pitch * 0.5; x < width; x += pitch) {
      const sample = sampleCumulusField(
        x / width,
        y / height,
        aspect,
        time,
        seed,
        mode,
      );
      if (sample.density < 0.16) continue;
      const radius = 1.1 + Math.pow(sample.density, 0.72) * pitch * 0.34;
      context.globalAlpha = Math.min(0.72, 0.2 + sample.density * 0.48);
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;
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

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      premultipliedAlpha: true,
    });
    const fallbackContext = gl ? null : canvas.getContext("2d");
    if (!gl && !fallbackContext) return;

    let positionBuffer: WebGLBuffer | null = null;
    let cellProgram: ProgramInfo | null = null;
    let dotProgram: ProgramInfo | null = null;
    let cellTarget: CellTarget | null = null;
    let oversizeProgram: ProgramInfo | null = null;

    const teardownWebgl = () => {
      if (!gl) return;
      deleteProgram(gl, cellProgram);
      deleteProgram(gl, dotProgram);
      deleteProgram(gl, oversizeProgram);
      oversizeProgram = null;
      if (cellTarget) {
        gl.deleteTexture(cellTarget.texture);
        gl.deleteFramebuffer(cellTarget.framebuffer);
      }
      if (positionBuffer) gl.deleteBuffer(positionBuffer);
      cellProgram = null;
      dotProgram = null;
      cellTarget = null;
      positionBuffer = null;
    };

    const setupWebgl = () => {
      if (!gl) return;
      positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      cellTarget = createCellTarget(gl);
      cellProgram = cellTarget ? createProgram(gl, CELL_SHADER) : null;
      dotProgram = cellProgram ? createProgram(gl, DOT_SHADER) : null;
      if (!cellProgram || !dotProgram) {
        deleteProgram(gl, cellProgram);
        deleteProgram(gl, dotProgram);
        if (cellTarget) {
          gl.deleteTexture(cellTarget.texture);
          gl.deleteFramebuffer(cellTarget.framebuffer);
        }
        cellProgram = null;
        cellTarget = null;
        dotProgram = createProgram(gl, DIRECT_DOT_SHADER);
      }
    };
    setupWebgl();

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const maxTextureSize = gl
      ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number)
      : 0;
    let width = 0;
    let height = 0;
    let cssWidth = 0;
    let raf = 0;
    let isVisible = false;
    let contextLost = false;
    let lastFrame = 0;
    let lastCellFrame = -Infinity;
    const startedAt = performance.now();

    const elapsed = () => (performance.now() - startedAt) / 1000;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const nextWidth = Math.max(1, Math.round(rect.width * dpr));
      const nextHeight = Math.max(1, Math.round(rect.height * dpr));
      cssWidth = rect.width;
      if (nextWidth === width && nextHeight === height) return;
      width = canvas.width = nextWidth;
      height = canvas.height = nextHeight;
      lastCellFrame = -Infinity;
    };

    const bindQuad = (info: ProgramInfo) => {
      if (!gl) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(info.position);
      gl.vertexAttribPointer(info.position, 2, gl.FLOAT, false, 0, 0);
    };

    const setSharedUniforms = (info: ProgramInfo, time: number, pitch: number) => {
      if (!gl) return;
      gl.uniform2f(info.uniforms.u_resolution, width, height);
      gl.uniform1f(info.uniforms.u_time, time);
      gl.uniform1f(info.uniforms.u_seed, seed);
      gl.uniform1f(info.uniforms.u_mode, mode === "horizon" ? 1 : 0);
      gl.uniform1f(info.uniforms.u_dark, dark ? 1 : 0);
      gl.uniform1f(info.uniforms.u_pitch, pitch);
    };

    const renderWebgl = (time: number) => {
      if (!gl || !dotProgram) return;
      const pitch =
        (cssWidth >= DESKTOP_BREAKPOINT ? DESKTOP_PITCH : MOBILE_PITCH) *
        Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const offsetY = Math.floor((-SQRT_HALF * width) / pitch);
      const cols = Math.floor((SQRT_HALF * (width + height)) / pitch) + 1;
      const rows = Math.floor((SQRT_HALF * height) / pitch) - offsetY + 1;
      const useCells =
        cellProgram !== null &&
        cellTarget !== null &&
        cols <= maxTextureSize &&
        rows <= maxTextureSize;

      if (
        useCells &&
        cellProgram &&
        cellTarget &&
        time - lastCellFrame >= CELL_FRAME_SECONDS
      ) {
        lastCellFrame = time;
        gl.bindTexture(gl.TEXTURE_2D, cellTarget.texture);
        if (cellTarget.cols !== cols || cellTarget.rows !== rows) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          cellTarget.cols = cols;
          cellTarget.rows = rows;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, cellTarget.framebuffer);
        gl.viewport(0, 0, cols, rows);
        gl.useProgram(cellProgram.program);
        bindQuad(cellProgram);
        setSharedUniforms(cellProgram, time, pitch);
        gl.uniform2f(cellProgram.uniforms.u_cellOffset, 0, offsetY);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      let program: ProgramInfo | null = dotProgram;
      if (cellProgram && !useCells) {
        oversizeProgram ??= createProgram(gl, DIRECT_DOT_SHADER);
        program = oversizeProgram;
      }
      if (!program) return;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program.program);
      bindQuad(program);
      setSharedUniforms(program, time, pitch);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cellTarget?.texture ?? null);
      gl.uniform1i(program.uniforms.u_cells, 0);
      gl.uniform2f(program.uniforms.u_cellOffset, 0, offsetY);
      gl.uniform2f(program.uniforms.u_cellSize, cols, rows);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const render = (time: number) => {
      if (width === 0 || height === 0) resize();
      if (gl && !contextLost) {
        renderWebgl(time);
      } else if (fallbackContext) {
        renderCanvasFallback(
          fallbackContext,
          width,
          height,
          time,
          seed,
          mode,
          dark,
        );
      }
    };

    const stopLoop = () => {
      if (raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (!isVisible || document.hidden || contextLost) return;
      if (now - lastFrame >= FRAME_MS) {
        lastFrame = now;
        render(elapsed());
      }
      if (!reducedMotionQuery.matches) {
        raf = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      stopLoop();
      if (!isVisible || document.hidden || contextLost) return;
      resize();
      if (reducedMotionQuery.matches) {
        render(0);
        return;
      }
      lastFrame = 0;
      raf = requestAnimationFrame(tick);
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (isVisible && !document.hidden && !contextLost) {
        render(reducedMotionQuery.matches ? 0 : elapsed());
      }
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[entries.length - 1]?.isIntersecting ?? false;
        if (isVisible) startLoop();
        else stopLoop();
      },
      { rootMargin: "80px 0px" },
    );
    intersectionObserver.observe(canvas);

    const syncVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    const syncMotion = () => {
      if (isVisible) startLoop();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    };
    const onContextRestored = () => {
      contextLost = false;
      setupWebgl();
      lastCellFrame = -Infinity;
      startLoop();
    };

    document.addEventListener("visibilitychange", syncVisibility);
    reducedMotionQuery.addEventListener("change", syncMotion);
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      reducedMotionQuery.removeEventListener("change", syncMotion);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      teardownWebgl();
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
