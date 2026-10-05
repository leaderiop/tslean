---
id: T-TRK-13
title: "Move the child-process import out of check-step 10 behind a thin spawn adapter, so a behavioural test drives run() with injected git and runNode (kills the P1/P2 survivors of the source-text pin)"
phase: TRK
lane: process
status: done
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
- [x] `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` exits 0 (rule (d) passes with no `vitest.config.ts` change); record the count.
- [x] `git diff main --stat` lists only the four `touches` files and this task file; `vitest.config.ts` is untouched.
- [x] P1, P2 and M1 to M6 recorded KILLED, none SURVIVED.
- [x] Real step 10 behaves as before: in a clone with a one-byte-stale `.tasks/TRACKER.md`, branch `main` exits 1 naming the file, `tsl/x` exits 0 with the warning, `tsl/x` with `TSL_CHECK_TRACKERS=1` exits 1 (record the exit codes).
- [x] `pnpm check` exits 0 in the worktree (the diff touches `scripts/**`, so the full run is required, PROTOCOL §7).
- [x] `node scripts/check-plan.mjs` exits 0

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

### 2026-10-05T04:20Z · claude-impl-TRK13 · in-progress → review
- Did: scripts/lib/plan-lint-run.mjs (process-free `runPlanLint({root, env, git, runNode})`, no defaults for git/runNode); scripts/lib/plan-lint-spawn.mjs (the only file naming the child-process API: `defaultGit`, `defaultRunNode`, moved verbatim); scripts/check-steps/10-plan-lint.mjs is now a thin wrapper binding both to `root`. tests/check-step-10-plan-lint.test.ts: the source-text pin replaced by behavioural cases (a)-(f) with a recording `runNode` and scripted `git`, plus "no defaults" and a static check that the step/run lib/trackers lib name no child-process API (words built from pieces). Truth table and e2e (mkdtemp copy) kept. No vitest.config.ts / SPAWNING_TESTS edit; test writes nothing in the repo tree.
- Acceptance:
  - `npx vitest run --project unit tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` exit 0, 45 passed (rule (d) passes; it is what asserts `reachesChildProcess` of the test file is undefined)
  - `git diff main...HEAD --stat` lists the four touches files and this task file; vitest.config.ts untouched
  - real step 10 (`run()` imported in a clone with a one-byte-stale `.tasks/TRACKER.md`): branch main exit 1, tsl/x exit 0 with the warning, tsl/x + TSL_CHECK_TRACKERS=1 exit 1
  - `pnpm check` exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential); step 10 printed `plan-lint: trackers advisory (branch tsl/T-TRK-13-step10-spawn-adapter)` with the same check-plan flags
  - `node scripts/check-plan.mjs` exit 0 (2 by-design stale-tracker warnings on a branch)
- Tree: see commit; branch cut from main at claim commit 1c1ebcf6.
- Baseline-only: yes (the 3 known failures only)
- Probes: P1 KILLED (6 failing tests), P2 KILLED (2), M1 KILLED (3), M2 KILLED (6), M3 startsWith KILLED (2), M3 includes KILLED (3), M4 env 1/0 swapped KILLED (7), M4 env ignored KILLED (6), M5 flags not passed KILLED (2, behavioural), M6 constant 0 KILLED (2). Survivors: none. All restored.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: n/a
- Deviations: 1. The first `pnpm check` failed in step 11 (spec/scripts/check-dod-table.mjs finds `node scripts/check-plan.mjs` by text in run-check.mjs/step modules; after the move the literal lived only in the lib). Fixed by naming `scripts/check-plan.mjs` in the step's doc comment; accepted, no extra file touched. 2. The step's `run()` no longer accepts injected `git`/`runNode` (nothing used them; the tests inject at `runPlanLint`).
- Open: none. Weakness: that DoD-table check is textual, so the comment satisfies it; a future move of the literal would be caught by it again.
- Next: reviewer: merge flow runs `--write` and commits both trackers; then `--check-trackers` must exit 0 on main.

### 2026-10-05T05:10Z · claude-reviewer-TRK13 · review → done
- Verdict: approved.
- Did: read the diff against Deliverables / Out of scope / Pitfalls (only the four touches files + this task; no vitest.config.ts, check-plan.mjs or PROTOCOL edit; no defaults for git/runNode; log lines identical). Compared the real step 10 of 1c1ebcf6 (old) against this branch in a clone with `node_modules` linked, same inputs: main fresh (exit 0), main one-byte-stale (1, error names .tasks/TRACKER.md), main + TSL_CHECK_TRACKERS=0 (0), tsl/x stale (0, warning), tsl/x + =1 (1), tsl/x + =0 (0), detached HEAD (0, "branch HEAD") and + =1 (1), git missing from PATH (0, "unknown branch"): exit codes and stdout/stderr byte-identical in all 9 cases. The flagged-vs-unflagged check-plan output proves the real step spawns `node scripts/check-plan.mjs` with the same flags, cwd root.
- Acceptance re-run (real exit codes): vitest unit (test + vitest-projects) 0, 45 passed; `node scripts/check-plan.mjs` 0; `node spec/scripts/check-dod-table.mjs` 0; check-lean-seam 0; check-front-hygiene 0; `pnpm typecheck:packages` 0. After rebase onto ac166288: `pnpm check` exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), baseline-only: yes.
- Mutations: P1, P2, M1, M2, M3 (startsWith, includes), M4, M5, M6 KILLED; reviewer extras: runPlanLint swallows a nonzero exit KILLED. SURVIVED (adapter/wrapper are untested by design, since a test of them is a spawning test and outside touches): spawn adapter drops cwd, adapter ignores exit status (returns 0), adapter drops stderr (stdio ignore), step binds the wrong root. Note: "adapter ignores exit status" would make step 10 never fail; only the pnpm-check manual e2e caught that. Recommend a follow-up task adding a SPAWNING_TESTS test of plan-lint-spawn.mjs and the step wrapper (T-TRK-02 territory).
- Judgements: the static check in the test is a legitimate guard, not an evasion of rule (d): the test imports only spawn-free modules (rule (d) proves it), the pieced words match the technique rule (d)'s own test uses, and the check reads files as text and asserts the opposite (the step and libs do not name the API; only the adapter does). Deviation 1 (check-plan literal in the step's doc comment for step 11): acceptable but textual; deleting the call and the comment together is caught by step 11, deleting only the call from runPlanLint by the behavioural test, but a wrapper that stops calling runPlanLint while keeping the comment slips (same survivor class as above).
- Baseline-only: yes. Regenerated artifacts: both trackers via `check-plan --write` in the merge. Flakes: none.
