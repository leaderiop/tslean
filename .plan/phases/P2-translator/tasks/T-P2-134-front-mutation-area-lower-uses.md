---
id: T-P2-134
title: "Front mutation area lower-uses (D-16 front-core): lower/receiver-mutation.ts and lower/unknown-uses.ts reach a strict full-denominator score ≥ 80 on a cold narrowed runner survey"
phase: P2
lane: front
status: claimed
owner: wf82-impl-T-P2-134
claimed_at: 2026-12-15T16:39:38Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-lower-uses*.test.ts"
  - "packages/front/test/fixtures/mutation-lower-uses*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-134 — Front mutation area `lower-uses`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/lower/receiver-mutation.ts`, `packages/front/src/lower/unknown-uses.ts` (D-16 front-core; narrowed 2026-12-14, see the handoff log) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1442 mutants, 1378 static** (1366 hybrid, 12 only-static), 64 non-static, 0 NoCoverage. Per file: `adapters/async.ts` 570 (548 static); `lower/unknown-uses.ts` 344 (326 static); `lower/receiver-mutation.ts` 270 (269 static); `lower/literal-text.ts` 258 (235 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 506 machine-h (survivor bound), about **394 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-lower-uses*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-lower-uses*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts`, at the branch head commit, stop line about **130 machine-h**. The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/unknown-uses.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
2. Take the survey report from `mutation-ledger` (marked non-attestation; cite the job and its sha256) or, for the interim run, copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source, and list it as `mutation -> killing test`), then request one more survey at the new head and repeat steps 2 to 4.

## Acceptance criteria

- [ ] the final **cold, non-incremental** runner survey (or the §14 interim run, instruction 1) at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the survey job (or the command), the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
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
- Filed by T-P2-64 instruction 1 from its census (area 13 of 14, by mutant count).

### 2026-12-14T03:55Z · wf73-impl-T-P2-134 · in-progress → blocked
- Did: claimed on `main` (`987b42669`, at 1-minute load 21.80 after waiting about 25 min for the load guard; load had been 47-78, mostly another user's `tsc`/`tsgolint` processes); worktree `../tsl-T-P2-134`, branch `tsl/T-P2-134-front-mutation-area-lower-uses` (`0810271fa`, the `in-progress` flip only). Ran instruction 1 and stopped there, as it requires (projection above about 100 machine-h). No code, test or config change: front `src`, tests and `stryker.config.*` equal `main` `987b42669`.
- Instruction 1 (cost projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/adapters/async.ts,packages/front/src/lower/unknown-uses.ts,packages/front/src/lower/receiver-mutation.ts,packages/front/src/lower/literal-text.ts --json --timing` at `0810271fa0118aea3dae0e3b1c48eec27975e5c0` → **exit 0** (started 03:28Z at 1-minute load 20.61, 0 Stryker runs live; dry run green, 7,330 tests in 16 min 44 s, net 988 s).
  - **2,438 mutants** (census at `c641b568`: 1,442), **75 static** (75 hybrid, 0 only-static; census 1,378, so T-P2-121's reduction holds), plan `Run` for all 2,438. The area grew since the census: `receiver-mutation.ts` +491 lines and `unknown-uses.ts` +238/-110 (T-P2-31, T-P0-79, T-P6-20 on `main`).
  - Per file (mutants / static / no covering test / median covering tests / netTime / ×0.78): `receiver-mutation.ts` 1,129 / 35 / 78 / 148 / **101.8 h** / 79.4 h; `async.ts` 570 / 15 / 22 / 49 / 35.6 h / 27.8 h; `unknown-uses.ts` 481 / 17 / 10 / 626 / 58.9 h / 46.0 h; `literal-text.ts` 258 / 8 / 17 / 105 / 24.5 h / 19.1 h.
  - Covering tests per mutant: median 107, p90 1,415, max 1,613; 507 mutants covered by more than 1,000 tests; 1,093,363 (mutant, test) pairs. **127 mutants have no covering test** (NoCoverage in a run), so the strict score is bounded at 94.8 % before any new test.
  - Summed covering-test time `netTime` 795,210,387 ms = **220.9 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 172 machine-h** (low k = 0.36: about 80). **Above the 100 machine-h stop line**: instruction 2 was not started.
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch), sha256 `a390135bf996ade2fdd174a91474e01328a788aa51ce5ee691e5001a7636a1b6`; log `.tmp/enum1/log.txt`.
- Acceptance: none ticked (no run). `pnpm check`: not run (deferred to §9 step 5). Implementer mutations: none (no implementation). `node scripts/check-plan.mjs` on the branch → exit 0, `702 tasks valid (8 warning(s))` (the warnings are active touch overlaps of the T-P2-64 area children and T-P6-05/07, none new from this branch).
- Probes: none. Flakes: none. Regenerated artifacts: unchanged.
- Deviations: the orchestration prompt framed this as a reviewer change request on an existing branch; no branch, worktree or finding existed and the task was `todo`, so this was a fresh claim (the prompt's own "NEW CLAIM" line), as for T-P2-133.
- **Blocked** (§10, instruction 1): the plan's area is no longer one affordable work unit. Proposed correction (for T-P2-64's owner or the orchestrator; I did not edit T-P2-64, a claimed task, D-15 / §11.9): split this area by whole files (D-15 forbids line-range slices) into **three** area tasks, each well under the stop line at k = 0.78: (1) `lower/receiver-mutation.ts` alone, 1,129 mutants, 101.8 h raw / about 79 h; (2) `lower/unknown-uses.ts`, 481 mutants, 58.9 h / about 46 h; (3) `adapters/async.ts` + `lower/literal-text.ts`, 828 mutants, 60.2 h / about 47 h. A two-way split (receiver-mutation alone; the other three together at 119.1 h raw / about 93 h) sits at the stop line and is not recommended. T-P2-134 would then be dropped (reason: superseded by the split) and T-P2-64's `depends_on` re-pointed to the three new tasks in one plan commit.
- Unblocking condition: either that split is filed (this task then becomes `dropped`), or an owner decision raises the stop line for this area. In both cases re-run instruction 1 at the new head first (the projection above holds only while front `src` and tests are unchanged), and budget about 20-45 h wall per area run at concurrency 4 under the §14 load guard.
- Next: the worktree and branch stay (scratch in `.tmp/enum1/`).

### 2026-12-14 · orchestrator · blocked → todo (rescoped, D-16)
- Area narrowed from 4 files to the 2 front-core files (`lower/receiver-mutation.ts`, `lower/unknown-uses.ts`; about 79 + 46 machine-h projected); `adapters/async.ts` and `lower/literal-text.ts` are front-rest (advisory, covered by the T-P2-155 refusal-guard census). Stop line about 130 machine-h, which unblocks it (blocked → todo, unowned; the old projection above was for the 4-file area). The branch `tsl/T-P2-134-front-mutation-area-lower-uses` and worktree `../tsl-T-P2-134` carry no non-plan diff (checked `git diff main...<branch> -- . ':!.plan' ':!.tasks'` empty); the next agent starts fresh from `main`, and the orchestrator may remove them. The run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands); T-P2-156 added to depends_on; kills are listed as `mutation -> killing test` (hand-applied). [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md).
