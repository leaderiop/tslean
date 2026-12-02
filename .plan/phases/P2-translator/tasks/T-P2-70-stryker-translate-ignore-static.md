---
id: T-P2-70
title: "The translate mutation gate ignores static mutants (each one runs the whole suite) and reports how many it left out"
phase: P2
lane: process
status: done
owner: wf33-impl-T-P2-70
claimed_at: "2026-12-02T00:37:43Z"
size: S
priority: normal
depends_on: [T-P2-68]
human_gate: null
touches:
  - "stryker.config.mjs"
  - "stryker.config.gate.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "tests/mutation-gate.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-275
---

# T-P2-70 — translate's mutation score is measured without static mutants

> **Status:** `done` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision (2026-12-01, orchestrator recommendation under the owner's standing instruction):** option (a) of the T-P2-68 follow-up. Reverse it by owner decision only.

## Goal

After T-P2-68, translate's mutation run includes 994 tests, and a *static* mutant (code that runs at module load, so per-test coverage cannot narrow it) runs all of them: about 5.5 min each. With 6,827 static mutants, a full run is about 150 machine-hours, so the package score cannot be measured. Stryker's `ignoreStatic` leaves static mutants out of the run and the score, and reports them as Ignored. This task turns it on **for translate only** and makes every translate score cite the number ignored, so the gate stays honest about what it does not measure.

## Instructions

1. `stryker.config.mjs`: `ignoreStatic: true` when `TSL_STRYKER_PACKAGE=translate` (a per-package table in `stryker.config.gate.mjs` beside `BREAK`, not an env switch a run can forget). tsir and front are unchanged.
2. Check-step 65's consistency check: the per-package `ignoreStatic` table is read from one place and its packages exist; add a test in `tests/mutation-gate.test.ts`.
3. DoD row 45 (`spec/process/definitions-of-done.md`) and the planned-gates row: state that translate's score excludes static mutants, and that each reported translate score gives the Ignored count. Add a CCR line to `spec/README.md` (append-only cell).
4. Measure once: a narrowed run (`TSL_STRYKER_MUTATE=packages/translate/src/print.ts`) shows the static mutants as Ignored and finishes in minutes; cite it.

## Acceptance criteria

- [x] `npx vitest run tests/mutation-gate.test.ts` green; `node scripts/check-steps/65-mutation.mjs` exit 0
- [x] narrowed translate run: Ignored count > 0, wall time cited
- [x] a tsir narrowed run is unchanged (no Ignored)
- [x] `pnpm check` exits 0 (§7 exception (a) applies only if `scripts/**` changes; then the implementer runs it once)

## Out of scope

- Killing mutants (T-P2-71..76, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed from T-P2-68's re-measure and the owner's standing instruction to take the orchestrator's recommendation (2026-12-01): translate's score is measured with Stryker's `ignoreStatic` (T-P2-70), and the raise is split per area.

### 2026-12-02T03:00Z · wf33-impl-T-P2-70 · in-progress → review
- Did:
  - `stryker.config.gate.mjs`: `IGNORE_STATIC = ["translate"]` beside `BREAK` (the one table); `reportPath(pkg)` (the JSON report path, read by the config and step 65); `STATIC_REASON` and `staticIgnored(report)` (counts mutants `Ignored` for the `ignoreStatic` reason only, not `// Stryker disable` ones); `ignoreStaticFailures(table)` (entries are measured packages, once each), folded into `consistencyFailures(root, ignoreStatic = IGNORE_STATIC)`.
  - `stryker.config.mjs`: `ignoreStatic: IGNORE_STATIC.includes(pkg)`; `jsonReporter.fileName: reportPath(pkg)`.
  - `scripts/check-steps/65-mutation.mjs`: after each run of an `IGNORE_STATIC` package it prints `mutation gate: translate score excludes <n> only-static mutant(s) (ignoreStatic, reported as Ignored)`; an unreadable report fails the step; the report is removed before each run so a stale one is never read. `run({ root, runStryker })` takes the root and the Stryker run as optional parameters (the check runner passes neither) so the test drives the step with a fake run.
  - `tests/mutation-gate.test.ts`: 9 new tests (config per package via `vi.resetModules`, table rules, consistency wiring, the count, `STATIC_REASON` pinned to the installed Stryker's planner source, and the step's output/status with a fake run). The file now imports the step, which references `child_process`, so it is added to `SPAWNING_TESTS` (rule (d) is static; the file starts no process). §8: membership-only, counted inside touches.
  - DoD row 45, the planned-gates row, DoD Change History 1.113 and `spec/README.md` 1.275: CCR-EL-275.
- Acceptance:
  - `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts` → exit 0 (20 + 7 tests)
  - `node scripts/check-steps/65-mutation.mjs` (module run) → exit 0, "consistent for tsir, front, translate"
  - narrowed translate run, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/lean-tokens.ts npx stryker run stryker.config.mjs` → exit 0, wall 266 s (4 min 25 s, of which the dry run of the 994 translate tests is nearly all; load ~19); report: 224 mutants, 224 `Ignored` "Static mutant (and \"ignoreStatic\" was enabled)", `staticIgnored` = 224. Stryker's clear-text table shows no Ignored column (score n/a), which is why step 65 prints the count. See Deviation 1 for the file.
  - narrowed tsir runs: `ids.ts` → 44 mutants, 39 killed / 5 survived, 0 Ignored (wall 4 s); `version.ts` → 24 mutants (1 of them static), 17 killed / 7 survived, 0 Ignored: the static mutant ran (exit 1 is the pre-existing break threshold, 70.83 < 80, unchanged by this task).
  - `pnpm check` (§7 exception (a): `scripts/**` changed; the implementer's one run, detached, worktree) → exit 0, "run-check: all steps passed"; vitest 3 failed | 12974 passed, the 3 = the known `evaluate-decision.differential` KNOWN-FAILURE baseline. The acceptance tick is the reviewer's (deferred to §9 step 5, solo under exception (a)).
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (tracker-stale warning only, by design on a branch); check-step 11-dod-table exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (271 registered, 271 cited).
  - pre-review gate: no `packages/<pkg>/` in the diff (no package suite); check-steps whose input changed: 65-mutation exit 0, 11-dod-table exit 0.
  - `git diff --stat main...HEAD`: 8 files, all in touches + own task file + the `SPAWNING_TESTS` entry; tracker diff empty.
- Tree: 47fba5fd5e0b1b9ac8044e3690e9cac39ad86d0e at 5a285f5d (pre-handoff); base 448c8038.
- Baseline-only: yes
- Probes (implementer mutations, each → killing test in tests/mutation-gate.test.ts), 19 run, 19 killed, 0 survivors:
  - M1/M2 `ignoreStatic` forced false/true → "only translate runs with ignoreStatic, read from the one IGNORE_STATIC table"
  - M3 `IGNORE_STATIC = []` → same test, and the step tests
  - M4 non-package check removed, M5 duplicate check removed, M6 array check removed → "rejects an IGNORE_STATIC entry that is not a measured package, or is listed twice"
  - M7 table check not folded in, M8/M9 its failures dropped on a missing/unparsable skip list → "the consistency check reports an inconsistent IGNORE_STATIC table with the skip list's failures"
  - M10 status test removed, M11 reason test removed → "counts the mutants a report marks Ignored for the ignoreStatic reason, and no other"
  - M12 `STATIC_REASON` reworded → "STATIC_REASON is the reason the installed Stryker gives"
  - M13 stale-report removal dropped, M16 unreadable report not failing → "fails when a translate run leaves no readable report, and never reads a previous run's report as its own"
  - M14 count printed for every package, M15 inverted → "prints the static mutants a translate run left out, and no count for tsir or front"
  - M17 config report path not `reportPath` → config test; M18 report read relative to cwd, not root → step tests; M19 injected run ignored → step tests
  - Not mutated, equivalent on every reachable input: `cwd: root` on the real spawn and on `git diff`, and the `root`-relative `exists` (the only production caller passes no root, so root = cwd).
- Regenerated artifacts: none listed or changed.
- Flakes: none.
- Evidence: plan dump and lean-tokens report in my private scratch dir (not committed); commits 4cedaf22, 1ec0cc2e, c0660ce5, 5a285f5d.
- Deviations:
  1. Instruction 4 named `print.ts`; it has **0** only-static mutants (264 of its 402 are static, all also covered by tests), so it shows no Ignored and its narrowed run is about 3.5–4 h (402 run plans, about 6.6 min of covering tests each). I measured translate's whole mutant plan once (a scratch reporter on `onMutationTestingPlanReady`, all 29 files, plan only, dry run 10 min 55 s under load) and used `lean-tokens.ts` (224 mutants, all only-static) for the cited run. The Goal (translate measured under `ignoreStatic`, count cited) is unchanged.
  2. The Goal's premise is partly wrong, so the spec says what Stryker does: of translate's **7,204** static mutants (plan, 2026-12-02; T-P2-68 counted 6,827) only **573** are only-static and Ignored; the other 6,631 are hybrid (static and per-test covered) and under `ignoreStatic` run only their covering tests instead of all 994. The DoD text says "excludes the only-static mutants", not "excludes static mutants", and drops the "150 machine-hours" estimate.
- Open (for the orchestrator; not fixed here): **a full translate run stays infeasible with `ignoreStatic` on.** The plan's summed net test time over the 13,383 Run plans is about 908 machine-hours (per file, minutes: expr.ts 11,753, stmt.ts 6,523, program.ts 4,993, convert.ts 3,509, funs.ts 3,348, lean-names.ts 2,875, codec.ts 2,757, print.ts 2,647, ...; dry run under load ~19–30, so absolute numbers are inflated perhaps 2×). The cost driver is that most translate tests cover most of the printer and emitters (hundreds of covering tests per mutant), not static mutants. The per-area raises (T-P2-71..76) will hit this: a narrowed run of one large area is still tens of hours. Worth a decision before they start (e.g. smaller per-run `mutate` slices, a faster per-test path, or sampling).
- Next: reviewer runs §9 solo (exception (a): `scripts/**` changed): full gate once, ticks "`pnpm check` exits 0", merges. CCR-EL-275 reserved in the claim commit.


### 2026-12-02T02:20Z · wf33-rev-T-P2-70 · review → done (approved, solo)
- Train: solo (§7 exception (a): `scripts/check-steps/65-mutation.mjs` changed, so §9 step 5 solo; not boarded on a train).
- §9.1 diff: 8 files, all in touches + own task file + one `SPAWNING_TESTS` entry (membership-only, §8); tracker diff vs main empty; no regenerated artifacts listed or changed (R4: nothing to regenerate). Matches Deliverables; Out of scope respected (no mutant killing).
- Deviations judged against reproduced evidence:
  1. `lean-tokens.ts` instead of `print.ts`: accepted. Verified in the installed Stryker (`@stryker-mutator/core/dist/src/mutants/mutant-test-planner.js` `planMutant`): a mutant is Ignored under `ignoreStatic` only when it is static **and** has no per-test coverage; a hybrid one runs its covering tests. A file whose static mutants are all covered (print.ts per the implementer's plan dump) therefore shows no Ignored, so the instruction's file could not meet "Ignored count > 0".
  2. "Only-static" wording: accepted; it is what the planner code above does, and the spec text says so.
  3. `run({ root, runStryker })` seam + SPAWNING_TESTS entry: accepted; production caller passes neither (defaults = old behaviour).
- Acceptance re-run (clean branch):
  - `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts` → 2 files, 27 passed.
  - step 65 module run → exit 0, "consistent for tsir, front, translate".
  - narrowed translate run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/lean-tokens.ts npx stryker run stryker.config.mjs` → exit 0, wall 376 s (load 1-min up to ~90 during the run); report: 224 mutants, all `Ignored`, `staticIgnored` = 224.
  - narrowed tsir runs: `ids.ts` → exit 0, wall 27 s, 39 Killed / 5 Survived, 0 Ignored; `version.ts` → 17 Killed / 7 Survived, 1 static mutant (ran, not Ignored), 0 Ignored, exit 1 (pre-existing break threshold, as the implementer said).
  - `pnpm check` (full gate, once, detached, rebased tree 145b3817 on main b357f541) → exit 0, "run-check: all steps passed"; vitest 1 failed | 373 passed files, 3 failed | 12983 passed tests, the 3 = KNOWN-FAILURE `evaluate-decision.differential` baseline. Baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (stale-tracker warning only, by design); `check-registries && check-links && check-ccr` 0 (271 registered, 271 cited); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 11-dod-table` → all steps passed.
- Reviewer mutations (independent; each run against `tests/mutation-gate.test.ts`), 9 run, 6 killed, 3 survivors judged equivalent/benign:
  - P1 drop `continue` after the unreadable-report error → killed ("fails when a translate run leaves no readable report…")
  - P2 remove the stale report after the run instead of before → killed ("prints the static mutants…", "a failing run still fails…")
  - P9 print the count only when the run exited 0 → killed ("a failing run still fails…")
  - P10 a failing run does not set status 1 → killed ("a failing run still fails…")
  - P12 `consistencyFailures` does not fold in `ignoreStaticFailures` → killed ("the consistency check reports an inconsistent IGNORE_STATIC table…")
  - P14 config's `jsonReporter.fileName` not `reportPath(pkg)` → killed ("only translate runs with ignoreStatic…")
  - P3 `else if` → `if` in `ignoreStaticFailures` (a non-package listed twice gets two messages): SURVIVED; message count only, pass/fail identical (nit).
  - P11 step uses `process.cwd()` not `root` for the consistency check: SURVIVED; equivalent in production (the runner passes no root).
  - P13 reason match loosened to `startsWith("Static")`: SURVIVED; no other Stryker reason starts with "Static" and `STATIC_REASON` is pinned to the installed planner source (nit).
- Main moved after the full run (b357f541 → 2e511e64): plan-only commits (.plan/.tasks task files, FINDINGS, a FLOW README); nothing they touch is an input of this diff beyond check-plan, re-run on the rebased tree before the merge.
- Note for the orchestrator (carried from the implementer, confirmed by the planner source): `ignoreStatic` does not make a full translate run feasible; hybrid static mutants still run their covering tests. T-P2-71..76 need a decision on run size before they start.
- Verdict: approved; merged solo.
