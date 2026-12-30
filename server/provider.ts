import type { Settings, Task } from "../shared/types.ts";

export interface PlanResult {
  author: string;
  text: string;
}

function completionUrl(settings: Settings): string {
  return settings.baseUrl.trim().replace(/[/]+$/, "") + "/chat/completions";
}

function demoPlan(task: Task): PlanResult {
  return {
    author: "主理",
    text: [
      "演示规划。这一步没有访问外部模型。",
      "",
      `工单「${task.title}」建议就近拆开：`,
      "1. 写清验收标准，超出本季目标的部分不进这张工单。",
      "2. 由一名编制签出。进行中的运行只保留一条。",
      "3. 读和写留在本地。对外发布、暂停编制，都停在盖章。",
      "",
      "若要换成真实补全：到设置里关闭演示，填 OpenAI 兼容的基址、模型名和密钥，再点一次。密钥只留在这台机器上，不会写入仓库。",
    ].join("\n"),
  };
}

export async function planTask(settings: Settings, task: Task): Promise<PlanResult> {
  if (settings.demoMode || !settings.apiKey) return demoPlan(task);

  const response = await fetch(completionUrl(settings), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "你是北窗的主理。用中文把工单拆成可签出的步骤。不要声称已经执行过工具。控制在 180 字内。",
        },
        {
          role: "user",
          content: `工单 ${task.key} ${task.title}\n\n${task.body}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`模型接口返回 ${response.status}${detail ? `：${detail.slice(0, 180)}` : ""}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = payload.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("模型没有返回文本");
  return { author: "主理（模型）", text };
}

export async function testConnection(settings: Settings): Promise<{ ok: boolean; message: string }> {
  if (settings.demoMode) {
    return { ok: true, message: "演示开着，测试不会访问网络。规划按钮会写一段本地拆解。" };
  }
  if (!settings.apiKey) {
    return { ok: false, message: "演示已关，但还没有密钥。填上密钥，或把演示重新打开。" };
  }
  try {
    const response = await fetch(completionUrl(settings), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: settings.model,
        max_tokens: 16,
        messages: [{ role: "user", content: "回复两个字：已通" }],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      return { ok: false, message: `没有连通。接口返回 ${response.status}。检查基址、模型名和密钥。` };
    }
    return { ok: true, message: "已连通。规划按钮会把模型的拆解写进工单评论。" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    return { ok: false, message: `没有连通。${message}` };
  }
}
