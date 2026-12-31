import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("rejects non-text task comments", { timeout: 20000 }, async () => {
  const port = await new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as net.AddressInfo;
      server.close(() => resolve(address.port));
    });
  });
  const root = fileURLToPath(new URL("..", import.meta.url));
  const child = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: root,
    env: { ...process.env, PORT: String(port), OPC_NO_PERSIST: "1", NODE_ENV: "test" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + "/api/health")).ok) { ready = true; break; }
      } catch {}
      await delay(50);
    }
    assert.ok(ready, "server did not start");
    const state = await (await fetch(base + "/api/state")).json() as { tasks: Array<{ id: string }> };
    const taskId = state.tasks[0].id;
    for (const body of [{ text: "hi" }, 12, true, ["a"]]) {
      const res = await fetch(`${base}/api/tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const ok = await fetch(`${base}/api/tasks/${taskId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: "  收到  " }),
    });
    assert.equal(ok.status, 201);
    const after = await ok.json() as { tasks: Array<{ id: string; comments: Array<{ body: string }> }> };
    const comments = after.tasks.find((task) => task.id === taskId)!.comments;
    assert.equal(comments[comments.length - 1].body, "收到");
  } finally {
    child.kill("SIGTERM");
  }
});
