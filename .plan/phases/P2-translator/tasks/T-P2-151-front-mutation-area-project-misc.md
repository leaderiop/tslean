---
id: T-P2-151
title: "Front mutation area project-misc: 8 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-129)"
phase: P2
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-project-misc*.test.ts"
  - "packages/front/test/fixtures/mutation-project-misc*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-151 — Front mutation area `project-misc`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-129 (dropped) with T-P2-150 along file lines; T-P2-64 depends on it.

## Goal

The area `packages/front/src/origin.ts`, `packages/front/src/trust.ts`, `packages/front/src/tsir-scope.ts`, `packages/front/src/span.ts`, `packages/front/src/literal-range.ts`, `packages/front/src/nesting.ts`, `packages/front/src/diagnostics.ts`, `packages/front/src/write.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-129's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. Split along file lines, this area projects to about 70 machine-h (89.7 bound) at T-P2-99's k = 0.78, under the 100 machine-h stop line. Read T-P2-129's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-129's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-project-misc*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-project-misc*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/origin.ts,packages/front/src/trust.ts,packages/front/src/tsir-scope.ts,packages/front/src/span.ts,packages/front/src/literal-range.ts,packages/front/src/nesting.ts,packages/front/src/diagnostics.ts,packages/front/src/write.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/origin.ts,packages/front/src/trust.ts,packages/front/src/tsir-scope.ts,packages/front/src/span.ts,packages/front/src/literal-range.ts,packages/front/src/nesting.ts,packages/front/src/diagnostics.ts,packages/front/src/write.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 2 to 4 once at the new head.

## Acceptance criteria

- [ ] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [ ] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [ ] `npx vitest run packages/front` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7). Line-range slices of a file are not an area (cut-spanning mutants, D-15 Findings).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10); more than 2 % registered equivalents in front stops for an owner decision. `// Stryker disable` stays forbidden.
- Without T-P2-120 the committed config's dry run fails (45 source-text tests); a run with a private `TSL_STRYKER_SKIP_FILE` is not acceptance evidence.
- New test files that spawn processes must be classified (`vitest.config.ts` `SPAWNING_TESTS`, `tests/vitest-projects.test.ts` rule (d)); prefer in-process tests.

## Out of scope

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64). The sibling split T-P2-150.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-129 (above the 100 machine-h stop line). Area: `packages/front/src/origin.ts`, `packages/front/src/trust.ts`, `packages/front/src/tsir-scope.ts`, `packages/front/src/span.ts`, `packages/front/src/literal-range.ts`, `packages/front/src/nesting.ts`, `packages/front/src/diagnostics.ts`, `packages/front/src/write.ts`. Projection: about 70 machine-h (89.7 bound). Stop line: about 100 machine-h.
