---
id: T-P2-130
title: "Front mutation area ownership-exact: ownership/exact.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 9 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-130
claimed_at: "2026-12-13T17:40:54Z"
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-ownership-exact*.test.ts"
  - "packages/front/test/fixtures/mutation-ownership-exact*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-130 — Front mutation area `ownership-exact`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/ownership/exact.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1681 mutants, 1314 static** (1311 hybrid, 3 only-static), 367 non-static, 0 NoCoverage. Per file: `ownership/exact.ts` 1681 (1314 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 483 machine-h (survivor bound), about **377 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-ownership-exact*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-ownership-exact*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/exact.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/ownership/exact.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed by T-P2-64 instruction 1 from its census (area 9 of 14, by mutant count).

### 2026-12-13T19:05Z · wf73-impl-T-P2-130 · in-progress → blocked
- Did: claimed (`b85f67d97`); worktree `../tsl-T-P2-130`, branch `tsl/T-P2-130-front-mutation-area-ownership-exact` (one commit, `f3fc73880`, the `in-progress` flip of this file; no code, test or config change; front `src`, tests and `stryker.config.*` equal to `main` `144925388`). Ran instruction 1 only.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/exact.ts --json --timing` at `f3fc7388066fa9e28b4f4889709de15e743f8501` → **exit 0**. Started 17:57:56Z at 1-minute load 23.81 with 2 Stryker-class runs live (this was the third). Dry run green: 7,330 tests in 18 min 55 s (net 1,130 s).
  - **1,681 mutants** (census: 1,681), **11 static** (11 hybrid, 0 only-static; census: 1,314, T-P2-121's reduction confirmed; each of the 11 is covered by 2 tests, lines 99, 191, 568, 596, 716), plan `Run` for all 1,681; 42 with no covering test (NoCoverage in a run).
  - Covering tests per mutant: median 382, p90 1,776, max 2,253; 426 mutants covered by more than 1,000 tests; 1,067,845 (mutant, test) pairs. The breadth is the exactness analysis itself: `analyzeExactness` (177 mutants, 174,775 pairs), `nonRecordFlow` (212, 172,574), `missingOnWidening` (106, 100,136), `flowExact` (112, 95,800), `exactLocalsOf` (57, 74,368), `exactConstants` (76, 53,262) run on every front extraction, so nearly every extraction test covers them.
  - Summed covering-test time (`netTime`): 785,291,127 ms = **218.1 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 170 machine-h** for one cold run (low k = 0.36: about 79). Load-dependent clock (T-P2-121 measured A/B spreads of about 15 %). The static part is negligible (11 × 2 tests), so unlike T-P2-126 no lazy-load change helps here: the cost is dynamic coverage breadth.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch, not committed), sha256 `1ed5647f20579fc40ba7623f41c197d4518dbb25a8509592e1428e53f912dee6`; log `.tmp/enum1/log.txt`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting).
- Probes: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt said cold narrowed runs of this area are now affordable after T-P2-121; the measurement says otherwise (static count 1,314 → 11, but dynamic coverage breadth remains), so instruction 1's stop line governs. 2. The orchestration prompt framed this as a change request; no reviewer finding exists in the handoff log, so there was nothing to fix beyond instruction 1.
- **Blocked** (§10), same root as T-P2-125, T-P2-126 and T-P2-127. Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 170 machine-h for this area (at Stryker concurrency 8 about 21 h wall, one of the 3 §14 Stryker slots for that time) and to raise instruction 1's stop line for it; or (b) a cost-reduction task (T-P2-64 / D-15 Decision 13 territory) that brings the projection under 100 machine-h, re-measured with the command above; for this file that means reducing per-mutant covering tests (for example a covering-test cap or test sampling for mutants covered by more than N tests, or a dedicated in-process exactness test set and a narrowed `testFiles` for the area), a Stryker config or harness change out of this task's scope. Recommendation: (b), filed by T-P2-64's owner together with T-P2-125/126/127's, since dynamic coverage breadth stops every front area whose code runs on every extraction.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure; do not reuse this projection), then instructions 2 to 5. The worktree and branch stay for the next agent (remove them if the task is re-planned).

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-152 (ownership/exact.ts; about 170 machine-h (218.1 bound); stop line 230 machine-h). The area is a single file and cannot be split along file lines (D-15 Findings), so it is re-filed with a stop line raised to its projection plus margin (unblocking option (a)). T-P2-64 now depends on T-P2-152 instead. This branch carries no implementation; its worktree may be removed.
