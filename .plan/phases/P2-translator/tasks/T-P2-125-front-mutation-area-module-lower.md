---
id: T-P2-125
title: "Front mutation area module-lower: lower/module.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 4 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-125
claimed_at: 2026-12-13T17:03:53Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-module-lower*.test.ts"
  - "packages/front/test/fixtures/mutation-module-lower*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-125 — Front mutation area `module-lower`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/lower/module.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **2090 mutants, 1904 static** (1865 hybrid, 39 only-static), 186 non-static, 0 NoCoverage. Per file: `lower/module.ts` 2090 (1904 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 699 machine-h (survivor bound), about **545 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-module-lower*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-module-lower*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/module.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/module.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 4 of 14, by mutant count).

### 2026-12-13T17:20Z · wf73-impl-T-P2-125 · claimed → blocked
- Did: claimed (`4721bb147`); worktree `../tsl-T-P2-125`, branch `tsl/T-P2-125-front-mutation-module-lower` at `dc73e7498`. Ran instruction 1 only. No code, test or config change.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/module.ts --json --timing` at `dc73e74988e56cbce419b3d7978766eb6e768d40` → **exit 0** (load 5.8 at start, 14 to 19 during the dry run; Stryker cap checked: 0 runs live). Dry run green: 7,151 tests in 15 min 13 s (net 908 s).
  - **2,120 mutants** (census: 2,090), **6 static** (6 hybrid, 0 only-static; census: 1,904 static, T-P2-121's reduction confirmed), 2,114 non-static, plan `Run` for all 2,120, 95 with no covering test (NoCoverage in a run).
  - Covering tests per mutant: median 468, p90 1,623, max 1,654; 657 mutants are covered by more than 1,000 tests; sum 1,412,602 (mutant, test) pairs.
  - Summed covering-test time (`netTime`): 853,291,065 ms = **237.0 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 185 machine-h** for one cold run. Load-dependent clock (T-P2-121 measured A/B spreads of about 15 %); even 30 % lower is about 130 machine-h.
  - Output: `.tmp/enum.json` in the worktree (scratch, not committed), sha256 `7bf5363e1ea5457fe6c374f0cef1e452c4d6859e8de900517bc92d7ed6db2f33`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting).
- Probes: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The overlap warning `T-P2-125 and T-P2-64` (`packages/front/test/mutation-*.test.ts`) is T-P2-64's umbrella glob over its own filed area tasks; T-P2-64 depends on this task and filed these touches, so no conflict in practice.
- **Blocked** (§10). The cost after T-P2-121 is no longer static mutants but the breadth of dynamic coverage: each non-static mutant is covered by hundreds of front tests at about 127 ms each (908 s / 7,151 tests), so the area costs about 185 machine-h, above the task's ~100 machine-h stop line. Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 185 machine-h for this area (at Stryker concurrency 8 about 23 h wall, one of the 3 §14 Stryker slots for that time) and to raise instruction 1's stop line accordingly; or (b) a cost-reduction task (T-P2-64 / D-15 Decision 13 territory: narrower per-test coverage for `lower/module.ts`, i.e. fewer front tests reaching its module-level paths, or cheaper per-test setup under Stryker) that brings the projection under 100 machine-h, re-measured with the command above. Recommendation: (b) first, since the same breadth will block the other front areas (every front area task carries the same 100 machine-h stop line); T-P2-64's owner should file it.
- Next: after unblocking, re-run instruction 1 at the new head (the projection is load-dependent; re-measure, do not reuse this one), then instructions 2 to 5.

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-145 (lower/module.ts; about 185 machine-h (237.0 bound); stop line 250 machine-h). The area is a single file and cannot be split along file lines (D-15 Findings), so it is re-filed with a stop line raised to its projection plus margin (unblocking option (a)). T-P2-64 now depends on T-P2-145 instead. This branch carries no implementation; its worktree may be removed.
