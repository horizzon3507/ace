export type AcePoseId = "ass" | "fro";
export type Pt = readonly [number, number];
export type Poly = readonly Pt[];

const TAU = Math.PI * 2;
const U0 = 0.3242;
const RU = 0.1282;
const HH = 0.2781;
const R2 = RU * 0.55;

const POSE: Record<AcePoseId, readonly [number, number, number]> = {
  ass: [0.3794, 0.5258, -0.6234],
  fro: [0.3, 0.24, -0.18],
};

const CENTER = 50;
const SPHERE_R = 44;

export const cap = (ru: number, hh: number, phi = 0, dv = 0, n = 12): Poly[] => {
  const rv = Math.min(ru, hh);
  const p: Pt[] = [];
  for (let j = 0; j <= n; j += 1) { const t = (Math.PI * j) / n; p.push([ru * Math.cos(t), -(hh - rv) - rv * Math.sin(t)]); }
  for (let j = 0; j <= n; j += 1) { const t = (Math.PI * j) / n; p.push([-ru * Math.cos(t), (hh - rv) + rv * Math.sin(t)]); }
  const c = Math.cos(phi); const s = Math.sin(phi);
  return [p.map(([u, v]): Pt => [u * c - v * s, dv + u * s + v * c])];
};

export const stk = (pts: readonly Pt[], r = R2, n = 12): Poly[] => {
  const o: Poly[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    for (let j = 0; j <= n; j += 1) {
      const f = j / n;
      const cu = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * f;
      const cv = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * f;
      o.push(Array.from({ length: 10 }, (_, k): Pt => [cu + r * Math.cos((TAU * k) / 10), cv + r * Math.sin((TAU * k) / 10)]));
    }
  }
  return o;
};

export function aceEyePaths(
  eyes: readonly [readonly Poly[], readonly Poly[]],
  poseId: AcePoseId,
  g: readonly [number, number],
  q = 1,
  yaw = 0,
): string[] {
  const pose = POSE[poseId];
  const a = pose[0] + yaw + g[0] * 0.45;
  const b = pose[1] - g[1] * 0.4;
  const c = pose[2];
  const ca = Math.cos(a), sa = Math.sin(a);
  const cb = Math.cos(b), sb = Math.sin(b);
  const cc = Math.cos(c), sc = Math.sin(c);
  const paths: string[] = [];
  for (let eyeIndex = 0; eyeIndex < 2; eyeIndex += 1) {
    const s = eyeIndex === 0 ? -1 : 1;
    for (const poly of eyes[eyeIndex]!) {
      let d = "";
      let n = 0;
      for (const [du, dv] of poly) {
        const u = s * U0 + du;
        const v = dv * q;
        let x = Math.sin(u) * Math.cos(v);
        let y = Math.sin(v);
        let z = Math.cos(u) * Math.cos(v);
        let t = x * cc - y * sc; y = x * sc + y * cc; x = t;
        t = x * ca + z * sa; z = -x * sa + z * ca; x = t;
        t = y * cb - z * sb; z = y * sb + z * cb; y = t;
        if (z < 0.02) continue;
        const px = CENTER + SPHERE_R * x;
        const py = CENTER + SPHERE_R * y;
        d += n === 0 ? `M${px.toFixed(2)} ${py.toFixed(2)}` : `L${px.toFixed(2)} ${py.toFixed(2)}`;
        n += 1;
      }
      if (n > 2) paths.push(`${d}Z`);
    }
  }
  return paths;
}

const NORMAL_EYES = cap(RU, HH);

export function aceStaticEyePaths(q: number): string[] {
  return aceEyePaths([NORMAL_EYES, NORMAL_EYES], "ass", [0, 0], q);
}
