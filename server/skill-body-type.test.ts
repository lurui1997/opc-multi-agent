import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("rejects non-text skill descriptions", { timeout: 20000 }, async () => {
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
    const state = await (await fetch(base + "/api/state")).json() as { skills: Array<{ id: string; body: string }> };
    const skill = state.skills[0];
    for (const body of [{ text: "hi" }, 12, true, ["a"]]) {
      const res = await fetch(`${base}/api/skills/${skill.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const unchanged = await (await fetch(base + "/api/state")).json() as { skills: Array<{ id: string; body: string }> };
    assert.equal(unchanged.skills.find((item) => item.id === skill.id)!.body, skill.body);
    const ok = await fetch(`${base}/api/skills/${skill.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: "  新的说明  " }),
    });
    assert.equal(ok.status, 200);
    const after = await ok.json() as { skills: Array<{ id: string; body: string }> };
    assert.equal(after.skills.find((item) => item.id === skill.id)!.body, "新的说明");
  } finally {
    child.kill("SIGTERM");
  }
});
