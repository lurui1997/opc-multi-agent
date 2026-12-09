import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { PublicState, Task, TaskStatus } from "../../../shared/types.ts";
import { api } from "../api";
import { taskStatusLabel } from "../labels";
import { useStore } from "../state";

const columns: TaskStatus[] = ["inbox", "doing", "review", "done"];

export function Work() {
  const { data, setData, run } = useStore();
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  if (!data) return null;
  const blocked = data.tasks.filter((task) => task.status === "blocked");

  async function create(event: FormEvent) {
    event.preventDefault();
    const next = await run(() => api.createTask({ title, assigneeId: assigneeId || null, priority: "normal" }));
    if (next) {
      setData(next);
      setTitle("");
    }
  }

  return (
    <>
      <h1>工单</h1>
      <p className="lede">一张工单在同一时间只交给一个人。进行中若已有运行，不能再签出第二条。</p>
      <form className="composer" onSubmit={(event) => void create(event)}>
        <div>
          <label htmlFor="task-title">新工单</label>
          <input id="task-title" value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="用一句话写清要验收的事" />
        </div>
        <div>
          <label htmlFor="task-owner">先记在谁名下</label>
          <select id="task-owner" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">先不指定</option>
            {data.agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit">放入待签出</button>
      </form>
      {blocked.length > 0 ? (
        <section className="strip">
          <h2>堵住 {blocked.length}</h2>
          {blocked.map((task) => (
            <Job key={task.id} task={task} data={data} />
          ))}
        </section>
      ) : null}
      <div className="bays">
        {columns.map((status) => {
          const tasks = data.tasks.filter((task) => task.status === status);
          return (
            <section className="bay" key={status}>
              <h2>
                {taskStatusLabel[status]} {tasks.length}
              </h2>
              {tasks.length === 0 ? <p className="muted">这一列是空的。</p> : null}
              {tasks.map((task) => (
                <Job key={task.id} task={task} data={data} />
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Job({ task, data }: { task: Task; data: PublicState }) {
  const owner = data.agents.find((agent) => agent.id === task.assigneeId);
  return (
    <Link to={`/work/${task.id}`} className="job">
      <span className="key">{task.key}</span>
      <strong>{task.title}</strong>
      <span className="muted">
        {owner ? owner.name : "未指定"}
        {task.priority === "high" ? <span className="high"> · 高</span> : null}
      </span>
    </Link>
  );
}
