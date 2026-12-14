---
id: T-P2-126
title: "Front mutation area adapters-effect: 3 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 5 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-126
claimed_at: 2026-12-13T17:04:45Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-adapters-effect*.test.ts"
  - "packages/front/test/fixtures/mutation-adapters-effect*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-126 — Front mutation area `adapters-effect`

> **Status:** `dropped` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/adapters/effect.ts`, `packages/front/src/registry/effect.ts`, `packages/front/src/registry/index.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **2018 mutants, 1680 static** (1680 hybrid, 0 only-static), 338 non-static, 0 NoCoverage. Per file: `adapters/effect.ts` 1823 (1519 static); `registry/effect.ts` 77 (75 static); `registry/index.ts` 118 (86 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 616 machine-h (survivor bound), about **481 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-adapters-effect*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-adapters-effect*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/adapters/effect.ts,packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/adapters/effect.ts,packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 5 of 14, by mutant count).

### 2026-12-13T17:50Z · wf73-impl-T-P2-126 · claimed → blocked
- Did: claimed (`d8b45c2e2`); worktree `../tsl-T-P2-126`, branch `tsl/T-P2-126-front-mutation-area-adapters-effect` (one commit, `3b39b09c8`, the `in-progress` flip of this file; no code, test or config change). Ran instruction 1 only.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/adapters/effect.ts,packages/front/src/registry/effect.ts,packages/front/src/registry/index.ts --json --timing` at `3b39b09c88865da5a1157cc224fb4be8b16f02f8` (front `src` and tests equal to `main` `d8b45c2e2`) → **exit 0**. Started 17:19:41Z at 1-minute load 16.82 with 2 Stryker-class runs live (counting `exec stryker run` and `mutation-(ledger|enumerate).mjs --worker`; this agent waited about 30 min for the third sibling enumeration to end); load 17 to 24 during the dry run. Dry run green: 7,338 tests in 18 min 18 s (net 1,094 s).
  - **2,021 mutants** (census: 2,018): `adapters/effect.ts` 1,823, `registry/effect.ts` 77, `registry/index.ts` 121. **142 static** (142 hybrid, 0 only-static; census: 1,680): 45, 62 and 35 per file. Plan `Run` for all 2,021; 297 with no covering test (NoCoverage in a run).
  - Covering tests per mutant: median 75, p90 1,143, max 2,166; 225 mutants are covered by more than 1,000 tests (the type-mapping and call-lowering entry points `mapEffectType`/`factsOf`/`effectTypeName`/`identityOfType`/`effectNameAt`/`serviceTable`, consulted on every type and call of every front extraction); 587,711 (mutant, test) pairs.
  - Summed covering-test time (`netTime`): 607,143,830 ms = **168.7 machine-h** (survivor bound; per file 128.4 / 19.2 / 21.0); with T-P2-99's k = 0.78, **about 132 machine-h** for one cold run (T-P2-99's low k = 0.36: about 61). Load-dependent clock (T-P2-121 measured A/B spreads of about 15 %).
  - Where it goes: the 142 static mutants run the whole suite (front has no `ignoreStatic`): 142 × 1,094 s ≈ **43 machine-h** of the bound. 97 of them are module-initialisation code of the registry (`registry/effect.ts` `EFFECT_ROWS`/`areaEntries` lines 29 to 67; `registry/index.ts` lines 77 to 156, reached by the module-level `export const libraryRegistry = loadLibraryRegistry()` at import, outside any test), 45 are `adapters/effect.ts` module constants (model ids lines 44 to 53, `RUNTIME_MODULES` 58 to 60, `EFFECT_DIST` 71, and a few arrow constants). The non-static rest is about 125.6 machine-h bound, about 98 machine-h at k = 0.78.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch, not committed), sha256 `4b40a73f961f5576efa0b6b027bf5719a6a3b0ecb7cd19ea70928c9cf3833ac7`; log `.tmp/enum1/log.txt`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting).
- Probes: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The overlap warning `T-P2-126 and T-P2-64` (`packages/front/test/mutation-*.test.ts`) is T-P2-64's umbrella glob over its own filed area tasks; T-P2-64 depends on this task, so no conflict in practice (as T-P2-125 noted). 2. The orchestration prompt said cold narrowed runs of this area are now affordable after T-P2-121; the measurement says otherwise (static count 1,680 → 142 confirmed, but dynamic coverage breadth remains), so instruction 1's stop line governs.
- **Blocked** (§10), same root as T-P2-125. Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 132 machine-h for this area (at Stryker concurrency 8 about 16 h wall, one of the 3 §14 Stryker slots for that time) and to raise instruction 1's stop line for it; or (b) a cost-reduction task (T-P2-64 / D-15 Decision 13 territory) that brings the projection under 100 machine-h, re-measured with the command above. For this area (b) has a concrete first step: make the registry's module-level load lazy (the `libraryRegistry` promise built on first use inside a test, as T-P2-121 did for test-side extractions), which would turn most of the 97 registry static mutants (about 29 machine-h of the bound) into dynamic ones covered only by the tests that read the registry; that is a `packages/front/src` change, out of this task's scope (Out of scope: `src` changes). With it, the projection would sit near or under the stop line (about 98 machine-h for the non-static part today, plus the re-classified mutants' far smaller covering sets). Recommendation: (b), filed by T-P2-64's owner together with T-P2-125's, since the breadth of dynamic coverage will also stop the other front areas.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure; do not reuse this projection), then instructions 2 to 5. The worktree and branch stay for the next agent (remove them if the task is re-planned).

### 2026-12-14 · orchestrator · blocked → dropped
- Split (PROTOCOL §1 dropped, owner-delegated orchestrator decision): T-P2-146 (adapters/effect.ts; about 100 machine-h (128.4 bound); stop line 140 machine-h); T-P2-147 (registry/effect.ts, registry/index.ts; about 31 machine-h (19.2 + 21.0 bound); stop line 100 machine-h). The area is split along file lines (unblocking option (c) where the handoff named it). T-P2-64 now depends on T-P2-146, T-P2-147 instead. This branch carries no implementation; its worktree may be removed.
