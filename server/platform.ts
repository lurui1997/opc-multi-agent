import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { maskKey } from "../shared/format.ts";
import type { Deps, PublicState, State, TaskStatus, ToolPolicy } from "../shared/types.ts";
import { STATE_VERSION } from "../shared/types.ts";
import { HttpError } from "./errors.ts";
import { planTask, testConnection } from "./provider.ts";
import {
  addComment,
  advanceRun,
  createAgent,
  createTask,
  decide,
  heartbeat,
  moveTask,
  pauseAgent,
  setToolPolicy,
  startRun,
  toggleSkill,
  updateAgent,
  updateSettings,
  updateSkill,
} from "./reduce.ts";
import { scriptFor } from "./scripts.ts";
import { seed } from "./seed.ts";

export class Platform {
  private state: State;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private deps: Deps;

  constructor(private persistPath: string | null) {
    this.deps = { now: () => new Date(), id: () => randomUUID() };
    this.state = this.load();
  }

  private load(): State {
    if (!this.persistPath || !fs.existsSync(this.persistPath)) return seed(this.deps);
    try {
      const parsed = JSON.parse(fs.readFileSync(this.persistPath, "utf8")) as State;
      if (parsed.version !== STATE_VERSION) return seed(this.deps);
      return parsed;
    } catch {
      return seed(this.deps);
    }
  }

  private commit(next: State) {
    this.state = next;
    for (const listener of this.listeners) listener();
    if (!this.persistPath) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    const file = this.persistPath;
    const payload = JSON.stringify(this.state);
    this.persistTimer = setTimeout(() => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, payload);
    }, 30);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): PublicState {
    const { apiKey, ...rest } = this.state.settings;
    return {
      ...this.state,
      settings: {
        ...rest,
        apiKeySet: Boolean(apiKey),
        apiKeyMask: maskKey(apiKey),
      },
    };
  }

  reset(): PublicState {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.commit(seed(this.deps));
    return this.snapshot();
  }

  private play(runId: string) {
    const existing = this.timers.get(runId);
    if (existing) clearTimeout(existing);
    const tick = () => {
      const run = this.state.runs.find((item) => item.id === runId);
      if (!run || run.status !== "running") return;
      const next = advanceRun(this.state, runId, this.deps);
      this.commit(next);
      const updated = this.state.runs.find((item) => item.id === runId);
      if (updated?.status === "running" && updated.cursor !== run.cursor) {
        this.timers.set(runId, setTimeout(tick, 700));
      }
    };
    this.timers.set(runId, setTimeout(tick, 450));
  }

  createTask(input: { title: string; body?: string; priority?: "low" | "normal" | "high"; assigneeId?: string | null }) {
    this.commit(createTask(this.state, { title: input.title, body: input.body ?? "", priority: input.priority, assigneeId: input.assigneeId }, this.deps));
    return this.snapshot();
  }

  moveTask(taskId: string, status: TaskStatus) {
    this.commit(moveTask(this.state, taskId, status, this.deps));
    return this.snapshot();
  }

  comment(taskId: string, body: string) {
    this.commit(addComment(this.state, taskId, "你", body, this.deps));
    return this.snapshot();
  }

  async plan(taskId: string) {
    const task = this.state.tasks.find((item) => item.id === taskId);
    if (!task) throw new HttpError(404, "没有这张工单");
    const result = await planTask(this.state.settings, task);
    this.commit(addComment(this.state, taskId, result.author, result.text, this.deps));
    return this.snapshot();
  }

  createAgent(input: { name: string; title: string; mandate?: string; reportsTo: string | null; model?: string }) {
    this.commit(
      createAgent(
        this.state,
        {
          name: input.name,
          title: input.title,
          mandate: input.mandate ?? "",
          reportsTo: input.reportsTo,
          model: input.model ?? "",
        },
        this.deps,
      ),
    );
    return this.snapshot();
  }

  updateAgent(id: string, patch: { title?: string; mandate?: string; model?: string; reportsTo?: string | null; status?: "idle" | "paused"; budgetCents?: number }) {
    if (patch.status === "paused") this.commit(pauseAgent(this.state, id, this.deps));
    else this.commit(updateAgent(this.state, id, patch, this.deps));
    return this.snapshot();
  }

  heartbeat(agentId: string) {
    this.commit(heartbeat(this.state, agentId, this.deps));
    return this.snapshot();
  }

  setToolPolicy(toolId: string, policy: ToolPolicy) {
    this.commit(setToolPolicy(this.state, toolId, policy));
    return this.snapshot();
  }

  toggleSkill(agentId: string, skillId: string, on: boolean) {
    this.commit(toggleSkill(this.state, agentId, skillId, on));
    return this.snapshot();
  }

  updateSkill(skillId: string, body: string) {
    this.commit(updateSkill(this.state, skillId, body));
    return this.snapshot();
  }

  updateSettings(patch: { demoMode?: boolean; baseUrl?: string; model?: string; apiKey?: string; clearKey?: boolean }) {
    this.commit(updateSettings(this.state, patch));
    return this.snapshot();
  }

  testConnection() {
    return testConnection(this.state.settings);
  }

  start(taskId: string, agentId: string) {
    const task = this.state.tasks.find((item) => item.id === taskId);
    if (!task) throw new HttpError(404, "没有这张工单");
    const opened = startRun(this.state, taskId, agentId, scriptFor(task, agentId), this.deps);
    this.commit(opened.state);
    this.play(opened.runId);
    return opened.runId;
  }

  decide(approvalId: string, decision: "approved" | "rejected", note: string) {
    const before = this.state.approvals.find((item) => item.id === approvalId);
    this.commit(decide(this.state, approvalId, decision, note, this.deps));
    if (decision === "approved" && before?.resumesRun && before.runId) {
      const run = this.state.runs.find((item) => item.id === before.runId);
      if (run?.status === "running") this.play(before.runId);
    }
    return this.snapshot();
  }
}
