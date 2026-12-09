import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:4173";
const base = `${origin}/opc-multi-agent/`;
const outDir = path.resolve("docs/screenshots");
const artifactDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(artifactDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  const text = message.text();
  if (text.includes("404") && text.includes("Failed to load resource")) return;
  errors.push(text);
});

await page.goto(base, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "当班" }).waitFor();
await page.getByText("程野").first().waitFor();
await page.getByText("记在这台浏览器里").waitFor();

const stylesheet = await page.locator('link[rel="stylesheet"]').getAttribute("href");
if (!stylesheet?.includes("/opc-multi-agent/assets/")) errors.push(`stylesheet ${stylesheet}`);
const css = await (await page.request.get(new URL(stylesheet, page.url()).toString())).text();
const fontUrl = css.match(/url\(([^)]+\.woff2)\)/)?.[1]?.replace(/["']/g, "") ?? "";
if (!fontUrl.includes("/opc-multi-agent/assets/")) errors.push(`font url missing base: ${fontUrl}`);
const font = await page.request.get(new URL(fontUrl, page.url()).toString());
if (!font.ok()) errors.push(`font ${font.status()} ${fontUrl}`);

async function shoot(name) {
  const file = path.join(outDir, name);
  await page.addStyleTag({ content: "header{position:static!important}" });
  await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
  fs.copyFileSync(file, path.join(artifactDir, name));
  console.log("saved", name);
}

await shoot("pages-floor.png");
await page.locator("nav").getByRole("link", { name: "工单" }).click();
await page.getByRole("heading", { name: "工单" }).waitFor();
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("heading", { name: "工单" }).waitFor();
if (!page.url().includes("/opc-multi-agent/work")) errors.push(`refresh landed on ${page.url()}`);

await page.locator("nav").getByRole("link", { name: "运行" }).click();
await page.getByRole("heading", { name: "运行" }).waitFor();
await page.locator("nav").getByRole("link", { name: "技能" }).click();
await page.getByRole("heading", { name: "技能与工具" }).waitFor();
await page.locator("nav").getByRole("link", { name: "用量" }).click();
await page.getByRole("heading", { name: "用量" }).waitFor();
await page.locator("nav").getByRole("link", { name: "设置" }).click();
await page.getByRole("heading", { name: "设置" }).waitFor();
await page.getByText("localStorage").waitFor();
await page.getByRole("button", { name: "测试连接" }).click();
await page.getByRole("status").getByText("演示开着，测试不会访问网络").waitFor();
await shoot("pages-settings.png");

await page.goto(`${origin}/opc-multi-agent/runs/missing-run`, { waitUntil: "networkidle" });
await page.getByText("没有这次运行").waitFor();
if (!page.url().includes("/opc-multi-agent/runs/missing-run")) errors.push(`deep link landed on ${page.url()}`);

await page.locator("nav").getByRole("link", { name: "当班" }).click();
await page.getByRole("heading", { name: "当班" }).waitFor();
await page.locator("textarea").first().fill("静态站先停心跳。");
await page.getByRole("button", { name: "盖章通过" }).click();
await page.getByText("已暂停").first().waitFor({ timeout: 8000 });
await page.getByText("没有停着等你的动作").waitFor();
await shoot("pages-after-approve.png");

await page.reload({ waitUntil: "networkidle" });
await page.getByText("已暂停").first().waitFor();

await browser.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("pages preview ok");
