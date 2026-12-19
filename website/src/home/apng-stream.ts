import { zlibSync } from "fflate";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function u32(value: number): Uint8Array {
  const result = new Uint8Array(4);
  new DataView(result.buffer).setUint32(0, value, false);
  return result;
}

function u16(value: number): Uint8Array {
  const result = new Uint8Array(2);
  new DataView(result.buffer).setUint16(0, value, false);
  return result;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const crcInput = concat([typeBytes, data]);
  return concat([u32(data.length), typeBytes, data, u32(crc32(crcInput))]);
}

function frameControl(
  sequence: number,
  width: number,
  height: number,
  delayMs: number,
): Uint8Array {
  return concat([
    u32(sequence),
    u32(width),
    u32(height),
    u32(0),
    u32(0),
    u16(delayMs),
    u16(1000),
    new Uint8Array([0, 0]),
  ]);
}

export class ApngStreamEncoder {
  readonly header: Uint8Array;
  private sequence = 0;

  constructor(
    private readonly width: number,
    private readonly height: number,
    frameCount: number,
    private readonly delayMs: number,
  ) {
    const ihdr = concat([
      u32(width),
      u32(height),
      new Uint8Array([8, 6, 0, 0, 0]),
    ]);
    this.header = concat([
      PNG_SIGNATURE,
      chunk("IHDR", ihdr),
      chunk("acTL", concat([u32(frameCount), u32(0)])),
    ]);
  }

  encodeFrame(data: Uint8ClampedArray, index: number): Uint8Array {
    const stride = this.width * 4;
    const filtered = new Uint8Array((stride + 1) * this.height);
    for (let row = 0; row < this.height; row += 1) {
      const sourceStart = row * stride;
      const targetStart = row * (stride + 1);
      filtered[targetStart] = 0;
      filtered.set(data.subarray(sourceStart, sourceStart + stride), targetStart + 1);
    }
    const compressed = zlibSync(filtered, { level: 6 });
    const control = chunk(
      "fcTL",
      frameControl(this.sequence, this.width, this.height, this.delayMs),
    );
    this.sequence += 1;
    if (index === 0) return concat([control, chunk("IDAT", compressed)]);
    const frameData = concat([u32(this.sequence), compressed]);
    this.sequence += 1;
    return concat([control, chunk("fdAT", frameData)]);
  }

  end(): Uint8Array {
    return chunk("IEND", new Uint8Array());
  }
}
