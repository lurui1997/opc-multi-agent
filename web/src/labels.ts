import type { AgentStatus, Grade, RunStatus, TaskStatus } from "../../shared/types.ts";

export const agentStatusLabel: Record<AgentStatus, string> = {
  idle: "空闲",
  running: "运行中",
  waiting: "等人",
  paused: "已暂停",
  error: "异常",
};

export const taskStatusLabel: Record<TaskStatus, string> = {
  inbox: "待签出",
  doing: "进行",
  review: "待验收",
  done: "完成",
  blocked: "堵住",
};

export const runStatusLabel: Record<RunStatus, string> = {
  running: "运行中",
  waiting: "等人",
  succeeded: "已完成",
  failed: "失败",
  cancelled: "已取消",
};

export const gradeLabel: Record<Grade, string> = {
  act: "可执行",
  confirm: "需确认",
  escalate: "要升级",
};

export const priorityLabel = { low: "低", normal: "普通", high: "高" } as const;

export const policyLabel = { allow: "允许", ask: "先问", off: "关闭" } as const;

export const riskLabel = { read: "只读", write: "会改", external: "对外" } as const;
