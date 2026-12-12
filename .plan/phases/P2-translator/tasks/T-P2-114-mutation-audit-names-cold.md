---
id: T-P2-114
title: "Cold re-run of the names mutation area (T-P2-75) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: translate
status: done
owner: wf49-impl-T-P2-114
claimed_at: 2026-12-12T07:05:17Z
size: M
priority: normal
depends_on: [T-P2-75, T-P2-95, T-P2-100]
human_gate: null
touches:
  - "packages/translate/test/mutation-names-audit*.test.ts"
  - "packages/translate/test/fixtures/mutation-names-audit*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-114 — Cold re-run of the names mutation area (T-P2-75)

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

The names area (T-P2-75): `sourcemap.ts`, `names.ts`, `lean-names.ts`, `scoped-names.ts`, `lean-tokens.ts`, `leandoc.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-75's cited report (the reviewer's non-incremental run, `.tmp/rev-mutation.json` in the reviewer's worktree, at 25c13660) was in a worktree that has since been removed: **unverifiable**. It is also **below 80**: from the handoff counts (Killed 1,204, Timeout 35 with no recorded split, Survived 47, NoCoverage 8, Ignored 280; 1,574 mutants) the strict full-denominator score is between **76.49** (every Timeout time-based) and **78.72** (every Timeout Hit-limit, D-15's figure); the standard score was 95.75. 280 mutants are only-static (all 224 of `lean-tokens.ts`), so under the iterate profile (`ignoreStatic`) the strict score is at most 82.21 even with every other mutant detected.

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-75 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-75's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/translate/test/mutation-names-audit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-names-audit*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/sourcemap.ts,packages/translate/src/names.ts,packages/translate/src/lean-names.ts,packages/translate/src/scoped-names.ts,packages/translate/src/lean-tokens.ts,packages/translate/src/leandoc.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 48 min at concurrency 8 (T-P2-75's cold run 1), 84 min under load. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
2. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals the instrumenter's enumeration of the area's files at the head (T-P2-94's enumerator when it has landed; otherwise a `@stryker-mutator/instrumenter` pass over each file, as T-P2-76's reviewer and T-P2-107 did).
3. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
4. If the strict score is below 80, kill survivors and no-coverage mutants in the new files above (assert behaviour the spec or a model states, not the mutant's text; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 1 to 3 once at the new head.

## Acceptance criteria

- [x] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [x] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [x] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (merge train wf49-train-1, §9.1: exit 0, baseline-only)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10).
- Depends on T-P2-100 (audit profile): the 280 only-static mutants are measured only by its Phase B; under the iterate profile the area needs 1,260 of its 1,294 other mutants detected (97.4 %). Use the audit profile narrowed to the area for the final run if T-P2-100 provides it; otherwise stop and report (§10). Never lower the threshold and never drop `lean-tokens.ts` from the scope (D-15 Rejected).
- T-P2-75's handoff lists 62 undetected mutants it considers equivalent; none is registered, so all count as undetected unless T-P2-109's register holds them.

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-75's area is below 80, unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

### 2026-12-12T08:25Z · wf49-impl-T-P2-114 · in-progress → review
- Did: one new in-process test file and its fixture, inside `touches`, no `src/` or Stryker-config change, no process spawned:
  - `packages/translate/test/fixtures/mutation-names-audit/lean-token-table.json`: the pinned toolchain's **whole** token table (504 tokens, `Lean.Parser.getTokenTable … findPrefix ""`, sorted by UTF-16 units), dumped from lean 4.34.0 in exactly the environment of `scripts/gen-lean-tokens.mjs` `dump()` (corpus header, `open TsLean`). Its identifier-spelled subset equals the 223 strings of `lean-tokens.ts` (checked). It is a model independent of `src/lean-tokens.ts`.
  - `packages/translate/test/mutation-names-audit-tokens.test.ts` (4 tests): the table is whole (504, sorted, unique, keywords and symbols); every token needs escaping and is spelled `«…»` (names.ts `isPlainLeanIdent`: a token of the toolchain is never a plain identifier); an identifier-spelled token is quoted as itself; exact membership (one character off → plain).
- Deviation (instruction order, for the reviewer): the test was written **before** the first run, not after it (instruction 4). Evidence that the area could not pass without it: T-P2-99's committed pilot (`.reports/tsl/mutation-pilot/README.md`, Phase B of `lean-tokens.ts`) measured 215 of its 224 only-static mutants surviving the whole in-process suite, because every existing test iterates the imported (mutated) `LEAN_IDENT_TOKENS`; with T-P2-75's counts that put the audit-profile strict score at or below the 80 line. Writing the kill first spent one cold A+B cycle instead of two on the shared machine (§14). The final run below is still a single cold measurement at one head, as D-15 Decision 1 requires.
- Profile (task Pitfall "use the audit profile narrowed to the area if T-P2-100 provides it"): T-P2-100's `auditRuns` is full-package only, but its profile table is selected by `TSL_STRYKER_PROFILE`/`TSL_STRYKER_PHASE` in `stryker.config.mjs`, which composes with `TSL_STRYKER_MUTATE`. I used that: **Phase A** = the instruction-1 run under `audit`/`A` (same `ignoreStatic` as iterate); **Phase B** = a cold narrowed run under `audit`/`B` (`ignoreStatic` off, full reload) whose mutate scope covers every Phase A only-static mutant (`lean-tokens.ts` whole, plus line ranges around the 56 others). Both cold, non-incremental (no `TSL_STRYKER_INCREMENTAL`, no `incremental.json` in the fresh worktree), at the same head. Not run: Phase C (hybrid re-confirmation): `.reports/tsl/mutation-audit/README.md` assigns it to the package attestation (T-P2-69), not to an area audit; B's ranges did re-run 177 non-target mutants with full activation and none of their Phase A detections reversed (merge rule below). I did not stop under §10: the narrowed A+B measures everything the Pitfall names, and the merge is conservative. Reviewer to judge.
- Acceptance:
  - Head of both runs: **da8689c5b96d55f333b792229932ea7d30711935** (branch head before this handoff commit, which changes only this task file; no report source or test file).
  - Phase A command: `TSL_STRYKER_PROFILE=audit TSL_STRYKER_PHASE=A TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/sourcemap.ts,packages/translate/src/names.ts,packages/translate/src/lean-names.ts,packages/translate/src/scoped-names.ts,packages/translate/src/lean-tokens.ts,packages/translate/src/leandoc.ts npx stryker run stryker.config.mjs` → exit 0, 40 min 12 s, load 1-min 11–50. 1580 mutants: Killed 1231, Survived 48, NoCoverage 8, Timeout 13 (Hit limit 5: lean-names 278:61, 278:66, 294:47; names 55:7; scoped-names 93:38 · time-based 8: lean-names 459:9, 461:7; names 34:7, 34:16, 36:7; scoped-names 83:69, 92:9; sourcemap 178:50), Ignored 280 (all `Static mutant (and "ignoreStatic" was enabled)`: lean-tokens 224, lean-names 37, leandoc 12, names 5, scoped-names 1, sourcemap 1), RuntimeError 0. Standard 95.69, strict 78.23. Report `.tmp/phaseA-report.json` in `../tsl-T-P2-114`, sha256 `0b05eb9fd230f59715177c0949f49e9f20cd368be336d6b8b7c7dc3bd83eef17`.
  - Phase B command: `TSL_STRYKER_PROFILE=audit TSL_STRYKER_PHASE=B TSL_STRYKER_CONCURRENCY=8 TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/lean-tokens.ts,packages/translate/src/lean-names.ts:67-77,packages/translate/src/lean-names.ts:146-167,packages/translate/src/names.ts:20-26,packages/translate/src/scoped-names.ts:153-153,packages/translate/src/sourcemap.ts:81-81,packages/translate/src/leandoc.ts:109-120 npx stryker run stryker.config.mjs` → exit 0, 21 min 55 s, load 17–27. 457 mutants: Killed 456, Survived 1 (`lean-tokens.ts:12:3 "_"` → `""`: equivalent, `isPlainLeanIdent` tests `name === "_"` first; unregistered, so counted undetected), Ignored 0. All 280 Phase A only-static mutants present (0 missing). 222 of the `lean-tokens.ts` kills are by the new test. Report `.tmp/phaseB-report.json`, sha256 `78f6c4ca8b7a67f977e575235e9f47165de0a48446f4003a5cdd881ea57f876e`.
  - Merge (A, then B by mutant key): the 280 targets take B's result; a non-target in B's ranges keeps A's result unless A detected it and B did not (then B's, undetected: 0 such). `fullDenominatorScore(merged, { enumerated })`, register empty (`.plan/mutation-equivalents.json` has 0 entries), no timeout confirmed: **standard 96.39, strict 95.89** (detected 1510 Killed + 5 Hit limit = 1515 / 1580). Counts: Killed 1510, Survived 49, NoCoverage 8, Ignored 0, RuntimeError 0, CompileError 0, Timeout 13 (Hit limit 5, time-based 8 unconfirmed = undetected), missing 0, extra 0. Even with the time-based 8 as undetected, ≥ 80 by 251 mutants. Script: my scratch `score-T-P2-114.mjs` (`mergeReports`-equivalent by `mutantKey`, `fullDenominatorScore` from `stryker.config.gate.mjs`).
  - Sources: Phase A 167 of 167 (6 `files` + 161 `testFiles`) and Phase B 167 of 167 byte-equal to `git show da8689c5:<path>`; 0 differ.
  - Enumeration: `node scripts/mutation-enumerate.mjs --package translate --mutate <the six files> --json` at da8689c5 → exit 0, 1580 keys (`.tmp/enumeration.json`, sha256 `77d64bc92cf66b6103b17690173189d33a76a900ecbbe50a09f3f51077a6d4f0`); Phase A's key set **equals** it; B's 457 keys are all in it.
  - `npx vitest run packages/translate` → exit 0, 169 files, 3154 passed (load 8.4).
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 lines.
  - `pnpm check` exits 0 → deferred to §9 step 5 / the merge train (tests only, no §7 exception).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 656 tasks valid (warnings: a stale tracker, by design on a branch; the T-P0-74/T-P5-09 overlap, not mine); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed (the new file spawns nothing, so no `SPAWNING_TESTS` entry). No generator or check-step input changes (tests only).
- Implementer mutations: the diff adds no guard, branch or fallback (a test and a fixture). The kills were checked by hand (each applied alone to `lean-tokens.ts`, `npx vitest run packages/translate/test/mutation-names-audit-tokens.test.ts`, restored): `"then"` → `""` killed (2 failed); `"Prop"` → `""` killed; `"assert!"` → `""` killed; `new Set([...])` → `new Set([])` killed; `"_"` → `""` survives (equivalent, above). `git diff packages/translate/src` empty after.
- Diff: `git diff --stat main...HEAD` → 3 files (the task file, the test, the fixture), all inside `touches`; trackers untouched.
- Regenerated artifacts: none. Flakes: none. Baseline-only: n/a (no full run).
- Remaining undetected (65): T-P2-75's handoff analysis still applies (all in its list); none is registered, none adjusts the score.
- Next: reviewer §9 (train). Re-running: Phase A ≈ 40 min, Phase B ≈ 22 min at concurrency 8, or confirm the sources equal the head's (the handoff commit changes only this file).

### 2026-12-12T08:35Z · wf49-rev-T-P2-114 · review → review (approved (train))
- Verdict: **approved (train)**. §9 steps 1–4 and the step 5 pre-merge gate, on the tree rebased onto main e321fb78 (rebased head 64c2a61c; main's new commits touch no `packages/translate` file and no Stryker config).
- Step 1 (diff): 3 files (task file, `mutation-names-audit-tokens.test.ts`, its fixture), all inside `touches`; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → 0 lines; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The test is in-process, spawns nothing, asserts a model (the toolchain table), not mutant text.
- Step 2 (acceptance, re-checked, not re-run: the acceptance allows "confirming its sources equal the head's"):
  - Cold run commit **da8689c5**; report sha256s reproduce (Phase A `0b05eb9f…ef17`, Phase B `78f6c4ca…876e`).
  - Sources: my own script compared every `files`/`testFiles` source of both reports with `git show <commit>:<path>`: 167/167 equal for A and for B at da8689c5, and again 167/167 at the rebased head 64c2a61c.
  - Enumeration: my own `node scripts/mutation-enumerate.mjs --package translate --mutate <the six files> --json` at the rebased head → exit 0, **1580 keys, equal** to the implementer's enumeration and to Phase A's key set; all 280 only-static (Phase B) targets present in the B report, 0 missing.
  - Scores recomputed independently with `fullDenominatorScore` and `mergeReports` (scripts/mutation-ledger.mjs), register `.plan/mutation-equivalents.json` 0 entries: Phase A alone standard 95.69, strict 78.23 (K 1231, S 48, NC 8, T 13 = 5 hit-limit + 8 time-based, I 280, RE 0). Merged A+B (B for its 280 targets, or B everywhere: same result) **standard 96.39, strict 95.89** (1515/1580; K 1510, S 49, NC 8, T 13 (5 · 8 unconfirmed), I 0, missing 0, extra 0). Matches the implementer.
  - `npx vitest run packages/translate` → 169 files, 3154 passed (load 16.9/24.4/20.9).
  - Fixture provenance: an independent re-dump (`lake env lean` of the `gen-lean-tokens.mjs` `dump()` program, lean 4.34.0) → 504 tokens, sorted, **byte-identical** to `lean-token-table.json`; `node scripts/gen-lean-tokens.mjs --check` → committed table matches the toolchain.
- Deviations judged:
  1. Test written before the first run: accepted. Phase A (iterate) at the final head is 78.23 < 80 regardless (it ignores the 280 only-static mutants), so instruction 4's condition holds at the measured head, and the final evidence is one cold A+B at one head.
  2. Narrowed audit profile, Phase C not run: accepted, with the residual stated. The task's acceptance formula (instruction 3, D-15 Decision 1 for work units) counts Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeouts as undetected; it does not require Phase C, and the goal says this is progress evidence; the claim comes from the T-P2-69 attestation, which runs Phase C. Measured residual: `auditTargets(A).C` = 825 hybrid Killed/Timeout mutants; 136 were re-run under full activation by Phase B's ranges and all 136 stayed Killed; 689 are not re-confirmed. Failing 80 would need more than 251 of those 689 (36 %) to reverse; T-P2-99's pilot measured 1 reversal in 137 (0.7 %), and this area shows 0 in 136. Note for T-P2-69: the area's hybrid kills are not Phase C-confirmed.
- Step 3 (independent probes, test file alone each time, source restored, `git status` clean after): drop `LEAN_IDENT_TOKENS.has(name)` in `isPlainLeanIdent` → 2 failed; escape every name longer than 4 → 1 failed; delete `"where"` from lean-tokens.ts → 2 failed; delete `"at"` → 2 failed; add a near-miss `"thenx"` → 1 failed (exact-membership test); `mangleIdent` drops the opening `«` → 2 failed; drop the `name === "_"` test → survives, equivalent (`"_"` is in `LEAN_IDENT_TOKENS`, the same equivalence as the implementer's B survivor). Test-side: the length/sort/membership asserts pin the fixture (a dropped token fails test 1).
- Step 4 / pre-merge gate (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 672 tasks valid (warnings: stale tracker, by design on a branch; T-P0-74/T-P5-09 overlap, not this task); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 39 passed; check-step `67-mutation-policy` (new on main) → exit 0. No generator or other check-step input changes (tests and a test fixture only). No regenerated artifacts listed: R4 nothing to regenerate.
- `pnpm check` exits 0: not run by the reviewer (no §7 exception (a)/(b), not an exit, train named): left to the merge train (§9.1). baseline-only: n/a (no full run).
- Flakes: none. Mutations: 7 probes, 6 killed, 1 equivalent survivor.
train: ready

### 2026-12-12T09:05Z · wf49-train-1 · review → done (merge train §9.1)
- Train wf49-train-1 carried, in order: T-P0-74, T-P2-114. This branch rebased onto T-P0-74 (itself rebased onto `main` 232d62a8) without conflict.
- No regenerated artifact listed; R4 on the stack top (TSIR goldens, Lean corpus, digest) reproduced byte-identical.
- full gate: train wf49-train-1, `pnpm check` on the stack top 29e1486f (main 232d62a8 + T-P0-74 + T-P2-114) → exit 0, `run-check: all steps passed`; vitest 3 failed | 15689 passed, the 3 failures the known baseline KNOWN-FAILURE `evaluate-decision.differential` tests, so baseline-only; load 5.9–7.4.
- `pnpm check` acceptance ticked from that run. Status done.
