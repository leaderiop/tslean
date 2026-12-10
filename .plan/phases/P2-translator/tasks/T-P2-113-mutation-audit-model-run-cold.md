---
id: T-P2-113
title: "Cold re-run of the model-run.ts mutation area (T-P2-71) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-113
claimed_at: 2026-12-03T06:51:58Z
size: S
priority: normal
depends_on: [T-P2-71, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-model-run-audit*.test.ts"
  - "packages/translate/test/fixtures/mutation-model-run-audit*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-113 — Cold re-run of the model-run.ts mutation area (T-P2-71)

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

`packages/translate/src/model-run.ts` (T-P2-71's area) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-71's cited report (the reviewer's clean non-incremental run at b51daa81, `.reports/tmp/stryker/translate/mutation.json` in `../tsl-T-P2-71-rev`) was in a worktree that has since been removed: **unverifiable**. From the handoff counts (Killed 2,394, Timeout 2, both `Hit limit reached`, Survived 225, NoCoverage 21, Ignored 35; 2,677 mutants) the strict full-denominator score is **89.50** (standard 90.69).

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-71 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-71's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/translate/test/mutation-model-run-audit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-model-run-audit*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/model-run.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 24 min at concurrency 8, about 90 min at concurrency 4 (T-P2-71's runs). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- T-P2-71's handoff lists `truncDiv` (19 NoCoverage) as dead code; it stays undetected here (a `src` change is out of scope).

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-71's area is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

### 2026-12-10T22:25Z · wf40-impl-T-P2-113 (continued by wf44-impl-T-P2-113) · in-progress → review
- Context: continuation of wf40's claim (owner and claimed_at kept). The branch carried only the status commit. Rebased onto `main` @ 000069ec; the new head is `2f551e134cb3dc8c53088b1aed82d446168e3001`. The previous agent's runs (run1 before the reboot, run2 at d1164664, finished 2026-12-03 18:54) are reference only, archived under `.tmp/old-run2/` and `.tmp/pre-reboot/`; run2 gave the same counts as below.
- Cold run (instruction 1): at head 2f551e13, `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/model-run.ts npx stryker run stryker.config.mjs`, `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json` present (`.reports/tmp/stryker/translate/` held only an old `mutation.json`, deleted before the run), concurrency 4 (config default), detached with an exit file. Start load 3.42 (2 Stryker runs machine-wide incl. this one); the load from other wave agents rose to 28-40 during the run. Dry run green (2,240 tests in 5 min 16 s); done in 32 min 57 s; exit 0.
  - Report: `.tmp/mutation-run3.json` in the worktree (copy of `.reports/tmp/stryker/translate/mutation.json`), sha256 `aa1d9c3fa5c1ed065fde653883e7013f043e23dc4b92acd7593525648964a817`; log `.tmp/stryker-run3.log`.
  - Counts: 3,108 mutants. Killed 2,780 · Survived 259 · NoCoverage 28 · Ignored 39 (all `Static mutant (and "ignoreStatic" was enabled)`) · RuntimeError 0 · CompileError 0 · Timeout 2 (Hit limit 2: `Hit limit reached (901/900)` and `(11001/11000)`; time-based 0).
  - Scores (`fullDenominatorScore(report, { enumerated })` from `stryker.config.gate.mjs`, register `.plan/mutation-equivalents.json` = `{"entries":[]}`, no confirmed timeouts): **standard 90.65** (2,782/3,069), **strict full-denominator 89.51** (2,782/3,108; missing 0, extra 0, equivalent 0). ≥ 80: yes.
- Check (instruction 2):
  - Source equality: every `files[*].source` (1: `packages/translate/src/model-run.ts`) and `testFiles[*].source` (128) compared with `git show 2f551e13:<path>` → 129 equal, 0 differ, 0 missing.
  - Enumeration: `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/model-run.ts --json > .tmp/enum-run3.json` at the same head (exit 0, dry run green; sha256 `5d6481c6ab74a6985c9a36b86b8f8bffb40f7cc03e3f3aac77d9d3dc7c58838b`) → 3,108 keys; report keys (`mutantKey`) 3,108; sets equal: true.
- Instruction 4 not triggered (strict 89.51 ≥ 80), so no `mutation-model-run-audit*` test files were added. The 259 survivors and 28 NoCoverage (incl. the dead `truncDiv`) stay as they are; the task scopes survivor kills to a run below 80.
- Gates:
  - `npx vitest run packages/translate` → exit 0, 148 files, 2,808 tests passed (load 24.9 at start).
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0, 644 tasks valid (4 warnings: stale tracker on a branch by design, pre-existing T-P3-17/T-P6-33 overlap).
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty. `git diff --stat main...HEAD` → only this task file.
  - No check-step input changes (no src, TSIR, corpus or Lean diff), so no check-step module run; no generator output can change.
  - Implementer mutations: none (no guard, branch, refusal or fallback added).
- Head note: the run is at 2f551e13; the commit adding this entry changes only this task file, so every report source and test file is also byte-equal at the branch head.
- `pnpm check` exits 0: deferred to §9 step 5 (or the §9.1 train).
- Open: none. Reviewer: cite the cold run's commit and both scores (re-run or confirm sources equal the head).

### 2026-12-10T22:45Z · wf44-rev-T-P2-113 · review → review (approved (train))
- §9 step 1: `git diff --stat main...HEAD` → only this task file; tracker diff (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md`) empty; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` empty. No src change, no regenerated artifact, no new test file (instruction 4 not triggered). Deviation "survivors not killed" accepted: the task's Deliverables and Instruction 4 scope new kill tests to a strict score below 80, and the independently recomputed strict score is 89.51. Not a §7 (a)/(b) diff, not an exit task: merge train applies.
- §9 step 2 (acceptance, not trusting the implementer's log; reviewer scripts in the private scratch dir):
  - Cold run cited: commit `2f551e134cb3dc8c53088b1aed82d446168e3001` (pre-rebase head; the rebase onto main @ 1497fc68 changed only plan files), report `.tmp/mutation-run3.json` sha256 `aa1d9c3fa5c1ed065fde653883e7013f043e23dc4b92acd7593525648964a817` (re-hashed). Log `.tmp/stryker-run3.log`: "Found 1 of 3614 file(s) to be mutated", 3,108 mutants instrumented, dry run green, no incremental line, exit file 0; `stryker.config.mjs` sets `incremental` only when `TSL_STRYKER_INCREMENTAL=1`. Not re-run: the sources were confirmed equal to the head instead (allowed by the acceptance line).
  - Re-scored with `fullDenominatorScore(report, { enumerated, register: .plan/mutation-equivalents.json entries (empty) })` from `stryker.config.gate.mjs`: **standard 90.65** (2,782/3,069), **strict 89.51** (2,782/3,108); Killed 2,780 · Survived 259 · NoCoverage 28 · Ignored 39 (all `Static mutant (and "ignoreStatic" was enabled)`) · RuntimeError 0 · CompileError 0 · Timeout 2 (Hit limit 2: `(901/900)`, `(11001/11000)`; time-based 0); missing 0, extra 0, equivalent 0. ≥ 80: yes.
  - Source equality: 1 `files` + 128 `testFiles` sources vs `git show <rev>:<path>` at 2f551e13, at the pre-rebase head c3c01d7f and at the rebased head 35f59eee → 129 equal, 0 differ, 0 missing each time.
  - Enumeration re-run independently at the rebased head: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/model-run.ts node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/model-run.ts --json > .tmp/rev-enum.json` → exit 0 (dry run green, 2,240 tests), sha256 `5d6481c6ab74a6985c9a36b86b8f8bffb40f7cc03e3f3aac77d9d3dc7c58838b`, byte-identical to the implementer's `.tmp/enum-run3.json`; 3,108 keys, equal to the report's `mutantKey` set.
  - `npx vitest run packages/translate` (rebased tree) → exit 0, 148 files, 2,808 tests passed.
- §9 step 3 (independent probes; no new implementation or tests to mutate, so the probes check that the report matches the code): mutants chosen by sha256("T-P2-113"+id), applied alone to `model-run.ts` and restored with `git checkout`:
  - #1460 (Killed) StringLiteral `"loop"` → `""` at 607:12 → `mutation-model-run-stmts.test.ts` fails 1 ("a labelled for…of left by a jump of a nested loop is a Loop.run…"), as the report's killedBy says.
  - #1959 (Killed) `case "eq": return strictEq(a, b)` → `case "eq":` at 931 → `mutation-model-run-numbers.test.ts` 12 failed.
  - #251 (Survived) `a.k === "frac"` → `true` at 180:8 → its 3 covering files (constant-initialiser-17, model-run, mutation-model-run-numbers) 243 passed: survives, agreeing with the report.
  - Worktree clean after the probes.
- §9 step 4 cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (4 warnings: stale tracker on a branch by design, pre-existing active-touch overlaps T-P0-61/T-P3-17/T-P6-33). No generator output and no check-step input can change (no src, TSIR, corpus or Lean diff), so no check-step module and no `--check` generator applies.
- §9 step 5 (train): rebased onto main @ 1497fc68 (head 35f59eee before this entry); R4: the task lists no regenerated artifact, nothing to regenerate; pre-merge gate = the translate suite + cheap gates above, all green. Load at entry: 35.85 30.81 29.66.
- `pnpm check` exits 0: left to the §9.1 merge train.
- Verdict: approved (train). baseline-only: n/a (no full run by the reviewer).
- train: ready

### 2026-12-10T23:11Z · wf44-train-2 (merge train, §9.1) · review → done
- Boarded train wf44-train-2 (T-P2-113, then T-P2-112), branch head 0cd10507 (based on 1497fc68); handoff ends with `train: ready` (verified). Stacked onto `main` 1a0e995f by cherry-pick: clean. R4: no carried task lists a regenerated artifact; no regeneration commit.
- full gate: train wf44-train-2, `pnpm check` on the stack top 3547a5c4 (over 1a0e995f) → exit 0, "run-check: all steps passed"; vitest 14853 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests only (load 4.80 at start). Counted baseline-only.
- `main` moved during the gate to 7993f0ba (T-P3-17: `packages/front`, `packages/tsir`, the corpus digest, the TSIR golden manifest, spec docs; no `packages/translate` change). No overlap with this train's package: stack rebased cleanly onto 7993f0ba; re-ran what those commits can affect (§9 step 3): check-steps 10-plan-lint, 60-typecheck-packages, 72-tsir-goldens, 74-corpus-lean, 77-regeneration → exit 0 each; `npx vitest run packages/tsir` 1939 passed, `packages/front` 7680 passed, `packages/translate` 2873 passed, `packages/cli` 862 passed (all exit 0).
- `pnpm check` exits 0 → ticked from this train gate (baseline-only).
