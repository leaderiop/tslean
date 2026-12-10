---
id: T-P2-112
title: "Cold re-run of the type-decls.ts mutation area (T-P2-65) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: translate
status: done
owner: wf40-impl-T-P2-112
claimed_at: 2026-12-03T06:52:02Z
size: S
priority: normal
depends_on: [T-P2-65, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-type-decls-audit*.test.ts"
  - "packages/translate/test/fixtures/mutation-type-decls-audit*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-112 — Cold re-run of the type-decls.ts mutation area (T-P2-65)

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

`packages/translate/src/type-decls.ts` (T-P2-65's first translate file) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-65's report copy (`.tmp/p2-65/type-decls-mutation.json`, run at 022a1f48) and its reviewer's re-run were in worktrees that have since been removed: **unverifiable**. From the handoff counts (Killed 224, Timeout 0, Survived 39, NoCoverage 12; 275 mutants; the run predates `ignoreStatic`, so none was Ignored) the strict full-denominator score is **81.45**, equal to the standard score, with 1.45 points of margin.

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-65 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-65's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/translate/test/mutation-type-decls-audit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-type-decls-audit*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 4 min (T-P2-65's runs; the translate dry run is longer today). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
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
- Since T-P2-70 translate runs with `ignoreStatic`, so a cold run now reports only-static mutants as Ignored, and they count as undetected: the strict score can fall below the 2026-12-01 figure without any test change. If 80 is then unreachable under the iterate profile, stop and report (§10).

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-65's area is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

### 2026-12-10T21:20Z · wf40-impl-T-P2-112 (continued by wf44-impl-T-P2-112) · in-progress → review
- Continuation of the wf40 claim (owner and claimed_at unchanged). Rebased onto `main` 000069ec (two branch commits replayed cleanly). The branch adds one in-process test file, `packages/translate/test/mutation-type-decls-audit.test.ts` (18 tests, spawns no process), stating the emitter's rules through `translate()`; no `src`, config or fixture change.
- Why the tests were needed: the first cold run at b48da412 (the claim head, before the new file; `.tmp/mutation-b48da412.json`, 87 min under load) scored standard 80.65, **strict 75.27** (Killed 210, Timeout 15 all time-based and unconfirmed, Survived 43, NoCoverage 11; 279 mutants) — below 80.
- Kill check (instruction 4, by the previous session): 69 survivor/no-coverage/timeout mutants applied one at a time to `src/type-decls.ts` with the new file, source restored after each: 51 killed, 18 not (`.tmp/own-mutations-both.txt`).
- **Cold acceptance run** at head `7a2b3da0ef71755b48f743c844fab8f7968d877e`: `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts npx stryker run stryker.config.mjs`, `TSL_STRYKER_INCREMENTAL` unset, no `incremental.json`, detached; 17 min 56 s, exit 0, started at load 4.3 with 2 other Stryker runs on the machine (§14 cap respected). Report `.tmp/type-decls-mutation-7a2b3da0ef71755b48f743c844fab8f7968d877e.json` (worktree), sha256 `3127c6140ccf335b4af9cd2795e6f829ec7e74451fe6367f7afa9444746a0329`.
  - standard **93.55**, strict full-denominator **93.55** (`fullDenominatorScore(report, { enumerated: plan })`: detected 261 / 279).
  - Killed 261, Survived 15, NoCoverage 3, Ignored 0 (`ignoreStatic` is on; the file has no only-static mutant), RuntimeError 0, CompileError 0, Timeout 0 (Hit-limit 0, time-based 0), missing 0, extra 0, equivalent 0 (no register entry used).
  - Remaining undetected (not needed for ≥ 80): NoCoverage 63:44, 107:45, 162:30; Survived 63:9, 107:21, 107:97, 146:15, 153:36, 155:57, 160:80, 161:18, 168:11, 197:5, 213:10, 217:5, 217:10, 217:24, 217:55.
- Byte-equality: every `report.files` source (1) and `testFiles` entry (128) equals `git show 7a2b3da0ef71755b48f743c844fab8f7968d877e:<path>`: 129 equal, 0 mismatches.
- Enumeration: `node scripts/mutation-enumerate.mjs --package translate --mutate packages/translate/src/type-decls.ts --json` at `7a2b3da0ef71755b48f743c844fab8f7968d877e` (T-P2-94, dry run green, 2231 tests) → `.tmp/enum-7a2b3da0ef71755b48f743c844fab8f7968d877e.json` (sha256 `cc7141a5056805af57973f190f7db9309dfb71b516c4716bf655898aee8cb2ac`): 279 keys; report keys 279; only in enumeration 0, only in report 0 (sets equal).
- Pre-review gate and cheap gates (at `7a2b3da0ef71755b48f743c844fab8f7968d877e`):
  - `npx vitest run packages/translate` → exit 0, 149 files, 2826 tests passed (a run of the previous session at 18:34 failed in `tuples.test.ts`/`oracle.test.ts` with `no such file .../Fixpoint.olean`: a broken `.lake` copy; re-copied from the primary checkout, then green).
  - `npx vitest run packages/translate/test/mutation-type-decls-audit.test.ts` → 18 passed.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (644 tasks valid; warnings only: stale trackers on a branch by design, V9 overlaps of other tasks).
  - Check-steps: none applies (test-only diff: no refusal code, TSIR, translator output or Lean change). No generator output can change.
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty; `git diff --stat main...HEAD` → the task file and the new test file only (inside `touches`).
- Implementer mutations: the diff adds no guard, branch, refusal or fallback (tests only); the kill check above is the mutation evidence.
- `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1).
- Open: the reviewer cites the cold run's commit and both scores (acceptance 3).

### 2026-12-10T22:40Z · wf44-rev-T-P2-112 · review → review (approved (train))
- §9 step 1: diff `main...HEAD` = the task file and `packages/translate/test/mutation-type-decls-audit.test.ts` only (inside `touches`); `git diff main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md 'stryker.config.*' 'packages/*/src'` → empty. Test-only diff: not a §7 exception (a)/(b), not an exit task, priority normal → merge train. The new file imports only `translate()` and spawns no process (no SPAWNING_TESTS entry needed; `npx vitest run tests/vitest-projects.test.ts` → 7 passed). Deviations judged: the `.lake` re-copy changes no tracked file (accepted); the `pgrep` wrapper over-count makes the §14 count conservative only when it reads higher, and the implementer reports 2 real runs (accepted, not re-verifiable now).
- Acceptance 1/2/3 (reviewer cites the cold run, by confirmation, not re-run): the report `/home/yopu/Project/Perso/tsl-T-P2-112/.tmp/type-decls-mutation-7a2b3da0ef71755b48f743c844fab8f7968d877e.json` has sha256 `3127c6140ccf335b4af9cd2795e6f829ec7e74451fe6367f7afa9444746a0329` (re-hashed). Re-scored by me with `fullDenominatorScore(report, { enumerated: plan })` from `stryker.config.gate.mjs`: cold run at `7a2b3da0ef71755b48f743c844fab8f7968d877e`, **standard 93.55, strict 93.55** (detected 261 / 279; Killed 261, Survived 15, NoCoverage 3, Ignored 0, CompileError 0, RuntimeError 0, Timeout 0 (hit-limit 0, time-based 0), missing 0, extra 0, equivalent 0). Byte-equality vs `git show 7a2b3da0…:<path>`: 1 source + 128 test files, 129 equal, 0 mismatches. Mutant set: an independent `@stryker-mutator/instrumenter@10.1.1` pass over `packages/translate/src/type-decls.ts` (not the implementer's enumeration file) → 279 keys, equal to the report's 279 (0 only-instrumenter, 0 only-report).
- After the rebase onto `main` 3543e53b (T-BLT-37 and T-P2-106 landed by train wf43-train-1): `packages/translate/src/type-decls.ts` is byte-equal to the report's source at the new head; 127 of 128 report test files are byte-equal, and `git diff --numstat 7a2b3da0 HEAD -- packages/` shows only additions (T-BLT-37: `expr.test.ts` +10/-0, `nested-option.test.ts` +13/-0, fixture `nested-option/gaps/input.ts` +12/-0). Added tests can only add kills, so the strict score at the rebased head is ≥ 93.55; I did not re-run Stryker.
- Acceptance 4: `npx vitest run packages/translate` on the rebased tree → exit 0, 149 files, 2827 tests passed (also green before the rebase: 2826 passed). Acceptance 5: the `stryker.config.*`/`packages/*/src` diff is empty (above).
- §9 step 3, independent probes (my own list, each applied alone to the source or the new test, `npx vitest run packages/translate/test/mutation-type-decls-audit.test.ts`, then restored; worktree clean afterwards):
  - P2 enum `join(" | ")` → `join(", ")` → killed (enum doc comment); P3 `reachesAlias` self-ref `return true` → `false` → killed (3 E503 tests); P4 tuple `some` → `every` → killed; P5 lib `some` → `every` → killed (library second argument); P6 mutual union site → 0 → killed; P7 a recursive group's outer dependencies not visited → killed (dependency order); P8 single recursive record forced into `mutual` → killed (3 tests); P10 group aliases not emitted after the group → killed (3 tests).
  - P9 `fn` parameters dropped from `reachesAlias` → survives the new file, killed by the existing `alias-groups.test.ts` ("through the fn parameter (second)").
  - P1 `derive &&` → `true &&` in `structureLines` → survives; equivalent on every reachable input: a recursive group's record fields always reach the group, and `derivable` (`shapes.ts`) returns false on a recursive reference or a map/fn/lib type, so no deriving line can appear.
  - New-test mutations: T1 the through-record cases expecting `refused` → killed (4 tests); T2 the E503 `opaque … : Type` expectation → `Prop` → killed (3 tests).
- §9 step 4 and pre-merge gate on the rebased tree (`main` 3543e53b + 3 branch commits): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings only); `npx vitest run packages/translate` → green (above). Check-steps: none applies (test-only diff). R4: the task lists no regenerated artifact.
- `pnpm check` exits 0: left to the merge train (§9.1); baseline-only: n/a until the train gate runs.
- Verdict: **approved (train)**.

train: ready

### 2026-12-10T23:11Z · wf44-train-2 (merge train, §9.1) · review → done
- Boarded train wf44-train-2 (T-P2-113, then T-P2-112), branch head e651d737 (based on 3543e53b); handoff ends with `train: ready` (verified). Stacked onto `main` 1a0e995f on top of T-P2-113 by cherry-pick: clean. R4: no carried task lists a regenerated artifact; no regeneration commit.
- full gate: train wf44-train-2, `pnpm check` on the stack top 3547a5c4 (over 1a0e995f) → exit 0, "run-check: all steps passed"; vitest 14853 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` baseline tests only (load 4.80 at start). Counted baseline-only.
- `main` moved during the gate to 7993f0ba (T-P3-17: `packages/front`, `packages/tsir`, the corpus digest, the TSIR golden manifest, spec docs; no `packages/translate` change). No overlap with this train's package: stack rebased cleanly onto 7993f0ba; re-ran what those commits can affect (§9 step 3): check-steps 10-plan-lint, 60-typecheck-packages, 72-tsir-goldens, 74-corpus-lean, 77-regeneration → exit 0 each; `npx vitest run packages/tsir` 1939 passed, `packages/front` 7680 passed, `packages/translate` 2873 passed, `packages/cli` 862 passed (all exit 0).
- `pnpm check` exits 0 → ticked from this train gate (baseline-only).
