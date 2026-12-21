import { SIZE, type Piece } from "./feature-art";
import { mesh } from "./feature-geometry";
import { pose, type FeatureName } from "./feature-scenes";

const vertex = `
attribute vec3 point;
attribute vec2 textureUV, progress;
uniform vec2 center;
uniform vec3 rotation, translation;
uniform float height;
varying vec2 uv;
varying float along;
mat2 turn(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}
void main() {
  vec3 p = point;
  p.y += (1. - height) * progress.y;
  p.yz = turn(rotation.x) * p.yz;
  p.xz = turn(rotation.y) * p.xz;
  p.xy = turn(rotation.z) * p.xy;
  p += translation;
  float w = 1. - (p.z - point.z) / 900.;
  gl_Position = vec4((center - 256. + p.xy) * vec2(1.,-1.) / 256., 0., w);
  uv = textureUV;
  along = progress.x;
}
`;

const fragment = `
precision highp float;
uniform sampler2D artwork;
uniform float opacity, reveal;
varying vec2 uv;
varying float along;
void main() {
  float edge = reveal * 1.08;
  gl_FragColor = texture2D(artwork, uv) * opacity * (1. - smoothstep(edge - .08, edge, along));
}
`;

export function createRenderer() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < SIZE * 5) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const center = gl.getUniformLocation(program, "center");
  const rotation = gl.getUniformLocation(program, "rotation");
  const translation = gl.getUniformLocation(program, "translation");
  const opacity = gl.getUniformLocation(program, "opacity");
  const height = gl.getUniformLocation(program, "height");
  const reveal = gl.getUniformLocation(program, "reveal");
  const attributes = (["point", "textureUV", "progress"] as const).map(name => gl.getAttribLocation(program, name));
  for (const index of attributes) gl.enableVertexAttribArray(index);

  function upload(name: FeatureName, parts: Piece[]) {
    if (!gl) return;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE*5, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const vertices: number[] = [];
    const indices: number[] = [];
    const ranges = parts.map((part, i) => {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i*SIZE, gl.RGBA, gl.UNSIGNED_BYTE, part.pixels);
      const geometry = mesh(part, i);
      const offset = vertices.length / 7;
      const first = indices.length * 2;
      vertices.push(...geometry.vertices);
      indices.push(...geometry.indices.map(index => index + offset));
      return { first, count: geometry.indices.length, center: geometry.center };
    });
    const positions = gl.createBuffer();
    const elements = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return {
      render(t: number) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindBuffer(gl.ARRAY_BUFFER, positions);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
        gl.vertexAttribPointer(attributes[0], 3, gl.FLOAT, false, 28, 0);
        gl.vertexAttribPointer(attributes[1], 2, gl.FLOAT, false, 28, 12);
        gl.vertexAttribPointer(attributes[2], 2, gl.FLOAT, false, 28, 20);
        ranges.forEach((range, i) => {
          const movement = pose(name, i, t);
          if (movement.opacity === 0) return;
          gl.uniform2fv(center, range.center);
          gl.uniform3fv(rotation, movement.rotation ?? [0,0,0]);
          gl.uniform3fv(translation, movement.position ?? [0,0,0]);
          gl.uniform1f(opacity, movement.opacity ?? 1);
          gl.uniform1f(height, movement.height ?? 1);
          gl.uniform1f(reveal, movement.reveal ?? 1);
          gl.drawElements(gl.TRIANGLES, range.count, gl.UNSIGNED_SHORT, range.first);
        });
        return canvas;
      },
      dispose() {
        gl.deleteTexture(texture);
        gl.deleteBuffer(positions);
        gl.deleteBuffer(elements);
      },
    };
  }
  return { upload, lost: () => gl.isContextLost() };
}
