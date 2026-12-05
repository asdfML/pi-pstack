import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { absolutePath } from "./history-scope.mjs";

const PAGE = 200;

function bb(...args) {
  const stdout = execFileSync(process.env.BB_CLI || "bb", [...args, "--json"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 8_000,
  });
  return JSON.parse(stdout);
}

function* pages(...args) {
  for (let offset = 0; ; offset += PAGE) {
    const page = bb(...args, "--limit", String(PAGE), "--offset", String(offset));
    if (!Array.isArray(page)) throw new Error("Unexpected BB list response");
    yield* page;
    if (page.length < PAGE) return;
  }
}

function hostFor(status, explicitHost) {
  if (explicitHost) return bb("machine", "show", explicitHost).id;
  if (status.thread?.environment?.hostId) return status.thread.environment.hostId;
  for (const directory of new Set([join(homedir(), ".bb"), status.dataDir].filter(Boolean))) {
    try {
      const id = readFileSync(join(directory, "host-id"), "utf8").trim();
      if (/^host_[a-z0-9]+$/i.test(id)) return bb("machine", "show", id).id;
    } catch { /* try the next local data directory */ }
  }
  throw new Error("Cannot identify the local BB machine; pass --bb-host with the matching machine ID");
}

function environmentPath(environment) {
  const path = absolutePath(environment.path);
  if (path) return path;
  const { environmentProviderId: provider, environmentProviderSelection: selection } = environment;
  const inputs = selection?.inputs;
  if (provider === "project-checkout" || (provider === "git-worktree" && inputs?.kind === "existing")) {
    return absolutePath(inputs?.path);
  }
  return null;
}

export function listBb(scope, inWindow, explicitHost) {
  const status = bb("status");
  const host = hostFor(status, explicitHost);
  const current = process.env.BB_THREAD_ID || status.thread?.id;
  const rows = new Map();
  const gaps = new Set();
  for (const flags of [[], ["--status", "destroyed"]]) {
    for (const environment of pages("environment", "list", "--host", host, ...flags)) {
      if (environment.hostId !== host) continue;
      const cwd = environmentPath(environment);
      if (!scope.includes(cwd) && !scope.isRemovedTask(cwd)) continue;
      try {
        for (const thread of pages("thread", "list", "--environment", environment.id, "--include-archived")) {
          if (thread.id === current || thread.environmentId !== environment.id || !inWindow(thread.updatedAt)) continue;
          rows.set(thread.id, {
            source: "bb", id: thread.id, cwd, projectId: thread.projectId,
            environmentId: environment.id, title: thread.title,
            updatedAt: thread.updatedAt, archivedAt: thread.archivedAt,
          });
        }
      } catch {
        gaps.add(environment.id);
      }
    }
  }
  return { rows: [...rows.values()], gaps: [...gaps].map((id) => `Could not list BB environment ${id}`) };
}
