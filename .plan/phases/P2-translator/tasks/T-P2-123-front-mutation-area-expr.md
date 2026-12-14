---
id: T-P2-123
title: "Front mutation area expr: lower/expr.ts reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 2 of 14)"
phase: P2
lane: front
status: dropped
owner: wf73-impl-T-P2-123
claimed_at: 2026-12-13T17:04:19Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-expr*.test.ts"
  - "packages/front/test/fixtures/mutation-expr*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-123 — Front mutation area `expr`

> **Status:** `dropped` ([D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md): front-rest, advisory) · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/lower/expr.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **3834 mutants, 3458 static** (3412 hybrid, 46 only-static), 376 non-static, 0 NoCoverage. Per file: `lower/expr.ts` 3834 (3458 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 1269 machine-h (survivor bound), about **990 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-expr*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-expr*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/expr.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/expr.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Filed by T-P2-64 instruction 1 from its census (area 2 of 14, by mutant count).

### 2026-12-13T17:21Z · wf73-impl-T-P2-123 · in-progress → blocked
- Did: claimed (plan commit 8bfc1d2eb on `main`), worktree `../tsl-T-P2-123`, branch `tsl/T-P2-123-front-mutation-area-expr`; ran Instruction 1 (the cost projection) and stopped there as it requires (§10). No test, fixture, `src` or config change; no Stryker mutation run started.
- Instruction 1: `TMPDIR=$PWD/.tmp node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/expr.ts --json --timing` at head 8f008a501 (= `main` 8bfc1d2eb + this task's status commit; `src` identical to `main` 8360fead0) → exit 0, dry run green (7330 tests, 15 min 39 s, one runner, load 5-9 at start). Output `.tmp/enum.json` in the worktree (gitignored scratch, sha256 `9e0c79f08cc8f1f8def7745315b59a9d0f7f1b0fbdbaeeb9b497668d41c9ecd5`).
  - Counts: **4063 mutants** (census at c641b568 said 3834), **47 static** (47 hybrid, 0 only-static; census 3458: T-P2-121 removed the static load as intended), 4016 non-static, **235 with no covering test** (NoCoverage; census said 0), all planned `Run`.
  - Covering tests per mutant: min 0, p25 33, p50 188, p75 700, p90 1035, max 1724; 1,506,849 (mutant, test) pairs in all; the top 10 % of mutants hold 35 % of them.
  - Summed covering-test time (`netTime`, survivor bound): 1,121,813,585 ms = **311.6 machine-h**; mean covering test 744 ms (the dry-run mean is 128 ms: the tests that reach `lower/expr.ts` are the heavy end-to-end lowering tests).
  - Projection with T-P2-99's k = 0.78: **about 243 machine-h** for one cold run, about 61 h wall at the configured concurrency 4 (one of the 3 machine-wide Stryker slots for 2.5 days), before the D-15 Decision 9 time-out re-confirmation and the repeat run Instruction 5 asks for.
- Verdict: above the "about 100 machine-h" stop line of Instruction 1, by 2.4×. T-P2-121 removed the static mutants (3458 → 47), which takes the projection from about 990 to 243 machine-h, not under 100: the remaining cost is per-mutant covering-test time, not static activation. Status `blocked` per Instruction 1 and §10.
- Unblocking condition: either (a) a cost-at-root change (D-15 Decision 13: front harness caching, or fewer or cheaper covering tests per `lower/expr.ts` mutant, gated on identical mutant statuses) that brings this enumeration's projected cost to ≤ about 100 machine-h, or (b) a plan decision (orchestrator / agent panel, not this agent) that raises Instruction 1's stop line for the front areas. Proposed correction (§10, not filed by me, so the orchestrator can merge it with whatever T-P2-124/T-P2-125 measure for their areas): one front task "cut the covering-test time of the front lowering tests" measured by this same enumerator command (target: `lower/expr.ts` netTime ≤ about 128 machine-h, i.e. ≤ 100 machine-h at k = 0.78).
- Side finding: 235 NoCoverage mutants cap the strict score of this area at 3828/4063 = 94.2 %; a later implementer needs tests reaching them (first keys: `expr.ts:55:43-55:94 StringLiteral`, `expr.ts:182:5-183:74 ConditionalExpression "case SyntaxKind.TaggedTemplateExpression:"`).
- Conflict report (§3 rule 4): T-P2-64 (`claimed`, wf49-impl-T-P2-64) lists `packages/front/test/mutation-*.test.ts` and `packages/front/test/fixtures/mutation-*/**`, which contain this task's touches; `node scripts/check-plan.mjs` reports it as an active-overlap warning. T-P2-64 filed this task as its area work unit and waits on it (its Instruction 1), and the same-wave siblings T-P2-124 and T-P2-125 claimed under the same overlap, so I claimed; the umbrella should be `blocked` per its own Instruction 1, which would clear the warning.
- Acceptance: none ticked (no run made). `npx vitest run packages/front`: not run, the diff touches no package. `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty. `pnpm check`: n/a (blocked).
- Gates: `node scripts/check-plan.mjs` on the branch → exit 0, 690 tasks valid, 3 warnings (the stale tracker, by design on a branch, and the T-P2-64 overlaps above).
- Baseline-only: n/a. Probes: none. Regenerated artifacts: unchanged. Flakes: none.
- Next: do not start the cold run (Instruction 2) until the unblocking condition holds; re-run Instruction 1's command at the new head first.

### 2026-12-15 · orchestrator · claimed → dropped (D-16: lower/expr.ts is front-rest, advisory; release of wf73-impl-T-P2-123)
- The entry above is copied verbatim from the branch `tsl/T-P2-123-front-mutation-area-expr` (commit f06e14add), where the agent set the task `blocked`; `main` still said `claimed`. The agent has finished; this commit releases its claim and drops the task.
- Reason: under [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) decision 2(c), `lower/expr.ts` is front-rest. front-rest is measured by the runner only in idle slots and reported as advisory; it never gates a merge, an exit or a release. Its admission guards are covered at 100 % by the T-P2-155 refusal-guard census. The projected 243 machine-h cold run is therefore not scheduled.
- The 235 NoCoverage mutants and the 94.2 % strict ceiling measured above are recorded as an advisory note in T-P2-64's census table (D-16 Transition). T-P2-64's depends_on no longer lists this task (same commit).
- The branch carries no non-plan diff (`git diff main...tsl/T-P2-123-front-mutation-area-expr -- . ':!.plan' ':!.tasks'` → empty); the orchestrator may remove the worktree `../tsl-T-P2-123` and the branch (D-16 Transition, Cleanup).
