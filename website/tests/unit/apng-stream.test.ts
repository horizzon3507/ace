import assert from "node:assert/strict";
import test from "node:test";
import { unzlibSync } from "fflate";
import { ApngStreamEncoder } from "../../src/home/apng-stream";

function readChunks(data: Uint8Array) {
  const chunks: Array<{ type: string; data: Uint8Array }> = [];
  let offset = 8;
  while (offset < data.length) {
    const view = new DataView(data.buffer, data.byteOffset + offset);
    const length = view.getUint32(0, false);
    const type = new TextDecoder().decode(data.subarray(offset + 4, offset + 8));
    chunks.push({ type, data: data.subarray(offset + 8, offset + 8 + length) });
    offset += length + 12;
  }
  return chunks;
}

function view(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

test("writes an incremental APNG that an independent zlib reader can decode", () => {
  const encoder = new ApngStreamEncoder(2, 1, 2, 83);
  const first = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128]);
  const second = new Uint8ClampedArray([0, 0, 255, 255, 255, 255, 255, 0]);
  const output = new Uint8Array([
    ...encoder.header,
    ...encoder.encodeFrame(first, 0),
    ...encoder.encodeFrame(second, 1),
    ...encoder.end(),
  ]);
  assert.deepEqual([...output.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = readChunks(output);
  assert.deepEqual(chunks.map((chunk) => chunk.type), [
    "IHDR", "acTL", "fcTL", "IDAT", "fcTL", "fdAT", "IEND",
  ]);
  assert.equal(view(chunks[1]!.data).getUint32(0, false), 2);
  assert.equal(view(chunks[2]!.data).getUint32(0, false), 0);
  assert.equal(view(chunks[2]!.data).getUint16(20, false), 83);
  assert.equal(view(chunks[4]!.data).getUint32(0, false), 1);
  assert.equal(view(chunks[5]!.data).getUint32(0, false), 2);
  assert.deepEqual([...unzlibSync(chunks[3]!.data)], [0, ...first]);
  assert.deepEqual([...unzlibSync(chunks[5]!.data.subarray(4))], [0, ...second]);
});
