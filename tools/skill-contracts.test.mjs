import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));
const text = (path) => readFileSync(join(root, path), "utf8");
const skill = (name) => text(`skills/${name}/SKILL.md`);
const reference = (name) => `skills/poteto-mode/references/${name}.md`;

function markdownFiles(directory) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;
    if (entry.name === "node_modules") return [];
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
  });
}

test("Reflect retains publication and installed-package boundaries alongside Lessons", () => {
  const body = skill("reflect");
  assert.ok(body.includes("Never open a PR or push."));
  assert.match(body, /copy the skill folder/i);
  assert.match(body, /before approval/i);
  assert.match(body, /lesson, not an edit|becomes a lesson/i);
});

test("No-comments preserves the caller's actual uncommitted checkout", () => {
  const body = skill("no-comments");
  assert.match(body, /caller's checkout/);
  assert.match(body, /uncommitted inputs/);
  assert.doesNotMatch(body, /in a separate checkout/);
});

test("Swarm preserves same-family fallback and isolated code checkouts", () => {
  const body = skill("swarm");
  assert.match(body, /same (?:model )?family/);
  assert.match(body, /closest valid/);
  assert.ok(body.includes("pi-isolation.md"));
  assert.ok(!body.includes("Give those workers separate output directories instead."));
});

test("Reflect reads the transcript directly and asks before editing", () => {
  const body = skill("reflect");
  assert.match(body, /Read the whole transcript/);
  assert.match(body, /wait for approval before editing/);
  assert.doesNotMatch(body, /subagent|synthesizer|File each Backlog item/);
});

test("inherit-parent selects native inheritance explicitly", () => {
  for (const name of ["poteto-mode", "setup-pstack", "arena", "swarm"]) {
    assert.ok(skill(name).includes('model: "inherit"'), name);
    assert.doesNotMatch(skill(name), /Omit `model` when[^.]*inherit-parent/);
  }
});

test("unconfigured panels retain upstream's three seats without fixed models", () => {
  assert.match(skill("arena"), /(?:run|use) three runners/);
  const setup = skill("setup-pstack");
  for (const role of ["arena runners", "interrogate reviewers"]) {
    assert.ok(setup.includes(`${role}: inherit-parent, inherit-parent, inherit-parent`), role);
  }
});

test("model setup preserves role-relative effort independently of model identities", () => {
  const setup = skill("setup-pstack");
  const rows = new Map([...setup.matchAll(/^\|\s*`([^`]+)`\s*\|\s*`(high|xhigh|max)`\s*\|/gm)].map((match) => [match[1], match[2]]));
  const expected = {
    "feature, refactoring": "xhigh",
    "bug-fix": "xhigh",
    "perf-issue": "xhigh",
    hillclimb: "xhigh",
    "judgment and prose": "xhigh",
    "arena runners": "high",
    "arena cross-judge pool": "high",
    "swarm workers": "high",
    "interrogate reviewers": "high",
  };
  assert.deepEqual(Object.fromEntries(rows), expected);
  const template = setup.split("### 7. Write the file")[1].split("```")[1];
  const roles = template.split("\n").filter(line => line && !line.startsWith("#")).map(line => line.split(": ")[0]);
  assert.deepEqual(roles, Object.keys(expected));
  assert.match(setup, /at or below/);
  assert.match(setup, /supported/);
  assert.ok(setup.includes("feature, refactoring: inherit-parent"));
});

test("setup offers three budgets and migrates the old unlimited budget", () => {
  const setup = skill("setup-pstack");
  const budgets = [...setup.matchAll(/^- `([a-z]+) — ([a-z]+) reasoning`$/gm)];
  assert.deepEqual(budgets.map(([, label, level]) => [label, level]), [
    ["large", "xhigh"], ["medium", "high"], ["small", "medium"],
  ]);
  assert.match(setup, /`# budget: unlimited` line becomes `large`/);
  assert.match(setup, /supported suffix at `xhigh` or below/);
});

test("dispatch caps reasoning and keeps configured panels and verification at their listed levels", () => {
  const mode = skill("poteto-mode");
  const panelRule = mode.split("\n").find(line => line.includes("Panel seats keep their listed level"));
  for (const role of ["arena runners", "arena cross-judge pool", "interrogate reviewers"]) {
    assert.ok(panelRule?.includes(`\`${role}\``), role);
  }
  assert.match(mode, /No role runs above xhigh/);
  assert.match(mode, /lower it one step for judgment, and two or more steps for routine work/);
  assert.match(mode, /Verification always runs on the `swarm workers` model and level/);
  assert.match(mode, /including fallbacks.*`xhigh`/);
  assert.doesNotMatch(mode, /request accelerated service/);
});

test("canonical setup configures models without introducing global task-routing policy", () => {
  const setup = skill("setup-pstack");
  assert.ok(setup.includes("pstack/models.md"));
  assert.ok(!setup.includes("pstack-routing:start"));
  assert.ok(!setup.includes("defaultReads"));
});

test("trivial edits retain their configured worker-role routing", () => {
  assert.match(skill("poteto-mode"), /trivial mechanical edits read `swarm workers`/i);
});

test("shared Pi procedures have real reference targets", () => {
  for (const name of ["pi-isolation", "pi-waits", "pi-transcripts"]) {
    assert.ok(existsSync(join(root, reference(name))), name);
  }
  for (const [name, target] of [["arena", "pi-isolation"], ["swarm", "pi-isolation"], ["reflect", "pi-transcripts"], ["recall", "pi-transcripts"], ["show-me-your-work", "pi-transcripts"]]) {
    assert.ok(skill(name).includes(`${target}.md`), name);
  }
});

test("timer and transcript serialization details have one source of truth", () => {
  const files = markdownFiles("skills");
  const timer = files.filter((path) => text(path).includes("sessionOnly: true"));
  const transcript = files.filter((path) => text(path).includes("Every later line is an entry"));
  assert.deepEqual(timer, [reference("pi-waits")]);
  assert.deepEqual(transcript, [reference("pi-transcripts")]);
});

test("workflows do not add a ban on Pi workflows or a universal review prerequisite", () => {
  for (const name of ["arena", "swarm", "reflect"]) assert.doesNotMatch(skill(name), /not a workflow/);
  assert.doesNotMatch(skill("interrogate"), /run its prerequisite check/);
});

test("package agents explicitly inherit global Lessons instructions", () => {
  for (const name of ["poteto-agent", "comment-sicko", "general-purpose", "general-purpose-readonly"]) {
    assert.match(text(`agents/${name}.md`), /^inheritGlobalContext: true$/m, name);
  }
});

test("skill and reference Markdown links resolve", () => {
  for (const path of [...markdownFiles("skills"), ...markdownFiles("agents")]) {
    for (const [, href] of text(path).matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith("#") || href.startsWith("/") || href.includes("<")) continue;
      const target = href.split("#")[0];
      assert.ok(existsSync(join(root, dirname(path), target)), `${path}: ${href}`);
    }
  }
});
