import type { PublicState, TaskStatus, ToolPolicy } from "../../shared/types.ts";
import { STATE_VERSION } from "../../shared/types.ts";
import type { State } from "../../shared/types.ts";
import { Session } from "../../server/session.ts";

const STORAGE_KEY = "opc.beichuang.state";

function readStored(): State | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as State;
    if (parsed.version !== STATE_VERSION || !Array.isArray(parsed.agents) || !parsed.settings) return null;
    return parsed;
  } catch {
    return null;
  }
}

let cached: Session | null = null;

export function browserSession(): Session {
  if (!cached) {
    cached = new Session({
      load: readStored,
      persistDelay: 0,
      persist: (state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state)),
    });
  }
  return cached;
}

export const staticApi = {
  state: async (): Promise<PublicState> => browserSession().snapshot(),
  createTask: async (body: { title: string; body?: string; priority?: "low" | "normal" | "high"; assigneeId?: string | null }) =>
    browserSession().createTask(body),
  moveTask: async (id: string, status: TaskStatus) => browserSession().moveTask(id, status),
  comment: async (id: string, body: string) => browserSession().comment(id, body),
  plan: async (id: string) => browserSession().plan(id),
  createAgent: async (body: { name: string; title: string; mandate?: string; reportsTo: string | null; model?: string }) =>
    browserSession().createAgent(body),
  updateAgent: async (
    id: string,
    body: { title?: string; mandate?: string; model?: string; reportsTo?: string | null; status?: "idle" | "paused"; budgetCents?: number },
  ) => browserSession().updateAgent(id, body),
  heartbeat: async (id: string) => browserSession().heartbeat(id),
  toggleSkill: async (agentId: string, skillId: string, on: boolean) => browserSession().toggleSkill(agentId, skillId, on),
  updateSkill: async (id: string, body: string) => browserSession().updateSkill(id, body),
  setToolPolicy: async (id: string, policy: ToolPolicy) => browserSession().setToolPolicy(id, policy),
  saveSettings: async (body: { demoMode?: boolean; baseUrl?: string; model?: string; apiKey?: string; clearKey?: boolean }) =>
    browserSession().updateSettings(body),
  testSettings: async () => browserSession().testConnection(),
  startRun: async (taskId: string, agentId: string) => {
    browserSession().start(taskId, agentId);
    return browserSession().snapshot();
  },
  decide: async (id: string, decision: "approved" | "rejected", note: string) => browserSession().decide(id, decision, note),
  reset: async () => browserSession().reset(),
};
