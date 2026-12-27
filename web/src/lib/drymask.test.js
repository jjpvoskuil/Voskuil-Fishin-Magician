import test from "node:test";
import assert from "node:assert/strict";
import { dryMask } from "./drymask.js";

test("#106 dry lake bottom at today's level", () => {
  const meta = { offset: 440, scale: 2 };
  const px = (e, inLake = true) => [inLake ? Math.round((e - meta.offset) * meta.scale) : 0, 0, 0, inLake ? 255 : 0];
  const src = { width: 4, height: 1, data: Uint8ClampedArray.from([...px(480), ...px(495), ...px(510), ...px(530, false)]) };
  const m = dryMask(src, meta, 492.8);
  assert.equal(m.dry, 2);
  assert.equal(m.data[3], 0); assert.ok(m.data[7] > 0); assert.ok(m.data[11] > 0); assert.equal(m.data[15], 0);
  assert.equal(dryMask(src, meta, 515).dry, 0);
});
