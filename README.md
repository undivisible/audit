# audit

Run an opt-in 10× runtime hunt in an Amp repository thread. The goal is a measured speedup on a real user path. A hunt can finish with no qualifying fixes.

## Install on this machine

Clone this repository and review [audit.ts](audit.ts) at the revision you want to install. The tested Amp CLI rejects GitHub URLs in `amp plugins add`. From the reviewed checkout, place the file in Amp's user plugin directory and verify registration:

```sh
mkdir -p "$HOME/.config/amp/plugins"
cp -n audit.ts "$HOME/.config/amp/plugins/audit.ts"
cmp audit.ts "$HOME/.config/amp/plugins/audit.ts" &&
amp plugins list
```

The copy leaves an existing file alone. If `cmp` reports a difference, inspect that file before replacing it. Amp calls the current user's `~/.config/amp/plugins` directory **system**. This does not install across machines or for a workspace. Reload configuration or restart an existing client. To uninstall, move `audit.ts` out of that directory and reload.

## Run a hunt

Open a dedicated, idle thread in the target checkout on an authorized runner. Select **Audit: Start** in Amp's command palette. There is no `/audit` slash command. Mentioning the plugin or opening a repo does nothing. Starting sends a workflow message to the current thread and can incur agent and tool costs.

Ask the coordinator to show `audit_board` status for the current ranking. Rows sort by win (high first), then risk (low first), then baseline milliseconds (largest first). Both ratings use high, medium or low. Estimates precede verification. A measured 10× or better defaults to high; smaller verified gains default to medium. The coordinator can revise ratings with `rate`.

Select **Audit: Stop** to clear monitoring and request cancellation of the coordinator's hunt and its helpful-fix threads. Confirm workers have stopped before reusing worktrees. This command doesn't kill external processes or delete branches. The final report belongs in the thread because the board is in memory.

## Helpful fixes below 10×

The coordinator reports smaller opportunities separately with their impact, baseline and risk. After recording a medium or low win, it prepares an isolated Git worktree on an authorized runner and calls `audit_board` with `action: helpful`, `id`, `fix`, `runner` and `worktree`. The plugin starts a separate **GPT-6.1 Terra** thread per fix without inherited premium features. These threads incur model usage. The ranking links each thread while the main hunt continues. An existing worker that measures less than 10× keeps its fix.

Amp's plugin thread API selects a runner, not a working directory. The worker must verify the supplied absolute worktree path and measured revision before editing. It sends results back to the coordinator for the same verification and PR gates. If the model, runner or checkout is unavailable, report the blocker. There is no automatic fallback. If message delivery is uncertain, inspect the linked thread instead of creating another one.

## What runs where

The plugin keeps one board per thread. It rejects nonpositive or missing baseline times, reused owner or worktree strings, changed protocol strings and non-improvements. A PR draft requires an assignment, before/after evidence and `pass: <evidence>` for correctness, huge accounts, slow networks, old devices, dropped connections and review. The first line is exactly `10WH (10x Win Hunt)`. These checks validate records, not the truth of measurements or external GitHub actions. Keep evidence safe to publish and review drafts for sensitive data.

The **Amp agent** searches for and vets relevant skills, calls `ponytail-audit` for performance and maintainability, and dispatches parallel startup, rendering, network, database, memory and background investigations. It assigns one worker and Git worktree per measured candidate, runs matched benchmarks and edge cases, invokes `thermo-nuclear-review` for correctness and regressions, and opens authorized PRs. Amp's direct plugin tool API doesn't support calling subagent tools. The plugin supplies instructions and tracks results; it cannot force the agent to follow them.

Provide an Amp client with plugin commands, subagents, web access, Git worktrees, project test tooling, representative fixtures or devices, and GitHub access for PRs. The two named skills are external and not bundled. Missing dependencies should appear in the report. Supply missing access or evidence before relying on affected claims. No automatic third-party skill installation.

## Monitoring

Every 90 minutes from start, an in-process timer checks for a stall. The coordinator must explicitly call `wait` when yielding to workers. Only an idle, waiting thread with at least 90 minutes since wait or recorded progress gets the reminder, once per wait. A wait between ticks may therefore take almost 180 minutes to trigger. Unreported worker activity is invisible. Running, errored and approval-blocked threads receive no nudge.

`finish`, `cancel`, a cancelled or failed turn, a normal turn ending without `wait`, or plugin disposal clears the hunt. A new turn disarms the wait. A failed state lookup or delivery stops the monitor. There is no persistent schedule: sleep can delay checks and restarting or reloading loses state. Keep Amp running on a runner approved for the duration.

## Verify without starting a hunt

Run `bun test` in the source checkout. Fixtures exercise the registered callbacks with fake threads and time. Use `amp plugins show-docs` to inspect your installed API and `amp plugins list` to confirm both commands and `audit_board` registered. These checks don't measure a real repository or open PRs.
