import { randomUUID } from "node:crypto";
import { dayKey } from "../shared/format.ts";
import type { Agent, Deps, Skill, State, Task, Tool, UsagePoint } from "../shared/types.ts";
import { STATE_VERSION } from "../shared/types.ts";
import { addComment, advanceRun, playSync, retime, startRun } from "./reduce.ts";
import { checkoutSteps, layoutSteps, patrolSteps, researchSteps } from "./scripts.ts";

const roster: Array<Omit<Agent, "spentCents" | "status" | "currentTaskId"> & { weight: number }> = [
  {
    id: "shen",
    name: "沈昭",
    title: "主理",
    mandate: "对董事会负责。拆目标、验收、在预算里决定做不做。",
    reportsTo: null,
    model: "anthropic/claude-sonnet-4.5",
    skills: ["brief", "checkout"],
    budgetCents: 80000,
    weight: 0.7,
  },
  {
    id: "gu",
    name: "顾迟",
    title: "研究",
    mandate: "把公开资料收成可执行的对照，不写第二遍 README。",
    reportsTo: "shen",
    model: "anthropic/claude-sonnet-4.5",
    skills: ["research"],
    budgetCents: 90000,
    weight: 0.95,
  },
  {
    id: "cheng",
    name: "程野",
    title: "工程",
    mandate: "让工单只会被一个人签出，并把对外动作停在人这里。",
    reportsTo: "shen",
    model: "openai/gpt-4.1",
    skills: ["engineering", "checkout"],
    budgetCents: 180000,
    weight: 2.4,
  },
  {
    id: "jiang",
    name: "江晚",
    title: "设计",
    mandate: "让值守的人第一眼看出谁在跑、谁在等盖章。",
    reportsTo: "shen",
    model: "google/gemini-2.5-pro",
    skills: ["layout"],
    budgetCents: 80000,
    weight: 0.8,
  },
  {
    id: "tang",
    name: "唐宁",
    title: "书写",
    mandate: "把术语和发布说明写成可以验收的句子。",
    reportsTo: "shen",
    model: "deepseek-chat",
    skills: ["copy"],
    budgetCents: 70000,
    weight: 0.62,
  },
  {
    id: "pei",
    name: "裴肃",
    title: "值班",
    mandate: "对账。该升级的动作不替你做主，只把单子递到你面前。",
    reportsTo: "shen",
    model: "anthropic/claude-haiku",
    skills: ["budget"],
    budgetCents: 50000,
    weight: 0.4,
  },
];

const skills: Skill[] = [
  {
    id: "brief",
    name: "目标纪律",
    summary: "任何工单都要能指回本季目标。指不回的，不签出。",
    body: "本季只做可自托管的控制面。一个人值守，每月上限 ¥4,800，对外动作先问人。\n\n写工单时先写验收标准，再写步骤。步骤里如果出现推送、发信、付钱，停下来。",
  },
  {
    id: "checkout",
    name: "原子签出",
    summary: "一张进行中的工单只有一名编制、一条运行。",
    body: "签出前看工单是不是已有 running 或 waiting 的运行。有，就拒绝，不要排队挤进去。\n\n做完把工单送到待验收，不要自己点完成。",
  },
  {
    id: "research",
    name: "研究笔记",
    summary: "每家产品只记一层：它多回答了什么，我们拿哪一条。",
    body: "分层再比较：控制面、编排运行时、工作室、可观测、事故处置、通用自动化。\n\n不摘抄 README。不把维护状态的原型写成地基。",
  },
  {
    id: "engineering",
    name: "本地实现",
    summary: "先让没有密钥的路径走通，再留真实模型的口。",
    body: "演示运行时把步骤、花费和审批写进同一条运行。\n\n接模型时只走 Chat Completions。密钥不进日志，不回给浏览器。",
  },
  {
    id: "layout",
    name: "当班格子",
    summary: "状态是整格的颜色，不是角落里的圆点。",
    body: "运行中用港蓝铺满一格，等人用港橙铺满一格，其余留在纸上。\n\n第一屏要同时看见目标和格子。不要用四张同样大小的指标卡当首页。",
  },
  {
    id: "copy",
    name: "发布说明",
    summary: "三行之内说清人能感知到的变化。",
    body: "不写「赋能」「闭环」「重磅」。写谁现在能做什么。\n\n对外发送走「对外通知」，默认关闭。",
  },
  {
    id: "budget",
    name: "预算哨兵",
    summary: "账对不上就不要建议动作。",
    body: "花费来自运行里的记录，按人和按日都能加总。\n\n到顶就暂停那位编制。暂停要人盖章，除非已经越过本人预算。",
  },
];

const tools: Tool[] = [
  { id: "search", name: "检索档案", summary: "只读查阅研究笔记和公开说明。", risk: "read", policy: "allow" },
  { id: "repo", name: "读仓库", summary: "只读查看工单和运行记录。", risk: "read", policy: "allow" },
  { id: "files", name: "写文件", summary: "改本地演示记录，不出这台机器。", risk: "write", policy: "allow" },
  { id: "preview", name: "发布预览", summary: "给工单打预览标签。演示不推远程。", risk: "external", policy: "ask" },
  { id: "pause", name: "暂停编制", summary: "停下某人的心跳，并退回他名下未处理的审批。", risk: "write", policy: "ask" },
  { id: "notify", name: "对外通知", summary: "向公司以外发送消息。默认关闭。", risk: "external", policy: "off" },
];

function hoursBefore(deps: Deps, hours: number): string {
  return new Date(deps.now().getTime() - hours * 3600_000).toISOString();
}

function task(
  deps: Deps,
  input: Pick<Task, "id" | "key" | "title" | "body" | "status" | "assigneeId" | "priority"> & { hours: number },
): Task {
  return {
    id: input.id,
    key: input.key,
    title: input.title,
    body: input.body,
    status: input.status,
    assigneeId: input.assigneeId,
    priority: input.priority,
    updatedAt: hoursBefore(deps, input.hours),
    comments: [],
  };
}

export function seed(deps: Deps = { now: () => new Date(), id: () => randomUUID() }): State {
  const usage: UsagePoint[] = [];
  for (let ago = 13; ago >= 0; ago -= 1) {
    const date = new Date(deps.now());
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - ago);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const factor = weekend ? 0.35 : 1;
    for (const person of roster) {
      const costCents = Math.round(person.weight * factor * 2800);
      usage.push({
        date: dayKey(date),
        agentId: person.id,
        model: person.model,
        tokensIn: costCents * 18,
        tokensOut: costCents * 7,
        costCents,
      });
    }
  }

  const agents: Agent[] = roster.map((person) => ({
    id: person.id,
    name: person.name,
    title: person.title,
    mandate: person.mandate,
    reportsTo: person.reportsTo,
    model: person.model,
    skills: person.skills,
    budgetCents: person.budgetCents,
    spentCents: usage.filter((point) => point.agentId === person.id).reduce((sum, point) => sum + point.costCents, 0),
    status: "idle",
    currentTaskId: null,
  }));

  let state: State = {
    version: STATE_VERSION,
    company: {
      id: "beichuang",
      name: "北窗",
      goal: "发布可自托管的控制面。一个人值守，每月上限 ¥4,800，对外动作先问人。",
      budgetCents: 480000,
    },
    agents,
    tasks: [
      task(deps, {
        id: "t12",
        key: "OPC-12",
        title: "写下本季目标和不做清单",
        body: "目标写进公司页。不做清单至少包括：节点画布、检查点时间旅行、多用户登录。验收：当班页能用一句话读到目标。",
        status: "done",
        assigneeId: "shen",
        priority: "high",
        hours: 30,
      }),
      task(deps, {
        id: "t14",
        key: "OPC-14",
        title: "汇报线：每人只有一个上级",
        body: "沈昭对董事会负责。其余五人向沈昭汇报。保存时检查会不会绕回自己。验收：编制页能看出这棵树。",
        status: "done",
        assigneeId: "shen",
        priority: "normal",
        hours: 26,
      }),
      task(deps, {
        id: "t18",
        key: "OPC-18",
        title: "六家平台的对照笔记",
        body: "按层写，不按热度写。每家留下一条会做进产品的借鉴，和一条明确不拿的东西。验收：研究文档能被工单指到。",
        status: "inbox",
        assigneeId: null,
        priority: "high",
        hours: 8,
      }),
      task(deps, {
        id: "t16",
        key: "OPC-16",
        title: "术语表：编制、工单、心跳、盖章",
        body: "四个词各用一句话。不要引进第二套近义词。验收：界面里的导航和术语表一致。",
        status: "review",
        assigneeId: "tang",
        priority: "normal",
        hours: 6,
      }),
      task(deps, {
        id: "t21",
        key: "OPC-21",
        title: "工单签出与预览标签",
        body: "进行中的工单不能被第二条运行再签出。预览标签走「发布预览」，策略是先问人。验收：拒绝第二次签出；没盖章之前不写标签。",
        status: "inbox",
        assigneeId: null,
        priority: "high",
        hours: 3,
      }),
      task(deps, {
        id: "t22",
        key: "OPC-22",
        title: "当班页的六格",
        body: "六个人各占一格。运行中整格港蓝，等人整格港橙。目标放在格子上面，两行内。验收：第一屏能同时看见目标和至少第一排格子。",
        status: "inbox",
        assigneeId: null,
        priority: "high",
        hours: 2,
      }),
      task(deps, {
        id: "t27",
        key: "OPC-27",
        title: "发布说明的三行",
        body: "等 OPC-21 的预览通过再写。三行，每行一件人能感知的变化。验收：不出现对外发送。",
        status: "inbox",
        assigneeId: "tang",
        priority: "normal",
        hours: 5,
      }),
      task(deps, {
        id: "t25",
        key: "OPC-25",
        title: "把 trace id 的做法写进补遗",
        body: "DeerFlow 用一个关联 id 穿过子任务。看 OPC 的 run id 是否已经承担这件事。验收：补遗不超过半页。",
        status: "inbox",
        assigneeId: null,
        priority: "low",
        hours: 4,
      }),
      task(deps, {
        id: "t31",
        key: "OPC-31",
        title: "写清对外通知何时才能打开",
        body: "工具现在是关闭。打开之前要写明谁批准、发给谁、失败如何撤回。验收：策略仍是关闭，条件写在技能正文里。",
        status: "inbox",
        assigneeId: "pei",
        priority: "normal",
        hours: 7,
      }),
      task(deps, {
        id: "t30",
        key: "OPC-30",
        title: "本月上限要不要改口",
        body: "公司上限 ¥4,800。近 14 日的账还在上限之下，但程野一个人的斜率更高。验收：要么维持上限并暂停，要么你写下一句新的上限。不要两样都做。",
        status: "blocked",
        assigneeId: "shen",
        priority: "high",
        hours: 1,
      }),
      task(deps, {
        id: "t33",
        key: "OPC-33",
        title: "近 14 日对账",
        body: "按人加总，对上预算条。发现要升级的动作就递审批，不要自己暂停。验收：审批里能看到建议，裴肃自己回到空闲。",
        status: "inbox",
        assigneeId: null,
        priority: "normal",
        hours: 2,
      }),
    ],
    runs: [],
    approvals: [],
    skills,
    tools,
    usage,
    settings: {
      demoMode: true,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4.1",
      apiKey: "",
    },
  };

  const research = startRun(state, "t18", "shen", researchSteps, deps);
  state = playSync(research.state, research.runId, deps);
  state = retime(state, research.runId, deps.now().getTime() - 5 * 3600_000);
  state = addComment(state, "t18", "你", "对照可以收。借鉴要落到功能上，不要写成摘抄。", deps);

  const patrol = startRun(state, "t33", "pei", patrolSteps, deps);
  state = playSync(patrol.state, patrol.runId, deps);
  state = retime(state, patrol.runId, deps.now().getTime() - 40 * 60_000);

  const checkout = startRun(state, "t21", "cheng", checkoutSteps, deps);
  state = playSync(checkout.state, checkout.runId, deps);
  state = retime(state, checkout.runId, deps.now().getTime() - 18 * 60_000);

  const layout = startRun(state, "t22", "jiang", layoutSteps, deps);
  state = advanceRun(layout.state, layout.runId, deps);
  state = advanceRun(state, layout.runId, deps);
  state = retime(state, layout.runId, deps.now().getTime() - 12 * 60_000);

  state = addComment(state, "t21", "程野", "签出锁先做成单人。发布预览先问你。", deps);
  return state;
}
