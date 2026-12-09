import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { State } from "../shared/types.ts";
import { STATE_VERSION } from "../shared/types.ts";
import { Session } from "./session.ts";

function readState(file: string | null): State | null {
  if (!file || !fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as State;
    if (parsed.version !== STATE_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeState(file: string | null, state: State) {
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state));
}

export class Platform extends Session {
  constructor(persistPath: string | null) {
    super({
      id: () => randomUUID(),
      load: () => readState(persistPath),
      persist: (state) => writeState(persistPath, state),
    });
  }
}
