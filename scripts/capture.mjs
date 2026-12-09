import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const outDir = path.resolve("docs/screenshots");
const artifactDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(artifactDir, { recursive: true });

await fetch("http://127.0.0.1:8787/api/reset", { method: "POST" });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];

async function shoot(page, name) {
  await page.addStyleTag({ content: "header{position:static!important}" });
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
  fs.copyFileSync(file, path.join(artifactDir, name));
  console.log("saved", name);
}

function watch(page) {
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
}

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
watch(desktop);
await desktop.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await desktop.getByRole("heading", { name: "当班" }).waitFor();
await desktop.getByText("程野").first().waitFor();
await shoot(desktop, "floor.png");

await desktop.locator("nav").getByRole("link", { name: "编制" }).click();
await desktop.getByRole("heading", { name: "编制" }).waitFor();
await shoot(desktop, "org.png");

await desktop.locator("nav").getByRole("link", { name: "工单" }).click();
await desktop.getByRole("heading", { name: "工单" }).waitFor();
await shoot(desktop, "work.png");

await desktop.getByRole("link", { name: /工单签出与预览标签/ }).click();
await desktop.getByRole("heading", { name: "工单签出与预览标签" }).waitFor();
await shoot(desktop, "task.png");

await desktop.locator("nav").getByRole("link", { name: "运行", exact: true }).click();
await desktop.getByRole("heading", { name: "运行" }).waitFor();
await shoot(desktop, "runs.png");

await desktop.locator("tr", { hasText: "六家平台" }).getByRole("link").click();
await desktop.getByRole("heading", { name: "瀑布" }).waitFor();
await shoot(desktop, "run.png");

await desktop.locator("nav").getByRole("link", { name: /审批/ }).click();
await desktop.getByRole("heading", { name: "审批" }).waitFor();
await shoot(desktop, "approvals.png");

await desktop.locator("nav").getByRole("link", { name: "技能" }).click();
await desktop.getByRole("heading", { name: "技能与工具" }).waitFor();
await shoot(desktop, "skills.png");

await desktop.locator("nav").getByRole("link", { name: "用量" }).click();
await desktop.getByRole("heading", { name: "用量" }).waitFor();
await shoot(desktop, "usage.png");

await desktop.locator("nav").getByRole("link", { name: "设置" }).click();
await desktop.getByRole("heading", { name: "设置" }).waitFor();
await desktop.getByRole("button", { name: "测试连接" }).click();
await desktop.getByText("演示开着").waitFor();
await shoot(desktop, "settings.png");

await desktop.goto("http://localhost:5173/agents/cheng", { waitUntil: "networkidle" });
await desktop.getByRole("heading", { name: "程野" }).waitFor();
await shoot(desktop, "agent.png");

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
watch(mobile);
await mobile.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await mobile.getByRole("heading", { name: "当班" }).waitFor();
await shoot(mobile, "floor-mobile.png");
await mobile.locator("nav").getByRole("link", { name: "工单" }).click();
await mobile.getByRole("heading", { name: "工单" }).waitFor();
await shoot(mobile, "work-mobile.png");
await mobile.close();

await desktop.goto("http://localhost:5173/work", { waitUntil: "networkidle" });
await desktop.getByLabel("新工单").fill("核对签出拒绝的文案");
await desktop.getByRole("button", { name: "放入待签出" }).click();
await desktop.getByRole("link", { name: /核对签出拒绝的文案/ }).waitFor();

await desktop.goto("http://localhost:5173/agents/jiang", { waitUntil: "networkidle" });
await desktop.getByRole("button", { name: "记一笔心跳" }).click();
await desktop.getByText("露出上沿").waitFor({ timeout: 8000 });

await desktop.goto("http://localhost:5173/", { waitUntil: "networkidle" });
const note = desktop.locator("textarea").first();
await note.fill("先停心跳，发布预览一并退回。");
await desktop.getByRole("button", { name: "盖章通过" }).click();
await desktop.getByText("已暂停").first().waitFor({ timeout: 8000 });
await desktop.getByText("没有停着等你的动作").waitFor();
await desktop.waitForTimeout(300);
await shoot(desktop, "after-approve.png");

await browser.close();
if (errors.length) {
  console.error("browser errors:");
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else {
  console.log("no browser errors");
}
