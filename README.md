# 北窗 OPC

一个人值守的多 Agent 管理平台。打开就能看见三件事：谁在干活，哪一件等你盖章，这个月的账走到哪了。

OPC is a local control plane for a small company of agents. It is a floor, a ledger, and a stamp — not a chat window, and not a node canvas.

演示公司叫北窗。六位编制、工单、运行、审批和近 14 日用量都在本地生成。没有模型密钥也能把界面走完。设置里可以改成 OpenAI 兼容的补全接口，只用于「让主理写拆解」和连接测试；工具步骤仍然按演示脚本走。

## 特性

- **编制。** 每人只向一个人汇报，沈昭对你负责。可以加人、改职责、暂停心跳。组织按汇报线排，不按忙碌程度重排。
- **工单。** 待签出、进行、待验收、完成、堵住。一张工单同一时间只签给一个人；进行中已有运行时，不能再开第二条。
- **运行。** 一次签出是一条运行。事件日志和瀑布挂在同一个编号上：模型、工具、步骤、移交、审批。移交是单独的一行，不是混在日志里的一句调用。
- **审批。** 盖章条按演示脚本分成三档：可执行、需确认、要升级。通过后同一条运行继续；退回会堵住工单。暂停某人会取消他正在等的运行，并退回他名下还没处理的审批。
- **技能与工具。** 技能是给编制看的正文。工具策略是允许、先问、关闭。先问会在下一次运行里停下等盖章；关闭会让这次运行失败。
- **用量。** 近 14 日按人、按模型路由记账。运行里新产生的花费加到当天，也加到对应的人。预算用完会暂停。
- **模型接口。** 默认演示，不访问网络。关掉演示并填入基址和密钥后，规划走 `POST {baseUrl}/chat/completions`。本地服务把密钥写在 `data/state.json`；GitHub Pages 把密钥写在这台浏览器的 localStorage。接口都不把原文返回，仓库里也不会出现密钥。

分数是演示脚本里的档，用来告诉你这一张该自己拍还是该升级。它不是生产评分器。这里也没有检查点分叉、真实沙箱，或拉起本机 Claude Code / Codex 的适配器。

## 界面

当班。橙色是等人盖章，深青是正在跑。账和最近的移交在同一屏。

![当班](docs/screenshots/floor.png)

盖章通过「要不要暂停程野」之后，程野心跳停下，原来等他的那张预览一并退回。

![盖章之后](docs/screenshots/after-approve.png)

编制按汇报线排开。

![编制](docs/screenshots/org.png)

工单四列。堵住的单独放在上面。

![工单](docs/screenshots/work.png)

一次运行的事件和瀑布。

![运行详情](docs/screenshots/run.png)

审批按分档呈现，附言留在同一张条子上。

![审批](docs/screenshots/approvals.png)

用量从同一份本地记录出。

![用量](docs/screenshots/usage.png)

窄屏把六格收成一列，导航可以横滑。

![当班，窄屏](docs/screenshots/floor-mobile.png)

## 架构

同一套 `server/session.ts` 管签出、心跳、盖章和预算。本地跑的时候它前面有 Express；静态站上它直接跑在浏览器里。reducer、演示脚本和种子数据没有第二份。

```
本地
  浏览器 Vite :5173  --/api-->  Express :8787  --写入-->  data/state.json
                                    │
                                    └─ Session（reducer + 演示脚本）

GitHub Pages
  浏览器  /opc-multi-agent/
     └─ 同一份 Session，状态写入 localStorage
```

- 前端：Vite、React 19、TypeScript、React Router。字体自托管（Familjen Grotesk、Noto Sans SC、Noto Serif SC），不请求字体 CDN。
- 服务：Express 5、TypeScript。没有外部数据库。静态构建不包含 Express。
- 状态版本写在 `shared/types.ts`。文件或 localStorage 的版本对不上时会回到演示编制。
- 本地开发时 `GET /api/stream` 用 SSE 通知客户端重新拉取 `GET /api/state`。静态站没有这条流，页面直接订阅内存里的会话。
- 开发时 Vite 把 `/api` 转到 `8787`。`npm start` 直接托管 base 为 `/` 的 `web/dist`。

调研笔记在 [docs/research.md](docs/research.md)：每家产品的能力、架构、不足，以及 OPC 拿来和故意不拿的部分。实现是独立编写的，没有复制那些仓库的代码。

## 本地启动

需要 Node.js 20 或更新。

```bash
npm install
npm run dev
```

浏览器打开 <http://localhost:5173>。

其他命令：

```bash
npm test          # 签出、审批、预算、工具策略
npm run typecheck
npm run build
npm start         # 先 build。默认端口 8787，可用 PORT 覆盖
npm run build:pages && npm run preview:pages
```

`preview:pages` 把静态产物挂在 <http://127.0.0.1:4173/opc-multi-agent/>，用来核对 GitHub Pages 的子路径。

恢复最初的演示编制：在设置里点「恢复演示编制」。本地服务也可以删掉 `data/state.json` 后重启。静态站清掉这个站点的 localStorage 再刷新。恢复会丢掉你改过的工单、编制和密钥。

### 接上真实模型

设置里关掉「使用演示运行时」，填写接口基址（例如 `https://api.openai.com/v1`）、模型名和密钥，保存后点「测试连接」。通过之后，工单页的「让主理写拆解」会请求该接口。工具步骤、签出和瀑布仍按演示脚本执行，不会把工单交给一个不受控的代理进程。

本地服务由 Express 代发请求，密钥留在 `data/state.json`。静态站由浏览器直接请求你填的基址：官方接口常常拒绝网页来源，密钥只存在这台浏览器的 localStorage，本页脚本能读到它。不要在公用电脑上保存，也不要把密钥写进仓库。

## GitHub Pages

线上地址：<https://lurui1997.github.io/opc-multi-agent/>

推送到 `main` 时，`.github/workflows/pages.yml` 会安装依赖、跑测试、用 `actions/configure-pages` 取站点前缀、执行 `npm run build:pages`，再用 `actions/upload-pages-artifact` 和 `actions/deploy-pages` 发布 `web/dist`。同一个工作流也可以在 Actions 里对手动 `workflow_dispatch`。

第一次发布前，到仓库 Settings → Pages → Build and deployment，把 Source 选成 GitHub Actions。没选过的话，`configure-pages` 会报 Pages site Not Found。选好之后重跑名为 pages 的工作流。

静态构建做了这几件事：

- `base` 是 `/opc-multi-agent/`，脚本、样式和自托管字体都带这个前缀。
- 业务走浏览器里的 `Session`，状态在 `localStorage` 键 `opc.beichuang.state`。
- 仍用 BrowserRouter。GitHub Pages 对不存在的路径返回 `404.html`，它把地址改写成 `/?/原来的路径`，`index.html` 再还原，刷新子页面不会停在 404。

静态站上做不到的事：没有 Express，没有 SSE，没有写到 `data/state.json`。刷新会停掉还在自动往下走的计时器，已经发生的步骤还在；再记一笔心跳会从下一步继续。多台电脑、多个浏览器各自一份编制，不会同步。

## 演示编制

| 姓名 | 职务 | 汇报 |
| --- | --- | --- |
| 沈昭 | 主理 | 董事会（你） |
| 顾迟 | 研究 | 沈昭 |
| 程野 | 工程 | 沈昭 |
| 江晚 | 设计 | 沈昭 |
| 唐宁 | 书写 | 沈昭 |
| 裴肃 | 值班 | 沈昭 |

公司目标：发布可自托管的控制面。一个人值守，每月上限 ¥4,800，对外动作先问人。

## 许可

[MIT](LICENSE)
