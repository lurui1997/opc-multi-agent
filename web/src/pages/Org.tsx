import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { Agent } from "../../../shared/types.ts";
import { api } from "../api";
import { agentStatusLabel } from "../labels";
import { useStore } from "../state";

export function Org() {
  const { data, setData, run } = useStore();
  const [form, setForm] = useState({ name: "", title: "", mandate: "", reportsTo: "shen", model: "" });
  if (!data) return null;
  const roots = data.agents.filter((agent) => agent.reportsTo === null);

  async function hire(event: FormEvent) {
    event.preventDefault();
    const next = await run(() =>
      api.createAgent({
        name: form.name,
        title: form.title,
        mandate: form.mandate,
        reportsTo: form.reportsTo || null,
        model: form.model,
      }),
    );
    if (next) {
      setData(next);
      setForm({ name: "", title: "", mandate: "", reportsTo: "shen", model: "" });
    }
  }

  return (
    <>
      <h1>编制</h1>
      <p className="lede">每人只向一个人汇报。沈昭对你负责。位置按汇报线排，不按忙碌程度重排。</p>
      <div className="board-you">董事会 · 你</div>
      <div className="reports">
        {roots.map((agent) => (
          <Branch key={agent.id} agent={agent} agents={data.agents} />
        ))}
      </div>
      <h2 style={{ marginTop: 28 }}>增加一位</h2>
      <form className="hire" onSubmit={(event) => void hire(event)}>
        <div>
          <label htmlFor="hire-name">姓名</label>
          <input id="hire-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        </div>
        <div>
          <label htmlFor="hire-title">职务</label>
          <input id="hire-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
        </div>
        <div className="wide">
          <label htmlFor="hire-mandate">职责</label>
          <input id="hire-mandate" value={form.mandate} onChange={(event) => setForm({ ...form, mandate: event.target.value })} />
        </div>
        <div>
          <label htmlFor="hire-boss">上级</label>
          <select id="hire-boss" value={form.reportsTo} onChange={(event) => setForm({ ...form, reportsTo: event.target.value })}>
            <option value="">董事会 · 你</option>
            {data.agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} · {agent.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="hire-model">模型路由</label>
          <input id="hire-model" value={form.model} placeholder={data.settings.model} onChange={(event) => setForm({ ...form, model: event.target.value })} />
        </div>
        <div className="wide">
          <button type="submit">记入编制</button>
        </div>
      </form>
    </>
  );
}

function Branch({ agent, agents }: { agent: Agent; agents: Agent[] }) {
  const children = agents.filter((item) => item.reportsTo === agent.id);
  return (
    <div>
      <Link to={`/agents/${agent.id}`} className="roster-row">
        <span className="roster-name">{agent.name}</span>
        <span>{agent.title}</span>
        <span className="muted">{agentStatusLabel[agent.status]}</span>
        <span className="muted roster-model">{agent.model}</span>
      </Link>
      {children.length > 0 ? (
        <div className="reports">
          {children.map((child) => (
            <Branch key={child.id} agent={child} agents={agents} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
