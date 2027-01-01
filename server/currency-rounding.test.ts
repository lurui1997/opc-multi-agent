import assert from "node:assert/strict";
import { test } from "node:test";
import { yuan } from "../shared/format.ts";

test("currency rounds positive and negative fractional cents symmetrically", () => {
  assert.equal(yuan(1.5), "¥0.02");
  assert.equal(yuan(-1.5), "-¥0.02");
  assert.equal(yuan(-149.5), "-¥1.50");
});

test("currency does not display negative zero", () => {
  for (const value of [-0, -0.4, 0, 0.4]) assert.equal(yuan(value), "¥0.00");
  assert.equal(yuan(-0.5), "-¥0.01");
});
