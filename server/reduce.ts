import { dayKey, gradeOf, pct, yuan } from "../shared/format.ts";
import type {
  Agent,
  Approval,
  Deps,
  Run,
  RunEvent,
  Settings,
  Span,
  State,
  Step,
  Task,
  TaskStatus,
  Tool,
  ToolPolicy,
} from "../shared/types.ts";
import { HttpError } from "./errors.ts";

function agent(state: State, id: string): Agent {
  const found = state.agents.find((item) => item.id === id);
  if (!found) throw new HttpError(404, "没有这位编制");
  return found;
}

function taskOf(state: State, id: string): Task {
  const found = state.tasks.find((item) => item.id === id);
  if (!found) throw new HttpError(404, "没有这张工单");
  return found;
}

function runOf(state: State, id: string): Run {
  const found = state.runs.find((item) => item.id === id);
  if (!found) throw new HttpError(404, "没有这次运行");
  return found;
}

function replaceRun(state: State, run: Run): State {
  return { ...state, runs: state.runs.map((item) => (item.id === run.id ? run : item)) };
}

function mapAgent(state: State, id: string, update: (agent: Agent) => Agent): State {
  return {
    ...state,
    agents: state.agents.map((item) => (item.id === id ? update(item) : item)),
  };
}

function event(deps: Deps, agentId: string, kind: RunEvent["kind"], text: string): RunEvent {
  return { id: deps.id(), at: deps.now().toISOString(), agentId, kind, text };
}

function optionalText(value: unknown, message: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new HttpError(400, message);
  return value;
}

export function addComment(state: State, taskId: string, author: string, body: string, deps: Deps): State {
  const task = taskOf(state, taskId);
  const text = body.trim();
  if (!text) throw new HttpError(400, "评论是空的");
  if (text.length > 4000) throw new HttpError(400, "评论超过 4000 字");
  const comment = { id: deps.id(), author, body: text, at: deps.now().toISOString() };
  return {
    ...state,
    tasks: state.tasks.map((item) =>
      item.id === task.id
        ? { ...item, comments: [...item.comments, comment], updatedAt: comment.at }
        : item,
    ),
  };
}

export function moveTask(state: State, taskId: string, status: TaskStatus, deps: Deps): State {
  const task = taskOf(state, taskId);
  if (!["inbox", "doing", "review", "done", "blocked"].includes(status)) {
    throw new HttpError(400, "无效的工单状态");
  }
  if (status === "doing" && !task.assigneeId) {
    throw new HttpError(400, "先指定编制，再放进进行中");
  }
  const active = state.runs.some(
    (run) => run.taskId === taskId && (run.status === "running" || run.status === "waiting"),
  );
  if (active && (status === "done" || status === "inbox")) {
    throw new HttpError(409, "还有运行没结束。先处理审批，或等它走完。");
  }
  return {
    ...state,
    tasks: state.tasks.map((item) =>
      item.id === taskId ? { ...item, status, updatedAt: deps.now().toISOString() } : item,
    ),
  };
}

function nextKey(state: State): string {
  const numbers = state.tasks.map((item) => Number(item.key.split("-")[1]) || 0);
  return `OPC-${Math.max(0, ...numbers) + 1}`;
}

export function createTask(
  state: State,
  input: { title: string; body: string; priority?: Task["priority"]; assigneeId?: string | null },
  deps: Deps,
): State {
  if (typeof input.title !== "string") throw new HttpError(400, "工单标题需要是文字");
  const title = input.title.trim();
  if (!title) throw new HttpError(400, "工单需要一个标题");
  const body = optionalText(input.body, "工单描述需要是文字") ?? "";
  if (input.priority !== undefined && !["low", "normal", "high"].includes(input.priority)) {
    throw new HttpError(400, "优先级只能是 low、normal 或 high");
  }
  if (title.length > 80) throw new HttpError(400, "标题超过 80 字");
  if (input.assigneeId) agent(state, input.assigneeId);
  const at = deps.now().toISOString();
  const task: Task = {
    id: deps.id(),
    key: nextKey(state),
    title,
    body: body.trim(),
    status: "inbox",
    assigneeId: input.assigneeId ?? null,
    priority: input.priority ?? "normal",
    updatedAt: at,
    comments: [],
  };
  return { ...state, tasks: [task, ...state.tasks] };
}

function cycle(agents: Agent[], id: string, reportsTo: string | null): boolean {
  let cursor = reportsTo;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === id || seen.has(cursor)) return true;
    seen.add(cursor);
    const next = agents.find((item) => item.id === cursor);
    cursor = next?.reportsTo ?? null;
  }
  return false;
}

export function createAgent(
  state: State,
  input: { name: string; title: string; mandate: string; reportsTo: string | null; model: string },
  deps: Deps,
): State {
  if (typeof input.name !== "string" || typeof input.title !== "string") {
    throw new HttpError(400, "姓名和职务需要是文字");
  }
  const name = input.name.trim();
  const title = input.title.trim();
  const mandate = optionalText(input.mandate, "职责需要是文字") ?? "";
  const model = optionalText(input.model, "模型名称需要是文字") ?? "";
  if (!name || !title) throw new HttpError(400, "姓名和职务都要填");
  if (input.reportsTo) agent(state, input.reportsTo);
  const id = deps.id();
  if (cycle(state.agents, id, input.reportsTo)) throw new HttpError(400, "汇报线不能绕回自己");
  const created: Agent = {
    id,
    name,
    title,
    mandate: mandate.trim() || "尚未写职责。",
    reportsTo: input.reportsTo,
    model: model.trim() || state.settings.model,
    skills: [],
    budgetCents: 60000,
    spentCents: 0,
    status: "idle",
    currentTaskId: null,
  };
  return { ...state, agents: [...state.agents, created] };
}

export function updateAgent(
  state: State,
  id: string,
  patch: Partial<Pick<Agent, "title" | "mandate" | "model" | "reportsTo" | "status" | "budgetCents">>,
  deps: Deps,
): State {
  const current = agent(state, id);
  for (const field of ["title", "mandate", "model"] as const) {
    if (patch[field] !== undefined && typeof patch[field] !== "string") {
      throw new HttpError(400, "职务、职责和模型名称需要是文字");
    }
  }
  if (
    patch.budgetCents !== undefined &&
    (typeof patch.budgetCents !== "number" || !Number.isFinite(patch.budgetCents) || patch.budgetCents < 0)
  ) {
    throw new HttpError(400, "预算需要是非负的有限数值");
  }
  if (patch.reportsTo !== undefined && patch.reportsTo !== null) agent(state, patch.reportsTo);
  const reportsTo = patch.reportsTo === undefined ? current.reportsTo : patch.reportsTo;
  if (cycle(state.agents, id, reportsTo)) throw new HttpError(400, "汇报线不能绕回自己");
  if (patch.status === "idle" && current.status === "paused") {
    const resumed = mapAgent(state, id, (item) => ({ ...item, status: "idle", currentTaskId: null }));
    return updateAgent(resumed, id, { ...patch, status: undefined }, deps);
  }
  if (patch.status === "paused") {
    const { status, ...fields } = patch;
    return pauseAgent(updateAgent(state, id, fields, deps), id, deps);
  }
  return mapAgent(state, id, (item) => ({
    ...item,
    title: patch.title?.trim() || item.title,
    mandate: patch.mandate?.trim() || item.mandate,
    model: patch.model?.trim() || item.model,
    reportsTo,
    budgetCents: patch.budgetCents !== undefined ? Math.round(patch.budgetCents) : item.budgetCents,
  }));
}

export function toggleSkill(state: State, agentId: string, skillId: string, on: boolean): State {
  if (!state.skills.some((skill) => skill.id === skillId)) throw new HttpError(404, "没有这项技能");
  agent(state, agentId);
  return mapAgent(state, agentId, (item) => {
    const has = item.skills.includes(skillId);
    if (on && !has) return { ...item, skills: [...item.skills, skillId] };
    if (!on && has) return { ...item, skills: item.skills.filter((id) => id !== skillId) };
    return item;
  });
}

export function updateSkill(state: State, skillId: string, body: string): State {
  if (!state.skills.some((skill) => skill.id === skillId)) throw new HttpError(404, "没有这项技能");
  return {
    ...state,
    skills: state.skills.map((skill) => (skill.id === skillId ? { ...skill, body: body.trim() } : skill)),
  };
}

export function setToolPolicy(state: State, toolId: string, policy: ToolPolicy): State {
  if (!state.tools.some((tool) => tool.id === toolId)) throw new HttpError(404, "没有这个工具");
  if (!["allow", "ask", "off"].includes(policy)) throw new HttpError(400, "无效的工具策略");
  return {
    ...state,
    tools: state.tools.map((tool) => (tool.id === toolId ? { ...tool, policy } : tool)),
  };
}

export function updateSettings(
  state: State,
  patch: Partial<Pick<Settings, "demoMode" | "baseUrl" | "model" | "apiKey">> & { clearKey?: boolean },
): State {
  const settings = { ...state.settings };
  if (typeof patch.demoMode === "boolean") settings.demoMode = patch.demoMode;
  if (typeof patch.baseUrl === "string" && patch.baseUrl.trim()) {
    let url: URL;
    try {
      url = new URL(patch.baseUrl.trim());
    } catch {
      throw new HttpError(400, "接口地址不是合法 URL");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new HttpError(400, "接口地址只接受 http 或 https");
    }
    settings.baseUrl = patch.baseUrl.trim().replace(/\/$/, "");
  }
  if (typeof patch.model === "string" && patch.model.trim()) settings.model = patch.model.trim();
  if (patch.clearKey) settings.apiKey = "";
  if (typeof patch.apiKey === "string" && patch.apiKey.trim()) settings.apiKey = patch.apiKey.trim();
  return { ...state, settings };
}

function addCost(state: State, agentId: string, tokensIn: number, tokensOut: number, costCents: number, deps: Deps): State {
  if (!tokensIn && !tokensOut && !costCents) return state;
  const person = agent(state, agentId);
  const date = dayKey(deps.now());
  let found = false;
  const usage = state.usage.map((point) => {
    if (point.date === date && point.agentId === agentId) {
      found = true;
      return {
        ...point,
        tokensIn: point.tokensIn + tokensIn,
        tokensOut: point.tokensOut + tokensOut,
        costCents: point.costCents + costCents,
      };
    }
    return point;
  });
  if (!found) {
    usage.push({ date, agentId, model: person.model, tokensIn, tokensOut, costCents });
  }
  return {
    ...state,
    usage,
    agents: state.agents.map((item) =>
      item.id === agentId ? { ...item, spentCents: item.spentCents + costCents } : item,
    ),
  };
}

function fill(text: string, person: Agent, target: Agent): string {
  return text
    .replaceAll("{{name}}", person.name)
    .replaceAll("{{pct}}", String(pct(person.spentCents, person.budgetCents)))
    .replaceAll("{{spent}}", yuan(person.spentCents))
    .replaceAll("{{budget}}", yuan(person.budgetCents))
    .replaceAll("{{targetName}}", target.name)
    .replaceAll("{{targetPct}}", String(pct(target.spentCents, target.budgetCents)))
    .replaceAll("{{targetSpent}}", yuan(target.spentCents))
    .replaceAll("{{targetBudget}}", yuan(target.budgetCents));
}

function release(state: State, run: Run): State {
  const involved = new Set<string>([run.leadAgentId, ...run.events.map((item) => item.agentId)]);
  return {
    ...state,
    agents: state.agents.map((item) => {
      if (!involved.has(item.id) || item.status === "paused") return item;
      if (item.currentTaskId === run.taskId && (item.status === "running" || item.status === "waiting")) {
        return { ...item, status: "idle", currentTaskId: null };
      }
      return item;
    }),
  };
}

function failRun(
  state: State,
  runId: string,
  reason: string,
  deps: Deps,
  taskStatus: TaskStatus,
  runStatus: "failed" | "cancelled" = "failed",
): State {
  const run = runOf(state, runId);
  if (run.status === "failed" || run.status === "cancelled" || run.status === "succeeded") return state;
  const next: Run = {
    ...run,
    status: runStatus,
    endedAt: deps.now().toISOString(),
    cursor: run.steps.length,
    events: [...run.events, event(deps, run.leadAgentId, "system", reason)],
  };
  state = replaceRun(state, next);
  state = release(state, next);
  const task = state.tasks.find((item) => item.id === run.taskId);
  if (task && (task.status === "doing" || task.status === "inbox")) {
    state = {
      ...state,
      tasks: state.tasks.map((item) =>
        item.id === task.id ? { ...item, status: taskStatus, updatedAt: deps.now().toISOString() } : item,
      ),
    };
  }
  return addComment(state, run.taskId, "系统", reason, deps);
}

function finishRun(state: State, runId: string, deps: Deps): State {
  const run = runOf(state, runId);
  if (run.status !== "running") return state;
  const next: Run = {
    ...run,
    status: "succeeded",
    endedAt: deps.now().toISOString(),
    events: [...run.events, event(deps, run.leadAgentId, "system", "步骤走完，工单送到待验收。")],
  };
  state = replaceRun(state, next);
  state = release(state, next);
  const task = state.tasks.find((item) => item.id === run.taskId);
  if (task?.status === "doing") {
    state = {
      ...state,
      tasks: state.tasks.map((item) =>
        item.id === task.id ? { ...item, status: "review", updatedAt: deps.now().toISOString() } : item,
      ),
    };
  }
  return addComment(state, run.taskId, "系统", "运行走完，工单送到待验收。", deps);
}

function pushSpan(run: Run, span: Omit<Span, "id" | "startMs">, deps: Deps): Run {
  const startMs = run.clockMs;
  const full: Span = { ...span, id: deps.id(), startMs };
  return {
    ...run,
    clockMs: startMs + span.durationMs,
    spans: [...run.spans, full],
    costCents: run.costCents + span.costCents,
    tokensIn: run.tokensIn + span.tokensIn,
    tokensOut: run.tokensOut + span.tokensOut,
  };
}

function toolById(state: State, toolId: string | undefined): Tool | undefined {
  if (!toolId) return undefined;
  return state.tools.find((tool) => tool.id === toolId);
}

export interface StepResult {
  state: State;
  hold: boolean;
}

function openApproval(
  state: State,
  run: Run,
  input: {
    agentId: string;
    toolId: string;
    title: string;
    ask: string;
    evidence: string;
    confidence: number;
    hold: boolean;
    targetAgentId?: string;
  },
  deps: Deps,
): State {
  const person = agent(state, input.agentId);
  const target = agent(state, input.targetAgentId ?? input.agentId);
  const approval: Approval = {
    id: deps.id(),
    runId: run.id,
    taskId: run.taskId,
    agentId: input.agentId,
    toolId: input.toolId,
    title: fill(input.title, person, target),
    ask: fill(input.ask, person, target),
    evidence: fill(input.evidence, person, target),
    confidence: input.confidence,
    grade: gradeOf(input.confidence),
    status: "pending",
    note: "",
    createdAt: deps.now().toISOString(),
    decidedAt: null,
    targetAgentId: input.targetAgentId ?? null,
    resumesRun: input.hold,
  };
  let next = pushSpan(
    run,
    {
      agentId: input.agentId,
      kind: "approval",
      name: input.title,
      durationMs: 480,
      tokensIn: 0,
      tokensOut: 0,
      costCents: 0,
      status: "waiting",
    },
    deps,
  );
  next = {
    ...next,
    status: input.hold ? "waiting" : next.status,
    events: [...next.events, event(deps, input.agentId, "gate", approval.ask)],
  };
  state = replaceRun(state, next);
  state = { ...state, approvals: [approval, ...state.approvals] };
  if (input.hold) {
    state = mapAgent(state, input.agentId, (item) => ({
      ...item,
      status: "waiting",
      currentTaskId: run.taskId,
    }));
  }
  return state;
}

export function applyStep(state: State, runId: string, step: Step, deps: Deps): StepResult {
  let run = runOf(state, runId);
  if (run.status !== "running") throw new HttpError(409, "这次运行不在进行，不能往下走");

  if (step.kind === "note" && step.costCents > 0) {
    const person = agent(state, step.agentId);
    if (person.spentCents + step.costCents > person.budgetCents) {
      state = mapAgent(state, person.id, (item) => ({ ...item, status: "paused", currentTaskId: null }));
      return {
        state: failRun(state, runId, `${person.name}的预算到顶，已暂停。调高预算或恢复后再跑。`, deps, "blocked"),
        hold: true,
      };
    }
  }

  if (step.kind === "note" && step.toolId) {
    const tool = toolById(state, step.toolId);
    if (!tool) throw new HttpError(404, "脚本点到了一个不存在的工具");
    if (tool.policy === "off") {
      return {
        state: failRun(state, runId, `工具「${tool.name}」是关闭的，运行停在这里。`, deps, "blocked"),
        hold: true,
      };
    }
    const approved = state.approvals.some(
      (item) => item.runId === runId && item.toolId === tool.id && item.status === "approved",
    );
    if (tool.policy === "ask" && !approved) {
      return {
        state: openApproval(
          state,
          run,
          {
            agentId: step.agentId,
            toolId: tool.id,
            title: tool.name,
            ask: `${agent(state, step.agentId).name}要使用「${tool.name}」。策略是先问人。`,
            evidence: "这一张是工具策略临时停下的，不是预先写好的演示审批。通过之后，同一步会真正记进运行。",
            confidence: 70,
            hold: true,
          },
          deps,
        ),
        hold: true,
      };
    }
  }

  if (step.kind === "note") {
    state = addCost(state, step.agentId, step.tokensIn, step.tokensOut, step.costCents, deps);
    run = runOf(state, runId);
    run = pushSpan(
      run,
      {
        agentId: step.agentId,
        kind: step.spanKind,
        name: step.name,
        durationMs: step.durationMs,
        tokensIn: step.tokensIn,
        tokensOut: step.tokensOut,
        costCents: step.costCents,
        status: "ok",
      },
      deps,
    );
    run = {
      ...run,
      cursor: run.cursor + 1,
      events: [...run.events, event(deps, step.agentId, "note", step.text)],
    };
    state = replaceRun(state, run);
    state = mapAgent(state, step.agentId, (item) => ({
      ...item,
      status: item.status === "paused" ? item.status : "running",
      currentTaskId: run.taskId,
    }));
    return { state, hold: false };
  }

  if (step.kind === "handoff") {
    const from = agent(state, step.from);
    const to = agent(state, step.to);
    if (to.status === "paused") {
      return {
        state: failRun(state, runId, `${to.name}已暂停，移交停住。`, deps, "blocked"),
        hold: true,
      };
    }
    run = pushSpan(
      run,
      {
        agentId: step.from,
        kind: "handoff",
        name: `交给${to.name}`,
        durationMs: 360,
        tokensIn: 0,
        tokensOut: 0,
        costCents: 0,
        status: "ok",
      },
      deps,
    );
    run = {
      ...run,
      cursor: run.cursor + 1,
      events: [...run.events, event(deps, step.from, "handoff", `${from.name} → ${to.name}：${step.text}`)],
    };
    state = replaceRun(state, run);
    state = mapAgent(state, from.id, (item) =>
      item.status === "paused" ? item : { ...item, status: "idle", currentTaskId: null },
    );
    state = mapAgent(state, to.id, (item) => ({ ...item, status: "running", currentTaskId: run.taskId }));
    return { state, hold: false };
  }

  const tool = toolById(state, step.toolId);
  if (!tool) throw new HttpError(404, "审批点到了一个不存在的工具");
  if (tool.policy === "off") {
    return {
      state: failRun(state, runId, `工具「${tool.name}」是关闭的。`, deps, "blocked"),
      hold: true,
    };
  }
  if (tool.policy === "allow") {
    run = pushSpan(
      run,
      {
        agentId: step.agentId,
        kind: "tool",
        name: `${tool.name}（策略允许）`,
        durationMs: 520,
        tokensIn: 0,
        tokensOut: 0,
        costCents: 0,
        status: "ok",
      },
      deps,
    );
    run = {
      ...run,
      cursor: run.cursor + 1,
      events: [...run.events, event(deps, step.agentId, "system", `「${tool.name}」的策略是允许，没有停下来问你。`)],
    };
    return { state: replaceRun(state, run), hold: false };
  }

  state = openApproval(state, run, step, deps);
  state = replaceRun(state, { ...runOf(state, runId), cursor: run.cursor + 1 });
  return { state, hold: step.hold };
}

export function advanceRun(state: State, runId: string, deps: Deps): State {
  const run = runOf(state, runId);
  if (run.status !== "running") return state;
  if (run.cursor >= run.steps.length) return finishRun(state, runId, deps);
  const step = run.steps[run.cursor];
  if (!step) return state;
  const result = applyStep(state, runId, step, deps);
  if (result.hold) return result.state;
  const updated = result.state.runs.find((item) => item.id === runId);
  if (updated?.status === "running" && updated.cursor >= updated.steps.length) {
    return finishRun(result.state, runId, deps);
  }
  return result.state;
}

export function playSync(state: State, runId: string, deps: Deps): State {
  for (let guard = 0; guard < 40; guard += 1) {
    const before = state.runs.find((item) => item.id === runId);
    if (!before || before.status !== "running") return state;
    state = advanceRun(state, runId, deps);
    const after = state.runs.find((item) => item.id === runId);
    if (!after || after.status !== "running" || after.cursor === before.cursor) return state;
  }
  return state;
}

export function startRun(state: State, taskId: string, agentId: string, steps: Step[], deps: Deps): { state: State; runId: string } {
  const task = taskOf(state, taskId);
  const person = agent(state, agentId);
  if (task.status === "done") throw new HttpError(400, "这张工单已完成。若要重做，先退回待签出。");
  if (person.status === "paused") throw new HttpError(409, `${person.name}已暂停。先恢复，再签出。`);
  const active = state.runs.find(
    (run) => run.taskId === taskId && (run.status === "running" || run.status === "waiting"),
  );
  if (active) throw new HttpError(409, "这张工单已经有一条进行中的运行");
  const at = deps.now().toISOString();
  const run: Run = {
    id: deps.id(),
    taskId,
    leadAgentId: agentId,
    status: "running",
    startedAt: at,
    endedAt: null,
    events: [event(deps, agentId, "system", `${person.name}签出了 ${task.key}。`)],
    spans: [],
    steps,
    cursor: 0,
    costCents: 0,
    tokensIn: 0,
    tokensOut: 0,
    clockMs: 0,
  };
  state = {
    ...state,
    runs: [run, ...state.runs],
    tasks: state.tasks.map((item) =>
      item.id === taskId ? { ...item, status: "doing", assigneeId: agentId, updatedAt: at } : item,
    ),
    agents: state.agents.map((item) =>
      item.id === agentId ? { ...item, status: "running", currentTaskId: taskId } : item,
    ),
  };
  return { state, runId: run.id };
}

export function heartbeat(state: State, agentId: string, deps: Deps): State {
  const person = agent(state, agentId);
  if (person.status === "paused") throw new HttpError(409, `${person.name}已暂停。先恢复，心跳才会记。`);
  const run = state.runs.find((item) => item.status === "running" && item.leadAgentId === agentId);
  if (!run) throw new HttpError(400, `${person.name}这一拍没有进行中的运行。先在工单上开始。`);
  if (run.cursor >= run.steps.length) {
    state = addCost(state, agentId, 40, 20, 8, deps);
    const fresh = runOf(state, run.id);
    return replaceRun(state, {
      ...fresh,
      events: [...fresh.events, event(deps, agentId, "note", "心跳：脚本已经走完，人还停在这张工单上。")],
    });
  }
  return advanceRun(state, run.id, deps);
}

function cancelRun(state: State, runId: string, reason: string, deps: Deps): State {
  return failRun(state, runId, reason, deps, "blocked", "cancelled");
}

export function pauseAgent(state: State, agentId: string, deps: Deps): State {
  const person = agent(state, agentId);
  state = mapAgent(state, agentId, (item) => ({ ...item, status: "paused", currentTaskId: null }));
  const live = state.runs.filter(
    (run) => run.leadAgentId === agentId && (run.status === "running" || run.status === "waiting"),
  );
  for (const run of live) {
    state = cancelRun(state, run.id, `${person.name}已被暂停，这次运行取消。`, deps);
  }
  const decidedAt = deps.now().toISOString();
  state = {
    ...state,
    approvals: state.approvals.map((item) =>
      item.status === "pending" && item.agentId === agentId
        ? { ...item, status: "rejected", note: "编制已暂停，这张审批一并退回。", decidedAt }
        : item,
    ),
  };
  return state;
}

export function decide(state: State, approvalId: string, decision: "approved" | "rejected", note: string, deps: Deps): State {
  const approval = state.approvals.find((item) => item.id === approvalId);
  if (!approval) throw new HttpError(404, "没有这张审批");
  if (approval.status !== "pending") throw new HttpError(409, "这张审批已经处理过");
  const clean = note.trim();
  const decidedAt = deps.now().toISOString();
  state = {
    ...state,
    approvals: state.approvals.map((item) =>
      item.id === approvalId ? { ...item, status: decision, note: clean, decidedAt } : item,
    ),
  };
  const verb = decision === "approved" ? "盖章通过" : "退回";
  if (approval.runId && state.runs.some((run) => run.id === approval.runId)) {
    const run = runOf(state, approval.runId);
    state = replaceRun(state, {
      ...run,
      events: [...run.events, event(deps, approval.agentId, "system", `你${verb}了「${approval.title}」。${clean}`.trim())],
    });
  }
  if (decision === "rejected" && approval.resumesRun && approval.runId) {
    return failRun(state, approval.runId, clean || "审批被退回，工单堵住。", deps, "blocked");
  }
  if (decision === "approved" && approval.toolId === "pause" && approval.targetAgentId) {
    return pauseAgent(state, approval.targetAgentId, deps);
  }
  if (decision === "approved" && approval.resumesRun && approval.runId) {
    const run = runOf(state, approval.runId);
    state = replaceRun(state, { ...run, status: "running" });
    state = mapAgent(state, approval.agentId, (item) => ({
      ...item,
      status: "running",
      currentTaskId: run.taskId,
    }));
  }
  return state;
}

export function retime(state: State, runId: string, startedAtMs: number): State {
  const run = runOf(state, runId);
  const events = run.events.map((item, index) => ({
    ...item,
    at: new Date(startedAtMs + index * 90_000).toISOString(),
  }));
  const last = events[events.length - 1]?.at ?? new Date(startedAtMs).toISOString();
  const endedAt = run.status === "running" || run.status === "waiting" ? null : last;
  state = replaceRun(state, { ...run, startedAt: new Date(startedAtMs).toISOString(), endedAt, events });
  return {
    ...state,
    approvals: state.approvals.map((item) => (item.runId === runId ? { ...item, createdAt: last } : item)),
  };
}
