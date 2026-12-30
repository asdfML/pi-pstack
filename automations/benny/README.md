# Benny

Benny gives you two automations for issue reports in a chat channel. One triages each report. The other reproduces confirmed bugs and may prepare a small draft fix.

The files in this directory are dormant setup and automation sources. They do not appear as slash skills. Installing pi-pstack starts no jobs and grants no chat or tracker access.

## Set it up

1. Point Pi at [FOR_AGENTS.md](./FOR_AGENTS.md) and name the target repository.
2. Let [setup](./skills/setup-benny/SKILL.md) merge this directory into `.pi/automations/benny/` there. Preserve destination-only files and review conflicts before overwriting local edits.
3. Verify that each runner can read the shared pi-pstack skills. Configure the project's chat, tracker and forge bindings. The chat adapter must supply the channel ID, original message ID and thread ID for each report. A schedule needs a separate adapter to collect new events.
4. Keep user-owned configuration outside the copied pack, for example in `.pi/benny/`. Adapt [configuration.example.yaml](./templates/configuration.example.yaml), [feature-map.example.md](./skills/reproduce-and-fix-issues/references/feature-map.example.md) and [routing.example.md](./skills/triage-issue-reports/references/routing.example.md).
5. Commit the pack and any referenced secret-free configuration before enabling either automation. Never commit credentials.
6. Review the [triage](./templates/triage-automation-prompt.md) and [reproduction](./templates/reproduce-automation-prompt.md) drafts. Send a harmless test report to a test channel. Verify every source-channel post stays in the original thread before enabling normal traffic.
