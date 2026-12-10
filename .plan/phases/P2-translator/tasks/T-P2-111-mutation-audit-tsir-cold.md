---
id: T-P2-111
title: "Cold re-run of the tsir package mutation area (T-P2-63) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: process
status: done
owner: wf41-impl-T-P2-111
claimed_at: 2026-12-03T17:19:10Z
size: S
priority: normal
depends_on: [T-P2-63, T-P2-95]
human_gate: null
touches:
  - "packages/tsir/test/mutation-audit-tsir*.test.ts"
  - "packages/tsir/test/fixtures/mutation-audit-tsir*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-111 — Cold re-run of the tsir package mutation area (T-P2-63)

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

The `@ts-lean/tsir` package (T-P2-63's area: the whole package) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-63's cited report (`.reports/tmp/stryker/tsir/mutation.json`, sha256 215548b1…6826, the reviewer's run on the tree rebased onto d3fa4486 after b85bba8a) was in a worktree that has since been removed, so its sources cannot be checked against their commit: **unverifiable**. From the handoff counts (Killed 6,642, Timeout 22 with no recorded split, Survived 673, NoCoverage 263, RuntimeError 164; 7,764 mutants) the strict full-denominator score is between **85.55** (every Timeout time-based) and **85.83** (every Timeout Hit-limit); Stryker's standard score was 87.68.

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-63 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-63's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/tsir/test/mutation-audit-tsir*.test.ts` (fixtures under `packages/tsir/test/fixtures/mutation-audit-tsir*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 33 to 35 min at concurrency 4 (T-P2-63's runs). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
2. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals the instrumenter's enumeration of the package at the head (T-P2-94's enumerator when it has landed; otherwise a `@stryker-mutator/instrumenter` pass over each file, as T-P2-76's reviewer and T-P2-107 did).
3. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
4. If the strict score is below 80, kill survivors and no-coverage mutants in the new files above (assert behaviour the spec or a model states, not the mutant's text; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 1 to 3 once at the new head.

## Acceptance criteria

- [x] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [x] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/tsir` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10).
- tsir runs without `ignoreStatic`, so no mutant is Ignored, and the run is a whole-package run (no `TSL_STRYKER_MUTATE`): no cut-spanning mutant can be missing.
- RuntimeError and CompileError mutants are in the denominator and undetected under T-P2-95's formula (detected / every enumerated mutant).
- The catalogue golden `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` belongs to T-P2-63's test files; do not edit it here (new files only).

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-63's area is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

### 2026-12-10T21:23Z · wf41-impl-T-P2-111 (continued by wf43-impl-T-P2-111-fix) · in-progress → review
- Did: continuation of the wf41 claim (owner and claimed_at unchanged). The wf41 run (`.tmp/stryker1.log`, 2026-12-03) was interrupted at 6,750/8,098 and is discarded. `main` has not moved since the claim (000069ec, which already holds T-P2-103, T-P2-95 and T-P2-96), so no rebase was needed. One fresh cold run at the branch head c0e7fe5147521fbfcfc49cda617a3aa6f8d31f97 (sources unchanged from main 000069ec; the branch diff is this task file only). Strict score 85.18 ≥ 80, so instruction 4 does not apply and no `mutation-audit-tsir*` test file or fixture was added (Deliverables: "only if the cold run is below 80").
- Acceptance:
  - cold run: `TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` (TSL_STRYKER_INCREMENTAL and TSL_STRYKER_MUTATE unset, no incremental.json, stale sandbox removed first; nohup, exit file), started 21:15:37 at load 1.39 with 0 other Stryker runs, `Done in 51 minutes and 34 seconds`, exit 0. Concurrency 4, timeoutMS 30,000. The 1-minute load during the run, sampled by the polls: 40.1, 27.2, 31.5, 32.4, 44.6, 26.0 (other agents' work).
  - report: `.tmp/tsir-cold-c0e7fe51.json` in the worktree (copy of `.reports/tmp/stryker/tsir/mutation.json`), sha256 dc5f50f7e2e37b05ca953f62f8f15df40c3af315b2e22173084bc78c829bdcb1.
  - scores (`fullDenominatorScore` of stryker.config.gate.mjs, enumeration given, register = `.plan/mutation-equivalents.json` entries `[]`, confirmedTimeouts `[]`): standard **87.05** (6,902/7,929), strict **85.18** (6,898/8,098).
  - counts: total 8,098; Killed 6,876; Survived 711; NoCoverage 316; Ignored 0; CompileError 0; RuntimeError 169; Timeout 26 = Hit limit reached 22 (detected) + time-based 4 (unconfirmed, counted undetected: flows.ts 689:9 ConditionalExpression, flows.ts 697:7 CallExpression, groups.ts 66:5 CallExpression, decls.ts 44:9 ConditionalExpression); missing 0; extra 0; equivalent 0. Strict stays ≥ 80 even with no time-based Timeout confirmed, so no D-15 Decision 9 re-confirmation was needed.
  - byte-equality vs `git show c0e7fe51:<path>`: `report.files` 28/28 equal, `testFiles` 30/30 equal (0 mismatches).
  - enumeration: `node scripts/mutation-enumerate.mjs --package tsir --json > .tmp/tsir-enum-c0e7fe51.json` at c0e7fe51, exit 0 (dry run green, 1,915 tests), sha256 03b6fa80230245b042dbc4cf83fc45f0bf12538886d8aa6094ec4544558b4d4f; 8,098 keys, report 8,098 keys, missing 0, extra 0: **the mutant set equals the enumeration**. (The instrumenter reports 31 files to mutate; 28 carry mutants, both in the plan and the report.)
  - `npx vitest run packages/tsir` exit 0: 31 files, 1,919 tests passed.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0 (empty).
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (644 tasks valid, 4 warnings: stale trackers on a branch, by design). No check-step input changes (the diff is a plan task file only), so no 7x step applies.
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
- Tree: run head c0e7fe51 tree e91ec0f24831a900bcd100d6fcd9a9e615fd17c0; base main 000069ec.
- Baseline-only: n/a (no full check run by the implementer, §7).
- Probes: none (no guard, branch, refusal or fallback added: no source or test change).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: worktree `.tmp/tsir-cold-c0e7fe51.json`, `.tmp/tsir-enum-c0e7fe51.json`, `.tmp/stryker2.log`, `.tmp/run2.head` (gitignored scratch; acceptance evidence only per D-15 Decision 1, not an attestation).
- Deviations: 1. The relayed orchestrator text said "kill survivors"; the task's Deliverables and instruction 4 add tests only when the strict score is below 80, and it is 85.18, so none were added (the task file wins, PROTOCOL preamble). 2. The run's sampled load (26 to 45) was above 24 for much of the run; the run started under the guard (load 1.39, 0 Stryker runs). Load can only turn Killed into time-based Timeout, which this score already counts undetected.
- Open: none. Largest undetected pools for a later attestation (T-P2-101): value.ts 394/1,958, builtins/forms.ts 197/1,625, flows.ts 179/863, schema.ts 97/623.
- Next: reviewer: confirm the head's `packages/tsir`, stryker configs and lockfile equal c0e7fe51's (this commit changes only this task file), or re-run cold; tick the reviewer line and run §9 step 5.

### 2026-12-10T22:35Z · wf43-rev-T-P2-111 · review → review (approved (train))
- Verdict: **approved (train)**. Independent of the implementer's log; every check below re-run by the reviewer.
- §9 step 1: `git diff --name-only main...HEAD` → only this task file (inside touches: no `mutation-audit-tsir*` file was needed); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation 1 (no tests added) is correct: Deliverables and instruction 4 add tests only below 80. Deviation 2 (load 26 to 45 during the run) accepted: the 4 time-based Timeouts are already counted undetected, and no Killed mutant has a timeout statusReason (`Killed` with /timed out|timeout/ in statusReason: 0), so load produced no spurious kill.
- Rebase: onto main 3543e53b, clean; new head 15ca81dc (cold-run commit c0e7fe51 rebased as 51adb96d). `git diff --stat c0e7fe51 HEAD -- packages/tsir 'stryker.config*' pnpm-lock.yaml package.json vitest.config.ts .plan/mutation-equivalents.json scripts/mutation-enumerate.mjs` → empty; the only non-plan changes main brought in are 3 `packages/translate/test` files, outside the tsir run (all 30 report testFiles are under packages/tsir). So the cold run at c0e7fe51 is a run of the head's sources.
- Acceptance (re-run):
  - cold run: confirmed, not re-run. `.tmp/stryker2.log` shows no incremental mention (0 matches), `Done in 51 minutes and 34 seconds`, exit file 0, run head c0e7fe5147521fbfcfc49cda617a3aa6f8d31f97; `stryker.config.mjs` enables incremental only for `TSL_STRYKER_INCREMENTAL=1`; `.reports/tmp/stryker/tsir/` holds only mutation.json. Report `.tmp/tsir-cold-c0e7fe51.json` sha256 dc5f50f7e2e37b05ca953f62f8f15df40c3af315b2e22173084bc78c829bdcb1 (= `.reports/tmp/stryker/tsir/mutation.json`).
  - scores, recomputed by a reviewer script calling `fullDenominatorScore` with the reviewer's own enumeration and the register read from git (`entries: []`), no confirmed timeouts: standard **87.05** (6,902/7,929), strict **85.18** (6,898/8,098) ≥ 80. Counts Killed 6,876, Survived 711, NoCoverage 316, Ignored 0, CompileError 0, RuntimeError 169, Timeout 26 = 22 Hit-limit + 4 time-based (flows.ts 689:9, flows.ts 697:7, groups.ts 66:5, decls.ts 44:9); missing 0, extra 0, equivalent 0.
  - byte-equality: 28/28 `files` and 30/30 `testFiles` sources equal `git show c0e7fe51:<path>` and `git show HEAD:<path>` (rebased head 15ca81dc), 0 mismatches.
  - enumeration: reviewer re-ran `node scripts/mutation-enumerate.mjs --package tsir --json` at 15ca81dc (exit 0; load 23.62 at start), 8,098 keys; report vs enumeration missing 0, extra 0. (File sha256 833eede8… differs from the implementer's 03b6fa80… but the key set is identical.)
  - `npx vitest run packages/tsir` → 31 files, 1,919 passed.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0.
- §9 step 3 probes: no implementation or test changed, so nothing to mutate; independent probes are the re-score, the re-enumeration and the byte-equality above.
- Cheap gates / pre-merge gate (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (645 tasks valid, 4 warnings: stale trackers on a branch and a T-P3-17/T-P6-33 overlap, not this task). No package or check-step input touched, so the pre-review gate is the tsir suite above.
- Regenerated artifacts (R4): none listed, none changed.
- Full gate: not run by the reviewer (merge train §9.1; not a §7 (a)/(b) diff, not an exit task, priority normal). `pnpm check` line left for the train.
- Baseline-only: n/a (no full check run here).
train: ready

### 2026-12-10T22:33Z · wf43-impl-T-P2-111 · in-progress → review
- Findings (merge train wf43-train-2, changes requested):
  - [x] reboard: the prefix main 1a0e995f + T-P2-111 passed step 53, but no full gate ran on exactly that prefix, so it was not merged. Fixed by rebasing onto the current `main` so the next train boards it at its tip; no code or test change was needed (the bounce names no defect in the branch).
- Did: `git rebase main` onto 1a0e995f (clean, 3 commits replayed: c54506e3, d6442b9c, b9387e22), then this status flip and entry. The branch diff is still this task file only.
- Acceptance (re-run on the rebased tree):
  - run inputs unchanged since the cold run: `git diff --stat c0e7fe51 HEAD -- packages/tsir 'stryker.config*' pnpm-lock.yaml package.json vitest.config.ts .plan/mutation-equivalents.json scripts/mutation-enumerate.mjs` → empty. The 36 commits main gained since 3543e53b touch packages/translate, packages/cli, scripts (census, check-regeneration), tests/census-generality.test.ts and plan files, none an input of the tsir run.
  - byte-equality vs the new head: report `.tmp/tsir-cold-c0e7fe51.json` (sha256 dc5f50f7e2e37b05ca953f62f8f15df40c3af315b2e22173084bc78c829bdcb1, unchanged) `files` 28/28 and `testFiles` 30/30 equal `git show HEAD:<path>`, 0 mismatches. So the cold run (strict 85.18, standard 87.05) remains a run of the head's sources.
  - `npx vitest run packages/tsir` → exit 0, 31 files, 1,919 passed (load 5.45).
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0.
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (645 tasks valid, 4 warnings: stale tracker on a branch by design, and spec/README.md overlaps among T-P0-61/T-P3-17/T-PS-25, not this task).
  - `pnpm check` exits 0: deferred to §9 step 5 / merge train §9.1.
- Probes: none (no guard, branch, refusal or fallback added).
- Regenerated artifacts: none listed, none changed.
- Flakes: none.
- Next: reviewer: repeat §9 steps 1 to 4 on the rebased head (diff is this file only), pre-merge gate, then `train: ready` for the next train.

### 2026-12-10T22:33Z · wf43-rev-T-P2-111 · review → review (approved (train))
- Verdict: **approved (train)** for the rebased head d882a423 on main 1a0e995f (re-review after train wf43-train-2's reboard bounce). Independent of the implementer's log; every check below re-run by the reviewer.
- Finding check: [x] reboard. `git merge-base HEAD main` = `git rev-parse main` = 1a0e995f, so the branch sits at main's tip; no code or test change was needed, and none was made.
- §9 step 1: `git diff --name-only main...HEAD` → only this task file (inside touches); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations: none claimed; the "no new Stryker run" choice is accepted because the run's inputs are unchanged (below).
- Acceptance (re-run on d882a423):
  - run inputs: `git diff --stat c0e7fe51 HEAD -- packages/tsir 'stryker.config*' pnpm-lock.yaml package.json vitest.config.ts .plan/mutation-equivalents.json scripts/mutation-enumerate.mjs` → empty. Cold-run log `.tmp/stryker2.log`: 0 "incremental" matches, `Done in 51 minutes and 34 seconds`, `.tmp/stryker2.exit` = 0. Report `.tmp/tsir-cold-c0e7fe51.json` sha256 dc5f50f7e2e37b05ca953f62f8f15df40c3af315b2e22173084bc78c829bdcb1.
  - cold run commit c0e7fe51 and both scores, recomputed by the reviewer's script (`fullDenominatorScore`, reviewer enumeration of 8,098 keys, register from `git show HEAD:.plan/mutation-equivalents.json` = []): standard **87.05** (6,902/7,929), strict **85.18** (6,898/8,098) ≥ 80; Killed 6,876, Survived 711, NoCoverage 316, Ignored 0, CompileError 0, RuntimeError 169, Timeout 26 = 22 Hit-limit + 4 time-based (flows.ts 689:9, flows.ts 697:7, groups.ts 66:5, decls.ts 44:9); missing 0, extra 0, equivalent 0.
  - byte-equality against `git show HEAD:<path>` (d882a423): `files` 28/28 and `testFiles` 30/30 equal, 0 mismatches.
  - `npx vitest run packages/tsir` → 31 files, 1,919 passed (load 6.09).
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0.
- §9 step 3 probes: no implementation or test changed, so nothing to mutate. The independent probes are the re-score and the byte-equality check above.
- Cheap gates / pre-merge gate (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (645 tasks valid, 4 warnings: a stale tracker on a branch, by design, and spec/README.md overlaps among T-P0-61, T-P3-17 and T-PS-25, which are not this task). No package source or check-step input touched.
- Regenerated artifacts (R4): none listed, none changed.
- Full gate: left to the next train (§9.1). Not a §7 (a)/(b) diff, not an exit task, priority normal. The `pnpm check` line stays unticked for the train.
- Baseline-only: n/a (no full check run here).
train: ready

### 2026-12-11T00:50Z · wf43-train-3 · review → done
- Merge train §9.1 wf43-train-3 (carried T-P2-111, T-P0-61 in that order; stacked by cherry-pick on main 0f368d9b; R4: no carried task lists a D-11 regenerated artifact, nothing regenerated).
- full gate: train wf43-train-3, `pnpm check` on the stack top 8dc6f6c7 → exit 0, "run-check: all steps passed"; vitest 440 files passed, 14984 tests passed, 3 failed = the 3 known-baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); load at start 4.27, peak 1-min about 32 during the run. `main` did not move during the gate.
- The `pnpm check` exits 0 acceptance line is ticked from that run. Status done; merged --ff-only by the train.
