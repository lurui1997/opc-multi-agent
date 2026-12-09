import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useStore } from "./state";

const links = [
  ["/", "当班"],
  ["/org", "编制"],
  ["/work", "工单"],
  ["/runs", "运行"],
  ["/approvals", "审批"],
  ["/skills", "技能"],
  ["/usage", "用量"],
  ["/settings", "设置"],
] as const;

export function Shell() {
  const { data, error, flash } = useStore();
  const { pathname } = useLocation();
  const pending = data?.approvals.filter((item) => item.status === "pending").length ?? 0;

  useEffect(() => {
    const current = links.find(([href]) => (href === "/" ? pathname === "/" : pathname.startsWith(href)));
    document.title = current ? `${current[1]} · 北窗 OPC` : "北窗 OPC";
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#main">
        跳到内容
      </a>
      <header className="header">
        <div className="header-inner">
          <div className="header-row">
            <NavLink to="/" className="brand" end>
              <span className="wordmark">OPC</span>
              <span className="company">{data?.company.name ?? "北窗"}</span>
            </NavLink>
            <span className="mode">{data ? (data.settings.demoMode ? "演示" : "已接模型") : "连接中"}</span>
          </div>
          <nav className="nav" aria-label="主导航">
            {links.map(([href, label]) => (
              <NavLink key={href} to={href} end={href === "/"}>
                {label}
                {href === "/approvals" && pending > 0 ? <span className="count">{pending}</span> : null}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="wrap">
        {error ? <p className="flash" role="alert">{error}。确认 npm run dev 已启动。</p> : null}
        {flash ? <p className="flash" role="alert">{flash}</p> : null}
        {data ? <Outlet /> : !error ? <p>正在读取编制。</p> : null}
      </main>
      <p className="wrap foot">
        演示编制。页面上的账、评分和运行都在本地生成，不是生产遥测。
        {import.meta.env.VITE_OPC_STATIC === "1" ? "这份编制记在这台浏览器里。" : ""}
      </p>
    </>
  );
}
