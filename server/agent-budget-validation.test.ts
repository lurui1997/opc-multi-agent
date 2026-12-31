import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";
import { HttpError } from "./errors.ts";

test("rejects invalid agent budget updates without changing state", () => {
  const session = new Session();
  const id = session.snapshot().agents[0].id;
  const before = structuredClone(session.snapshot());
  for (const value of [-1, NaN, Infinity, -Infinity, "100", null, {}, true]) {
    assert.throws(
      () => session.updateAgent(id, { title: "Changed", budgetCents: value as number }),
      (error: unknown) => error instanceof HttpError && error.status === 400,
    );
  }
  assert.deepEqual(session.snapshot(), before);
});

test("stores rounded positive budgets and allows a zero budget", () => {
  const session = new Session();
  const agent = session.snapshot().agents[0];
  const budget = () => session.snapshot().agents.find((item) => item.id === agent.id)!.budgetCents;
  session.updateAgent(agent.id, { budgetCents: 1234.6 });
  assert.equal(budget(), 1235);
  session.updateAgent(agent.id, { title: "Updated" });
  assert.equal(budget(), 1235);
  session.updateAgent(agent.id, { budgetCents: 0 });
  assert.equal(budget(), 0);
});
