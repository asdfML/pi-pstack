---
name: recall
description: "Reconstruct your recent working context from your own chat history, live state, and the shared record (user reports, prior fixes, incidents), then hand back a tight current-state brief. Use for 'recall my work on X', 'catch me up', 'what have I been working on', 'where did I leave off', before starting or resuming work."
disable-model-invocation: true
---

# Recall

**Before you start or resume work, you rebuild the user's recent working context and hand back a tight capsule of where things stand now and what to do next.**

Keep it tight and on-topic. Read only what the in-scope threads need, then stop.

Your context lives in two records. Your own chat history holds what you did and decided. The shared record holds everything that happened around the same code under other names: the symptoms users keep reporting, the fixes that shipped and got reverted, the errors still firing in prod. That second record lives in source control, the issue tracker, chat and issue channels, long-form docs, and error tracking. A feature with a long bug tail keeps most of its story there, so don't reconstruct it from your transcripts alone.

Before mining chats, use the [history lookup](references/chat-history.md) to list Pi, BB and T3 Code candidates. Use [Pi transcripts](../poteto-mode/references/pi-transcripts.md) when reading a selected Pi file.

1. Classify, then route. One specific prior chat to resume is the `session-pickup` playbook, not this. Turning habits into a durable skill is `automate-me`. A human-readable summary of your work is a different task. Recall loads working context across recent chats before you act. If the user already gave you a full state capsule (paths, branch, the change), use it and skip the mining.
2. Lock the scope before searching. Pin the topic, the window (default: last 7 days), and the project (default: the current Git checkout family, including sibling worktrees). State the scope back. Search unrelated projects only on explicit request. Keep "all dates" separate from "all projects".
3. List candidates once with the history lookup. Report any unavailable source. Select by scope, time and topic, excluding the current chat and obvious subagent, eval, and test chats. For more than two candidates, give disjoint slices of the selected references and the read commands to parallel `general-purpose-readonly` subagents; pick models and reasoning levels per **poteto-mode**. For one or two, read directly. Read only the relevant regions. Each finding gives the topic, user goal, decisions, loose ends, corrections and artifacts, cited by source and original thread or session ID. Keep raw transcripts out of the brief.
4. Sweep the shared record whenever the topic names a feature, file, subsystem, area, or bug. This is the default, not a judgment call, and "my work on X" does not exempt it. Resolve the forge and evidence keys (`tracker`, `docs`, `chat`, `observability`, `errors`, `analytics`) per `../poteto-mode/references/integrations.md`. Spawn one `general-purpose` investigator subagent per bound source, because `general-purpose-readonly` lacks MCP access, plus one for source control with git and the forge recipe when available. Give each the [integration contract](../poteto-mode/references/integrations.md), the topic and time window, and this brief: "Read only. What's the current state, what's been tried and didn't hold, and what are users still reporting? Return cited findings, the searches you ran, and any null results or access gaps." Source control uses `../poteto-mode/integrations/sources/code-archaeology.md`. Run them in parallel with the chat-history mining. Null results are findings. Report source gaps per that contract. Fold what comes back into the brief. Skip this step only for pure activity recall with no named target ("what did I do this week"), where your own history and live state are the entire answer.
5. Verify against live state. Take the PRs, branches, and tickets that the mining and the sweep surfaced and check them: branches with `git`, PRs with the forge recipe's `view`, and tickets with the tool the `tracker` key binds, each resolved per `../poteto-mode/references/integrations.md`. When the answer hinges on the tools an agent ran, use the relevant original transcript or event log rather than a chat preview. Say when the source cannot supply that evidence.
6. Write the brief to the contract below. Group by thread. Stay on the named topic.

## Output contract

Lead with the capsule, then the thread status, then the problems, then the next move. Deeper detail goes below or gets cut.

- **Capsule.** At most 5 bullets. What this work is and where it stands overall.
- **Threads.** One line each, prefixed with exactly one status tag: `[merged #N]`, `[open PR #N]`, `[in flight <branch>]`, `[verified, uncommitted]`, `[reverted #N]`, or `[planned, not started]`. A thread with no tag is not done yet, so tag it.
- **Problems.** At most 5, the recurring ones. Include the symptoms users keep reporting and any fix that shipped and was reverted, so the next attempt starts where the last one failed.
- **Next move.** The single most useful next action, concrete.

An adjacent feature or ticket stays out unless it blocks this one. When the capsule and thread lines outgrow a screen, cut detail before you cut threads. Write the brief through the **unslop** skill, cite chat findings by source and original ID and shared-record findings by their source (PR #, ticket ID, chat permalink, error-tracker issue), and sanitize private context before any public output.

**Reply:** the brief, to the contract above.
