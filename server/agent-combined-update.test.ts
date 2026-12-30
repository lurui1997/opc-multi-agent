import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";

test("pausing and resuming an agent also applies accompanying field changes", () => {
  const session = new Session();
  const paused = session.updateAgent("pei", {
    status: "paused", title: "Updated title", mandate: "Updated mandate", budgetCents: 12345,
  }).agents.find((a) => a.id === "pei")!;
  assert.equal(paused.status, "paused");
  assert.equal(paused.title, "Updated title");
  assert.equal(paused.mandate, "Updated mandate");
  assert.equal(paused.budgetCents, 12345);

  const resumed = session.updateAgent("pei", {
    status: "idle", title: "Resumed title", model: "custom-model",
  }).agents.find((a) => a.id === "pei")!;
  assert.equal(resumed.status, "idle");
  assert.equal(resumed.title, "Resumed title");
  assert.equal(resumed.model, "custom-model");
});

test("invalid combined pause leaves the agent and its runs unchanged", () => {
  const session = new Session();
  const before = structuredClone(session.snapshot());
  assert.throws(() => session.updateAgent("cheng", { status: "paused", reportsTo: "cheng" }));
  assert.deepEqual(session.snapshot(), before);
  const after = session.updateAgent("cheng", { status: "paused" });
  assert.equal(after.agents.find((a) => a.id === "cheng")?.status, "paused");
  assert.equal(after.runs.some((r) => r.leadAgentId === "cheng" && (r.status === "running" || r.status === "waiting")), false);
});
