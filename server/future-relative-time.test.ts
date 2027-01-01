import assert from "node:assert/strict";
import { test } from "node:test";
import { relTime } from "../web/src/time.ts";

test("relTime describes future and past timestamps symmetrically", () => {
  const original = Date.now;
  const now = Date.parse("2027-01-01T00:00:00Z");
  Date.now = () => now;
  try {
    const at = (minutes: number) => new Date(now + minutes * 60000).toISOString();
    assert.equal(relTime(at(0.2)), "刚刚");
    assert.equal(relTime(at(-0.2)), "刚刚");
    assert.equal(relTime(at(5)), "5 分钟后");
    assert.equal(relTime(at(120)), "2 小时后");
    assert.equal(relTime(at(3 * 1440)), "3 天后");
    assert.equal(relTime(at(-5)), "5 分钟前");
    assert.equal(relTime(at(-120)), "2 小时前");
    assert.equal(relTime(at(-3 * 1440)), "3 天前");
  } finally {
    Date.now = original;
  }
});
