import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { pct, yuan } from "../../../shared/format.ts";
import { api } from "../api";
import { agentStatusLabel } from "../labels";
import { useStore } from "../state";

export function AgentPage() {
  const { agentId } = useParams();
  const { data, setData, run } = useStore();
  const [mandate, setMandate] = useState<string | null>(null);
  if (!data) return null;
  const agent = data.agents.find((item) => item.id === agentId);
  if (!agent) return <p>没有这位编制。</p>;
  const boss = data.agents.find((item) => item.id === agent.reportsTo);
  const tasks = data.tasks.filter((task) => task.assigneeId === agent.id);
  const reports = data.agents.filter((item) => item.reportsTo === agent.id);
  const live = data.runs.find(
    (item) => item.leadAgentId === agent.id && (item.status === "running" || item.status === "waiting"),
  );
  const text = mandate ?? agent.mandate;

  async function save(event: FormEvent) {
    event.preventDefault();
    const next = await run(() => api.updateAgent(agent!.id, { mandate: text }));
    if (next) {
      setData(next);
      setMandate(null);
    }
  }

  async function beat() {
    const next = await run(() => api.heartbeat(agent!.id));
    if (next) setData(next);
  }

  async function togglePause() {
    const next = await run(() => api.updateAgent(agent!.id, { status: agent!.status === "paused" ? "idle" : "paused" }));
    if (next) setData(next);
  }

  return (
    <>
      <p className="key">
        <Link to="/org">编制</Link> · {agentStatusLabel[agent.status]}
      </p>
      <h1>{agent.name}</h1>
      <p className="muted">
        {agent.title} · 向 {boss ? boss.name : "董事会"} 汇报 · {agent.model}
      </p>
      <p>
        近 14 日 {yuan(agent.spentCents)} / 预算 {yuan(agent.budgetCents)}（{pct(agent.spentCents, agent.budgetCents)}%）
      </p>
      <form onSubmit={(event) => void save(event)}>
        <label htmlFor="mandate">职责</label>
        <textarea id="mandate" value={text} onChange={(event) => setMandate(event.target.value)} />
        <div className="actions">
          <button type="submit">保存职责</button>
          <button type="button" className="ghost" onClick={() => void beat()}>
            记一笔心跳
          </button>
          <button type="button" className="ghost" onClick={() => void togglePause()}>
            {agent.status === "paused" ? "恢复" : "暂停"}
          </button>
        </div>
      </form>
      {reports.length > 0 ? (
        <p>
          下属：
          {reports.map((item, index) => (
            <span key={item.id}>
              {index > 0 ? "、" : ""}
              <Link to={`/agents/${item.id}`}>{item.name}</Link>
            </span>
          ))}
        </p>
      ) : null}
      {live ? (
        <>
          <h2>这一笔</h2>
          <p className="muted">
            <Link to={`/runs/${live.id}`}>打开运行</Link>
          </p>
          <div className="log">
            {live.events.slice(-4).map((event) => (
              <article key={event.id}>
                <p>{event.text}</p>
              </article>
            ))}
          </div>
        </>
      ) : null}
      <h2>名下工单</h2>
      {tasks.length === 0 ? <p className="muted">没有记在名下的工单。</p> : null}
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            <Link to={`/work/${task.id}`}>
              {task.key} {task.title}
            </Link>
          </li>
        ))}
      </ul>
      <h2>技能</h2>
      <div className="checks">
        {data.skills.map((skill) => (
          <label key={skill.id}>
            <input
              type="checkbox"
              checked={agent.skills.includes(skill.id)}
              onChange={(event) => {
                void run(async () => {
                  const next = await api.toggleSkill(agent.id, skill.id, event.target.checked);
                  setData(next);
                });
              }}
            />
            {skill.name}
          </label>
        ))}
      </div>
    </>
  );
}
