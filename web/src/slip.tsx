import { useState } from "react";
import type { Approval } from "../../shared/types.ts";
import { gradeLabel } from "./labels";
import { relTime } from "./time";

export function Slip({
  approval,
  agentName,
  toolName,
  onDecide,
}: {
  approval: Approval;
  agentName: string;
  toolName: string;
  onDecide: (decision: "approved" | "rejected", note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [seal, setSeal] = useState<"" | "approved" | "rejected">("");
  const [busy, setBusy] = useState(false);

  async function submit(decision: "approved" | "rejected") {
    setBusy(true);
    setSeal(decision);
    await onDecide(decision, note);
    setBusy(false);
  }

  return (
    <article
      className={`slip${seal === "approved" ? " is-approved" : ""}${seal === "rejected" ? " is-rejected" : ""}`}
      data-seal={seal === "approved" ? "已通过" : seal === "rejected" ? "已退回" : undefined}
    >
      <p className="muted">
        {agentName} · {toolName} · {relTime(approval.createdAt)}
      </p>
      <h2>{approval.title}</h2>
      <div className="grades" aria-label={`演示评分 ${approval.confidence}`}>
        {(Object.keys(gradeLabel) as Array<keyof typeof gradeLabel>).map((grade) => (
          <span key={grade} data-on={approval.grade === grade}>
            {gradeLabel[grade]}
          </span>
        ))}
      </div>
      <p className="ask">{approval.ask}</p>
      <p className="muted">{approval.evidence}</p>
      <label htmlFor={`note-${approval.id}`}>附言</label>
      <textarea
        id={`note-${approval.id}`}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="写给编制的一句。退回时尤其有用。"
      />
      <div className="actions">
        <button className="dock" type="button" disabled={busy} onClick={() => void submit("approved")}>
          盖章通过
        </button>
        <button className="ghost" type="button" disabled={busy} onClick={() => void submit("rejected")}>
          退回
        </button>
      </div>
    </article>
  );
}
