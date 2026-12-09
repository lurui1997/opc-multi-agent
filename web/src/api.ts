import type { PublicState, TaskStatus, ToolPolicy } from "../../shared/types.ts";
import { staticApi } from "./static-api.ts";

async function send(url: string, init?: RequestInit): Promise<PublicState> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as PublicState & { error?: string };
  if (!response.ok) throw new Error(data.error || `请求没有完成（${response.status}）`);
  return data;
}

const remote = {
  state: () => send("/api/state"),
  createTask: (body: { title: string; body?: string; priority?: "low" | "normal" | "high"; assigneeId?: string | null }) =>
    send("/api/tasks", { method: "POST", body: JSON.stringify(body) }),
  moveTask: (id: string, status: TaskStatus) => send(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  comment: (id: string, body: string) => send(`/api/tasks/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }),
  plan: (id: string) => send(`/api/tasks/${id}/plan`, { method: "POST" }),
  createAgent: (body: { name: string; title: string; mandate?: string; reportsTo: string | null; model?: string }) =>
    send("/api/agents", { method: "POST", body: JSON.stringify(body) }),
  updateAgent: (id: string, body: { title?: string; mandate?: string; model?: string; reportsTo?: string | null; status?: "idle" | "paused"; budgetCents?: number }) =>
    send(`/api/agents/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  heartbeat: (id: string) => send(`/api/agents/${id}/heartbeat`, { method: "POST" }),
  toggleSkill: (agentId: string, skillId: string, on: boolean) =>
    send(`/api/agents/${agentId}/skills`, { method: "POST", body: JSON.stringify({ skillId, on }) }),
  updateSkill: (id: string, body: string) => send(`/api/skills/${id}`, { method: "PATCH", body: JSON.stringify({ body }) }),
  setToolPolicy: (id: string, policy: ToolPolicy) => send(`/api/tools/${id}`, { method: "PATCH", body: JSON.stringify({ policy }) }),
  saveSettings: (body: { demoMode?: boolean; baseUrl?: string; model?: string; apiKey?: string; clearKey?: boolean }) =>
    send("/api/settings", { method: "PUT", body: JSON.stringify(body) }),
  testSettings: async () => {
    const response = await fetch("/api/settings/test", { method: "POST" });
    const data = (await response.json()) as { ok: boolean; message: string; error?: string };
    if (!response.ok) throw new Error(data.error || "测试没有完成");
    return data;
  },
  startRun: (taskId: string, agentId: string) => send("/api/runs", { method: "POST", body: JSON.stringify({ taskId, agentId }) }),
  decide: (id: string, decision: "approved" | "rejected", note: string) =>
    send(`/api/approvals/${id}`, { method: "POST", body: JSON.stringify({ decision, note }) }),
  reset: () => send("/api/reset", { method: "POST" }),
};

export const api = import.meta.env.VITE_OPC_STATIC === "1" ? staticApi : remote;
