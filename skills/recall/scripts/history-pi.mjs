import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { absolutePath, canonical } from "./history-scope.mjs";

function readHeader(path) {
  const file = openSync(path, "r");
  try {
    const buffer = Buffer.alloc(64 * 1024);
    const bytes = buffer.subarray(0, readSync(file, buffer, 0, buffer.length, 0));
    const newline = bytes.indexOf(10);
    if (newline < 0) throw new Error("Missing session header");
    return JSON.parse(bytes.subarray(0, newline).toString("utf8"));
  } finally {
    closeSync(file);
  }
}

export function listPi(scope, inWindow, sessionDir) {
  const custom = sessionDir || process.env.PI_CODING_AGENT_SESSION_DIR;
  const root = resolve(custom || join(process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent"), "sessions"));
  if (!existsSync(root)) throw new Error("Pi sessions directory does not exist");
  const current = process.env.PI_SESSION_FILE && canonical(process.env.PI_SESSION_FILE);
  const dirs = custom ? [root] : readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^--.*--$/.test(entry.name))
    .map((entry) => join(root, entry.name));
  const rows = [];
  let skipped = 0;
  for (const dir of dirs) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".jsonl")) continue;
      const file = join(dir, entry.name);
      try {
        const updatedAt = statSync(file).mtimeMs;
        if (!inWindow(updatedAt) || canonical(file) === current) continue;
        const header = readHeader(file);
        const cwd = absolutePath(header.cwd);
        if (header.type !== "session" || typeof header.id !== "string" || !scope.includes(cwd)) continue;
        rows.push({ source: "pi", id: header.id, cwd, file, updatedAt, archivedAt: null });
      } catch {
        skipped++;
      }
    }
  }
  return { rows, gaps: skipped ? [`Could not read ${skipped} Pi session headers`] : [] };
}
