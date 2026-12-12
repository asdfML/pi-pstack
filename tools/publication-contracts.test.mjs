import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");

test("Automate-me preserves upstream's four-option minimum within Pi's limit", () => {
  const body = text("skills/automate-me/SKILL.md");
  assert.ok(body.includes("one or two questions with 4 options each"));
  assert.ok(body.includes("multi-select for category questions"));
});

test("Sharpen keeps its preliminary answers and is not restricted to a prompt-only reply", () => {
  assert.ok(text("skills/sharpen/SKILL.md").includes("Before rewriting it, do four things"));
  assert.ok(text("skills/poteto-help/SKILL.md").includes("It returns the prompt and doesn't do the task"));
  assert.ok(text("docs/guide/02-poteto-mode.md").includes("Then it rewrites your prompt"));
  assert.doesNotMatch(text("docs/guide/02-poteto-mode.md"), /returns only the rewritten prompt/);
});

test("Pi passes the same absolute worker instruction to direct and nested agents", () => {
  const kickoff = "Read <path>/worker.md before anything else.";
  for (const file of ["SKILL.md", "worker.md"]) {
    const body = text(`skills/poteto-mode/${file}`);
    assert.ok(body.includes(kickoff), file);
    assert.match(body, /absolute path/);
  }
  assert.match(text("agents/poteto-agent.md"), /Read `worker.md` first/);
});

test("one provider can run the panel, judge and trail review without self-review", () => {
  const arena = text("skills/arena/SKILL.md");
  assert.match(arena, /one fresh judge/);
  assert.match(arena, /For `inherit-parent` or a missing pool, pass `model: "inherit"`/);
  const trail = text("skills/show-me-your-work/SKILL.md");
  assert.match(trail, /fresh `general-purpose-readonly` subagent/);
  assert.match(trail, /Self-review is not a substitute/);
  for (const name of ["arena", "setup-pstack", "poteto-mode", "show-me-your-work", "no-prose"]) {
    assert.doesNotMatch(text(`skills/${name}/SKILL.md`), /another vendor|different (?:vendors?|providers?|model family)|vendor other than|never from the parent's vendor/i, name);
  }
});

test("Babysit preserves external Lessons", () => {
  const babysit = text("skills/poteto-mode/playbooks/babysit.md");
  assert.ok(babysit.includes("candidate in the project lessons file"));
});
