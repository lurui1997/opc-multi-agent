import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";
import { HttpError } from "./errors.ts";

const badRequest = (error: unknown) => error instanceof HttpError && error.status === 400;

test("rejects unknown task priorities when creating tasks", () => {
  const session = new Session();
  const before = session.snapshot().tasks.length;
  for (const priority of ["urgent", "", "HIGH", 1, {}, []]) {
    assert.throws(
      () => session.createTask({ title: "priority test", priority: priority as "high" }),
      badRequest,
      JSON.stringify(priority),
    );
  }
  assert.equal(session.snapshot().tasks.length, before);
});

test("keeps supported priorities and defaults to normal", () => {
  const session = new Session();
  for (const priority of ["low", "normal", "high"] as const) {
    assert.equal(session.createTask({ title: "p " + priority, priority }).tasks[0].priority, priority);
  }
  assert.equal(session.createTask({ title: "default" }).tasks[0].priority, "normal");
});
