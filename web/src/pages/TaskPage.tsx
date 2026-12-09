import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import type { TaskStatus } from "../../../shared/types.ts";
import { api } from "../api";
import { priorityLabel, runStatusLabel, taskStatusLabel } from "../labels";
import { useStore } from "../state";
import { relTime } from "../time";

export function TaskPage() {
  const { taskId } = useParams();
  const { data, setData, run } = useStore();
  const [comment, setComment] = useState("");
  const [agentId, setAgentId] = useState("");
  const [planning, setPlanning] = useState(false);
  if (!data) return null;
  const task = data.tasks.find((item) => item.id === taskId);
  if (!task) return <p>没有这张工单。</p>;
  const runs = data.runs.filter((item) => item.taskId === task.id);
  const active = runs.find((item) => item.status === "running" || item.status === "waiting");
  const owner = data.agents.find((agent) => agent.id === task.assigneeId);
  const starter = agentId || task.assigneeId || data.agents[0]?.id || "";

  async function move(status: TaskStatus) {
    const next = await run(() => api.moveTask(task!.id, status));
    if (next) setData(next);
  }

  async function start() {
    const next = await run(() => api.startRun(task!.id, starter));
    if (next) setData(next);
  }

  async function sendComment(event: FormEvent) {
    event.preventDefault();
    const next = await run(() => api.comment(task!.id, comment));
    if (next) {
      setData(next);
      setComment("");
    }
  }

  async function plan() {
    setPlanning(true);
    const next = await run(() => api.plan(task!.id));
    if (next) setData(next);
    setPlanning(false);
  }

  return (
    <>
      <p className="key">
        <Link to="/work">工单</Link> · {task.key}
      </p>
      <h1>{task.title}</h1>
      <p className="muted">
        {taskStatusLabel[task.status]} · {owner ? owner.name : "未指定"} · {priorityLabel[task.priority]} · {relTime(task.updatedAt)}
      </p>
      <p className="prose">{task.body || "还没有正文。验收标准可以写在评论里。"}</p>
      <div className="actions">
        {task.status !== "doing" && task.status !== "done" ? (
          <button type="button" onClick={() => void move("doing")} disabled={!task.assigneeId}>
            放进进行
          </button>
        ) : null}
        {task.status === "doing" ? (
          <button type="button" onClick={() => void move("review")}>
            送去验收
          </button>
        ) : null}
        {task.status === "review" ? (
          <button type="button" className="dock" onClick={() => void move("done")}>
            验收通过
          </button>
        ) : null}
        {task.status === "done" || task.status === "blocked" || task.status === "review" ? (
          <button type="button" className="ghost" onClick={() => void move(task.status === "review" ? "doing" : "inbox")}>
            {task.status === "review" ? "退回进行" : "退回待签出"}
          </button>
        ) : null}
        {task.status === "doing" || task.status === "inbox" ? (
          <button type="button" className="ghost" onClick={() => void move("blocked")}>
            标记堵住
          </button>
        ) : null}
      </div>
      <section className="split" style={{ marginTop: 22 }}>
        <div>
          <h2>运行</h2>
          {active ? (
            <p>
              <Link to={`/runs/${active.id}`}>
                {runStatusLabel[active.status]} · 打开这次运行
              </Link>
            </p>
          ) : (
            <div className="composer">
              <div>
                <label htmlFor="starter">由谁签出</label>
                <select id="starter" value={starter} onChange={(event) => setAgentId(event.target.value)}>
                  {data.agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name} · {agent.title}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={() => void start()} disabled={task.status === "done"}>
                开始运行
              </button>
            </div>
          )}
          {runs.length === 0 ? <p className="muted">还没有运行。</p> : null}
          <ul>
            {runs.map((item) => (
              <li key={item.id}>
                <Link to={`/runs/${item.id}`}>
                  {runStatusLabel[item.status]} · {relTime(item.startedAt)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>评论</h2>
          <button type="button" className="ghost" onClick={() => void plan()} disabled={planning}>
            {planning ? "主理在写…" : "让主理写拆解"}
          </button>
          {task.comments.map((item) => (
            <article key={item.id} className="comment">
              <strong>{item.author}</strong>
              <span className="muted"> · {relTime(item.at)}</span>
              <p>{item.body}</p>
            </article>
          ))}
          <form onSubmit={(event) => void sendComment(event)}>
            <label htmlFor="comment">写一句</label>
            <textarea id="comment" value={comment} onChange={(event) => setComment(event.target.value)} required />
            <div className="actions">
              <button type="submit">记入工单</button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
