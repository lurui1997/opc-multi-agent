import { useState, type FormEvent } from "react";
import type { ToolPolicy } from "../../../shared/types.ts";
import { api } from "../api";
import { policyLabel, riskLabel } from "../labels";
import { useStore } from "../state";

export function Skills() {
  const { data, setData, run } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;

  return (
    <>
      <h1>技能与工具</h1>
      <p className="lede">技能是给编制看的正文。工具策略会改变下一次运行：允许就直接做，先问就停在审批，关闭就让这次运行失败。</p>
      <div className="split">
        <section>
          <h2>工具</h2>
          {data.tools.map((tool) => (
            <article key={tool.id} className="skill">
              <h3>
                {tool.name}
                <span className="muted"> · {riskLabel[tool.risk]}</span>
              </h3>
              <p className="muted">{tool.summary}</p>
              <label htmlFor={`policy-${tool.id}`}>策略</label>
              <select
                id={`policy-${tool.id}`}
                value={tool.policy}
                onChange={(event) => {
                  const policy = event.target.value as ToolPolicy;
                  void run(async () => {
                    const next = await api.setToolPolicy(tool.id, policy);
                    setData(next);
                  });
                }}
              >
                {(Object.keys(policyLabel) as ToolPolicy[]).map((policy) => (
                  <option key={policy} value={policy}>
                    {policyLabel[policy]}
                  </option>
                ))}
              </select>
            </article>
          ))}
        </section>
        <section>
          <h2>技能</h2>
          {data.skills.map((skill) => (
            <article key={skill.id} className="skill">
              <h3>{skill.name}</h3>
              <p>{skill.summary}</p>
              <div className="checks">
                {data.agents.map((agent) => {
                  const on = agent.skills.includes(skill.id);
                  return (
                    <label key={agent.id}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(event) => {
                          void run(async () => {
                            const next = await api.toggleSkill(agent.id, skill.id, event.target.checked);
                            setData(next);
                          });
                        }}
                      />
                      {agent.name}
                    </label>
                  );
                })}
              </div>
              <button type="button" className="ghost" onClick={() => setOpen(open === skill.id ? null : skill.id)}>
                {open === skill.id ? "收起正文" : "看正文"}
              </button>
              {open === skill.id ? <SkillEditor id={skill.id} body={skill.body} /> : null}
            </article>
          ))}
        </section>
      </div>
    </>
  );
}

function SkillEditor({ id, body }: { id: string; body: string }) {
  const { setData, run } = useStore();
  const [text, setText] = useState(body);
  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void run(async () => {
          const next = await api.updateSkill(id, text);
          setData(next);
        });
      }}
    >
      <label htmlFor={`skill-${id}`}>正文</label>
      <textarea id={`skill-${id}`} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="actions">
        <button type="submit">保存正文</button>
      </div>
    </form>
  );
}
