import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skills/recall/scripts/chat-history.mjs", import.meta.url));

function git(directory, ...args) {
  return execFileSync("git", ["-C", directory, ...args], { stdio: "ignore" });
}

function fixture(t) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), "pstack-history-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, "meta repo");
  const tasks = `${main}.tasks`;
  const task = join(tasks, "REC-123-example");
  const nested = join(task, "repos", "nested");
  const other = `${main}-unrelated`;
  const inactive = join(tasks, "removed");
  const unregistered = join(tasks, "unregistered");
  const agent = join(base, "pi-agent");
  for (const path of [main, other, unregistered, join(agent, "sessions")]) mkdirSync(path, { recursive: true });
  git(main, "init");
  writeFileSync(join(main, "workspace.toml"), "schema = 1\n");
  git(main, "add", "workspace.toml");
  git(main, "-c", "user.name=History Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "Meta workspace");
  git(main, "worktree", "add", "--detach", task);
  mkdirSync(nested, { recursive: true });
  git(nested, "init");
  const env = { ...process.env, PI_CODING_AGENT_DIR: agent, BB_THREAD_ID: "", PI_SESSION_FILE: "" };
  delete env.PI_CODING_AGENT_SESSION_DIR;
  const run = (...args) => JSON.parse(execFileSync("node", [script, ...args], { env, cwd: nested, encoding: "utf8" }));
  return { base, main, task, nested, other, inactive, unregistered, agent, env, run };
}

function piSession(agent, id, cwd, daysAgo = 0) {
  const file = join(agent, "sessions", `--${id}--`, `${id}.jsonl`);
  mkdirSync(dirname(file));
  writeFileSync(file, `${JSON.stringify({ type: "session", id, cwd })}\nbody marker, not read when listing\n`);
  const timestamp = Date.now() / 1_000 - daysAgo * 86_400;
  utimesSync(file, timestamp, timestamp);
  return file;
}

const ids = (result) => result.threads.map((row) => row.id).sort();

test("Pi finds the meta checkout family from a nested detached task, with scope and time opt-ins", (t) => {
  const { main, nested, task, other, unregistered, agent, env, run } = fixture(t);
  piSession(agent, "main", main, 2);
  piSession(agent, "nested", nested, 1);
  piSession(agent, "old", task, 8);
  piSession(agent, "other", other, 1);
  piSession(agent, "unregistered", unregistered, 1);
  env.PI_SESSION_FILE = piSession(agent, "current", task);
  const list = (...args) => run("list", "--source", "pi", ...args);
  assert.deepEqual(list().scope.roots, [main, task]);
  assert.deepEqual(list().threads.map((row) => row.id), ["nested", "main"]);
  assert.deepEqual(ids(list("--worktree-only")), ["nested"]);
  assert.deepEqual(ids(list("--days", "all")), ["main", "nested", "old"]);
  assert.deepEqual(ids(list("--all-projects")), ["main", "nested", "other", "unregistered"]);
});

test("BB queries matching environments from different projects and pages archived threads", (t) => {
  const { base, main, task, other, inactive, env, run } = fixture(t);
  const fake = join(base, "bb-fixture");
  const now = Date.now();
  const machine = "host_local";
  const pageOf = Array.from({ length: 200 }, (_, i) => ({
    id: `old-${i}`, environmentId: "env_task", updatedAt: now - 8 * 86_400_000,
  }));
  const thread = (id, environmentId, projectId, archivedAt = null) => ({ id, environmentId, projectId, archivedAt, updatedAt: now });
  const environment = (id, path, hostId = machine) => ({ id, path, hostId });
  const retired = {
    ...environment("env_retired", null), environmentProviderId: "git-worktree",
    environmentProviderSelection: { inputs: { kind: "existing", path: inactive } },
  };
  const environments = [environment("env_main", main), environment("env_task", task),
    environment("env_other", other), environment("env_remote", task, "host_other")];
  const threads = {
    env_main: [thread("from-main", "env_main", "proj_main"), thread("current", "env_main", "proj_main")],
    env_task: [...pageOf, thread("archived-task", "env_task", "proj_alias", now)],
    env_retired: [thread("archived-removed", "env_retired", "proj_alias", now)],
  };
  writeFileSync(fake, `#!/usr/bin/env node
const a = process.argv.slice(2), value = (flag) => a[a.indexOf(flag) + 1];
const rows = ${JSON.stringify(threads)};
let result;
if (a[0] === 'status') result = {thread:{environment:{hostId:'${machine}'}}};
else if (a[0] === 'environment' && value('--host') === '${machine}') result = a.includes('--status') ? ${JSON.stringify([retired])} : ${JSON.stringify(environments)};
else if (a[0] === 'thread' && a.includes('--include-archived') && Object.hasOwn(rows, value('--environment'))) result = rows[value('--environment')];
else process.exit(1);
if (Array.isArray(result)) result = result.slice(+value('--offset'), +value('--offset') + +value('--limit'));
console.log(JSON.stringify(result));
`, { mode: 0o700 });
  env.BB_CLI = fake;
  env.BB_THREAD_ID = "current";
  const result = run("list", "--source", "bb");
  assert.equal(result.sources.bb.status, "ok");
  assert.deepEqual(ids(result), ["archived-removed", "archived-task", "from-main"]);
  assert.equal(result.threads.find((row) => row.id === "archived-task").projectId, "proj_alias");
  assert.deepEqual(ids(run("list", "--source", "bb", "--worktree-only")), ["archived-task"]);
});

const createT3 = `
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const db = new DatabaseSync(process.argv[1]);
db.exec('PRAGMA journal_mode=WAL');
db.exec('CREATE TABLE projection_projects (project_id TEXT, workspace_root TEXT, archived_at TEXT, deleted_at TEXT)');
db.exec('CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT, project_id TEXT, title TEXT, payload_json TEXT, updated_at TEXT, archived_at TEXT, deleted_at TEXT)');
db.exec('CREATE TABLE orchestration_v2_projection_messages (message_id TEXT, thread_id TEXT, role TEXT, streaming INT, created_at TEXT, payload_json TEXT)');
const { projects, threads, messages } = JSON.parse(readFileSync(0, 'utf8'));
for (const row of projects) db.prepare('INSERT INTO projection_projects VALUES (?,?,?,?)').run(...row);
for (const row of threads) db.prepare('INSERT INTO orchestration_v2_projection_threads VALUES (?,?,?,?,?,?,?)').run(...row);
for (const row of messages) db.prepare('INSERT INTO orchestration_v2_projection_messages VALUES (?,?,?,?,?,?)').run(...row);
db.close();
`;

test("T3 picks the effective workspace, includes archive metadata, and reads a selected thread offline", (t) => {
  const { base, main, task, inactive, other, env, run } = fixture(t);
  const userdata = join(base, "t3", "userdata");
  mkdirSync(userdata, { recursive: true });
  env.T3CODE_HOME = dirname(userdata);
  const now = new Date().toISOString();
  const thread = (id, project, worktreePath, { archived = false, deleted = false, lineage } = {}) =>
    [id, project, id, JSON.stringify({ worktreePath, lineage }), now, archived ? now : null, deleted ? now : null];
  const message = (id, role, text, streaming = 0) => [id, "archived", role, streaming, now, JSON.stringify({ text })];
  execFileSync("node", ["--input-type=module", "-e", createT3, join(userdata, "statev2.sqlite")], {
    input: JSON.stringify({
      projects: [["meta", main, null, null], ["separate", task, now, null], ["other", other, null, null]],
      threads: [thread("main", "meta", null), thread("sibling", "meta", task),
        thread("archived", "separate", null, { archived: true }), thread("removed", "meta", inactive, { archived: true }),
        thread("outside", "meta", other), thread("nonproject", "other", null),
        thread("deleted", "meta", task, { deleted: true }),
        thread("worker", "meta", task, { lineage: { relationshipToParent: "subagent" } })],
      messages: [message("1", "user", "request"), message("2", "assistant", "answer"),
        message("3", "system", "excluded"), message("4", "assistant", "still typing", 1)],
    }),
  });
  const result = run("list", "--source", "t3");
  assert.deepEqual(ids(result), ["archived", "main", "removed", "sibling"]);
  assert.equal(result.threads.find((row) => row.id === "archived").archivedAt, now);
  assert.deepEqual(ids(run("list", "--source", "t3", "--worktree-only")), ["archived", "sibling"]);
  assert.deepEqual(run("read-t3", "archived", "--messages", "1").messages.map((row) => row.text), ["answer"]);
  const denied = spawnSync("node", [script, "read-t3", "outside", "--cwd", main], { env, encoding: "utf8" });
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /not in the selected workspace/);
  assert.equal(run("list", "--source", "t3", "--t3-base", join(base, "missing")).sources.t3.status, "unavailable");
});
