---
id: T-P2-131
title: "Front mutation area call-flows: lower/call-flows.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 10 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-131
claimed_at: "2026-12-13T17:46:54Z"
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-call-flows*.test.ts"
  - "packages/front/test/fixtures/mutation-call-flows*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-131 — Front mutation area `call-flows`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/lower/call-flows.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1668 mutants, 1501 static** (1501 hybrid, 0 only-static), 167 non-static, 0 NoCoverage. Per file: `lower/call-flows.ts` 1668 (1501 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 551 machine-h (survivor bound), about **430 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-call-flows*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-call-flows*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/call-flows.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/call-flows.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 10 of 14, by mutant count).

### 2026-12-13T19:05Z · wf73-impl-T-P2-131 · claimed → blocked
- Did: claimed (`8128e38ac`); worktree `../tsl-T-P2-131`, branch `tsl/T-P2-131-front-mutation-area-call-flows`, rebased onto `main` `dcbb54d8d` (one commit, `c5bd9a0b0`, the `in-progress` flip of this file; no code, test or config change; `packages/front` equal to `main`). Ran instruction 1 only.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/call-flows.ts --json --timing` at `c5bd9a0b0a427f58088d5e5a068f3a8129d34262` → **exit 0**. Started 18:47Z at 1-minute load 7.58 with 2 Stryker-class runs live (`pgrep -fc 'exec stryker run'` 1, plus the runner's `mutation-ledger.mjs --worker`), so this was the third. Dry run green: 7,330 tests in 16 min 46 s (net 1,002 s).
  - **1,668 mutants** (census: 1,668), **31 static** (31 hybrid, 0 only-static; census: 1,501; T-P2-121's reduction confirmed), plan `Run` for all 1,668, 20 with no covering test (NoCoverage in a run). The 31 static mutants sit at lines 104-116, 187, 302, 398, 639, 719, 935 and are covered by 2 tests each: their cost is negligible.
  - Covering tests per mutant: median 256, p90 1,082, max 1,269; 202 mutants are covered by more than 1,000 tests; 635,371 (mutant, test) pairs.
  - Summed covering-test time (`netTime`): 530,285,234 ms = **147.3 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 115 machine-h** for one cold run. Load-dependent clock (load reached about 30 during the dry run); the projection is above the line at k = 0.78 and below it only with T-P2-99's low k = 0.36 (about 53), which is not the planning figure.
  - Output: `.tmp/enum.json` in the worktree (scratch, not committed), sha256 `fde22a2785837212c56f310ee4da83e863de54ce85c65633fbcc096781c87cca`; log `.tmp/enum.err`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting). `pnpm check` exits 0: not applicable (no change).
- Cheap gates: `node scripts/check-plan.mjs` run in the status commit below. No source or test diff, so no vitest, typecheck or check-step input changed.
- Probes / mutations: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt framed this as a fix round after a review ("a reviewer requested changes") and said cold narrowed runs are now affordable after T-P2-121; no review finding exists in this log and the branch carries no work to fix. The measurement confirms the static reduction (1,501 → 31) but leaves the projection above the stop line, so instruction 1 governs, as for T-P2-126, T-P2-127 and T-P2-129. 2. The status change is recorded as a plan commit on `main` under the §5 lock (as T-P2-126 and T-P2-129 did), not as `review` on the branch: there is no implementation to review. 3. Disk: `/home` had 5.6 to 5.7 GiB free during the run, just above the §14 5 GiB stop line; the orchestrator should free space before any area run starts.
- **Blocked** (§10), same root as T-P2-125, T-P2-126, T-P2-127 and T-P2-129 (breadth of dynamic coverage in front: `lower/call-flows.ts` lies on the lowering path of most front tests, about 137 ms per test). The area is a single file, so the file-line split fallback (T-P2-129's option (c)) does not apply. Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 115 machine-h for this area (about 14 h wall at Stryker concurrency 8, one of the 3 §14 Stryker slots) and raise instruction 1's stop line for it; or (b) a cost-reduction task (T-P2-64 / D-15 territory: narrower per-mutant test selection for front) that brings the projection under 100 machine-h, re-measured with the command above. Recommendation: (b), filed once for every front area by T-P2-64's owner; this area is the closest to the line, so it is the first candidate if (a) is chosen for any area.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure; do not reuse this projection), then instructions 2 to 5. The worktree and branch stay for the next agent (remove them if the task is re-planned).

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-153 (lower/call-flows.ts; about 115 machine-h (147.3 bound); stop line 160 machine-h). The area is a single file and cannot be split along file lines (D-15 Findings), so it is re-filed with a stop line raised to its projection plus margin (unblocking option (a)). T-P2-64 now depends on T-P2-153 instead. This branch carries no implementation; its worktree may be removed.
