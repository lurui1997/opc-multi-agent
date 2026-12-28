import assert from "node:assert/strict";
import { test } from "node:test";
import { dayKey, gradeOf, maskKey, pct, yuan } from "../shared/format.ts";

test("yuan formats cents as yuan with two decimals and thousands separators", () => {
  assert.equal(yuan(0), "¥0.00");
  assert.equal(yuan(5), "¥0.05");
  assert.equal(yuan(123456), "¥1,234.56");
  assert.equal(yuan(123456789), "¥1,234,567.89");
});

test("yuan puts the minus sign before the currency symbol", () => {
  assert.equal(yuan(-5), "-¥0.05");
  assert.equal(yuan(-150), "-¥1.50");
});

test("pct returns a rounded percentage and 0 when the budget is not positive", () => {
  assert.equal(pct(1, 3), 33);
  assert.equal(pct(2, 3), 67);
  assert.equal(pct(5, 0), 0);
  assert.equal(pct(5, -1), 0);
});

test("gradeOf maps confidence to act, confirm or escalate at the thresholds", () => {
  assert.equal(gradeOf(80), "act");
  assert.equal(gradeOf(79), "confirm");
  assert.equal(gradeOf(60), "confirm");
  assert.equal(gradeOf(59), "escalate");
});

test("dayKey uses the local calendar date with zero padding", () => {
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
  assert.equal(dayKey(new Date(2026, 11, 28, 0, 0)), "2026-12-28");
});

test("maskKey hides short keys and keeps only the edges of longer keys", () => {
  assert.equal(maskKey(""), "");
  assert.equal(maskKey("short"), "已保存");
  assert.equal(maskKey("12345678"), "已保存");
  assert.equal(maskKey("sk-1234567890"), "sk-····90");
});

test("yuan shows a dash for non-finite cents", () => {
  assert.equal(yuan(Number.NaN), "—");
  assert.equal(yuan(Number.POSITIVE_INFINITY), "—");
  assert.equal(yuan(123456), "¥1,234.56");
});

test("pct returns 0 for non-finite spent or budget", () => {
  assert.equal(pct(Number.NaN, 10), 0);
  assert.equal(pct(5, Number.NaN), 0);
  assert.equal(pct(50, 100), 50);
});
