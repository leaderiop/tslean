---
id: T-P2-135
title: "Front mutation area ownership-local: ownership/local.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 14 of 14)"
phase: P2
lane: front
status: claimed
owner: wf81-impl-T-P2-135
claimed_at: 2026-12-15T15:23:39Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121, T-P2-156]
human_gate: null
touches:
  - "packages/front/test/mutation-ownership-local*.test.ts"
  - "packages/front/test/fixtures/mutation-ownership-local*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-135 — Front mutation area `ownership-local`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.
> **Rescoped by [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14):** front-core area (binding). Its run is a runner **survey job** (T-P2-156), never an agent-started Stryker run; acceptance is progress evidence, the claim is T-P2-64's scoped front-core attestation.

## Goal

The area `packages/front/src/ownership/local.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1409 mutants, 1230 static** (1230 hybrid, 0 only-static), 179 non-static, 0 NoCoverage. Per file: `ownership/local.ts` 1409 (1230 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 453 machine-h (survivor bound), about **353 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-ownership-local*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-ownership-local*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Request a **survey job** on the runner's spool (T-P2-156; D-16 decision 3; PROTOCOL §14): profile `iterate`, cold and non-incremental, mutate scope `packages/front/src/ownership/local.ts`, at the branch head commit, stop line about **260 machine-h** (raised 2026-12-15 from 130, see the handoff log). The runner first enumerates at the head narrowed to the scope and projects the cost from covering-test time; above the stop line it publishes a projection record and does not run, and this task stops and reports (§10). No agent starts `stryker run` or `mutation-enumerate.mjs` (D-16). **Interim, only until T-P2-156 lands:** the orchestrator may start this task's run as the single interim agent-run PROTOCOL §14 allows (front-core only; `pgrep -fc "exec stryker run"` + `pgrep -fc "mutation-(ledger|enumerate)\.mjs --worker"` below 2; 1-minute load ≤ 24), with `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/local.ts --json --timing` (same stop line) and then `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/ownership/local.ts npx stryker run stryker.config.mjs` (cold: `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`; detached with nohup, an exit file and repeated foreground `timeout 540` polls).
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
- Filed by T-P2-64 instruction 1 from its census (area 14 of 14, by mutant count).

### 2026-12-14T02:55Z · wf73-impl-T-P2-135 · claimed → blocked
- Did: claimed (`745969a29`); worktree `../tsl-T-P2-135`, branch `tsl/T-P2-135-front-mutation-area-ownership-local` (one commit, `c6901d72b`, the `in-progress` flip of this file, on `main` `987b42669`; no code, test or config change; `packages/front` equal to `main`). Ran instruction 1 only.
- Instruction 1 (cost projection before any run): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/ownership/local.ts --json --timing` at `c6901d72b7c509f0dbf8b44008a80d4a5a92ab83` → **exit 0**. Started 02:28Z at 1-minute load 20.6 with no long Stryker run live (`pgrep -xc stryker` 0; the only Stryker-class processes were T-P4-25's short-lived vitest fixture runs), so this was the only one. Dry run green: 6,887 tests in 16 min 36 s (net 976 s, about 142 ms per test).
  - **1,409 mutants** (census: 1,409), **7 static** (7 hybrid, 0 only-static; census: 1,230; T-P2-121's reduction confirmed; lines 149, 153, 158, 232 ×2, 334 ×2, each covered by 2 tests, so negligible cost), plan `Run` for all 1,409; **17 with no covering test** (NoCoverage in a run: lines 165 ×4, 312, 752, 1093 ×4, 1095, 1097 ×5, 1188), so the strict score is bounded above by 98.8 % before any new test.
  - Covering tests per mutant: median 1,162, p90 3,263, max 3,866; 730 mutants are covered by more than 1,000 tests; 1,935,261 (mutant, test) pairs.
  - Summed covering-test time (`netTime`): 505,797,020 ms = **140.5 machine-h** (survivor bound); with T-P2-99's k = 0.78, **about 110 machine-h** for one cold run (low k = 0.36: about 51, not the planning figure). Load-dependent clock (1-minute load 20 to 38 during the dry run).
  - Output: `.tmp/enum1/enumeration.json` in the worktree (scratch, not committed), sha256 `59a929dbd0e384dc69e2beb4334b3c9346c4ddd1966892bdd3a2a453fcef30a4`; log `.tmp/enum1/log.txt`.
- Acceptance: none ticked; no Stryker run started (instruction 1: above about 100 machine-h, stop and report instead of starting). `pnpm check` exits 0: not applicable (no change; would be deferred to §9 step 5).
- Cheap gates: `node scripts/check-plan.mjs` run in this status commit. No source or test diff, so no vitest, typecheck or check-step input changed.
- Probes / mutations: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt framed this as a fix round after a review ("a reviewer requested changes") on an existing worktree; no branch, worktree or review finding existed, so this was a fresh claim (the prompt's own "NEW CLAIM" line), as for T-P2-131 and T-P2-133. 2. §3 rule 4: `check-plan` warns of an active touch overlap with T-P2-64 (`packages/front/test/mutation-*.test.ts` and `fixtures/mutation-*/**`), the umbrella task that filed this area and depends on it; every sibling area (T-P2-123, 124, 128, 132, 134, 147) carries the same warning, and no file was written under it. 3. The status change is recorded as a plan commit on `main` under the §5 lock (as T-P2-126, T-P2-129 and T-P2-131 did), not as `review` on the branch: there is no implementation to review.
- **Blocked** (§10), same root as T-P2-125, T-P2-127, T-P2-130 and T-P2-131 (breadth of dynamic coverage in front: `ownership/local.ts` runs on the ownership path of most front tests, median about 1,160 covering tests per mutant). The area is a single file, so the file-line split does not apply (D-15 Findings). Unblocking condition, either: (a) an owner/orchestrator decision to accept a run of about 110 machine-h for this area (about 14 h wall at Stryker concurrency 8, one of the 3 §14 Stryker slots) and raise instruction 1's stop line for it (precedent: T-P2-131 → T-P2-153, stop line 160 for about 115 machine-h; here a stop line of about 150 machine-h would match); or (b) a cost-reduction task (D-15 Decision 13: narrower per-mutant test selection for front) that brings the projection under 100 machine-h, re-measured with the command above. Recommendation: (a), re-filed as T-P2-131 was, since this area is just above the line and its NoCoverage ceiling (98.8 %) leaves room to reach 80.
- Next: after unblocking, re-run instruction 1 at the new head (re-measure; do not reuse this projection), then instructions 2 to 5. The worktree and branch stay for the next agent (remove them if the task is re-planned).

### 2026-12-14 · orchestrator · blocked → todo (rescoped, D-16)
- Area unchanged (`ownership/local.ts`, front-core). Stop line raised to about 130 machine-h for its about 110 machine-h projection (the precedent of T-P2-153), which unblocks it (blocked → todo, unowned). The branch `tsl/T-P2-135-front-mutation-area-ownership-local` and worktree `../tsl-T-P2-135` carry no non-plan diff (checked empty); the next agent starts fresh from `main`, and the orchestrator may remove them. The run is a T-P2-156 runner survey job (or the PROTOCOL §14 interim single front-core run until T-P2-156 lands); T-P2-156 added to depends_on; kills are listed as `mutation -> killing test` (hand-applied). [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md).

### 2026-12-15 · orchestrator · stop line 130 → 260, survey re-queued
- The runner published job `T-P2-135-survey-1` (at 5165de382041) as `projection-above-stop-line`: projected 245.8 machine-h for 1409 mutants, above the stop line of 130; no run started. The 2026-12-14 projection of about 110 machine-h no longer holds.
- Decision (orchestrator, owner-delegated; precedent: D-16's transition table raised T-P2-124's stop line to about 250 machine-h): `ownership/local.ts` is front-core (binding ≥ 80, D-16) and a single file, so the file-line split does not apply. Stop line raised to about **260 machine-h**. The survey is re-queued as `T-P2-135-survey-2` at the branch head ab838c118 (its source equals 5165de382041; the only diff is this task file), at the END of the spool so the smaller front-core surveys run first.
- At concurrency 2 the run takes about 5 days of the job slot. The next agent writes kill tests from static reading while it waits (wf81 wrote none), and requests a further survey only at a head that changes tests.


### 2026-12-16 · orchestrator (plan-editor-d20) · plan amendment (D-20 decision 5; owner, status and touches unchanged)
- Plan amendment by the orchestrator under [D-20](../../../../.tasks/decisions/D-20-front-core-cost-calibration.md) (owner-delegated agent panel, 2026-12-16). It **adds** an acceptance path; it removes none. Owner, status, `depends_on` and `touches` are unchanged. It reaches the running agent only through the task's next spawned agent or a release and re-claim (never SendMessage); the §9 reviewer checks it is present.
- **Amended acceptance text.** The first acceptance criterion (final cold survey at the head ≥ 80) may instead be met by **area acceptance by hand-verified kills**:
  - [ ] after one cold, non-incremental runner survey at head H0 (cite the job id, H0, the report sha256, the standard and strict scores and the status counts), the area is accepted at the branch head H1 when: `git diff --name-only H0 H1 -- 'packages/*/src' 'stryker.config.*'` is empty; `git diff --name-status --diff-filter=a H0 H1 -- packages/front/test tests` is empty (existing test and fixture files byte-equal, test files only added); and the score (H0 detected + H0 undetected mutants each killed at H1 by a hand-applied mutant) ÷ (H0 denominator) is ≥ 80. Each counted kill names its mutant key from the H0 report and is listed as `mutation -> killing test` (§7 format), verified by applying that mutant alone at H1 and running the targeted vitest file; each mutant counts once; the denominator stays the H0 enumeration; equivalents count only if registered (D-15 decision 10). Label the result **progress evidence** (D-15 decision 1). The binding claim stays T-P2-64's cold front-core attestation at C; a shortfall there follows step 67 rule (a).
  - The other acceptance criteria (byte-equality and enumeration checks for the H0 report, `npx vitest run packages/front`, empty `stryker.config.*` / `packages/*/src` diff, `pnpm check`) still apply.
- This removes the expected second cold survey per area. Survey admission and cost: D-20 replaces the runner's factor of 2 with a calibrated model through T-P2-159; spool entries are not changed by this amendment.
- Pre-run: write tests for the enumeration's **17 NoCoverage** mutants before the next survey runs. Job `T-P2-135-survey-2` (stop 260) stays queued as a further calibration point.
