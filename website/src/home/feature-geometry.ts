import { SIZE, type Piece } from "./feature-art";

// @preserve Reconstruct the visible faces in camera space. The UVs stay registered to
// @preserve the original illustration, including the lit edges of each solid.
export function mesh(piece: Piece, slot: number) {
  const { surface, bounds: [x, y, w, h] } = piece;
  const steps = surface === "base" ? 1 : 28;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= steps; row++) {
    for (let col = 0; col <= steps; col++) {
      const u = col / steps;
      const v = row / steps;
      let depth = 0;
      let extension = 0;
      if (surface === "card") {
        depth = (0.5 - u) * 84 + (v - .5) * 18 - Math.max(0, 1-u*14) * 24;
      } else if (surface === "column") {
        depth = 40 - Math.abs(u - .39) * 60 - Math.max(0, 30 - v*h) * 2;
        extension = Math.min(h-42, (1-v)*h);
      } else if (surface === "mark") {
        depth = 10 * Math.sqrt(Math.max(0, 1 - (2*u-1)**2 - (2*v-1)**2));
      }
      vertices.push((u-.5)*w, (v-.5)*h, depth, (x+u*w)/SIZE, (y+v*h+slot*SIZE)/(SIZE*5), u, extension);
      if (row && col) {
        const n = row * (steps+1) + col;
        indices.push(n-steps-2, n-1, n, n-steps-2, n, n-steps-1);
      }
    }
  }
  return { vertices, indices, center: [x+w/2, y+h/2] };
}
