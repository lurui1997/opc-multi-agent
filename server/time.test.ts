import assert from "node:assert/strict";
import { test } from "node:test";
import { spanTime } from "../web/src/time.ts";

test("spanTime keeps sub-second and short durations", () => {
  assert.equal(spanTime(250), "250 毫秒");
  assert.equal(spanTime(4200), "4.2 秒");
  assert.equal(spanTime(42000), "42 秒");
  assert.equal(spanTime(125000), "2 分 5 秒");
});

test("spanTime carries rounded seconds into the next minute", () => {
  assert.equal(spanTime(59600), "1 分 0 秒");
  assert.equal(spanTime(119600), "2 分 0 秒");
  assert.equal(spanTime(59500 - 1), "59 秒");
});

test("spanTime shows a dash for negative or non-finite durations", () => {
  assert.equal(spanTime(-5), "—");
  assert.equal(spanTime(NaN), "—");
  assert.equal(spanTime(Infinity), "—");
});
