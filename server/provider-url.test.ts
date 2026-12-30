import assert from "node:assert/strict";
import test from "node:test";
import { Session } from "./session.ts";
import { planTask, testConnection } from "./provider.ts";

test("planning and connection tests normalize trailing slashes in provider base URLs", async (t) => {
  const session = new Session();
  const state = session.snapshot();
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ choices: [{ message: { content: "Plan" } }] }), { status: 200 });
  });
  for (const baseUrl of ["https://example.com/v1", "https://example.com/v1/", "https://example.com/v1///"]) {
    const settings = { ...state.settings, demoMode: false, apiKey: "test-key", baseUrl };
    assert.equal((await planTask(settings, state.tasks[0])).text, "Plan");
    assert.equal((await testConnection(settings)).ok, true);
  }
  assert.deepEqual(calls, Array(6).fill("https://example.com/v1/chat/completions"));
});
