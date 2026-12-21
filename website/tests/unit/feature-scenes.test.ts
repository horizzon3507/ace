import assert from "node:assert/strict";
import test from "node:test";
import { duration, pose, type FeatureName } from "../../src/home/feature-scenes";

test("bars rise from the shortest to the tallest despite back-to-front drawing", () => {
  const active = (t: number) => [4, 3, 2].filter(i => pose("charts", i, t).height! > 0);
  assert.deepEqual(active(.4), [4]);
  assert.deepEqual(active(.64), [4, 3]);
  assert.deepEqual(active(.88), [4, 3, 2]);
});

test("role cards line up and stack at their source coordinates", () => {
  const row = [1, 2, 3].map(i => pose("roles", i, .78));
  assert.ok(row.every(p => p.opacity === 1));
  assert.ok(row[2].position![0] - row[0].position![0] > 450);
  assert.ok(row.every(p => p.position![2] < 0));
});

test("code assembles in pieces and the star moves independently", () => {
  const count = (t: number) => [1, 2, 3].filter(i => pose("code", i, t).opacity! > 0).length;
  assert.deepEqual([.35, .6, .9].map(count), [1, 2, 3]);
  assert.equal(pose("chat", 4, .1).opacity, 0);
  assert.notDeepEqual(pose("chat", 4, .5).position, pose("chat", 4, .9).position);
});

test("every part lands exactly on its original texture before the animation ends", () => {
  const counts = { chat: 5, code: 4, charts: 5, moderation: 2, emoji: 4, roles: 4 };
  for (const name of Object.keys(counts) as FeatureName[]) {
    for (let i = 0; i < counts[name]; i++) {
      const part = pose(name, i, duration[name]);
      for (const value of [...part.position ?? [], ...part.rotation ?? []]) {
        assert.ok(Math.abs(value) < 1e-8, name);
      }
      assert.equal(part.opacity ?? 1, 1);
      assert.equal(part.height ?? 1, 1);
      assert.equal(part.reveal ?? 1, 1);
    }
  }
});
