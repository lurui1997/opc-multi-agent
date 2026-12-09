import { api } from "../api";
import { gradeLabel } from "../labels";
import { Slip } from "../slip";
import { useStore } from "../state";
import { relTime } from "../time";

export function Approvals() {
  const { data, setData, run } = useStore();
  if (!data) return null;
  const pending = data.approvals.filter((item) => item.status === "pending");
  const done = data.approvals.filter((item) => item.status !== "pending");
  const name = (id: string) => data.agents.find((agent) => agent.id === id)?.name ?? id;
  const tool = (id: string) => data.tools.find((item) => item.id === id)?.name ?? id;

  return (
    <>
      <h1>审批</h1>
      <p className="lede">分档是演示脚本写的，用来告诉你这一张该自己拍，还是该升级。策略仍是先问人，分档不代替盖章。</p>
      {pending.length === 0 ? <p>没有等你的动作。</p> : null}
      <div className="stack">
        {pending.map((approval) => (
          <Slip
            key={approval.id}
            approval={approval}
            agentName={name(approval.agentId)}
            toolName={tool(approval.toolId)}
            onDecide={async (decision, note) => {
              const next = await run(() => api.decide(approval.id, decision, note));
              if (next) setData(next);
            }}
          />
        ))}
      </div>
      <h2 style={{ marginTop: 28 }}>已经处理</h2>
      {done.length === 0 ? <p className="muted">还没有盖过章。</p> : null}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>结果</th>
              <th>事项</th>
              <th>分档</th>
              <th>附言</th>
              <th>时间</th>
            </tr>
          </thead>
          <tbody>
            {done.map((approval) => (
              <tr key={approval.id}>
                <td>{approval.status === "approved" ? "通过" : "退回"}</td>
                <td>
                  {name(approval.agentId)} · {approval.title}
                </td>
                <td>{gradeLabel[approval.grade]}</td>
                <td>{approval.note || "—"}</td>
                <td>{approval.decidedAt ? relTime(approval.decidedAt) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
