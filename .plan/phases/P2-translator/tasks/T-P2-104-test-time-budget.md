---
id: T-P2-104
title: "Per-test time budget guard in pnpm check for the in-process tests of tsir, front and translate"
phase: P2
lane: process
status: done
owner: wf39-impl-T-P2-104
claimed_at: 2026-12-03T08:55:11Z
size: S
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "scripts/check-steps/68-test-time-budget.mjs"
  - "scripts/test-time-budgets.json"
  - "tests/test-time-budget.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-282
---

# T-P2-104 — Per-test time budget guard

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

`pnpm check` fails when an in-process test of tsir, front or translate exceeds its time budget, with budgets taken from the T-P2-102 table.

## Why

Mutation cost is paid per covering test: one slow test multiplies across thousands of mutants. A budget stops the cost from regrowing silently after T-P2-103..106 cut it. Tests are never dropped or sampled to meet a budget.

## Read first

- T-P2-102's table; `scripts/check-steps/README.md`; vitest's JSON reporter (per-test `duration`).

## Deliverables

- `scripts/check-steps/68-test-time-budget.mjs`: reads the per-test durations of the in-process suites, compares them with `scripts/test-time-budgets.json`, fails on an excess (with a margin and a load-average note, so a loaded machine does not fail it spuriously: re-run the offending test alone once, §11.10).
- `scripts/test-time-budgets.json`: budgets from the T-P2-102 table, with the source cited.
- `tests/test-time-budget.test.ts`.

## Acceptance criteria

- [x] the check fails when a test exceeds its budget (test with a fixture duration report)
- [x] budgets come from the T-P2-102 table (cited in the JSON file)
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` exits 0 on the branch
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's) — implementer's run green (baseline-only); reviewer's solo run at 9a96b85e: only vitest failed, 3 baseline + 5 front 30 s timeouts at load1 up to 80, each passing alone (§11.10), every other step ok

## Out of scope

- Speeding tests up (T-P2-103, T-P2-105, T-P2-106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-104"; record D-15.

### 2026-12-03T11:40Z · wf39-impl-T-P2-104 · in-progress → review
- Did: `scripts/check-steps/68-test-time-budget.mjs` runs the mutation-run suite of tsir, front and translate (`vitest run --config stryker.config.vitest.mjs`, `TSL_STRYKER_PACKAGE=<pkg>`, 4 workers, JSON reporter: the tests Stryker runs per mutant, in-process, Lean probe skipped, uninstrumented) and holds each test (id `<file> > <describes> > <title>`, as `tests/known-failures.json`) to its explicit budget or the file's `default`. Over budget = duration > budget × margin × max(1, load1 / loadReference). Each excess is re-run alone once (file + anchored `-t` on vitest's `describe > test` full name; at most 20) and fails only if still over; every line carries load1. An explicit budget whose test did not run fails (renamed or deleted test). `TSL_TEST_TIME_REPORTS=<pkg>=<file>,…` judges saved reports. Test failures are left to the vitest phase.
- `scripts/test-time-budgets.json`: 17 explicit budgets plus a default, each with `derivation {figures, heaviestTest, runPlans}`. ms = ceil(machineMs / runPlans) from T-P2-102's `heaviestTests`. Translate: the two name-capture corpus tests, 6,139 and 9,858 Run plans (README row 3) → 146,344 / 26,575 ms. Front: 15 tests ÷ 23,107 (row 1: every static plan runs every front test, so the quotient is an upper bound). `default` = 10,010 ms (the 15th-heaviest front test, the bound every unlisted front test is under), applied to all three packages. The step re-derives every budget from the committed figures and fails on a mismatch, so a budget cannot be hand-raised.
- Deviations (for the reviewer):
  1. **Touches amended (§6.3), CCR-EL-282 reserved after the claim** (plan commit `be9bc410`, precedent T-P0-64 `f1cee3a0`). Check-step 11 (`spec/scripts/check-dod-table.mjs`) fails any check-step module without a DoD merge-gate row (`check-step 68-test-time-budget.mjs has no DoD merge-gate row`). Added merge-gate 51 to `spec/process/definitions-of-done.md` (revision 1.114) and the register entry to `spec/README.md` (revision 1.281). Both are §8 append-only files. **Conflict to report:** the wave prompt says "never touch files in another active task's touches", and T-P2-96 (both files) and T-P6-33 (`spec/README.md`) list them. PROTOCOL §3.4/§8 exempt append-only files and the protocol wins, so I followed it. On a rebase conflict keep both entries and renumber mine (row 51, revisions).
  2. `vitest.config.ts`: one `SPAWNING_TESTS` entry (`tests/test-time-budget.test.ts`). It imports the step, which names `child_process` (rule (d)). Membership-only, §8, not in touches.
  3. Budget units: T-P2-102 gives instrumented dry-run net time per test only through `heaviestTests` (machine-ms) and the README's Run-plan counts. There is no per-test figure for the other 13 translate heaviest tests (their Run-plan counts are not in the profile) and none for tsir (not profiled). Those get `default`, cited in `$comment`. Some T-P2-102 ids carry Stryker's `stryMutAct_9fa48.` prefix in generated lower-panic titles; the JSON uses the uninstrumented ids, with the T-P2-102 id kept in `derivation.heaviestTest`.
  4. `margin` 2 is calibrated, not taken from the table. On main b70b7071 (load 20 to 35) the largest measured/budget ratio was 1.83 (lower-panic symbolAt), then 1.77 (alias-chains lens parity). Under suite contention alias-chains reached 1.98 at load 16 (full check) and 3.83 at load 56. Alone it takes 14,086 ms (1.24 of budget, load 15), so an excess clears on the re-run alone, as §11.10 intends.
- **Cost (for the orchestrator):** step 68 added 429 s of 2,325 s step time to the full check (18 %, load 15; 796 s at load 46-56 under `--step`). Front's suite is about 82 % of it (352 s), translate 74 s, tsir 4 s. Front's mutation-run files are the same in-process files the vitest phase already runs. A follow-up could judge front from the vitest phase's own JSON report, through a hook in `scripts/run-check.mjs` (outside these touches), and cut the step to about 80 s. Not filed: the orchestrator decides.
- Acceptance:
  - fixture duration report → `npx vitest run tests/test-time-budget.test.ts` → exit 0, 20 passed (the over-budget cases: explicit, default, still over alone, re-run that cannot time it, stale budget, no report, invalid file).
  - budgets cited → `budgetProblems(committed)` = [] (test "is valid and every budget re-derives from the T-P2-102 figures it cites"); `$comment` cites `.reports/tsl/mutation-cost/README.md` and T-P2-102.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` → exit 0, `11852 tests judged, 0 over budget: OK`, 795.6 s (tsir 4.3 s, front 648 s, translate 143 s; load1 46-56).
  - `pnpm check` (the implementer's one run, §7 exception (a), detached, started at load 23.6, HEAD abb92504) → exit 0. `ratchet: 14671 tests, 0 unexpected failure(s), 3 known failure(s) still failing`. Step 68: `11852 tests judged, 0 over budget: OK`, 429 s. **baseline-only: yes** (the 3 KNOWN-FAILURE evaluate-decision.differential tests).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 642 valid (warnings only: stale trackers by design on a branch, active overlaps on the spec append-only files); `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → 0 (277 registered, 277 cited); generators: none whose output this diff can change.
- Pre-review gate: no `packages/<pkg>/` in the diff. Check-steps whose input changes: `--step 68-test-time-budget` → passed (above); `--step 11-dod-table` → `46 merge-gate rows and 33 check-step modules agree`; `npx vitest run tests/test-time-budget.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts tests/run-check-known-failures.test.ts` → all passed after the DoD row (before it, check-dod-table's repository test failed on the missing row, as expected).
- Implementer mutations (30, script in the private scratch dir; each snippet replaced, test run, file restored) → 0 survivors:
  load floor removed → "passes when every test is within budget x margin"; load factor removed → "grows the allowance with the 1-minute load…"; margin removed → "fails when a test exceeds its explicit budget, and still exceeds it when re-run alone"; excess comparison inverted → "passes when every test is within…"; explicit budget ignored → same; untimed test judged → "keeps a budget whose test is … without a duration"; stale budgets ignored / not failing → "fails on an explicit budget whose test did not run"; no report not failing → "fails when a package's suite gives no readable report"; re-run cap removed → "re-runs at most 20 excesses alone…"; untimed re-run passes → "fails an excess whose re-run alone finds no such test"; alone excess passes → "…still exceeds it when re-run alone"; alone within fails → "passes an excess that is within budget when the test is re-run alone"; over not failing → "…still exceeds it when re-run alone"; budget problems ignored / margin check removed → "fails on an invalid budget file before running any suite"; loadReference, unknown package, figures path, missing figure entry, re-derivation, default derivation, duplicate id and package prefix checks removed → "budgetProblems rejects a hand-edited budget…"; slowest duplicate inverted → "durationsOf keeps the slowest…"; pattern escaping removed → "runs each package's whole mutation-run suite, then the excess alone by file and anchored -t pattern" (+ namePattern test); pattern anchors removed → "…still exceeds it when re-run alone"; saved report ignored → "judges saved reports named by TSL_TEST_TIME_REPORTS…"; re-run filters dropped / suite runs filtered → "runs each package's whole mutation-run suite…".
- Diff vs main (`git diff --stat main...HEAD`): the 3 original touches + the 2 amended spec files + the task file + the `SPAWNING_TESTS` hunk; no tracker change.
- Open: the reviewer's `pnpm check` (solo, §7 exception (a) / §9 step 5). Next: on a rebase conflict in `spec/README.md` / `definitions-of-done.md` (T-P2-96, T-P6-33), keep both and renumber this task's row and revisions.

### 2026-12-03T13:10Z · wf39-rev-T-P2-104 · review → done (approved, train: solo, §7 exception (a))
- Rebased onto main 23d48aa1 (T-P2-96 merged): conflicts in the two append-only spec cells only. Kept both entries, T-P2-104's renumbered to `spec/README.md` revision 1.282 and `definitions-of-done.md` revision 1.115 (the README entry now cites DoD revision 1.115); merge-gate row 51 unchanged. No regenerated artifact listed, so R4 is a no-op.
- §9.1: the diff is inside touches plus the task file and the `SPAWNING_TESTS` membership hunk (§8). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. No `packages/` change. Deviations checked against evidence: (1) CCR-EL-282 is reserved in plan commit be9bc410 on main, and check-step 11 requires the DoD row (`--step 11-dod-table` passes). The overlap with T-P6-33 on `spec/README.md` is exempt as append-only (§8), and T-P2-96 is now done. (2) The `SPAWNING_TESTS` entry is right: the test imports the step, which names `child_process`, and `tests/vitest-projects.test.ts` passes. (3) The default budget and the `stryMutAct_` ids are cited in the JSON, and `budgetProblems` re-derives all 18 budgets from the figures files. (4) Margin 2: measured in my run, the tightest ratio was 2.94 (alias-chains lens parity, front) at load1 32-45, inside the load-scaled allowance (factor 1.87). At load ≤ 24 the 1.98 the implementer reports leaves almost no headroom, and only the §11.10 re-run alone keeps this from flaking.
- Acceptance (re-run): `npx vitest run tests/test-time-budget.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 35 passed. Budgets cited: `$comment` and per-entry `derivation` re-derive (test "is valid and every budget re-derives…"). Step 68 inside my full check (the same module `--step` runs) → `11852 tests judged, 0 over budget: OK`, 659 s (tsir 4.3 s, front 503.8 s, translate 151.0 s; load1 25-45). `pnpm check`, solo, detached, HEAD 9a96b85e → exit 1. Only the vitest step failed: ratchet `14707 tests, 5 unexpected failure(s), 3 known failure(s)`. The 5 are each `Test timed out in 30000ms` in packages/front, which this diff does not touch: call-flows (T-FLOW-29 indexOrHolderLens), ownership-exact (source-level probes), ownership-local (viaKeep), scale-sweep (10,000 interfaces within 20 s) and sibling-declarators (generic-sibling fault at read 2). They ran under machine load1 up to 80 from other machines' jobs. §11.10: re-run alone, each file passes in full (349, 561, 1504, 32 and 131 tests) at load1 21-25. Every check-step, 66 and 68 included, printed `ok`. **baseline-only: yes**, plus 5 load timeouts that pass alone (§11.10).
- Cheap gates: `pnpm typecheck:packages` → 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → 643 valid (warnings: a stale tracker on the branch, as designed; the append-only overlap with T-P6-33). Spec gates → check-ccr `278 registered, 278 cited`. `--step 11-dod-table` → passed.
- Reviewer mutations (19, independent, script in the private scratch dir): 11 killed. Killed: re-run cap boundary, the `failed` result, judging an untimed test, the saved-report package match, ceil→floor in the re-derivation, the duplicate-id check, the explicit budget, keep-the-slowest, the `^` anchor. 8 survived, none blocking:
  - boundaries `>`→`>=` (excess and alone) and round→floor in `allowedMs`: equivalent at ms resolution;
  - the stale filter on untimed packages: the step fails anyway on the missing report;
  - the alone lookup by id → first test: equivalent, since the file filter and the anchored `-t` select only that id;
  - `tests must be a list` removed: `judge` throws, so the step still fails;
  - the re-run allowance at the suite's load instead of the re-run's load: untested, low risk;
  - empty `packages` accepted: untested, but the committed-file test pins the three packages;
  - test-side: dropping the "still over budget when run alone" assertion survives, because the exit status assertion still holds.
- Non-blocking findings for the orchestrator:
  - **Cost.** Step 68 took 659 s of 2,895 s step time in this run (23 %, load 25-45), and front's re-run suite is 504 s of it. It runs front's in-process suite a second time in every full check. The implementer's follow-up (judge front from the vitest phase's own JSON report through a `run-check.mjs` hook) would cut most of it, and I recommend filing it.
  - **Hand-raise.** `derivation.runPlans` is a free field. The front figures carry the count (`plan.kinds["run-static"]` = 23,107), but the step does not check it, so a budget can still be raised by editing `runPlans`.
- Verdict: approved. Merging solo (§7 exception (a)).

