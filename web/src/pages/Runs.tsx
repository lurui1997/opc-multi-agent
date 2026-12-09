import { Link } from "react-router";
import { yuan } from "../../../shared/format.ts";
import { runStatusLabel } from "../labels";
import { useStore } from "../state";
import { relTime, spanTime } from "../time";

export function Runs() {
  const { data } = useStore();
  if (!data) return null;
  return (
    <>
      <h1>运行</h1>
      <p className="lede">每一次签出是一条运行。移交、花费和审批都挂在同一个编号上。</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>状态</th>
              <th>工单</th>
              <th>参与</th>
              <th className="num">耗时</th>
              <th className="num">花费</th>
              <th>开始</th>
            </tr>
          </thead>
          <tbody>
            {data.runs.map((run) => {
              const task = data.tasks.find((item) => item.id === run.taskId);
              const names = [...new Set(run.events.map((event) => event.agentId))]
                .map((id) => data.agents.find((agent) => agent.id === id)?.name ?? id)
                .join(" → ");
              return (
                <tr key={run.id}>
                  <td>
                    <Link to={`/runs/${run.id}`}>{runStatusLabel[run.status]}</Link>
                  </td>
                  <td>{task ? `${task.key} ${task.title}` : run.taskId}</td>
                  <td>{names}</td>
                  <td className="num">{spanTime(run.clockMs)}</td>
                  <td className="num">{yuan(run.costCents)}</td>
                  <td>{relTime(run.startedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
