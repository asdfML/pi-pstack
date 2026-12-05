import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { absolutePath } from "./history-scope.mjs";

// T3 Code v0.1.13's CLI only lists non-archived threads and omits their worktreePath.
const THREADS = `SELECT t.thread_id AS id, t.project_id AS projectId, t.title,
  p.workspace_root AS projectRoot, json_extract(t.payload_json, '$.worktreePath') AS worktreePath,
  t.updated_at AS updatedAt, t.archived_at AS archivedAt
  FROM orchestration_v2_projection_threads AS t
  JOIN projection_projects AS p USING (project_id)
  WHERE t.deleted_at IS NULL AND p.deleted_at IS NULL
    AND json_extract(t.payload_json, '$.lineage.relationshipToParent') IS NOT 'subagent'`;

function location(baseDir) {
  const configured = baseDir ?? process.env.T3CODE_HOME ?? join(homedir(), ".t3");
  const root = configured.startsWith("~/") ? join(homedir(), configured.slice(2)) : resolve(configured);
  return join(root, "userdata", "statev2.sqlite");
}

async function readDatabase(path, query) {
  const before = statSync(path);
  const wal = `${path}-wal`;
  const offline = !existsSync(wal);
  // Open a closed WAL database without creating sidecar files. Never ignore a live WAL.
  const uri = pathToFileURL(path);
  if (offline) uri.searchParams.set("immutable", "1");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(uri, { readOnly: true });
  try {
    const result = query(db);
    const after = statSync(path);
    if (offline && (existsSync(wal) || before.mtimeMs !== after.mtimeMs || before.ino !== after.ino)) {
      throw new Error("T3 Code opened or changed the database during the read; try again");
    }
    return result;
  } finally {
    db.close();
  }
}

function scopedThread({ projectRoot, worktreePath, ...row }, scope) {
  const cwd = absolutePath(worktreePath ?? projectRoot);
  if (!scope.includes(cwd) && !scope.isRemovedTask(cwd)) return null;
  return { source: "t3", cwd, ...row };
}

export async function listT3(scope, since, baseDir) {
  return readDatabase(location(baseDir), (db) => {
    const rows = db.prepare(`${THREADS} AND t.updated_at >= ?`).all(new Date(since).toISOString());
    return rows.flatMap((row) => scopedThread(row, scope) ?? []);
  });
}

export async function readT3(scope, baseDir, id, limit) {
  return readDatabase(location(baseDir), (db) => {
    const row = db.prepare(`${THREADS} AND t.thread_id = ?`).get(id);
    const thread = row && scopedThread(row, scope);
    if (!thread) throw new Error("T3 Code thread is not in the selected workspace or no longer exists");
    const messages = db.prepare(`SELECT role, created_at AS createdAt,
      json_extract(payload_json, '$.text') AS text
      FROM orchestration_v2_projection_messages WHERE thread_id = ? AND streaming = 0
      AND role IN ('user', 'assistant') AND json_type(payload_json, '$.text') = 'text'
      ORDER BY created_at DESC, message_id DESC LIMIT ?`).all(id, limit).reverse();
    return { thread, messages };
  });
}
