import type { FeatureName } from "./feature-scenes";

export const SIZE = 512;
export type Bounds = [number, number, number, number];
export type Surface = "base" | "card" | "column" | "mark";
export interface Piece {
  surface: Surface;
  bounds: Bounds;
  pixels: HTMLCanvasElement;
}

function layer() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}

// @preserve Coordinates here refer to the original WebP, including the bevels and shadows.
type Mark = [Bounds, string, number];
const marks: Record<Exclude<FeatureName, "roles" | "charts">, Mark[]> = {
  chat: [
    [[201, 264, 52, 54], "M226 289l1 0", 47],
    [[257, 251, 52, 54], "M282 276l1 0", 47],
    [[312, 239, 52, 54], "M337 264l1 0", 47],
  ],
  moderation: [
    [[184, 192, 168, 145], "M215 272L251 303L321 226", 51],
  ],
  emoji: [
    [[149, 172, 102, 88], "M171 234C177 198 216 195 228 226", 34],
    [[256, 165, 102, 84], "M278 219C285 185 324 181 334 212", 34],
    [[185, 239, 140, 86], "M209 278C229 312 289 300 303 265", 33],
  ],
  code: [
    [[170, 180, 86, 100], "M214 203L195 236L233 256", 36],
    [[246, 150, 44, 138], "M268 176L268 265", 36],
    [[278, 164, 88, 100], "M302 187L341 206L322 239", 36],
  ],
};

// @preserve Separate the relief from the glass. Only the covered surface needs estimating.
// @preserve Split the sampled color into two layers whose source-over composite is the original.
function relief(base: CanvasRenderingContext2D, [bounds, path, thickness]: Mark): Piece {
  const [left, top, w, h] = bounds;
  const piece = layer();
  piece.lineCap = piece.lineJoin = "round";
  piece.lineWidth = thickness;
  piece.stroke(new Path2D(path));
  const mask = piece.getImageData(left, top, w, h);
  const glass = base.getImageData(left, top, w, h);
  const front = piece.createImageData(w, h);
  const inside = (i: number) => i >= 4*w && i < 4*w*(h-1)
    && i % (4*w) > 0 && i % (4*w) < 4*(w-1) && mask.data[i + 3] > 0;
  const rgb = glass.data.slice();
  for (let i = 0; i < glass.data.length; i += 4) {
    if (!inside(i)) continue;
    let l = i, r = i, u = i, d = i;
    while (inside(l)) l -= 4;
    while (inside(r)) r += 4;
    while (inside(u)) u -= 4 * w;
    while (inside(d)) d += 4 * w;
    const span = (r - l) / 4;
    const height = (d - u) / (4 * w);
    const weight = height ** 2 / (height ** 2 + span ** 2);
    for (let c = 0; c < 3; c++) {
      const px = glass.data;
      const horizontal = (px[l+c] * (r-i) + px[r+c] * (i-l)) / (r-l);
      const vertical = (px[u+c] * (d-i) + px[d+c] * (i-u)) / (d-u);
      rgb[i+c] = horizontal * weight + vertical * (1 - weight);
    }
  }
  for (let i = 0; i < glass.data.length; i += 4) {
    if (!inside(i)) continue;
    const surface = rgb.subarray(i, i + 3);
    let alpha = 0;
    for (let c = 0; c < 3; c++) {
      const diff = glass.data[i+c] - surface[c];
      alpha = Math.max(alpha, Math.abs(diff) / Math.max(1, diff > 0 ? 255 - surface[c] : surface[c]));
    }
    alpha = Math.min(1, alpha * 1.45);
    if (alpha === 0) continue;
    for (let c = 0; c < 3; c++) {
      front.data[i+c] = surface[c] + (glass.data[i+c] - surface[c]) / alpha;
      glass.data[i+c] = surface[c];
    }
    front.data[i+3] = Math.round(alpha * 255);
  }
  base.putImageData(glass, left, top);
  piece.putImageData(front, left, top);
  return { surface: "mark", bounds, pixels: piece.canvas };
}

function cut(image: HTMLImageElement, path: string) {
  const part = layer();
  part.save();
  part.clip(new Path2D(path));
  part.drawImage(image, 0, 0);
  part.restore();
  return part;
}

const cards = [
  "M96 286V163Q96 140 120 133L314 85Q355 79 360 118L360 210L123 309Q96 306 96 286Z",
  "M124 310V204Q124 174 154 166L357 117Q400 111 400 155L398 247L156 343Q124 342 124 310Z",
  "M156 345V247Q156 214 187 205L395 155Q441 150 440 195V292Q440 320 411 331L201 382Q156 389 156 345Z",
];

function partition(image: HTMLImageElement, paths: string[], bars = false) {
  const source = layer();
  source.drawImage(image, 0, 0);
  const original = source.getImageData(0, 0, SIZE, SIZE);
  const owner = new Uint8Array(SIZE * SIZE);
  const mask = layer();
  paths.forEach((path, index) => {
    mask.clearRect(0, 0, SIZE, SIZE);
    const contour = new Path2D(path);
    mask.fill(contour);
    if (bars) {
      mask.lineWidth = 4;
      mask.stroke(contour);
    }
    const alpha = mask.getImageData(0, 0, SIZE, SIZE).data;
    for (let j = 0; j < owner.length; j++) {
      if (alpha[j * 4 + 3] < 128) continue;
      if (bars && owner[j] && !mask.isPointInPath(contour, j % SIZE, Math.floor(j / SIZE))) continue;
      owner[j] = index + 1;
    }
  });
  // @preserve Assign every visible texel once, including the antialiased silhouette.
  // @preserve Keep the supplied underpainting only where another solid covers it.
  return (index: number, ctx: CanvasRenderingContext2D) => {
    const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
    const out = new Uint32Array(pixels.data.buffer);
    const src = new Uint32Array(original.data.buffer);
    for (let j = 0; j < owner.length; j++) {
      if (owner[j] === index) out[j] = src[j];
      else if (owner[j] < index || original.data[j*4+3] < 230) out[j] = 0;
    }
    ctx.putImageData(pixels, 0, 0);
    return ctx.canvas;
  };
}

function roles(image: HTMLImageElement): Piece[] {
  const front = cut(image, cards[2]);
  const assign = partition(image, cards);
  const result: Piece[] = [{ surface: "base", bounds: [0, 0, SIZE, SIZE], pixels: assign(0, layer()) }];
  for (let i = 0; i < 3; i++) {
    const part = layer();
    const x = [96, 124, 156][i];
    const y = [86, 117, 155][i];
    if (i < 2) {
      part.drawImage(front.canvas, 156, 155, 284, 229, x, y, 264 + i * 12, 224);
    }
    result.push({ surface: "card", bounds: [x-3, y-4, 293, 236], pixels: assign(i+1, part) });
  }
  return result;
}

const columns: [Bounds, string][] = [
  [[116, 227, 92, 124], "M121 318V265Q121 249 131 244L159 234Q167 231 175 235L196 245Q205 249 205 261V321Q205 332 196 335L166 344Q158 346 151 342L127 331Q121 328 121 318Z"],
  [[187, 171, 96, 161], "M192 307V207Q192 193 203 189L231 179Q240 176 247 180L270 192Q278 195 278 206V304Q278 315 269 317L236 326Q228 328 221 324L198 313Z"],
  [[260, 109, 99, 205], "M265 289V148Q265 132 277 128L306 117Q314 114 321 118L346 130Q355 133 355 147V283Q355 296 345 299L312 309Q304 311 296 307L272 296Z"],
];

function charts(image: HTMLImageElement): Piece[] {
  const base = layer();
  const assign = partition(image, columns.map(([, path]) => path).reverse(), true);
  // @preserve Sample both sides of the exposed plinth, continuing its top behind the bars.
  const sample = layer();
  sample.drawImage(image, 0, 0);
  const color = (x: number, y: number) => {
    const [r, g, b] = sample.getImageData(x, y, 1, 1).data;
    return `rgb(${r} ${g} ${b})`;
  };
  const top = base.createRadialGradient(225, 313, 5, 225, 313, 145);
  top.addColorStop(0, color(209, 332));
  top.addColorStop(.58, color(187, 352));
  top.addColorStop(1, color(100, 312));
  base.fillStyle = top;
  base.fill(new Path2D("M93 298L211 232Q239 218 267 229L384 284V361H93Z"));
  const platform = assign(0, base);
  const shadows = layer();
  shadows.drawImage(platform, 0, 0);
  // @preserve The original contact shadows travel with the growing bars.
  const topFace = new Path2D("M83 309L215 237Q238 227 268 235L390 293Q405 304 391 315L259 380Q231 392 205 381L88 326Q76 320 83 309Z");
  shadows.globalCompositeOperation = "destination-in";
  shadows.fill(topFace);
  base.save();
  base.globalCompositeOperation = "source-atop";
  const clearGlass = base.createRadialGradient(238, 305, 15, 238, 305, 158);
  clearGlass.addColorStop(0, color(185, 361));
  clearGlass.addColorStop(.8, color(93, 317));
  clearGlass.addColorStop(1, color(89, 314));
  base.fillStyle = clearGlass;
  base.fill(topFace);
  base.restore();
  const result: Piece[] = [
    { surface: "base", bounds: [0, 0, SIZE, SIZE], pixels: platform },
    { surface: "base", bounds: [76, 225, 330, 170], pixels: shadows.canvas },
  ];
  for (let i = columns.length - 1; i >= 0; i--) {
    const [bounds, path] = columns[i];
    const part = layer();
    if (i > 0) {
      part.clip(new Path2D(path));
      part.drawImage(image, bounds[0]+21, bounds[1]+46, 3, bounds[3]-67,
        bounds[0], bounds[1]+46, 24, bounds[3]-46);
    }
    result.push({ surface: "column", bounds, pixels: assign(3-i, part) });
  }
  return result;
}

export function badgeParts(image: HTMLImageElement, name: FeatureName): Piece[] {
  if (name === "roles") return roles(image);
  if (name === "charts") return charts(image);
  const base = layer();
  base.drawImage(image, 0, 0);
  const pieces = marks[name].map(mark => relief(base, mark));
  if (name === "chat") {
    const path = "M350 149L398 101L446 149L398 197Z";
    base.globalCompositeOperation = "destination-out";
    base.fill(new Path2D(path));
    pieces.push({ surface: "mark", bounds: [350,101,96,96], pixels: cut(image, path).canvas });
  }
  return [{ surface: "base", bounds: [0, 0, SIZE, SIZE], pixels: base.canvas }, ...pieces];
}
