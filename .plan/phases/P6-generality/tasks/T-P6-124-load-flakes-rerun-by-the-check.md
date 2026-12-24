---
id: T-P6-124
title: "A full check re-runs alone, by itself, the test files that failed only because the machine was overloaded"
phase: P6
lane: process
status: review
owner: wf139-impl-T-P6-124
claimed_at: 2026-12-24T09:46Z
size: M
priority: critical-path
depends_on: [T-P6-118, T-P6-119]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/lib/load-flakes.mjs"
  - "scripts/check-steps/README.md"
  - "tests/load-flakes.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-124 — A full check re-runs alone, by itself, the test files that failed only because the machine was overloaded

> **Filed 2026-12-24 by the orchestrator**, after the owner's message of 2026-12-23 (priority to the development experience) and the open point of T-P6-115's third review.

## Goal
An agent no longer re-runs files by hand to show that a red full check is a load flake (§7 *Load flakes*, §11 rule 10): the check does it, records the evidence, and says clearly which case it is.

## Why
Six of the seven full checks reported between 2026-12-24 01:43 and 10:30 by wave wf138 (reviews of T-P6-115, 118, 119, train of T-P6-114, and the implementers' runs) ended red on timing failures that passed alone (one more, the implementer run of T-P6-116, was red on its own defect); only the review run of T-P6-116 exited 0. Files seen: `packages/drt/test/run.test.ts`, `packages/drt/test/tsrunner.test.ts`, `packages/cli/test/oracle-build.test.ts`, `packages/cli/test/scale-bound.test.ts`, `packages/front/test/{expression-chain-depth,instance-id-schema,origin,overload-implementations,scale-sweep}.test.ts`, `tests/{mutation-runner-calibration,nightly-workflow,stryker-coverage-copy}.test.ts`. The heavy-run queue (T-P6-115) holds back our own runs only; another user's jobs raised the load to 127 during one check and to 283 before another.

## Decision
- D-01 stands: the full check stays the gate. This automates the existing rule; it does not widen it.
- No time limit is raised here.

## Read first
- PROTOCOL §7 *Load flakes*, §9 step 5, §9.1 step 5, §11 rule 10; `scripts/run-check.mjs` (the known-failure baseline)

## Instructions
1. Sample the 1-minute load during the vitest phase, with times, and keep for each failing file the highest load while it ran.
2. After the phase, if there are failures outside the baseline, re-run each failing file alone, whole, once. Bound the number of files (propose a number from the records above); above it the check is red without re-runs.
3. A file counts as a load flake only if it passed alone **and** the load while it failed was above the guard (24). A failure at a lower load stays red even if the re-run passes. So does a file that fails again, a run that collected fewer tests than the first, and a crash of vitest itself.
4. Print one block that a handoff can quote: file, test, both loads, both results. Print a distinct last line for "passed with load flakes"; never the plain "all steps passed".
5. Never re-run on GitHub CI. `TSL_CHECK_PROFILE=local` re-runs like the default.
6. Amend §7, §9 and §11 rule 10 so that the block replaces the hand-made re-run, and say what exit code the case has.

## Acceptance criteria
- [x] `npx vitest run tests/load-flakes.test.ts` → exit 0, with one test per rule of instruction 3 and one for CI
- [x] Hand-applied mutants: each rule of instruction 3 removed, each killed
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0 before and after the PROTOCOL edit
- [x] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5)

## Pitfalls
- A real, rare bug can look like a flake. Keep a list of flakes per file across runs in the state directory, so a file that flakes often gets a task of its own.
- The re-runs belong to the same queue slot (§14): never queue inside a queued run.

## Out of scope
- `scale-sweep`'s bounds (T-P6-122).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T11:06Z · wf139-impl-T-P6-124 · in-progress → review
- Did: new `scripts/lib/load-flakes.mjs` (the rules, the load sampler, a vitest reporter that times each failed test and each file, the history). `scripts/run-check.mjs` samples the load during the vitest phase and re-runs each failing file alone, once, in the slot it already holds. §7, §9 step 3, §9.1 step 5 and §11 rule 10 amended, README section added, `tests/load-flakes.test.ts` (38 tests, listed in `SPAWNING_TESTS`).
  - Exit code: 0 when every failure is a load flake, with the last line `run-check: passed with load flakes: …`; 1 in every other case. A partial run still exits 3.
  - Bound: 6 files, one more than the most seen in one check under load (5, third review of T-P6-115, load up to 127).
  - History: `load-flakes.jsonl` in the slot directory. The block asks for a task at a file's third load flake in 14 days.
- Acceptance:
  - `npx vitest run tests/load-flakes.test.ts` → exit 0, 38 passed
  - Hand-applied mutants → see Probes
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 235 passed, before and after the PROTOCOL edit
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` box: unticked, deferred to §9 step 5. My own single run (§7 exception (a)), `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 1**: vitest is the only step not ok; 18547 tests, the 3 known failures and 1 unexpected (next line). It ran before the last code commit, which only changes the word for the re-run's result in the block, and before the rebase.
  - That failure is `packages/translate/test/expression-chain-depth.test.ts`, "a test that binds (an optional number) …": 30 s timeout. The new code re-ran the file: 20 passed at load 12.2, and it **stays red**, because the load was 16.1 when it failed. The diff does not touch what the file tests. Filed as T-P6-126.
- Other gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `--step 10-plan-lint` → exit 0; `--touches-diff T-P6-124` → exit 0; run-check, run-check-known-failures, step-record, heavy-queue, check-dod-table, vitest-projects, pipe-12-lean-scripts, test-tree-purity → exit 0 (536 passed with the two files above, before the last commit; after the rebase load-flakes, check-plan, vitest-projects and the two run-check files again, 338 passed). No generator or package is touched.
- Tree: f3bbaffaeac5add021b872f78958b085ceba18c7 (commit 9372c1597, code), base 86995756e
- Baseline-only: no (T-P6-126)
- Probes: 54 hand-applied mutants, 53 killed. Instruction 3: low-load rule removed → "a failed hook counts with the lowest load …", and `>` as `>=` → "a failure at a load at or below the guard …"; "fails again" removed → "every failing file is re-run once …"; "fewer tests" removed → "a re-run that collected or ran fewer tests …"; crash of the first run → "when vitest itself crashed"; crash of the re-run → "a crash of vitest in the re-run". CI rule → "on GitHub CI", its wiring → "GitHub CI runs nothing again, whatever the profile". The others remove each further refusal, the bound (also off by one), the time windows, the history and each wiring in `run-check`.
  - Survivor: the deletion of an old report before a run. Equivalent for the verdict: a stale report is that of the first run, which holds the failure, so the file stays red.
  - No test of the vitest phase changes a file of the worktree: `editedSince` over the whole phase of my full check → null. So that rule does not turn true load flakes red.
- Regenerated artifacts: none
- Flakes: none
- Evidence: the block above is from `.tmp/full-check.log` of the worktree
- Deviations:
  1. Stricter than instruction 1: not the highest load of the whole file but the highest while the failed test ran counts. For a failed hook, whose time vitest does not give, the lowest load during the file counts. No load sample means red.
  2. Added rule: a file edited since the vitest phase began keeps the check red (the `.md` files of the plan apart), because the re-run could judge repaired code. Agents must not edit a worktree while its check runs.
  3. Added refusals: a file that failed before a test was collected, an error outside any test file, a known-failures list that does not match.
  4. `TSL_LOAD_FOR_TESTS` pretends a load for the tests. It is read only in the partial `--vitest-only` mode with a private `TSL_SLOT_DIR`, never in a full check.
- Open: (a) a real failure that needs another file beside it (`isolate: false`) and happens above load 24 passes as a load flake, as it did under the rule for re-runs by hand; only the history shows it. (b) Failures at a load of 24 or less can no longer be passed as flakes, as was done before: T-P6-122 (scale-sweep) and T-P6-126 can turn the next full checks red until they land.
- Next: the reviewer's full check may meet T-P6-126 again; that is the rule at work, not a defect of this diff.
