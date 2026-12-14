---
id: T-P2-129
title: "Front mutation area project-misc: 11 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 8 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-129
claimed_at: 2026-12-13T17:48:04Z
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

# T-P2-129 — Front mutation area `project-misc`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/value-sources.ts`, `packages/front/src/project.ts`, `packages/front/src/extract.ts`, `packages/front/src/tsir-scope.ts`, `packages/front/src/origin.ts`, `packages/front/src/trust.ts`, `packages/front/src/literal-range.ts`, `packages/front/src/span.ts`, `packages/front/src/nesting.ts`, `packages/front/src/write.ts`, `packages/front/src/diagnostics.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1704 mutants, 1395 static** (1395 hybrid, 0 only-static), 309 non-static, 0 NoCoverage. Per file: `value-sources.ts` 400 (364 static); `project.ts` 297 (178 static); `extract.ts` 249 (199 static); `tsir-scope.ts` 204 (165 static); `origin.ts` 198 (182 static); `trust.ts` 151 (150 static); `literal-range.ts` 85 (80 static); `span.ts` 71 (47 static); `nesting.ts` 23 (22 static); `write.ts` 16 (0 static); `diagnostics.ts` 10 (8 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 512 machine-h (survivor bound), about **400 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-project-misc*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-project-misc*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/value-sources.ts,packages/front/src/project.ts,packages/front/src/extract.ts,packages/front/src/tsir-scope.ts,packages/front/src/origin.ts,packages/front/src/trust.ts,packages/front/src/literal-range.ts,packages/front/src/span.ts,packages/front/src/nesting.ts,packages/front/src/write.ts,packages/front/src/diagnostics.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/value-sources.ts,packages/front/src/project.ts,packages/front/src/extract.ts,packages/front/src/tsir-scope.ts,packages/front/src/origin.ts,packages/front/src/trust.ts,packages/front/src/literal-range.ts,packages/front/src/span.ts,packages/front/src/nesting.ts,packages/front/src/write.ts,packages/front/src/diagnostics.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 8 of 14, by mutant count).

### 2026-12-13T18:47Z · wf73-impl-T-P2-129 · claimed → blocked
- Did: claimed (`ab4932903`); worktree `../tsl-T-P2-129`, branch `tsl/T-P2-129-front-mutation-area-project-misc` (one commit, `222b2aed1`, the `in-progress` flip of this file; no code, test or config change). Ran instruction 1 only.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/value-sources.ts,packages/front/src/project.ts,packages/front/src/extract.ts,packages/front/src/tsir-scope.ts,packages/front/src/origin.ts,packages/front/src/trust.ts,packages/front/src/literal-range.ts,packages/front/src/span.ts,packages/front/src/nesting.ts,packages/front/src/write.ts,packages/front/src/diagnostics.ts --json --timing` at `222b2aed1d3507cf766ff99d1fe1e589e507ec56` (front `src` and tests equal to `main` `ab4932903`) → **exit 0**. Started 18:10:35Z at 1-minute load 11.92 with 2 Stryker-class runs live (counting `exec stryker run` and `mutation-(ledger|enumerate).mjs --worker`; waited about 22 min for load ≤ 24 and fewer than 3 runs). Dry run green: 8,067 tests in 12 min 52 s (net 768 s).
  - **1,711 mutants** (census: 1,704): `value-sources.ts` 401, `project.ts` 297, `extract.ts` 249, `origin.ts` 204, `tsir-scope.ts` 204, `trust.ts` 151, `literal-range.ts` 85, `span.ts` 71, `nesting.ts` 23, `write.ts` 16, `diagnostics.ts` 10. **16 static** (16 hybrid, 0 only-static; census: 1,395): 9 in `project.ts` (string literals at lines 234, 264, 311 and 6 regex mutants of line 242), 7 in `value-sources.ts` (arrow constants at lines 102, 131, 133, 134, 242, 245, 297). T-P2-121's static reduction holds for this area. Plan `Run` for all 1,711; 53 with no covering test (NoCoverage in a run).
  - Covering tests per mutant: median 829, p90 2,385, max 4,467; 829 mutants are covered by more than 1,000 tests; 1,724,998 (mutant, test) pairs. These files are on every front extraction's path (project load, extract, origin resolution, value sources, scopes, spans), so almost every test covers them.
  - Summed covering-test time (`netTime`): 647,930,803 ms = **180.0 machine-h** (survivor bound; per file in machine-h: project 33.1, value-sources 31.4, origin 26.5, extract 25.8, trust 21.7, tsir-scope 18.3, span 9.8, literal-range 7.5, nesting 4.7, diagnostics 1.2, write 0.0); with T-P2-99's k = 0.78, **about 140 machine-h** for one cold run (T-P2-99's low k = 0.36: about 65). Load-dependent clock (T-P2-121 measured A/B spreads of about 15 %).
  - Where it goes: the 16 static mutants cost only about 16 × 768 s ≈ **3.4 machine-h** of the bound. The rest, about 176.6 machine-h bound (about 138 at k = 0.78), is dynamic coverage breadth. Unlike T-P2-126, no module-initialisation fix in `src` would help this area.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch, not committed), sha256 `4d93dfdfffaa0d0583af0cc7ec36bc463747f3a26963aeab639dee292d6ec853`; log `.tmp/enum1/log.txt`, wait log `.tmp/enum1/wait.log`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting).
- Probes: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt said cold narrowed runs are now affordable after T-P2-121 and framed this as a fix round after a review; no review finding exists in this log, and the branch carries no work to fix. The measurement confirms the static reduction (1,395 → 16) but leaves the projection above the stop line, so instruction 1 governs, as it did for T-P2-126. 2. The status change is recorded as a plan commit on `main` under the §5 lock (as T-P2-126 did), not as `review` on the branch: there is no implementation to review.
- **Blocked** (§10), same root as T-P2-125 and T-P2-126 (breadth of dynamic coverage in front). Unblocking condition, any one of: (a) an owner/orchestrator decision to accept a run of about 140 machine-h for this area (at Stryker concurrency 8 about 17 h wall, one of the 3 §14 Stryker slots for that time) and to raise instruction 1's stop line for it; (b) a cost-reduction task (T-P2-64 / D-15 Decision 13 territory: narrower per-mutant test selection for front, such as running only the tests of the mutated file's own suite plus a sampled end-to-end set) that brings the projection under 100 machine-h, re-measured with the command above; (c) a re-plan that splits the area along file lines (not line ranges, D-15 Findings) into runs that each sit under the stop line, for example {`project.ts`, `value-sources.ts`, `extract.ts`} (90.3 machine-h bound, about 70 at k = 0.78) and the other 8 files (89.7 bound, about 70). (c) does not lower the total cost. Recommendation: (b), with (c) as the fallback if (b) is not planned. The other front areas will hit the same wall.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure; do not reuse this projection), then instructions 2 to 5. The worktree and branch stay for the next agent (remove them if the task is re-planned).

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-150 (project.ts, value-sources.ts, extract.ts; about 70 machine-h (33.1 + 31.4 + 25.8 = 90.3 bound); stop line 100 machine-h); T-P2-151 (origin.ts, trust.ts, tsir-scope.ts, span.ts, literal-range.ts, nesting.ts, diagnostics.ts, write.ts; about 70 machine-h (89.7 bound); stop line 100 machine-h). The area is split along file lines (unblocking option (c) where the handoff named it). T-P2-64 now depends on T-P2-150, T-P2-151 instead. This branch carries no implementation; its worktree may be removed.
