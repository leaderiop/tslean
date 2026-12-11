---
id: T-P2-115
title: "Cold re-run of the emit mutation area (T-P2-76) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-115
claimed_at: 2026-12-03T06:53:44Z
size: M
priority: normal
depends_on: [T-P2-76, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-emit-audit*.test.ts"
  - "packages/translate/test/fixtures/mutation-emit-audit*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-115 — Cold re-run of the emit mutation area (T-P2-76)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

The emit area (T-P2-76): `print.ts`, `program.ts`, `facade.ts`, `translation.ts`, `types.ts`, `oracle.ts`, `externals.ts`, `shapes.ts`, `unions.ts`, `refusal.ts`, `library-args.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-76's cited report **rests on reused incremental results**: 2,268 of its 2,635 results were reused across commits (base c5104ea2 → feecd8a7) while `externals.ts` and `unions.ts` changed, which D-15 Decision 7 does not permit (its reviewer said so). The report (`.reports/tmp/stryker/translate/mutation.json` in the implementer's worktree, re-measured at 9b889867) was in a worktree that has since been removed, so it is also **unverifiable** now. From the handoff counts the reviewer checked (Killed 2,305, Timeout 41 of which 27 `Hit limit reached`, Survived 109, NoCoverage 2, Ignored 178; 2,635 mutants) the strict full-denominator score is **88.50** (standard 95.48).

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-76 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-76's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/translate/test/mutation-emit-audit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-emit-audit*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 2 to 5 h (T-P2-76's full run took 309 min at concurrency 6). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
2. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals the instrumenter's enumeration of the area's files at the head (T-P2-94's enumerator when it has landed; otherwise a `@stryker-mutator/instrumenter` pass over each file, as T-P2-76's reviewer and T-P2-107 did).
3. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
4. If the strict score is below 80, kill survivors and no-coverage mutants in the new files above (assert behaviour the spec or a model states, not the mutant's text; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 1 to 3 once at the new head.

## Acceptance criteria

- [x] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [x] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10).
- 14 time-based Timeouts appeared under load in the incremental run; re-confirm any that recur per D-15 Decision 9, otherwise they count as undetected.

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-76's area is rests on reused incremental results and is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

### 2026-12-11T11:05Z · wf40-impl-T-P2-115 (continued by wf44-impl-T-P2-115) · in-progress → review
- Context: continuation of wf40's claim (owner and claimed_at kept). The branch carried only the status commit; rebased onto `main` @ 83cffc81, new head `7a8cef74c34eeb5f9028b7c38d4128431542e576`. The previous agent's interrupted run (stalled at 862/2,509 on 2026-12-03, no report) is reference only, archived under `.tmp/pre-reboot/`; its stale `.reports/tmp/stryker/translate/sandbox` was deleted before the run.
- Cold run (instruction 1): at head 7a8cef74, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs`, `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json` present (checked with `test ! -e` before the start), concurrency 4 (config default), detached with an exit file. Start load 1.49 with 1 other Stryker run machine-wide (§14 cap respected); load 5-17 during the run. Log: "Found 11 of 3636 file(s) to be mutated", "Instrumented 11 source file(s) with 2754 mutant(s)", no incremental line; dry run green (2,869 tests in 6 min 10 s); done in 208 min 5 s; exit 0.
  - Report: `.tmp/mutation-run.json` in the worktree (copy of `.reports/tmp/stryker/translate/mutation.json`), sha256 `f5a367e7d93ecd725539f09a2215235f0cefbd726e72008978f87ef2feea35ee`; log `.tmp/stryker-run.log`.
  - Counts: 2,754 mutants. Killed 2,351 · Survived 124 · NoCoverage 2 · Ignored 245 (all `Static mutant (and "ignoreStatic" was enabled)`) · RuntimeError 0 · CompileError 0 · Timeout 32 (Hit limit 31; time-based 1: `print.ts:72:36` UpdateOperator id 988, no statusReason, not re-confirmed, so counted undetected).
  - Scores (`fullDenominatorScore(report, { enumerated, register })` from `stryker.config.gate.mjs`; register `.plan/mutation-equivalents.json` = `{"entries":[]}`; no confirmed timeouts): **standard 94.98** (2,383/2,509), **strict full-denominator 86.49** (2,382/2,754; missing 0, extra 0, equivalent 0). ≥ 80: yes.
- Check (instruction 2):
  - Source equality: every `files[*].source` (11) and `testFiles[*].source` (149) compared with `git show 7a8cef74:<path>` → 160 equal, 0 differ, 0 missing.
  - Enumeration: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=<the 11 files> node scripts/mutation-enumerate.mjs --package translate --mutate <the 11 files> --json > .tmp/enum-run.json` at the same head → exit 0 (dry run green, 2,869 tests), sha256 `0aaf99f4e90a43e671e3ba4a5a7e0cf1140ba97f5495cb37794029d5a6269a9c`; 2,754 keys; report keys (`mutantKey`) 2,754; sets equal: true.
- Instruction 4 not triggered (strict 86.49 ≥ 80), so no `mutation-emit-audit*` test files were added. Deviation from the orchestrator prompt ("kill survivors"): the task's Deliverables and Instruction 4 scope new kill tests to a strict score below 80, and adding tests would change the `testFiles` set and void the cold run at the head; the protocol and the task file win. The 124 survivors and 2 NoCoverage stay as they are.
- Gates:
  - `npx vitest run packages/translate` → exit 0, 159 files, 3,104 tests passed (load 4.52).
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
  - `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (1 warning: stale tracker on a branch by design).
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty. `git diff --stat main...HEAD` → only this task file.
  - No check-step input changes (no src, TSIR, corpus or Lean diff), so no check-step module run; no generator output can change.
  - Implementer mutations: none (no guard, branch, refusal or fallback added).
- Head note: the run is at 7a8cef74; the commit adding this entry changes only this task file, so every report source and test file is also byte-equal at the branch head. `main` has since moved to 8d5300d3 (T-P3-17-like front changes plus new translate test files `literal-union-keyed-record-access.test.ts`, `reflection-on-const-object-literals.test.ts` and front `src`), so I did not rebase again: a rebase would put test files and dependency sources into the head that the run did not see. The reviewer/train decides whether those commits require a re-run (D-15 Decision 1) or accept the run at 7a8cef74.
- `pnpm check` exits 0: deferred to §9 step 5 (or the §9.1 train).
- Open: none. Reviewer: cite the cold run's commit and both scores (re-run or confirm sources equal the head).

### 2026-12-11T11:25Z · wf44-rev-T-P2-115 · review → approved (train)
- Reviewer, a different agent from the implementer (wf40/wf44-impl). Rebased onto `main` @ 8d5300d3 (clean); rebased head `7e2ebd7b` (the run commit 7a8cef74 became f65bedf2; the branch diff is still only this task file).
- §9 step 1: `git diff --stat main...HEAD` → only this task file; tracker diff empty; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty. Deliverables met (no `mutation-emit-audit*` tests are due, strict ≥ 80). Deviation "no kill tests" accepted: Instruction 4 and the Deliverables scope kill tests to a strict score below 80, and the orchestrator prompt does not override the task file. Deviation "no second rebase": the reviewer rebased (train duty); see the head judgement below.
- §9 step 2 (own script, not the implementer's): `fullDenominatorScore(report, { enumerated, register })` from `stryker.config.gate.mjs` over `.tmp/mutation-run.json` (sha256 `f5a367e7d93ecd725539f09a2215235f0cefbd726e72008978f87ef2feea35ee`, re-hashed) → **standard 94.98, strict 86.49** (2,382/2,754); Killed 2,351 · Survived 124 · NoCoverage 2 · Ignored 245 (all ignoreStatic) · RuntimeError 0 · CompileError 0 · Timeout 32 (Hit limit 31, time-based 1 = `print.ts:72:36` id 988, unconfirmed, undetected); missing 0, extra 0, equivalent 0 (register empty). Cold-run commit **7a8cef74**; run log shows 11 files / 2,754 mutants, no incremental line, exit 0.
  - Source equality: 11 `files` + 149 `testFiles` vs `git show 7a8cef74:<path>` → 160 equal, 0 differ, 0 missing; vs the rebased head `7e2ebd7b` → 160 equal, 0 differ, 0 missing.
  - Enumeration re-run by the reviewer at the rebased head: `node scripts/mutation-enumerate.mjs --package translate --mutate <the 11 files> --json` → exit 0 (dry run green, 2,875 tests), `.tmp/rev/enum.json` sha256 `51cf4332b5f065fc123b104ab06437c9da8fa556c35b79fc807559fdae84e55a`; 2,754 keys, equal to the report's key set and to the implementer's enumeration (only the per-mutant covering-test counts differ); strict score against it 86.49.
  - Head judgement (D-15 Decision 1): `main` moved 83cffc81 → 8d5300d3 with `packages/front/src` changes and two new translate test files (`literal-union-keyed-record-access`, `reflection-on-const-object-literals`), both LEAN_PROBE_ONLY, so the Stryker test set at the rebased head is the report's 149 plus these 2 (dry run 2,869 → 2,875 tests). Added tests can only add kills; the front changes could in principle flip a kill, but 179 kills would have to flip to fall below 80, and the reviewer's probes below at the rebased head all agree with the report. Acceptance accepted on the run at 7a8cef74 with sources confirmed equal at the rebased head (the acceptance's "confirming its sources equal the head's" path); this is work-unit progress evidence only, the package claim stays with the attestation (T-P2-69/T-P2-101).
  - `npx vitest run packages/translate` (rebased head) → exit 0, 161 files, 3,110 tests passed.
- §9 step 3 probes (independent, at the rebased head, mutant applied alone with `stryker.config.vitest.mjs`, source restored and `git diff --quiet` checked after each): 12 Killed mutants (first 12 by sha256("T-P2-115"+key)) → all 12 fail their `killedBy` test files (rc 1); 2 NoCoverage (`facade.ts:318:25`, `program.ts:261:68`) and 3 Survived (`shapes.ts:119:76`, `program.ts:463:23`, `print.ts:107:24`) → whole in-process translate suite passes (2,767 passed, 227 skipped), agreeing with the report. No new tests to mutate.
- §9 step 4 cheap gates (rebased head): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (1 warning: stale tracker on a branch, by design). No check-step input and no regenerated artifact changes (R4: nothing listed, nothing to regenerate).
- Pre-merge gate: green (above). `pnpm check` not run by the reviewer (merge train §9.1); its acceptance line is left for the train. baseline-only: n/a (no full run).
- Loads: 6.6 to 11 during the reviewer runs; Stryker runs machine-wide ≤ 1 before the enumeration.
- Verdict: approved (train).
train: ready

### 2026-12-11T12:46Z · wf44-train-9 · review → done
- full gate: train wf44-train-9, `pnpm check` exit 0 ("run-check: all steps passed") on the stack top 757ba0c3 (main ee2217ce + T-P2-92 + T-P2-115); vitest 457/458 files, 15340/15343 tests, the 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only). Load 6-9 during the run.
- R4: no regenerated artifact listed by any carried task; nothing regenerated.
- Main moved during the gate (ee2217ce → 5224d14f: plan-only commits, no package touched); §9 step 3: the stack was re-applied onto 5224d14f cleanly and `node scripts/check-plan.mjs` re-run on the rebased top.
- Ticks the "`pnpm check` exits 0" acceptance line. Status done.
