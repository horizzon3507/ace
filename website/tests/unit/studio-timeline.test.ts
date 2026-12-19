import assert from "node:assert/strict";
import test from "node:test";
import {
  drawTimelineFrame,
  exportDimensions,
  sampleKeyframes,
  timelineFrameCount,
  type Keyframe,
} from "../../src/home/studio-timeline";

Object.defineProperty(globalThis, "Path2D", {
  configurable: true,
  value: class Path2DMock {
    constructor(readonly d: string) {}
  },
});

const frames: readonly Keyframe[] = [
  { id: 1, t: 0, expr: "normal", gx: 0, gy: 0 },
  { id: 2, t: 2, expr: "feliz", gx: 1, gy: -1 },
];

test("samples empty, boundary, interpolated, and final keyframes", () => {
  assert.deepEqual(sampleKeyframes([], 1), { expr: "normal", gx: 0, gy: 0 });
  assert.deepEqual(sampleKeyframes(frames, -1), { expr: "normal", gx: 0, gy: 0 });
  assert.deepEqual(sampleKeyframes(frames, 1), { expr: "normal", gx: 0.5, gy: -0.5 });
  assert.deepEqual(sampleKeyframes(frames, 2), { expr: "feliz", gx: 1, gy: -1 });
  assert.deepEqual(sampleKeyframes(frames, 20), { expr: "feliz", gx: 1, gy: -1 });
});

test("uses the last keyframe at a duplicate timestamp", () => {
  const duplicate: readonly Keyframe[] = [
    { id: 1, t: 1, expr: "normal", gx: 0, gy: 0 },
    { id: 2, t: 1, expr: "triste", gx: 0.25, gy: 0.5 },
  ];
  assert.deepEqual(sampleKeyframes(duplicate, 1), {
    expr: "triste",
    gx: 0.25,
    gy: 0.5,
  });
});

test("characterizes the maximum duration and 3x horizontal format without allocating frames", () => {
  assert.equal(timelineFrameCount(30, 12), 360);
  assert.equal(timelineFrameCount(0, 12), 1);
  assert.deepEqual(exportDimensions(1920, 1080, 3), {
    width: 5760,
    height: 3240,
  });
  const rawBytes = 5760 * 3240 * 4 * 360;
  assert.equal(rawBytes, 26_873_856_000);
  assert.throws(() => exportDimensions(1920, 1080, 0), /inválidas/);
});

function mockContext(width: number, height: number) {
  const calls: Array<readonly [string, ...unknown[]]> = [];
  const context = {
    canvas: { width, height },
    fillStyle: "",
    save: () => calls.push(["save"]),
    restore: () => calls.push(["restore"]),
    translate: (...args: unknown[]) => calls.push(["translate", ...args]),
    scale: (...args: unknown[]) => calls.push(["scale", ...args]),
    beginPath: () => calls.push(["beginPath"]),
    arc: (...args: unknown[]) => calls.push(["arc", ...args]),
    fill: (...args: unknown[]) => calls.push(["fill", ...args]),
    fillRect: (...args: unknown[]) => calls.push(["fillRect", ...args]),
    clearRect: (...args: unknown[]) => calls.push(["clearRect", ...args]),
  };
  return { context, calls };
}

test("renders the extreme format centered with a background", () => {
  const { context, calls } = mockContext(5760, 3240);
  drawTimelineFrame(context as unknown as CanvasRenderingContext2D, 0, {
    keyframes: frames,
    color: "#1458ea",
    pose: "ass",
    background: "#171717",
  });
  assert.deepEqual(calls[0], ["fillRect", 0, 0, 5760, 3240]);
  assert.deepEqual(calls.find((call) => call[0] === "translate"), ["translate", 1260, 0]);
  assert.deepEqual(calls.find((call) => call[0] === "scale"), ["scale", 32.4, 32.4]);
  assert.ok(calls.some((call) => call[0] === "fill" && call.length > 1));
});

test("clears transparent frames instead of painting a background", () => {
  const { context, calls } = mockContext(384, 384);
  drawTimelineFrame(context as unknown as CanvasRenderingContext2D, 0, {
    keyframes: frames,
    color: "#1458ea",
    pose: "fro",
    background: null,
  });
  assert.deepEqual(calls[0], ["clearRect", 0, 0, 384, 384]);
  assert.equal(calls.find((call) => call[0] === "fillRect"), undefined);
});
