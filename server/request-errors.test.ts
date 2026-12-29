import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("returns client errors for malformed and oversized JSON requests", { timeout: 20000 }, async () => {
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
  let logs = "";
  child.stderr.on("data", (data) => { logs += String(data); });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + "/api/health")).ok) { ready = true; break; }
      } catch {}
      await delay(50);
    }
    assert.ok(ready, logs || "server did not start");
    const post = (body: string) => fetch(base + "/api/tasks", {
      method: "POST", headers: { "Content-Type": "application/json" }, body,
    });
    const invalid = await post("{invalid");
    assert.equal(invalid.status, 400);
    assert.ok((await invalid.json() as { error?: string }).error);
    const large = await post(JSON.stringify({ title: "x".repeat(1024 * 1024 + 1) }));
    assert.equal(large.status, 413);
    const valid = await post(JSON.stringify({ title: "Valid task" }));
    assert.equal(valid.status, 201);
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      await exited;
    }
  }
});
