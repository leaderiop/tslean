---
id: T-P2-150
title: "Front mutation area project-core: 3 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (split of T-P2-129)"
phase: P2
lane: front
status: blocked
owner: wf75-impl-T-P2-150
claimed_at: 2026-12-14T18:06:32Z
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-project-core*.test.ts"
  - "packages/front/test/fixtures/mutation-project-core*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-150 — Front mutation area `project-core`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed 2026-12-14 by the orchestrator, splitting T-P2-129 (dropped) with T-P2-151 along file lines; T-P2-64 depends on it.

## Goal

The area `packages/front/src/project.ts`, `packages/front/src/value-sources.ts`, `packages/front/src/extract.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-129's cost projection (its handoff log, 2026-12-13, after T-P2-121's static reduction) put its whole area above the 100 machine-h stop line: the cost is the breadth of dynamic coverage (front code that nearly every front test reaches, at about 130 ms per test), not static mutants. Split along file lines, this area projects to about 70 machine-h (33.1 + 31.4 + 25.8 = 90.3 bound) at T-P2-99's k = 0.78, under the 100 machine-h stop line. Read T-P2-129's handoff for the per-file and per-function breakdown.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).
- T-P2-129's handoff log (the projection this split is based on).

## Deliverables

- New in-process test files `packages/front/test/mutation-project-core*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-project-core*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/project.ts,packages/front/src/value-sources.ts,packages/front/src/extract.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/project.ts,packages/front/src/value-sources.ts,packages/front/src/extract.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64). The sibling split T-P2-151.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- Split from T-P2-129 (above the 100 machine-h stop line). Area: `packages/front/src/project.ts`, `packages/front/src/value-sources.ts`, `packages/front/src/extract.ts`. Projection: about 70 machine-h (33.1 + 31.4 + 25.8 = 90.3 bound). Stop line: about 100 machine-h.

### 2026-12-14T21:55Z · wf75-impl-T-P2-150 · claimed → blocked
- Did: claimed (`819a04f6d`); worktree `../tsl-T-P2-150`, branch `tsl/T-P2-150-front-mutation-area-project-core` (one commit, `9a61b22e9`, the `in-progress` flip of this file; no code, test or config change). `pnpm install --offline --frozen-lockfile`, `.lake` copied, no stray `.lake/.lake`.
- Instruction 1 (enumeration): **not started.** A detached waiter (private script, gated on 1-minute load ≤ 24, `pgrep -fc 'exec stryker run'` + `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'` < 2, `/home` ≥ 5 GiB) polled every 60 s from 18:06:53Z to 21:43:34Z (`.tmp/enum1/wait.log` in the worktree, scratch). The count never fell below 2: T-P2-128's and T-P2-148's agent runs and the runner's `mutation-ledger.mjs --worker` were live throughout (3 Stryker-class processes against the cap of 2; load 17 to 83). No Stryker-class process was started by this task.
- **D-16** (plan commit `77a8bb623`, 21:42Z, while the waiter waited) amends PROTOCOL §14: only the dedicated runner starts Stryker-class processes (`stryker run`, enumerate dry runs, workers); no agent starts one; the interim allowance (one narrowed cold run, front-core only) is the **orchestrator's**, not an implementer's. I stopped the waiter at 21:50Z, before it started anything. D-16's Transition table names this task: "§6.3 amendment, or release and re-claim: area becomes `value-sources.ts` + `unknown-holders.ts` (both core); `project.ts` and `extract.ts` become front-rest (census-covered); the run is a T-P2-156 survey job (or the §14 interim single run); add T-P2-156 to depends_on." The amendment is the orchestrator's to apply (D-16 Transition: "when the live session ends"); I did not edit the task's area, instructions or `depends_on`.
- Acceptance: none ticked (no run, no report).
- Probes / implementer mutations: none (no implementation). Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt framed this as a fix round after a review ("a reviewer requested changes"); no review exists in this log and no worktree existed, so the prompt's own "NEW CLAIM" finding governed and the task was claimed fresh. 2. The prompt's Stryker cap of 3 conflicted with PROTOCOL §14 (cap 2 since `ace99e9ac`); the protocol was followed. 3. This status change is a plan commit on `main` under the §5 lock (as T-P2-129 did), not a branch commit: there is nothing to review.
- **Blocked** (§10). Unblocking condition: the orchestrator applies D-16's amendment for T-P2-150 (area `packages/front/src/value-sources.ts`, `packages/front/src/unknown-holders.ts`; `depends_on` += T-P2-156), and then either T-P2-156 lands and the survey job for the area runs on the runner's spool, or the orchestrator starts the §14 interim single narrowed cold run for this area. Survivors are then killed in `packages/front/test/mutation-project-core*.test.ts` (or renamed touches) from that report, each kill verified by a hand-applied mutant (`mutation -> killing test`).
- Next: the worktree and branch stay for the next agent (plan-only diff; remove them if the orchestrator releases and re-claims with a new slug).
