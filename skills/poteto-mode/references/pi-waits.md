# Pi continuation and waits

State a checkable exit predicate. Preserve the calling playbook's operator-go boundary, cadence, and unit of iteration. A wake is a chance to check the predicate, not proof it holds.

Prefer native completion wakes from owned async subagents and background commands. For an external event, use its watcher so completion wakes the originating session. Do independent work while it runs, otherwise yield. Treat a terminal notification as durable truth; read bounded logs only when details are needed. Do not poll status or logs in a wait loop or reconfirm a terminal notification.

When no event can wake the session, use one owned `bg_run` sleep timer with `isAgent: false`, completion notification and turn triggering enabled. Size it to when a recheck is useful, or the caller's hourly audit cadence. A long heartbeat may back up an event watcher. Record its ID and keep an existing timer across other wakes. If its state is genuinely unknown, inspect it once before arming another. Rearm only after it fires and the predicate still needs work.

If no suitable background wake tool exists and installed scheduling and workflow scripts are enabled, use one session-local one-shot reminder workflow through `subagent` action `schedule.create`. Its workflow body can be `return "tick"` without launching an LLM child. The supported options include `at: "+10m"` or a timezone-qualified timestamp and `sessionOnly: true`. Use the caller's delay, inspect the installed action schema, and retain the returned schedule ID. Use `schedule.list` only to recover an unknown owned timer, not to poll for its wake. Delete the fired record with `schedule.delete`. Scheduling needs an eligible active Pi runtime; it is not a daemon and may be disabled. If neither wake mechanism is available, report that limitation rather than promise unattended continuation.

When the predicate holds, the operator stops or holds the run, or the wait is no longer needed, stop owned watchers and timers with `bg_kill` or pause/delete the owned schedule. Do not stop another run's work. Follow the caller's stop and zero-writes rules immediately.

## Loop ownership

Use pi-loop with `PI_LOOP_SCOPE` unset or set to `session` and no `PI_LOOP` override. Before creating a loop, check that `LoopList`, `LoopCreate`, and `LoopDelete` are callable. Record the owning session and a short unique run label in the decision trail or component verification notes. Start the wake prompt with that label. Use `LoopList` in the owning session to reconcile an existing loop before creating one. Record its ID and expiry. If you cannot confirm that an old loop has stopped, do not create a replacement or start a fallback. A missing tool or an empty list in another session proves nothing about the old loop.

On hold, record the hold and progress, then delete the owned loop with `LoopDelete`. On the operator's go, create a fresh loop if work remains and the old one has stopped. Before acting on a wake, check that it belongs to the current loop and that the run is still active. Delete the owned loop on explicit stop. If creation or continuation fails or the loop expires, report that no further wake is assured and leave the result unverified unless the check already passed.

## Autopilot audit

On the operator's go, arm one hourly audit in the coordinator's session with `LoopCreate`, `trigger: "1h"`, `triggerType: "cron"`, and `recurring: true`. Set `maxFires` and `expiresIn` to cover the authorized run. If no deadline is set, use 168 fires and `7d`. Include the trail path, the Autopilot-full path, and the Stack override when active. Keep the loop after an unchanged audit. Delete it when no delegated work is left.

The schedule is hourly. Delivery can follow the hour and waits for the coordinator to be idle. Limits are safeguards. Do not rely on a final wake to renew the audit. If pi-loop is unavailable or rejected at setup, use the one-shot timer procedure above once you have ruled out an existing audit. Never arm both for the same run.

## Loop until a check passes

Use one idle loop for one finish condition while there is work you can do now. Check that `LoopUpdate` is callable too, then use `LoopCreate` with `trigger: "idle"` and `triggerType: "idle"`. Put the playbook, finish condition, and evidence path in the wake prompt. State that the loop ends at a verified pass or when no more work can run now. For Visual parity, use one loop per component in its owner's session. Name the unchanged baseline and the image diff check. The diff must be zero for every baseline state.

On each wake, do one pass and run the check. If the check fails and work can continue, call `LoopUpdate` once with `status: "continue"` and the result in `metrics`. Omit `nextInterval` so the next pass starts when idle. If the check passes, use `status: "completed"`. If progress now depends on an external event or a later recheck, arm one watcher or timer per the waiting procedure above. Then complete the idle loop with `LoopUpdate` and record that the task is still waiting. If there is a genuine dead end or no usable wait mechanism, end the loop and report the blocker without claiming success. Start another idle loop only when work can resume.

If pi-loop is unavailable or setup fails, work in the current turn once you have ruled out an existing loop. Report any remaining work before yielding. Use a persistent goal instead of the idle loop only if the operator explicitly requests one.
