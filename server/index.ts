import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { HttpError } from "./errors.ts";
import { Platform } from "./platform.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT ?? 8787);
const persistPath = process.env.OPC_STATE_PATH ?? path.join(root, "data", "state.json");
const platform = new Platform(process.env.OPC_NO_PERSIST === "1" ? null : persistPath);
const app = express();

app.use(express.json({ limit: "1mb" }));

function param(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function wrap(handler: (req: Request, res: Response) => Promise<void> | void) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/state", (_req, res) => {
  res.json(platform.snapshot());
});

app.get("/api/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  const send = () => res.write(`data: ${JSON.stringify({ type: "state" })}\n\n`);
  send();
  const unsubscribe = platform.subscribe(send);
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  req.on("close", () => {
    clearInterval(ping);
    unsubscribe();
  });
});

app.post(
  "/api/tasks",
  wrap((req, res) => {
    res.status(201).json(platform.createTask(req.body ?? {}));
  }),
);

app.patch(
  "/api/tasks/:id",
  wrap((req, res) => {
    res.json(platform.moveTask(param(req.params.id), req.body?.status));
  }),
);

app.post(
  "/api/tasks/:id/comments",
  wrap((req, res) => {
    const body = req.body?.body ?? "";
    if (typeof body !== "string") {
      throw new HttpError(400, "评论需要是文字");
    }
    res.status(201).json(platform.comment(param(req.params.id), body));
  }),
);

app.post(
  "/api/tasks/:id/plan",
  wrap(async (req, res) => {
    res.status(201).json(await platform.plan(param(req.params.id)));
  }),
);

app.post(
  "/api/agents",
  wrap((req, res) => {
    res.status(201).json(platform.createAgent(req.body ?? {}));
  }),
);

app.patch(
  "/api/agents/:id",
  wrap((req, res) => {
    res.json(platform.updateAgent(param(req.params.id), req.body ?? {}));
  }),
);

app.post(
  "/api/agents/:id/heartbeat",
  wrap((req, res) => {
    res.json(platform.heartbeat(param(req.params.id)));
  }),
);

app.post(
  "/api/agents/:id/skills",
  wrap((req, res) => {
    if (typeof req.body?.on !== "boolean") {
      throw new HttpError(400, "on 必须是布尔值");
    }
    res.json(platform.toggleSkill(param(req.params.id), String(req.body?.skillId ?? ""), req.body.on));
  }),
);

app.patch(
  "/api/skills/:id",
  wrap((req, res) => {
    const body = req.body?.body ?? "";
    if (typeof body !== "string") {
      throw new HttpError(400, "技能说明需要是文字");
    }
    res.json(platform.updateSkill(param(req.params.id), body));
  }),
);

app.patch(
  "/api/tools/:id",
  wrap((req, res) => {
    res.json(platform.setToolPolicy(param(req.params.id), req.body?.policy));
  }),
);

app.put(
  "/api/settings",
  wrap((req, res) => {
    res.json(platform.updateSettings(req.body ?? {}));
  }),
);

app.post(
  "/api/settings/test",
  wrap(async (_req, res) => {
    res.json(await platform.testConnection());
  }),
);

app.post(
  "/api/runs",
  wrap((req, res) => {
    const runId = platform.start(String(req.body?.taskId ?? ""), String(req.body?.agentId ?? ""));
    res.status(201).json({ ...platform.snapshot(), startedRunId: runId });
  }),
);

app.post(
  "/api/approvals/:id",
  wrap((req, res) => {
    const decision = req.body?.decision;
    if (decision !== "approved" && decision !== "rejected") {
      throw new HttpError(400, "要写明盖章通过还是退回");
    }
    res.json(platform.decide(param(req.params.id), decision, String(req.body?.note ?? "")));
  }),
);

app.post(
  "/api/reset",
  wrap((_req, res) => {
    res.json(platform.reset());
  }),
);

if (process.env.NODE_ENV === "production") {
  const dist = path.join(root, "web", "dist");
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(dist, "index.html"));
  });
}

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
 if (error && typeof error === "object" && "type" in error) {
    if (error.type === "entity.parse.failed") {
      res.status(400).json({ error: "请求内容不是合法的 JSON" });
      return;
    }
    if (error.type === "entity.too.large") {
      res.status(413).json({ error: "请求内容过大" });
      return;
    }
  }
  const message = error instanceof Error ? error.message : "控制面内部出错";
  if (!(error instanceof HttpError)) console.error(error);
  res.status(500).json({ error: message });
});

app.listen(port, () => {
  console.log(`OPC 控制面 http://127.0.0.1:${port}`);
});
