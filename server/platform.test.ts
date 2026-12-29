import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Platform } from "./platform.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("persists complete state by replacing the previous file", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "opc-persist-"));
  try {
    const file = path.join(dir, "state.json");
    const platform = new Platform(file);
    platform.createTask({ title: "First saved task" });
    await sleep(100);
    const link = path.join(dir, "previous.json");
    fs.linkSync(file, link);
    const previous = fs.readFileSync(link, "utf8");
    platform.createTask({ title: "Second saved task" });
    await sleep(100);
    assert.equal(fs.readFileSync(link, "utf8"), previous);
    const restored = new Platform(file).snapshot();
    assert.ok(restored.tasks.some((task) => task.title === "Second saved task"));
    assert.deepEqual(fs.readdirSync(dir).sort(), ["previous.json", "state.json"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
