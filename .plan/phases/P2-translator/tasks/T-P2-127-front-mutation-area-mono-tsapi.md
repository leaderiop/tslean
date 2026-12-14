---
id: T-P2-127
title: "Front mutation area mono-tsapi: 2 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 6 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-127
claimed_at: 2026-12-13T17:27:51Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-mono-tsapi*.test.ts"
  - "packages/front/test/fixtures/mutation-mono-tsapi*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-127 — Front mutation area `mono-tsapi`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/mono.ts`, `packages/front/src/tsapi.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1815 mutants, 1610 static** (1604 hybrid, 6 only-static), 205 non-static, 0 NoCoverage. Per file: `mono.ts` 947 (814 static); `tsapi.ts` 868 (796 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 591 machine-h (survivor bound), about **461 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-mono-tsapi*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-mono-tsapi*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/mono.ts,packages/front/src/tsapi.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/mono.ts,packages/front/src/tsapi.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 6 of 14, by mutant count).

### 2026-12-13T18:50Z · wf73-impl-T-P2-127 · in-progress → blocked
- Did: claimed (`6465f5d8b`, load 20.4 at claim after waiting from 53.9); worktree `../tsl-T-P2-127`, branch `tsl/T-P2-127-front-mutation-area-mono-tsapi`. Ran instruction 1 only. No code, test or config change.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/mono.ts,packages/front/src/tsapi.ts --json --timing` at `0d50f9a7313e6f3d7e7f7e30c87d1a935c12918b` → **exit 0** (load about 21 to 23 at start, 16.5 at the end; Stryker cap checked by `ps`: 2 live, the T-P2-126 enumeration worker and the runner's ledger worker, so this was the third). Dry run green: 8,073 tests in 17 min 26 s (net 1,041 s).
  - **1,815 mutants** (census: 1,815), **16 static** (16 hybrid, 0 only-static; census: 1,610 static, T-P2-121's reduction confirmed), 1,799 non-static, plan `Run` for all 1,815, 93 with no covering test (NoCoverage in a run): `mono.ts` 947 (5 static, 64 no coverage), `tsapi.ts` 868 (11 static, 29 no coverage).
  - Covering tests per mutant: median 303, p90 2,042, max 2,401; 494 mutants are covered by more than 1,000 tests; sum 1,216,928 (mutant, test) pairs (`mono.ts` 317,638, `tsapi.ts` 899,290).
  - Summed covering-test time (`netTime`): 684,362,846 ms = **190.1 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 148 machine-h** for one cold run. Load-dependent clock; even 30 % lower is about 104 machine-h, still above the line.
  - Output: `.tmp/enum.json` in the worktree (scratch, not committed), sha256 `3272f7ec94fb07a45eb3b9ea74c282115145af2137fe5178fd79922406f0b567`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting). `pnpm check` exits 0: not applicable (no change; would be deferred to §9 step 5).
- Cheap gates: `node scripts/check-plan.mjs` → exit 0 (warnings only, below). No source or test diff, so no vitest, typecheck or check-step input changed.
- Probes / mutations: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. §3 rule 4: T-P2-64 (claimed, wf49-impl-T-P2-64) holds the umbrella touches `packages/front/test/mutation-*.test.ts` and `packages/front/test/fixtures/mutation-*/**`, which overlap this task's touches (check-plan warning `T-P2-127 and T-P2-64`). As for T-P2-123..126, T-P2-64 filed these area tasks with these touches and depends on them, so this was treated as no conflict in practice; the claim went ahead. The orchestrator should confirm or have T-P2-64 narrow its globs.
- **Blocked** (§10), the same cause as T-P2-123 (about 243 machine-h) and T-P2-125 (about 185 machine-h): after T-P2-121 the cost is the breadth of dynamic coverage, not static mutants. `tsapi.ts` is the checker adapter nearly every front test goes through (median about 1,000 covering tests per `tsapi.ts` mutant), at about 129 ms per test (1,041 s / 8,073 tests). Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 148 machine-h for this area (about 18.5 h wall at Stryker concurrency 8, one of the 3 §14 Stryker slots) and raise instruction 1's stop line; or (b) a cost-reduction task (T-P2-64 / D-15 territory: narrower per-test coverage, or cheaper per-test setup under Stryker, e.g. a shared checker program across tests) that brings the projection under 100 machine-h, re-measured with the command above. Recommendation: (b), filed once by T-P2-64's owner for every front area, since each area task carries the same 100 machine-h line.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure, do not reuse this projection), then instructions 2 to 5.

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-148 (mono.ts; about 39 machine-h (about 50 bound: 317,638 of the area's 1,216,928 mutant-test pairs); stop line 100 machine-h); T-P2-149 (tsapi.ts; about 110 machine-h (about 141 bound: 899,290 of 1,216,928 pairs); stop line 150 machine-h). The area is split along file lines (unblocking option (c) where the handoff named it). T-P2-64 now depends on T-P2-148, T-P2-149 instead. This branch carries no implementation; its worktree may be removed.
