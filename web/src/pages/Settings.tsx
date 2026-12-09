import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { useStore } from "../state";

export function Settings() {
  const { data, setData, run } = useStore();
  const [demoMode, setDemoMode] = useState(true);
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!data || dirty) return;
    setDemoMode(data.settings.demoMode);
    setBaseUrl(data.settings.baseUrl);
    setModel(data.settings.model);
  }, [data, dirty]);
  if (!data) return null;

  async function save(event: FormEvent) {
    event.preventDefault();
    const next = await run(() =>
      api.saveSettings({
        demoMode,
        baseUrl,
        model,
        apiKey: apiKey.trim() ? apiKey.trim() : undefined,
      }),
    );
    if (next) {
      setData(next);
      setApiKey("");
      setDirty(false);
      setMessage("已保存。");
    }
  }

  async function test() {
    const result = await run(() => api.testSettings());
    if (result) setMessage(result.message);
  }

  async function clearKey() {
    const next = await run(() => api.saveSettings({ clearKey: true }));
    if (next) {
      setData(next);
      setMessage("密钥已从本机状态里清掉。");
    }
  }

  async function reset() {
    if (!armed) {
      setArmed(true);
      return;
    }
    const next = await run(() => api.reset());
    if (next) {
      setData(next);
      setDirty(false);
      setArmed(false);
      setMessage("已回到初始演示编制。");
    }
  }

  return (
    <>
      <h1>设置</h1>
      <p className="lede">
        演示开着时，规划按钮写本地拆解，测试也不会访问网络。关掉演示并填入密钥后，规划走 OpenAI 兼容的 <code>POST /chat/completions</code>。工具步骤仍由演示运行时执行。
      </p>
      {import.meta.env.VITE_OPC_STATIC === "1" ? (
        <p className="lede">
          这个页面是静态站，没有服务端。浏览器会直接请求你填的基址，官方接口常常因跨域拒绝网页。密钥只写在这台浏览器的 localStorage，本页脚本能读到它，不会进仓库。不要在公用电脑上保存。
        </p>
      ) : (
        <p className="muted">密钥只写在本机 data/state.json，接口不把原文返回。</p>
      )}
      <form className="hire" onSubmit={(event) => void save(event)}>
        <div className="wide">
          <label>
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(event) => {
                setDirty(true);
                setDemoMode(event.target.checked);
              }}
            />{" "}
            使用演示运行时
          </label>
        </div>
        <div className="wide">
          <label htmlFor="base">接口基址</label>
          <input
            id="base"
            value={baseUrl}
            onChange={(event) => {
              setDirty(true);
              setBaseUrl(event.target.value);
            }}
          />
        </div>
        <div>
          <label htmlFor="model">默认模型</label>
          <input
            id="model"
            value={model}
            onChange={(event) => {
              setDirty(true);
              setModel(event.target.value);
            }}
          />
        </div>
        <div>
          <label htmlFor="key">密钥</label>
          <input
            id="key"
            type="password"
            autoComplete="off"
            value={apiKey}
            placeholder={data.settings.apiKeySet ? `已保存 ${data.settings.apiKeyMask}` : "还没有密钥"}
            onChange={(event) => {
              setDirty(true);
              setApiKey(event.target.value);
            }}
          />
        </div>
        <div className="wide actions">
          <button type="submit">保存</button>
          <button type="button" className="ghost" onClick={() => void test()}>
            测试连接
          </button>
          <button type="button" className="ghost" onClick={() => void clearKey()} disabled={!data.settings.apiKeySet}>
            清除密钥
          </button>
        </div>
      </form>
      {message ? <p role="status">{message}</p> : null}
      <h2 style={{ marginTop: 28 }}>演示数据</h2>
      <p className="muted">恢复会丢掉你在这次本地状态里改过的工单、编制和密钥。</p>
      <button type="button" className="ghost" onClick={() => void reset()}>
        {armed ? "确认恢复" : "恢复演示编制"}
      </button>
    </>
  );
}
