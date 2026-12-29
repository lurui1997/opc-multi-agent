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
  const content = JSON.stringify(state);
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    const mode = fs.existsSync(file) ? fs.statSync(file).mode & 0o777 : 0o600;
    fs.writeFileSync(temp, content, { encoding: "utf8", mode, flag: "wx" });
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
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
