import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const mode = new URL("../skills/poteto-mode/", import.meta.url);
const read = (path) => readFileSync(new URL(path, mode), "utf8");

test("the playbook index matches the files and routes large work to figure-it-out", () => {
  const index = read("SKILL.md").split("## Playbooks")[1].trim();
  assert.match(index, /Large, cross-cutting, or unattended work.*figure-it-out/);
  const paths = index.split("\n").at(-1).slice(0, -1).split(", ").map(title =>
    title.toLowerCase().replaceAll(" ", "-") + ".md"
  );
  assert.deepEqual(paths.sort(), readdirSync(new URL("playbooks/", mode)).filter(p => p.endsWith(".md")).sort());
  assert.ok(!paths.includes("orchestrate.md"));
});

test("Architect compares two shapes and reserves Arena for large or contested designs", () => {
  const architect = read("../architect/SKILL.md");
  assert.match(architect, /sketch two different shapes/);
  assert.match(architect, /large or contested design, run the \*\*arena\*\* skill/);
});

test("planning ends at the operator's go and has no validator dependency", () => {
  const plan = read("playbooks/multi-phase-plan.md");
  assert.match(plan, /unit, live, and perf/);
  assert.match(plan, /Execution starts on the operator's explicit go/);
  assert.doesNotMatch(plan, /check-plan|orchestrate\.md/);
});

test("retired tools have no executable target and watch-pr dependencies survive", () => {
  for (const name of ["orch/orch.ts", "orch/store.ts", "orch/orch.test.ts", "check-plan.mjs", "check-plan.test.ts"]) {
    assert.equal(existsSync(new URL(`scripts/${name}`, mode)), false, name);
  }
  const pkg = JSON.parse(read("scripts/package.json"));
  assert.doesNotMatch(pkg.scripts.test, /\borch\b|check-plan/);
  assert.match(pkg.scripts.test, /watch-pr/);
  assert.ok(pkg.dependencies.commander);
  assert.match(read("scripts/watch-pr/cli.ts"), /from "commander"/);
});
