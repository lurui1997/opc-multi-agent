import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";
import { HttpError } from "./errors.ts";
import type { TaskStatus, ToolPolicy } from "../shared/types.ts";

const badRequest = (error: unknown) => error instanceof HttpError && error.status === 400;

test("rejects unknown task statuses and tool policies without changing state", () => {
  const session = new Session();
  const task = session.createTask({ title: "Validation test" }).tasks[0];
  const tool = session.snapshot().tools[0];
  const before = structuredClone(session.snapshot());
  for (const value of [undefined, null, "", "unknown", 1, {}]) {
    assert.throws(() => session.moveTask(task.id, value as TaskStatus), badRequest);
    assert.throws(() => session.setToolPolicy(tool.id, value as ToolPolicy), badRequest);
  }
  assert.deepEqual(session.snapshot(), before);
  for (const status of ["inbox", "review", "blocked", "done"] as const) {
    assert.equal(session.moveTask(task.id, status).tasks.find((t) => t.id === task.id)?.status, status);
  }
  for (const policy of ["allow", "ask", "off"] as const) {
    assert.equal(session.setToolPolicy(tool.id, policy).tools.find((t) => t.id === tool.id)?.policy, policy);
  }
});
