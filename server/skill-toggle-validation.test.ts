import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import test from "node:test";
import { fileURLToPath } from "node:url";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("requires a boolean value when changing agent skills", { timeout: 20000 }, async () => {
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
    const initial = await (await fetch(base + "/api/state")).json() as any;
    const agentId = initial.agents[0].id;
    const skillId = initial.skills[0].id;
    const toggle = (body: unknown) => fetch(base + "/api/agents/" + agentId + "/skills", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const skills = async () => {
      const state = await (await fetch(base + "/api/state")).json() as any;
      return state.agents.find((item: any) => item.id === agentId).skills as string[];
    };
    assert.equal((await toggle({ skillId, on: true })).status, 200);
    assert.ok((await skills()).includes(skillId));
    for (const body of [{ skillId }, { skillId, on: null }, { skillId, on: "false" }, { skillId, on: 0 }]) {
      assert.equal((await toggle(body)).status, 400);
      assert.ok((await skills()).includes(skillId));
    }
    assert.equal((await toggle({ skillId, on: false })).status, 200);
    assert.ok(!(await skills()).includes(skillId));
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      await exited;
    }
  }
});
