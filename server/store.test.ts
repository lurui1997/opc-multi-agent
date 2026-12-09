import assert from "node:assert/strict";
import test from "node:test";
import { pct } from "../shared/format.ts";
import type { Deps } from "../shared/types.ts";
import { decide, playSync, setToolPolicy, startRun } from "./reduce.ts";
import { scriptFor } from "./scripts.ts";
import { seed } from "./seed.ts";
import { Session } from "./session.ts";

function deps(): Deps {
  let n = 0;
  return {
    now: () => new Date("2026-12-09T09:30:00+08:00"),
    id: () => `id-${++n}`,
  };
}

test("演示编制的账能按人加总，并且有人在跑、有人在等", () => {
  const state = seed(deps());
  for (const person of state.agents) {
    const spent = state.usage.filter((point) => point.agentId === person.id).reduce((sum, point) => sum + point.costCents, 0);
    assert.equal(person.spentCents, spent);
  }
  assert.equal(state.agents.find((person) => person.id === "jiang")?.status, "running");
  assert.equal(state.agents.find((person) => person.id === "cheng")?.status, "waiting");
  assert.equal(state.agents.find((person) => person.id === "pei")?.status, "idle");
  const pending = state.approvals.filter((item) => item.status === "pending");
  assert.equal(pending.length, 2);
  const preview = pending.find((item) => item.toolId === "preview");
  assert.ok(preview);
  const cheng = state.agents.find((person) => person.id === "cheng")!;
  assert.ok(preview.ask.includes(String(pct(cheng.spentCents, cheng.budgetCents))));
  const research = state.runs.find((run) => run.taskId === "t18");
  assert.equal(research?.status, "succeeded");
  assert.ok((research?.spans.length ?? 0) >= 5);
});

test("同一张工单不能被第二条运行签出", () => {
  const clock = deps();
  let state = seed(clock);
  assert.throws(() => startRun(state, "t21", "cheng", scriptFor(state.tasks.find((task) => task.id === "t21")!, "cheng"), clock), /进行中/);
});

test("退回审批会把工单堵住", () => {
  const clock = deps();
  let state = seed(clock);
  const preview = state.approvals.find((item) => item.toolId === "preview" && item.status === "pending")!;
  state = decide(state, preview.id, "rejected", "先别打标签", clock);
  assert.equal(state.runs.find((run) => run.id === preview.runId)?.status, "failed");
  assert.equal(state.tasks.find((task) => task.id === "t21")?.status, "blocked");
  assert.equal(state.approvals.find((item) => item.id === preview.id)?.note, "先别打标签");
});

test("盖章通过后，同一次运行能走完", () => {
  const clock = deps();
  let state = seed(clock);
  const preview = state.approvals.find((item) => item.toolId === "preview" && item.status === "pending")!;
  state = decide(state, preview.id, "approved", "可以记在本地", clock);
  assert.equal(state.runs.find((run) => run.id === preview.runId)?.status, "running");
  state = playSync(state, preview.runId!, clock);
  const run = state.runs.find((item) => item.id === preview.runId);
  assert.equal(run?.status, "succeeded");
  assert.equal(state.tasks.find((task) => task.id === "t21")?.status, "review");
  assert.equal(state.approvals.filter((item) => item.runId === preview.runId && item.status === "pending").length, 0);
  assert.ok(run?.events.some((event) => event.text.includes("三行")));
});

test("暂停程野会取消他正在等的运行", () => {
  const clock = deps();
  let state = seed(clock);
  const pause = state.approvals.find((item) => item.toolId === "pause" && item.status === "pending")!;
  const preview = state.approvals.find((item) => item.toolId === "preview" && item.status === "pending")!;
  state = decide(state, pause.id, "approved", "先停心跳", clock);
  assert.equal(state.agents.find((person) => person.id === "cheng")?.status, "paused");
  assert.equal(state.runs.find((run) => run.id === preview.runId)?.status, "cancelled");
  assert.equal(state.approvals.find((item) => item.id === preview.id)?.status, "rejected");
});

test("工具改成允许之后，闸门不再停下", () => {
  const clock = deps();
  let state = seed(clock);
  state = setToolPolicy(state, "preview", "allow");
  const task = state.tasks.find((item) => item.id === "t27")!;
  const opened = startRun(state, task.id, "tang", [
    {
      kind: "gate",
      agentId: "tang",
      toolId: "preview",
      title: "发布预览",
      ask: "试一下",
      evidence: "测试",
      confidence: 90,
      hold: true,
    },
  ], clock);
  state = playSync(opened.state, opened.runId, clock);
  assert.equal(state.runs.find((run) => run.id === opened.runId)?.status, "succeeded");
  assert.equal(state.approvals.filter((item) => item.runId === opened.runId).length, 0);
});

test("工具关闭时运行失败", () => {
  const clock = deps();
  let state = seed(clock);
  const task = state.tasks.find((item) => item.id === "t25")!;
  const opened = startRun(state, task.id, "gu", [
    {
      kind: "note",
      agentId: "gu",
      spanKind: "tool",
      name: "对外通知",
      toolId: "notify",
      text: "不该发出去",
      durationMs: 400,
      tokensIn: 0,
      tokensOut: 0,
      costCents: 0,
    },
  ], clock);
  state = playSync(opened.state, opened.runId, clock);
  assert.equal(state.runs.find((run) => run.id === opened.runId)?.status, "failed");
  assert.equal(state.tasks.find((item) => item.id === "t25")?.status, "blocked");
});

test("会话退回审批后立刻把状态交给持久化", () => {
  const clock = deps();
  const saved: string[] = [];
  const session = new Session({
    now: clock.now,
    id: clock.id,
    load: () => seed(clock),
    persistDelay: 0,
    persist: (state) => saved.push(state.approvals.find((item) => item.toolId === "preview")?.status ?? ""),
  });
  const preview = session.snapshot().approvals.find((item) => item.toolId === "preview" && item.status === "pending");
  assert.ok(preview);
  session.decide(preview.id, "rejected", "先不发");
  assert.equal(session.snapshot().approvals.find((item) => item.id === preview.id)?.status, "rejected");
  assert.equal(session.snapshot().tasks.find((item) => item.id === "t21")?.status, "blocked");
  assert.deepEqual(saved, ["rejected"]);
  assert.equal(session.snapshot().settings.apiKeySet, false);
  assert.equal("apiKey" in session.snapshot().settings, false);
});
