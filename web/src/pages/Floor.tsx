import { Link } from "react-router";
import { pct, yuan } from "../../../shared/format.ts";
import type { Agent, Approval, PublicState, Task } from "../../../shared/types.ts";
import { api } from "../api";
import { agentStatusLabel } from "../labels";
import { Slip } from "../slip";
import { useStore } from "../state";
import { relTime } from "../time";

function line(agent: Agent, tasks: Task[], approvals: Approval[]) {
  const task = tasks.find((item) => item.id === agent.currentTaskId);
  const pending = approvals.filter((item) => item.agentId === agent.id && item.status === "pending");
  if (agent.status === "waiting") return pending[0] ? `停在${pending[0].title}` : "停在审批";
  if (agent.status === "running") {
    return task ? (
      <>
        在做 {task.key}
        <br />
        {task.title}
      </>
    ) : (
      "运行中"
    );
  }
  if (agent.status === "paused") return "心跳已停";
  if (agent.status === "error") return "运行异常";
  if (pending.length) return `${pending.length} 件建议等你盖章`;
  return "这一拍没有签出的工单";
}

function rank(approval: Approval): number {
  if (approval.grade === "escalate") return 0;
  if (approval.grade === "confirm") return 1;
  return 2;
}

export function Floor() {
  const { data, setData, run } = useStore();
  if (!data) return null;
  const pending = data.approvals.filter((item) => item.status === "pending").sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt));
  const lead = pending[0];
  const handoffs = data.runs
    .flatMap((runItem) => runItem.events.filter((event) => event.kind === "handoff").map((event) => ({ ...event, runId: runItem.id })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4);

  return (
    <>
      <h1>当班</h1>
      <p className="goal">
        {data.company.goal.split("。")[0]}。
        <br />
        {data.company.goal.split("。").slice(1).join("。")}
      </p>
      <section className="berth" aria-label="编制泊位">
        {data.agents.map((agent) => {
          const ratio = Math.min(100, pct(agent.spentCents, agent.budgetCents));
          return (
            <Link key={agent.id} to={`/agents/${agent.id}`} className="plate" data-status={agent.status}>
              <p className="plate-k">{agentStatusLabel[agent.status]}</p>
              <p className="plate-name">{agent.name}</p>
              <p className="plate-title muted">{agent.title}</p>
              <p className="plate-now">{line(agent, data.tasks, data.approvals)}</p>
              <div className="filament" aria-hidden="true">
                <span style={{ width: `${ratio}%` }} />
              </div>
              <p className="plate-money">
                {yuan(agent.spentCents)} / {yuan(agent.budgetCents)}
              </p>
            </Link>
          );
        })}
      </section>
      <div className="floor-lower">
        <section>
          <h2>等你盖章</h2>
          {lead ? (
            <Slip
              approval={lead}
              agentName={nameOf(data, lead.agentId)}
              toolName={data.tools.find((tool) => tool.id === lead.toolId)?.name ?? lead.toolId}
              onDecide={async (decision, note) => {
                const next = await run(() => api.decide(lead.id, decision, note));
                if (next) setData(next);
              }}
            />
          ) : (
            <p className="lede">没有停着等你的动作。编制要么在跑，要么这一拍是空的。</p>
          )}
          {pending.length > 1 ? (
            <p>
              <Link to="/approvals">还有 {pending.length - 1} 张在审批里</Link>
            </p>
          ) : null}
        </section>
        <Ledger data={data} />
      </div>
      <section className="handoffs">
        <h2>最近的移交</h2>
        {handoffs.length === 0 ? <p className="muted">还没有人把工作交给下一位。</p> : null}
        <ol>
          {handoffs.map((event) => (
            <li key={event.id}>
              <Link to={`/runs/${event.runId}`}>{event.text}</Link>
              <span className="muted"> · {relTime(event.at)}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function nameOf(data: PublicState, id: string) {
  return data.agents.find((agent) => agent.id === id)?.name ?? id;
}

function Ledger({ data }: { data: PublicState }) {
  const spent = data.agents.reduce((sum, agent) => sum + agent.spentCents, 0);
  return (
    <div className="table-scroll">
      <table>
        <caption>
          近 14 日已记 {yuan(spent)}，本月上限 {yuan(data.company.budgetCents)}
        </caption>
        <thead>
          <tr>
            <th>编制</th>
            <th className="num">已记</th>
            <th className="num">预算</th>
          </tr>
        </thead>
        <tbody>
          {data.agents.map((agent) => (
            <tr key={agent.id}>
              <td>
                {agent.name}
                <span className="muted"> · {agent.title}</span>
              </td>
              <td className="num">{yuan(agent.spentCents)}</td>
              <td className="num">{yuan(agent.budgetCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
