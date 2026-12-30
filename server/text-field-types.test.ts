import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";
import { HttpError } from "./errors.ts";

const badRequest = (error: unknown) => error instanceof HttpError && error.status === 400;

test("rejects non-text task and agent fields with a client error", () => {
  const session = new Session();
  const agentId = session.snapshot().agents[0].id;
  const before = structuredClone(session.snapshot());
  for (const value of [5, true, {}, []]) {
    assert.throws(() => session.createTask({ title: value as unknown as string }), badRequest);
    assert.throws(() => session.createTask({ title: "ok", body: value as unknown as string }), badRequest);
    assert.throws(() => session.createAgent({ name: value as unknown as string, title: "t", reportsTo: null }), badRequest);
    assert.throws(() => session.createAgent({ name: "n", title: value as unknown as string, reportsTo: null }), badRequest);
    assert.throws(() => session.updateAgent(agentId, { title: value as unknown as string }), badRequest);
    assert.throws(() => session.updateAgent(agentId, { model: value as unknown as string }), badRequest);
  }
  assert.throws(() => session.createAgent({ reportsTo: null } as never), badRequest);
  assert.deepEqual(session.snapshot(), before);
});

test("still creates tasks and agents from text fields", () => {
  const session = new Session();
  const task = session.createTask({ title: "  写周报 ", body: " 细节 " }).tasks[0];
  assert.equal(task.title, "写周报");
  assert.equal(task.body, "细节");
  const agents = session.createAgent({ name: "新人", title: "工程师", mandate: "写代码", reportsTo: null }).agents;
  assert.equal(agents[agents.length - 1].mandate, "写代码");
  const updated = session.updateAgent(agents[agents.length - 1].id, { title: "高级工程师" }).agents;
  assert.equal(updated[updated.length - 1].title, "高级工程师");
});
