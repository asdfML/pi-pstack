import { existsSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export function canonical(path) {
  let current = resolve(path);
  const missing = [];
  while (true) {
    try {
      return join(realpathSync.native(current), ...missing.reverse());
    } catch {
      const parent = dirname(current);
      if (parent === current) return resolve(path);
      missing.push(basename(current));
      current = parent;
    }
  }
}

export function contains(root, path) {
  const suffix = relative(root, path);
  return suffix !== ".." && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix);
}

function git(cwd, ...args) {
  try {
    const env = { ...process.env };
    for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE"]) delete env[key];
    return execFileSync("git", ["-C", cwd, ...args], {
      env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5_000,
    });
  } catch { return null; }
}

function worktrees(cwd) {
  const output = git(cwd, "worktree", "list", "--porcelain", "-z");
  if (!output) return [];
  return output.split("\0\0").flatMap((record) => {
    const [head, ...flags] = record.split("\0");
    if (!head.startsWith("worktree ") || flags.includes("bare")) return [];
    const path = canonical(head.slice("worktree ".length));
    // A stale registration is evidence for a removed checkout, not for a replacement directory.
    if (flags.some((flag) => flag === "prunable" || flag.startsWith("prunable ")) && existsSync(path)) return [];
    return [path];
  });
}

function tracksManifest(directory) {
  return Boolean(git(directory, "ls-files", "--error-unmatch", "--", "workspace.toml"));
}

function enclosingMeta(gitRoot) {
  for (let dir = dirname(gitRoot); dir !== dirname(dir); dir = dirname(dir)) {
    if (contains(join(dir, "repos"), gitRoot) && existsSync(join(dir, ".git")) && tracksManifest(dir)) return dir;
  }
  return null;
}

export function absolutePath(path) {
  return typeof path === "string" && isAbsolute(path) ? canonical(path) : null;
}

function removedTaskMatcher(primary) {
  if (!tracksManifest(primary)) return () => false;
  const taskDir = canonical(`${primary}.tasks`);
  return (path) => {
    const location = absolutePath(path);
    return location !== null && dirname(location) === taskDir &&
      !basename(location).startsWith(".") && !existsSync(location);
  };
}

export function historyScope(directory, { worktreeOnly = false, allProjects = false } = {}) {
  const cwd = canonical(directory);
  const top = git(cwd, "rev-parse", "--show-toplevel")?.replace(/\r?\n$/, "");
  const gitRoot = top ? canonical(top) : cwd;
  const checkout = (top && enclosingMeta(gitRoot)) || gitRoot;
  const related = top && !worktreeOnly ? worktrees(checkout) : [];
  const roots = [...new Set([...related, checkout])];
  const primary = roots[0];
  const includes = (path) => {
    const location = absolutePath(path);
    return location !== null && (allProjects || roots.some((root) => contains(root, location)));
  };
  const isRemovedTask = top && !worktreeOnly && !allProjects ? removedTaskMatcher(primary) : () => false;
  return { cwd, primary, roots, includes, isRemovedTask, worktreeOnly, allProjects };
}
