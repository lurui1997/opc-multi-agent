import { Link, useParams } from "react-router";
import { yuan } from "../../../shared/format.ts";
import { runStatusLabel } from "../labels";
import { useStore } from "../state";
import { relTime, spanTime } from "../time";

export function RunPage() {
  const { runId } = useParams();
  const { data } = useStore();
  if (!data) return null;
  const run = data.runs.find((item) => item.id === runId);
  if (!run) return <p>没有这次运行。</p>;
  const task = data.tasks.find((item) => item.id === run.taskId);
  const total = Math.max(1, ...run.spans.map((span) => span.startMs + span.durationMs));
  const name = (id: string) => data.agents.find((agent) => agent.id === id)?.name ?? id;

  return (
    <>
      <p className="key">
        <Link to="/runs">运行</Link>
        {task ? (
          <>
            {" "}
            · <Link to={`/work/${task.id}`}>{task.key}</Link>
          </>
        ) : null}
      </p>
      <h1>{task?.title ?? "一次运行"}</h1>
      <p className="muted">
        {runStatusLabel[run.status]} · {yuan(run.costCents)} · {(run.tokensIn + run.tokensOut).toLocaleString("zh-CN")} tokens · 开始于 {relTime(run.startedAt)}
      </p>
      <div className="split">
        <section>
          <h2>事件</h2>
          <div className="log">
            {run.events.map((event) => (
              <article key={event.id}>
                <time dateTime={event.at}>
                  {name(event.agentId)} · {relTime(event.at)}
                </time>
                <p>{event.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section>
          <h2>瀑布</h2>
          <div className="legend">
            <span><i className="swatch" style={{ background: "#14324f" }} /> 模型</span>
            <span><i className="swatch" style={{ background: "#10211c" }} /> 工具</span>
            <span><i className="swatch" style={{ background: "#3d6b58" }} /> 步骤</span>
            <span><i className="swatch" style={{ boxShadow: "inset 0 0 0 1px #10211c" }} /> 移交</span>
            <span><i className="swatch" style={{ background: "#e4572e" }} /> 审批</span>
          </div>
          <div className="table-scroll">
            <div className="wf">
              {run.spans.map((span) => (
                <div className="wf-row" key={span.id}>
                  <div className="wf-name">
                    {name(span.agentId)} · {span.name}
                  </div>
                  <div className="wf-track">
                    <div
                      className="bar"
                      data-kind={span.kind}
                      data-status={span.status}
                      style={{
                        left: `${(span.startMs / total) * 100}%`,
                        width: `${Math.max((span.durationMs / total) * 100, 1.2)}%`,
                      }}
                    />
                  </div>
                  <div className="wf-time">{spanTime(span.durationMs)}</div>
                </div>
              ))}
            </div>
          </div>
          {run.costCents > 0 ? <p className="muted">条上的花费已计入 {name(run.leadAgentId)} 与接手的人，并加进用量。</p> : null}
        </section>
      </div>
    </>
  );
}
