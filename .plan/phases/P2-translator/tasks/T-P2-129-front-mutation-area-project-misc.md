---
id: T-P2-129
title: "Front mutation area project-misc: 11 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 8 of 14)"
phase: P2
lane: front
status: claimed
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

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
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
