import { statSync } from "node:fs";
import { parseArgs } from "node:util";
import { listBb } from "./history-bb.mjs";
import { listPi } from "./history-pi.mjs";
import { historyScope } from "./history-scope.mjs";
import { listT3, readT3 } from "./history-t3.mjs";

const sources = ["pi", "bb", "t3"];
const time = (value) => typeof value === "number" ? value : Date.parse(value);
const usage = `Usage: node chat-history.mjs [list | read-t3 THREAD_ID] [options]
  --cwd DIR            Working directory to scope the search (default: current directory)
  --days N|all         Last N days by activity (default: 7); all removes the time limit
  --worktree-only      Only the selected checkout, not its sibling worktrees
  --all-projects       Include unrelated projects (explicit opt-in)
  --source pi|bb|t3    List just one source
  --pi-session-dir DIR Override the custom Pi session directory
  --bb-host ID         Select the BB machine corresponding to the filesystem paths
  --t3-base DIR        Override the T3 Code base directory (default: T3CODE_HOME or ~/.t3)
  --messages N         For read-t3, maximum number of latest messages (default: 30)
`;

async function collect(args, scope) {
  const since = args.days === "all" ? 0 : Date.now() - Number(args.days ?? 7) * 86_400_000;
  if (!Number.isFinite(since) || since < 0 || (args.days !== undefined && args.days !== "all" && !/^[1-9]\d*$/.test(args.days))) {
    throw new Error("Pass a positive number of days or --days all");
  }
  const inWindow = (value) => time(value) >= since;
  const loaders = {
    pi: () => listPi(scope, inWindow, args["pi-session-dir"]),
    bb: () => listBb(scope, inWindow, args["bb-host"]),
    t3: async () => ({ rows: await listT3(scope, since, args["t3-base"]), gaps: [] }),
  };
  const result = {
    scope: { cwd: scope.cwd, roots: scope.allProjects ? null : scope.roots, since: since ? new Date(since).toISOString() : null },
    sources: {},
    threads: [],
  };
  for (const name of args.source ? [args.source] : sources) {
    try {
      const { rows, gaps } = await loaders[name]();
      result.sources[name] = { status: gaps.length ? "partial" : "ok", count: rows.length, gaps };
      result.threads.push(...rows);
    } catch (error) {
      result.sources[name] = { status: "unavailable", count: 0, reason: error.message.split("\n")[0] };
    }
  }
  result.threads.sort((left, right) => time(right.updatedAt) - time(left.updatedAt));
  return result;
}

async function main() {
  const { values: args, positionals: [command = "list", threadId, ...extra] } = parseArgs({
    allowPositionals: true,
    options: {
      cwd: { type: "string" }, days: { type: "string" }, source: { type: "string" },
      "worktree-only": { type: "boolean" }, "all-projects": { type: "boolean" },
      "pi-session-dir": { type: "string" }, "bb-host": { type: "string" },
      "t3-base": { type: "string" }, messages: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (args.help) { process.stdout.write(usage); return; }
  if (args.source && !sources.includes(args.source)) throw new Error("Source must be pi, bb, or t3");
  if (args["worktree-only"] && args["all-projects"]) throw new Error("Choose one scope");
  const cwd = args.cwd ?? process.cwd();
  if (!statSync(cwd).isDirectory()) throw new Error("--cwd must be a directory");
  const scope = historyScope(cwd, { worktreeOnly: args["worktree-only"], allProjects: args["all-projects"] });
  let result;
  if (command === "list" && !threadId) {
    result = await collect(args, scope);
  } else if (command === "read-t3" && threadId && extra.length === 0) {
    const limit = Number(args.messages ?? 30);
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("--messages must be a positive integer");
    result = await readT3(scope, args["t3-base"], threadId, limit);
  } else {
    throw new Error("Expected list or read-t3 THREAD_ID; see --help");
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`chat-history: ${error.message}\n`);
  process.exitCode = 1;
});
