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

const VERTEX_SHADER = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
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

float worleyBillow(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float nearest = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 cell = vec2(float(x), float(y));
      vec2 point = hash22(i + cell + u_seed * 0.37);
      point = 0.5 + 0.42 * sin(u_time * 0.12 + 6.2831853 * point);
      vec2 delta = cell + point - f;
      nearest = min(nearest, dot(delta, delta));
    }
  }
  return 1.0 - saturate(sqrt(nearest) * 1.22);
}

float fieldEnvelope(vec2 w) {
  float leftSlopeY = 0.44 - (0.32 - w.x) * 0.18;
  float leftX = 1.0 - smoothstep(0.06, 0.38, w.x);
  float leftTop = smoothstep(0.08, 0.28, w.y + (w.x - 0.12) * 0.16);
  float leftFloor = 1.0 - smoothstep(0.60, 0.75, w.y);
  float leftCoreY = exp(-pow((w.y - leftSlopeY) / 0.24, 2.0) * 1.15);
  float leftBank = leftX * leftTop * leftFloor * (0.42 + 0.72 * leftCoreY);

  float rightSlopeY = 0.40 - (w.x - 0.68) * 0.22;
  float rightX = smoothstep(0.62, 0.94, w.x);
  float rightTop = smoothstep(0.05, 0.24, w.y + (0.86 - w.x) * 0.18);
  float rightFloor = 1.0 - smoothstep(0.56, 0.72, w.y);
  float rightCoreY = exp(-pow((w.y - rightSlopeY) / 0.23, 2.0) * 1.15);
  float rightBank = rightX * rightTop * rightFloor * (0.45 + 0.75 * rightCoreY);

  float shelfBand = smoothstep(0.58, 0.73, w.y) * (1.0 - smoothstep(0.84, 0.99, w.y));
  float shelfLeft = 1.0 - smoothstep(0.18, 0.48, w.x);
  float shelfRight = smoothstep(0.52, 0.84, w.x);
  float shelfCenterWhisper = 0.16 * (1.0 - abs(w.x - 0.5) * 2.0);
  float lowerShelf = shelfBand * min(1.0, max(shelfLeft, shelfRight) * 0.86 + shelfCenterWhisper);

  float topBand = smoothstep(0.0, 0.06, w.y) * (1.0 - smoothstep(0.14, 0.27, w.y));
  float topFlanks = max(1.0 - smoothstep(0.10, 0.36, w.x), smoothstep(0.64, 0.90, w.x));
  float cirrus = topBand * topFlanks * 0.58;

  float combined = max(max(leftBank, rightBank), max(lowerShelf, cirrus));
  vec2 valley = vec2((w.x - 0.5) / 0.24, (w.y - 0.43) / 0.235);
  float valleyGate = smoothstep(0.62, 1.24, length(valley));
  return saturate(combined * (0.04 + 0.96 * valleyGate));
}

float horizonEnvelope(vec2 w) {
  float leftRise = 1.0 - smoothstep(0.02, 0.30, w.x);
  float rightRise = smoothstep(0.70, 0.98, w.x);
  float flankRise = max(leftRise, rightRise);

  float deckStart = 0.56 - flankRise * 0.24;
  float deckTop = smoothstep(deckStart - 0.08, deckStart + 0.18, w.y);
  float deckBody = deckTop * (0.86 + 0.24 * smoothstep(0.62, 0.90, w.y));
  float flankTower = flankRise * smoothstep(0.24, 0.46, w.y) * (1.0 - smoothstep(0.78, 0.98, w.y)) * 0.92;
  float highWisp = max(1.0 - smoothstep(0.05, 0.22, w.x), smoothstep(0.78, 0.95, w.x)) *
    (1.0 - smoothstep(0.08, 0.20, w.y)) * 0.34;

  float combined = max(max(deckBody, flankTower), highWisp);
  vec2 valley = vec2((w.x - 0.5) / 0.30, (w.y - 0.37) / 0.25);
  float valleyGate = smoothstep(0.58, 1.18, length(valley));
  return saturate(combined * (0.03 + 0.97 * valleyGate));
}

float cloudDensity(vec2 uv, float aspect) {
  float drift = u_time * 0.015;
  float billow = u_time * 0.006;
  vec2 s = vec2(uv.x * aspect * 1.15 - drift, uv.y * 1.35);

  vec2 q = vec2(
    fbm(s * vec2(1.25, 1.35) + vec2(1.7 + billow * 0.65, 3.1 - billow * 0.35)),
    fbm(s * vec2(1.25, 1.35) + vec2(5.9 - billow * 0.30, 8.3 + billow * 0.55))
  );
  vec2 w = uv + (q - 0.5) * vec2(0.17, 0.13);
  float envelope = u_mode > 0.5 ? horizonEnvelope(w) : fieldEnvelope(w);
  if (envelope < 0.025) return 0.0;

  vec2 warp1 = s + (q - 0.5) * vec2(0.72, 0.54);
  vec2 r = vec2(
    fbm(warp1 * vec2(2.15, 2.25) + vec2(2.3, 4.7 + billow * 0.85)),
    fbm(warp1 * vec2(2.15, 2.25) + vec2(7.1, 1.3 - billow * 0.50))
  );
  vec2 f = warp1 + (r - 0.5) * vec2(0.40, 0.32);

  float body = fbm(f * vec2(2.55, 2.85));
  float largeDomes = worleyBillow(f * vec2(2.0, 2.35) + vec2(6.2, 3.4));
  float fineDomes = worleyBillow(f * vec2(4.2, 4.9) + vec2(3.7, 1.9));
  float erosion = fbm(f * vec2(7.0, 8.4) + vec2(11.1, 4.3));
  float sculpted = body * 0.42 + largeDomes * 0.36 + fineDomes * 0.18 + erosion * 0.04;

  float condensationBase = smoothstep(0.52, 0.66, w.y) * 0.10;
  float raw = envelope * (0.05 + 1.65 * sculpted) - 0.30 - condensationBase * (1.0 - smoothstep(0.64, 0.76, w.y));
  float density = smoothstep(0.0, 0.34, raw);

  vec2 distantPos = vec2(uv.x * aspect * 0.52 - drift * 0.42 + 7.0, uv.y * 0.78 + 2.0);
  float distant = smoothstep(0.56, 0.86, fbm(distantPos * 2.1)) * smoothstep(0.12, 0.34, uv.y) * (1.0 - smoothstep(0.72, 0.94, uv.y));
  float distantGate = smoothstep(0.18, 0.38, abs(uv.x - 0.5));
  density = max(density, distant * distantGate * 0.22);

  return saturate(density);
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float bayer4(vec2 p) {
  vec2 cell = floor(mod(p, 4.0));
  float x = cell.x;
  float y = cell.y;
  float index = y * 4.0 + x;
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
  vec4 l0 = vec4(0.09, 0.36, 0.96, 0.62);
  vec4 l1 = vec4(0.30, 0.55, 0.98, 0.78);
  vec4 l2 = vec4(0.70, 0.83, 1.0, 0.92);
  vec4 l3 = vec4(0.97, 0.98, 1.0, 1.0);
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

vec4 cloudSample(vec2 uv, float aspect) {
  float density = cloudDensity(uv, aspect);
  if (density <= 0.002) return vec4(0.0, 0.35, 0.0, 0.0);

  vec2 sunDir = normalize(vec2((0.5 - uv.x) * 0.5, -1.0));
  float occ = density * 0.42;
  for (int i = 1; i <= 3; i++) {
    float stepLen = 0.016 + float(i) * 0.012;
    occ += cloudDensity(uv + sunDir * stepLen, aspect) * (0.34 - float(i) * 0.055);
  }

  float transmittance = exp(-occ * 1.7);
  float powder = 1.0 - exp(-density * 3.5);
  float baseShade = mix(1.0 - smoothstep(0.40, 0.78, uv.y), 1.0 - smoothstep(0.56, 0.95, uv.y), u_mode);
  float crown = smoothstep(0.45, 0.95, density) * transmittance;
  float light = saturate(0.02 + transmittance * 0.62 + powder * transmittance * 0.30 + crown * 0.26 - baseShade * 0.22);
  vec2 domePos = vec2(uv.x * aspect * 1.15 - u_time * 0.015, uv.y * 1.35) * 5.2;
  float domes = worleyBillow(domePos) * 0.62 + worleyBillow(domePos * 2.1 + vec2(3.1, 1.7)) * 0.38;
  light = saturate(light * (0.62 + 0.78 * domes) + domes * 0.12);
  return vec4(density, light, baseShade, transmittance);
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
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  mat2 rotate45 = mat2(0.70710678, -0.70710678, 0.70710678, 0.70710678);
  vec2 rotated = rotate45 * frag;
  vec2 cell = floor(rotated / u_pitch);
  vec2 cellCenterRot = (cell + 0.5) * u_pitch;
  mat2 unrotate45 = mat2(0.70710678, 0.70710678, -0.70710678, 0.70710678);
  vec2 cellCenter = unrotate45 * cellCenterRot;
  vec2 uv = vec2(cellCenter.x / u_resolution.x, 1.0 - cellCenter.y / u_resolution.y);

  vec4 sampleCloud = cloudSample(uv, aspect);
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

function createProgram(gl: WebGLRenderingContext): {
  readonly program: WebGLProgram;
  readonly vertexShader: WebGLShader;
  readonly fragmentShader: WebGLShader;
} | null {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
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
  return { program, vertexShader, fragmentShader };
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

    let programInfo: ReturnType<typeof createProgram> = null;
    let positionBuffer: WebGLBuffer | null = null;
    let uniforms: {
      resolution: WebGLUniformLocation | null;
      time: WebGLUniformLocation | null;
      seed: WebGLUniformLocation | null;
      mode: WebGLUniformLocation | null;
      dark: WebGLUniformLocation | null;
      pitch: WebGLUniformLocation | null;
    } | null = null;

    const setupWebgl = () => {
      if (!gl) return;
      programInfo = createProgram(gl);
      uniforms = null;
      positionBuffer = null;
      if (!programInfo) return;

      positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      uniforms = {
        resolution: gl.getUniformLocation(programInfo.program, "u_resolution"),
        time: gl.getUniformLocation(programInfo.program, "u_time"),
        seed: gl.getUniformLocation(programInfo.program, "u_seed"),
        mode: gl.getUniformLocation(programInfo.program, "u_mode"),
        dark: gl.getUniformLocation(programInfo.program, "u_dark"),
        pitch: gl.getUniformLocation(programInfo.program, "u_pitch"),
      };
      gl.useProgram(programInfo.program);
      const position = gl.getAttribLocation(programInfo.program, "a_position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    };
    setupWebgl();

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let width = 0;
    let height = 0;
    let cssWidth = 0;
    let raf = 0;
    let isVisible = false;
    let contextLost = false;
    let lastFrame = 0;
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
      gl?.viewport(0, 0, width, height);
    };

    const render = (time: number) => {
      if (width === 0 || height === 0) resize();
      if (gl && programInfo && uniforms && !contextLost) {
        const pitch =
          (cssWidth >= DESKTOP_BREAKPOINT ? DESKTOP_PITCH : MOBILE_PITCH) *
          Math.min(window.devicePixelRatio || 1, MAX_DPR);
        gl.useProgram(programInfo.program);
        gl.uniform2f(uniforms.resolution, width, height);
        gl.uniform1f(uniforms.time, time);
        gl.uniform1f(uniforms.seed, seed);
        gl.uniform1f(uniforms.mode, mode === "horizon" ? 1 : 0);
        gl.uniform1f(uniforms.dark, dark ? 1 : 0);
        gl.uniform1f(uniforms.pitch, pitch);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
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
      if (gl && programInfo) {
        if (positionBuffer) gl.deleteBuffer(positionBuffer);
        gl.deleteProgram(programInfo.program);
        gl.deleteShader(programInfo.vertexShader);
        gl.deleteShader(programInfo.fragmentShader);
      }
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
