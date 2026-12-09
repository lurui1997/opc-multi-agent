export const STATE_VERSION = 1;

export type AgentStatus = "idle" | "running" | "waiting" | "paused" | "error";
export type TaskStatus = "inbox" | "doing" | "review" | "done" | "blocked";
export type RunStatus = "running" | "waiting" | "succeeded" | "failed" | "cancelled";
export type ToolPolicy = "allow" | "ask" | "off";
export type ToolRisk = "read" | "write" | "external";
export type Grade = "act" | "confirm" | "escalate";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type SpanKind = "agent" | "llm" | "tool" | "handoff" | "approval";
export type EventKind = "note" | "handoff" | "gate" | "system";

export interface Agent {
  id: string;
  name: string;
  title: string;
  mandate: string;
  reportsTo: string | null;
  model: string;
  skills: string[];
  budgetCents: number;
  spentCents: number;
  status: AgentStatus;
  currentTaskId: string | null;
}

export interface Comment {
  id: string;
  author: string;
  body: string;
  at: string;
}

export interface Task {
  id: string;
  key: string;
  title: string;
  body: string;
  status: TaskStatus;
  assigneeId: string | null;
  priority: "low" | "normal" | "high";
  updatedAt: string;
  comments: Comment[];
}

export interface Span {
  id: string;
  agentId: string;
  kind: SpanKind;
  name: string;
  startMs: number;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  costCents: number;
  status: "ok" | "error" | "waiting";
}

export interface RunEvent {
  id: string;
  at: string;
  agentId: string;
  kind: EventKind;
  text: string;
}

export type Step =
  | {
      kind: "note";
      agentId: string;
      spanKind: "agent" | "llm" | "tool";
      name: string;
      text: string;
      durationMs: number;
      tokensIn: number;
      tokensOut: number;
      costCents: number;
      toolId?: string;
    }
  | {
      kind: "handoff";
      from: string;
      to: string;
      text: string;
    }
  | {
      kind: "gate";
      agentId: string;
      toolId: string;
      title: string;
      ask: string;
      evidence: string;
      confidence: number;
      hold: boolean;
      targetAgentId?: string;
    };

export interface Run {
  id: string;
  taskId: string;
  leadAgentId: string;
  status: RunStatus;
  startedAt: string;
  endedAt: string | null;
  events: RunEvent[];
  spans: Span[];
  steps: Step[];
  cursor: number;
  costCents: number;
  tokensIn: number;
  tokensOut: number;
  clockMs: number;
}

export interface Approval {
  id: string;
  runId: string | null;
  taskId: string | null;
  agentId: string;
  toolId: string;
  title: string;
  ask: string;
  evidence: string;
  confidence: number;
  grade: Grade;
  status: ApprovalStatus;
  note: string;
  createdAt: string;
  decidedAt: string | null;
  targetAgentId: string | null;
  resumesRun: boolean;
}

export interface Skill {
  id: string;
  name: string;
  summary: string;
  body: string;
}

export interface Tool {
  id: string;
  name: string;
  summary: string;
  risk: ToolRisk;
  policy: ToolPolicy;
}

export interface UsagePoint {
  date: string;
  agentId: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costCents: number;
}

export interface Settings {
  demoMode: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface Company {
  id: string;
  name: string;
  goal: string;
  budgetCents: number;
}

export interface State {
  version: number;
  company: Company;
  agents: Agent[];
  tasks: Task[];
  runs: Run[];
  approvals: Approval[];
  skills: Skill[];
  tools: Tool[];
  usage: UsagePoint[];
  settings: Settings;
}

export interface PublicSettings {
  demoMode: boolean;
  baseUrl: string;
  model: string;
  apiKeySet: boolean;
  apiKeyMask: string;
}

export interface PublicState extends Omit<State, "settings"> {
  settings: PublicSettings;
}

export interface Deps {
  now: () => Date;
  id: () => string;
}
