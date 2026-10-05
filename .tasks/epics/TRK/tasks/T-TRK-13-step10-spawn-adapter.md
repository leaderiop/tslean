---
id: T-TRK-13
title: "Move the child-process import out of check-step 10 behind a thin spawn adapter, so a behavioural test drives run() with injected git and runNode (kills the P1/P2 survivors of the source-text pin)"
phase: TRK
lane: process
status: in-progress
owner: claude-impl-TRK13
claimed_at: 2026-10-05T03:58Z
size: S
priority: normal
depends_on: [T-TRK-11]
human_gate: null
touches:
  - "scripts/check-steps/10-plan-lint.mjs"
  - "scripts/lib/plan-lint-run.mjs"
  - "scripts/lib/plan-lint-spawn.mjs"
  - "tests/check-step-10-plan-lint.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T14]
fulfils: []
relates: [T-TRK-11, T-TRK-12, T-TRK-10, T-TRK-02]
---

# T-TRK-13 — Check-step 10 behind a spawn adapter, behaviourally tested

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-11 review (`[claude-filer15]`, gap G3). T-TRK-11 (`done`) is not edited.
>
> **Checked first:** `rg -ln "10-plan-lint|plan-lint-trackers|check-step-10" .tasks/epics/*/tasks .plan/phases/*/tasks` finds only T-TRK-01 and T-TRK-11 (both done) and this task; T-TRK-09, T-TRK-10 and T-TRK-12 do not touch `scripts/check-steps/10-plan-lint.mjs`, `scripts/lib/plan-lint-*.mjs` or `tests/check-step-10-plan-lint.test.ts` (T-TRK-10 edits `scripts/check-plan.mjs`, T-TRK-12 only PROTOCOL and the README), so no V8 edge against them is needed. If one of them has been extended to touch these files by claim time, add the V8 `depends_on` edge in a plan commit first.

## Goal
`run()` of check-step 10 is exercised by a behavioural unit test with injected `git` and `runNode`, so that a regression of the flag pass-through fails a test even when the pinned source text is kept.

## Why
T-TRK-11 moved the pure logic (`trackerFlags`, `currentBranch`, `trackerLogLine`) into `scripts/lib/plan-lint-trackers.mjs`, but `run()` stays in the step, which imports the child-process API; rule (d) of `tests/vitest-projects.test.ts` then forbids a test outside `SPAWNING_TESTS` from importing it. The step's pass-through is pinned by a source-text assertion. The T-TRK-11 reviewer showed two behaviour-breaking edits that keep the pinned text and survive:
- **P1** a second `runNode(["scripts/check-plan.mjs"])` call without the flags, after the pinned line (the unflagged result is returned or merged);
- **P2** `flags.splice(0)` (or any other emptying of the list) between the computation and the call.

## Findings addressed
- **T14** (new, `.tasks/FINDINGS.md`): the pass-through of check-step 10 is pinned by source text only; P1 and P2 survive.

## Decision
- **D-01** (federation, step 10 gate); no behaviour change. Rule (d) of `tests/vitest-projects.test.ts` is a binding constraint, not something to evade (T-TRK-11 rejected hiding the spawner from the textual scan).

## Design
1. `scripts/lib/plan-lint-spawn.mjs` (new, thin): the only file in this slice that references the child-process API. Exports `defaultGit(args, root)` and `defaultRunNode(args, root)` (moved verbatim from the step).
2. `scripts/lib/plan-lint-run.mjs` (new, process-free; its text, comments included, contains none of the words rule (d) scans for): exports `runPlanLint({ root, env, git, runNode })` with **no defaults for `git` and `runNode`** (required, so a test cannot fall into a real spawn): `currentBranch(git)`, `trackerFlags`, one log line, exactly one `runNode(["scripts/check-plan.mjs", ...flags])`, returns its status.
3. `scripts/check-steps/10-plan-lint.mjs` becomes a thin step: imports the two libs, keeps `title`, and `run()` calls `runPlanLint` with `defaultGit`/`defaultRunNode` bound to `root`. It contains no child-process reference of its own.
4. The test imports only `plan-lint-run.mjs` and `plan-lint-trackers.mjs` (spawn-free), so `tests/check-step-10-plan-lint.test.ts` stays in the `unit` project: **no `vitest.config.ts` edit, no `SPAWNING_TESTS` edit**. `reachesChildProcess("tests/check-step-10-plan-lint.test.ts")` must be `undefined` (assert it in the test or via rule (d), which must pass unchanged).

## Read first
- `scripts/check-steps/10-plan-lint.mjs`, `scripts/lib/plan-lint-trackers.mjs`, `tests/check-step-10-plan-lint.test.ts` (the existing truth table and the source-text pin to replace), `tests/vitest-projects.test.ts` rule (d) and `reachesChildProcess`, `scripts/check-steps/README.md`, the T-TRK-11 handoff log (P1, P2, M1 to M5).

## Deliverables
1. The three scripts changes per Design.
2. Test changes in `tests/check-step-10-plan-lint.test.ts`: replace the source-text pin by behavioural cases that drive `runPlanLint` with a recording `runNode` and a scripted `git`: (a) on `main` the recorded call list is exactly one call whose args are `["scripts/check-plan.mjs", "--check-trackers"]`; (b) on `tsl/x`, `HEAD` (detached) and a throwing `git` exactly one call with `["scripts/check-plan.mjs"]`; (c) `TSL_CHECK_TRACKERS=1` on a branch and `=0` on `main`; (d) the return value is the `runNode` status unchanged (0, 1, 2); (e) the log line names the form; (f) a `git` that records its arguments is called with `rev-parse --abbrev-ref HEAD` only. Keep the existing truth-table and end-to-end (temp copy, `check-plan` `main(argv, root)`) cases.
3. A small static assertion that the step file contains no child-process reference and imports the adapter (so the move cannot silently regress), written without the scanned words in the test text (build them from pieces, as rule (d)'s own test does).

## Mutation proof (record KILLED/SURVIVED)
- (P1) add a second unflagged `runNode(["scripts/check-plan.mjs"])` after the real call -> KILLED by the exactly-one-call assertion.
- (P2) `flags.splice(0)` before the call -> KILLED by the `main` args assertion.
- (M1) always `[]`; (M2) always `["--check-trackers"]`; (M3) `startsWith("main")` and `includes("main")`; (M4) env override inverted or ignored; (M5) flags computed but not passed -> all KILLED **behaviourally**, M5 no longer by a text pin.
- (M6) `runPlanLint` returns a constant 0 instead of the status -> KILLED by (d).
- Restore each mutation; `git status --short scripts tests` shows only the touched files.

## Acceptance criteria
- [ ] `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` exits 0 (rule (d) passes with no `vitest.config.ts` change); record the count.
- [ ] `git diff main --stat` lists only the four `touches` files and this task file; `vitest.config.ts` is untouched.
- [ ] P1, P2 and M1 to M6 recorded KILLED, none SURVIVED.
- [ ] Real step 10 behaves as before: in a clone with a one-byte-stale `.tasks/TRACKER.md`, branch `main` exits 1 naming the file, `tsl/x` exits 0 with the warning, `tsl/x` with `TSL_CHECK_TRACKERS=1` exits 1 (record the exit codes).
- [ ] `pnpm check` exits 0 in the worktree (the diff touches `scripts/**`, so the full run is required, PROTOCOL §7).
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not hide a spawner from rule (d)'s textual scan** (T-TRK-11 rejected that as evasion). The test's relative-import closure must be spawn-free in fact.
- `runPlanLint` must not default `git` or `runNode`; a defaulted real spawn would turn the unit test into a spawning test.
- Keep the user-visible log lines identical (`plan-lint: trackers must be fresh (branch main)` and the advisory form), because `pnpm check` logs and reviewers cite them.
- Do not edit `scripts/check-plan.mjs` (T-TRK-10 owns it) or PROTOCOL (T-TRK-12).
- No `pkill`; nothing under `../qadi`.

## Out of scope
- Any change to which branches get the strict form (T-TRK-11). The detached-worktree instruction (T-TRK-12, G1). Making a spawning step test generally easier (T-TRK-02 territory).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
