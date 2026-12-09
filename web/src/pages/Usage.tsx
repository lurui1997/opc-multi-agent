import { yuan } from "../../../shared/format.ts";
import { useStore } from "../state";

export function Usage() {
  const { data } = useStore();
  if (!data) return null;
  const days = [...new Set(data.usage.map((point) => point.date))].sort();
  const totals = days.map((date) => data.usage.filter((point) => point.date === date).reduce((sum, point) => sum + point.costCents, 0));
  const max = Math.max(1, ...totals);
  const byAgent = data.agents.map((agent) => {
    const rows = data.usage.filter((point) => point.agentId === agent.id);
    return {
      agent,
      cost: rows.reduce((sum, point) => sum + point.costCents, 0),
      tokens: rows.reduce((sum, point) => sum + point.tokensIn + point.tokensOut, 0),
    };
  });
  const byModel = new Map<string, number>();
  for (const point of data.usage) byModel.set(point.model, (byModel.get(point.model) ?? 0) + point.costCents);

  return (
    <>
      <h1>用量</h1>
      <p className="lede">近 14 日按本地记录加总。运行里新产生的花费会加到今天，并记到对应的人。</p>
      <div className="bars" aria-hidden="true">
        {totals.map((cost, index) => (
          <span key={days[index]} style={{ ["--h" as string]: `${(cost / max) * 100}%` }} data-last={index === totals.length - 1} />
        ))}
      </div>
      <div className="day-labels" aria-hidden="true">
        {days.map((day) => (
          <span key={day}>{day.slice(5)}</span>
        ))}
      </div>
      <div className="table-scroll">
        <table>
          <caption>按人</caption>
          <thead>
            <tr>
              <th>编制</th>
              <th>模型路由</th>
              <th className="num">tokens</th>
              <th className="num">已记</th>
              <th className="num">预算</th>
            </tr>
          </thead>
          <tbody>
            {byAgent.map(({ agent, cost, tokens }) => (
              <tr key={agent.id}>
                <td>{agent.name}</td>
                <td>{agent.model}</td>
                <td className="num">{tokens.toLocaleString("zh-CN")}</td>
                <td className="num">{yuan(cost)}</td>
                <td className="num">{yuan(agent.budgetCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-scroll">
        <table>
          <caption>按模型路由</caption>
          <thead>
            <tr>
              <th>路由</th>
              <th className="num">已记</th>
            </tr>
          </thead>
          <tbody>
            {[...byModel.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([model, cost]) => (
                <tr key={model}>
                  <td>{model}</td>
                  <td className="num">{yuan(cost)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
