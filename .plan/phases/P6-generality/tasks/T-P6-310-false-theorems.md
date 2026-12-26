---
id: T-P6-310
title: "The false theorems of the study must fail to be proved, on every commit"
phase: P6
lane: lean
status: done
owner: wf196-impl-T-P6-310
claimed_at: 2026-12-26T16:15Z
size: M
priority: critical-path
depends_on: [T-P6-309]
human_gate: null
touches:
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/fixtures/false-theorems/**"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-310 — The false theorems of the study must fail to be proved, on every commit

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The 26 false statements that Lean accepted (25 by `verify`, one by Lean alone) are kept with their proofs, and each proof must break.

## Why
A closed program that gives the right value does not show that a statement about it is safe: four inventories said "no wrong value", and the adversarial study then proved 25 false statements with verdict pass and standard axioms only.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. Keep each program with its theorem and its proof script. The test passes when the program is refused, or the proof no longer elaborates AND the negation or a fault is shown where that is decidable.
2. A proof can also break for an unrelated reason (a renamed definition). Guard against it: beside each false theorem keep a true one over the same definitions, which must still be proved.
3. New families go here first, red, from then on.

## Acceptance criteria
- [x] with the fix of T-P6-293 undone by hand, the S6 rows fail
- [x] `npx vitest run packages/translate/test/false-theorems.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:34Z · wf196-impl-T-P6-310 · in-progress → review
- Did: `packages/translate/test/false-theorems.test.ts` tries 30 false statements with their proofs over the emitted Lean, externals opaque as a user has them: the 26 of the study (10 of its library study, 15 of its unsound-program study, and `map_extra`, which only Lean accepted) and four values that were wrong the same way (S3 twice, S4, T-P6-308). `fixtures/false-theorems/theorems.ts` holds claim, proof and control; `support/false-theorems.ts` the prover and the rule. The programs, the calls, the reader, the judge and the list of open tasks are those of T-P6-309; `support/unsound-programs.ts` only gives its builder of the Lean text a name (`emittedText`). No source of a package changes: no accepted program is lost or gained.
- The rule. A program that is refused, or that leaves the model, has no theorem. In every other case the proof must break AND the judge of T-P6-309 must find Node's outcome (one possible outcome where an external decides). Lean itself decides that the claim is false of Node's outcome, so the negation holds there. A proof that breaks while the program is still wrong is a fault that no list excuses.
- The true neighbour (instruction 2): `src/controls.ts` has one for each statement, with the same claim and the same proof, over the same operations; Lean decides that its claim is true of Node. For S2 and S4 it calls the same function with another argument.
- One list: a statement that is still proved is excused only by its program's entry in `unsound-programs/expected-failures.json`. Whoever closes T-P6-293, 297, 298, 302, 303 or 308 edits that one file, as before, and nothing here.
- Acceptance:
  - S6 with the fix undone: in a throwaway worktree at 549254d4e (the branch of T-P6-293, not merged yet) the test → exit 0; with `packages/{front,tsir,translate}/src` and `lean/TsLean` put back to its merge base → exit 1, exactly the 10 S6 rows and the S7 row fail
  - `npx vitest run packages/translate/test/false-theorems.test.ts` → exit 0, 11 passed, about 13 s. Red before: at 71744b2c2, the commit the study measured, all 30 statements are proved (exit 1; the 8 of S1, S2 and S9 are on no list any more)
  - on 12b00dc73 (the branch of T-P6-297, older than T-P6-309, so with the full list) the test asks for `s03.ts#hasB` and `s03.ts#lenBD` to be taken off, as it should
  - `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 0, 16 passed
  - `npx vitest run packages/translate/test/name-capture.test.ts tests/test-tree-purity.test.ts tests/suite-record.test.ts tests/unsound-programs-open-tasks.test.ts` → passed; `tests/vitest-projects.test.ts` → exit 0 after the change below
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-310` → exit 0; steps 10, 11, 12, 13, 65, 67, 70, 74, 82, 84, 85 → exit 3 (their pass)
  - `pnpm check`: deferred to the sentinel (§9.2); the whole `packages/translate` suite: the reviewer's
- Tree: rebased on 57919168c
- Probes: 18 hand mutants, 18 killed: each branch of `theoremFault` removed (8) or weakened (2); the list excuses every fault; a listed program always passes; any axiom but `sorryAx` counts as standard; every statement counts as proved; the claim not negated for Node; a proof script broken; a claim that is true in Node; a control whose claim is false.
- **Red on main, not from this task, fixed here:** `tests/vitest-projects.test.ts` rule (d) fails since 464e4f6f1, because `tests/unsound-programs-open-tasks.test.ts` reaches a child-process API and was not in `SPAWNING_TESTS`. It is now (membership only, §8).
- Baseline-only: no failure left
- Regenerated artifacts: unchanged (no input changed)
- Deviations: S8 has no row: `Object.seal` is opaque in Lean, so "it never throws" is not provable of the run alone, and the study's proof needed a premise about the external; T-P6-294 is done and `s08.ts` of the unsound suite covers it. S5 (T-P6-212, done) had no program in the study.
- Open: check step 89 runs the unsound suite only; this test runs with vitest in every full check. T-P6-316 names both.
- Next: a new family goes into `theorems.ts` red, with its program in `unsound-programs/src/` listed under its open task, and a neighbour in `src/controls.ts`.

### 2026-12-26T17:02Z · wf196-rev-T-P6-310 · review → done
- Verdict: approved, merged under §9.2.
- Did (review, tests only):
  1. The control of the two S9 rows did not try the proof of their theorems: it called no external, so it held by the second half of a `first | … | …`, and the first half could break unseen (`simp [everyM_const, foldl_same]` → `simp` in it survived). `missingOf` and `everyText` now call `Array.from` too, on a text, and `ANY_LIST` is one proof with no `first`. The same mutant is killed now, for each of the two lemmas.
  2. A program that Lean rejects was no fault here when a recorded assumption excuses its value. No row is excused today, and the unsound suite judges the same key; `theoremFault` now says the same as its judge, with two test rows (both mutants killed).
  3. `tests/unsound-programs-open-tasks.test.ts` is off `SPAWNING_TESTS` again: main mended the cause in ecaad0951, so the file starts no process.
- Acceptance, each run again by the reviewer:
  - `npx vitest run packages/translate/test/false-theorems.test.ts` → exit 0, 11 passed; `…/unsound-programs.test.ts` → exit 0
  - red before: over the sources of 71744b2c2 → exit 1; the 8 rows on no list fail, and all 30 are proved without the list
  - S6 undone: over 549254d4e (T-P6-293, not merged) → exit 0; with `packages/{front,tsir,translate}/src` and `lean/TsLean` of its merge base → exit 1, the 10 S6 rows and the S7 row
  - fixes undone on this tree: T-P6-301 → the 2 S9 rows fail as proved; T-P6-300 → the 3 S1 rows
- Mutants of the reviewer: 24 on the harness, the proofs, the controls and the two rules above; 23 killed at once, 1 survivor (item 1), killed after the change.
- Pre-merge gate on the rebased tree: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4582 passed, 328 files (record a96bd62e5ca04499); the source guards and the eight files the wave names → exit 0, 581 passed; the 17 static steps of §9.2 → exit 3 (their pass); `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-310` → exit 0
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: no failure.
- Regenerated artifacts (R4): none listed, no generator input changed.
- Deviations: S8 with no row, accepted (its external is opaque, so it may throw, and the claim is not provable of the run); S5 with no row, accepted (the study took it from a task text and has no program); two support files in `touches`, amended on main in the claim; check step 89 unchanged, accepted.
