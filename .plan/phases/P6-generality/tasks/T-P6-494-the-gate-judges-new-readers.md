---
id: T-P6-494
title: "A new test that reads a data file has no record when the gate asks, so the gate is green and the full check red"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-28T15:13Z
size: M
priority: normal
depends_on: [T-P6-493, T-P6-499]
human_gate: null
touches:
  - "scripts/check-gate-readers.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-494 — The gate judges the readers that its own suites have just measured

> **Filed 2026-12-28T10:00Z under PROTOCOL §16** by obj-O1-rev-262, on the coordinator's order, a slice of O3. A gap of T-P6-480.

## Goal
A branch that brings a new test which reads a data file is red in its own gate when no rule chooses that test, not only in the full check after the merge. A branch that changes the front end or the translator is red in its own gate when a proof about a foreign project no longer holds.

## Why
The gate of T-P6-477, 480, 482 and 483 was green. The full check of the same code was red: `tests/gate-readers.test.ts` and `tests/long-run-options.test.ts` read `stryker.config.gate.mjs`, and no row of `DATA_READERS` named them (repaired on main by b3f62088c).

`scripts/check-gate-readers.mjs` compares the rules with the records of what each test reads. The first record of a new test is made in the gate's own suites, so a check beside or before them has nothing to compare. It counts the tests without a record, does not name them, and is green.

The second gap (coordinator, 2026-12-28): the gate starts `generality-proofs` (step `89-generality-proofs`) only for a change in `proof/` or `fixtures/generality/`. What the pipeline emits also changes with `packages/front/src` and `packages/translate/src`. T-P6-461 would have landed with all five proofs of tempo gone, if a4acaf9379d5cf3d7 had not run the step by hand.

The third gap (ab8aa09ce4c03d8c2, 2026-12-28): a test that lists the test files is not started when one of those changes. T-P6-486 changed `tests/mutation-incremental.test.ts`; its gate was green, and a row of `tests/run-check.test.ts` is red on main since 987b2fbe8 (repaired by T-P6-508). `script-tests` runs the changed test files and the ones that name a changed script; `run-check.test.ts` names none, it lists `TEST_INCLUDE`.

## Instructions
1. The row first: a branch with a new test that reads a data file and that no rule names. Its gate must be red.
2. In the gate the check runs last, after every suite that can make a record, and only then is the gate green.
3. It names each changed or new test file that has no record. A new one that can have a record and has none is red. One that can have none is named with its reason and is not red.
4. It must not judge by the records of another tree. A gate whose verdicts are all known already must give the same answer again.
5. A change in `packages/front/src/` or `packages/translate/src/` starts `generality-proofs` in the gate (`scripts/lib/gate-rules.mjs`). It costs about 2 minutes (118 s in the rule today): it runs beside the other checks, and the builds of its libraries keep the order that T-P6-499 brings.
6. A test whose result depends on the other test files, by a list of them, is started in the gate by a change in one of these.
   - Asked of `pick` for a change in `tests/mutation-incremental.test.ts`, no check names these seven, which looked at more than 250 test files in their recorded runs: `run-check`, `check-plan`, `gate-readers`, `load-flakes`, `stryker-lean-skip` in `tests/`, `packages/front/test/front-hygiene`, `packages/cli/test/lean-toolchain`. Look at each first: a look is not yet a judgement (`lean-toolchain` lists only the folder for temporary files in its own text).
   - Of a long file only the rows that judge the other tests run, as `source-rows` does.
   - Take the list from the records (`looks`), or compare the written list with them in a row, so that a new test cannot be forgotten. A test without a record is named, as in instruction 3.

## Acceptance criteria
- [ ] The new test of instruction 1 turns the gate red, and the message names the test, the file and the row to change
- [ ] With the row added the same gate is green
- [ ] A new test that can have a record and has none turns the gate red by name; one that can have none does not
- [ ] The readers check makes the gate of a branch that brings no test no longer than the check itself takes
- [ ] A row names step 89 (`generality-proofs`) for a change in `packages/front/src/` and for one in `packages/translate/src/`, and not for a change in `docs/`
- [ ] In the gate step 89 runs beside the other checks, and the builds of its libraries keep the order of T-P6-499
- [ ] A change in `tests/mutation-incremental.test.ts` starts the row of `tests/run-check.test.ts` that was red on 987b2fbe8
- [ ] Each of the seven files of instruction 6 is started by such a change, or has its reason written down
- [ ] A new test that lists the test files and that no check starts turns a row red, by name

## Handoff notes
### 2026-12-28T11:57Z · obj-O1-rev-262 · waits for T-P6-493 and T-P6-499
- On the coordinator's order. Both change files of this task: T-P6-493 changes check-gate-readers.mjs, gate-rules.mjs and run-check.mjs, splits tests/gate.test.ts and gives records to more test files; T-P6-499 changes gate-rules.mjs and tests/gate.test.ts. Narrow the touches again at the claim.
- Until this lands, every leader of a gate looks by hand whether a new test file reads a data file.
- Implementer obj-O1-rev-262, reviewer a1633c41cdf09db76.

### 2026-12-28T12:20Z · obj-O1-rev-262 · step 89 for the front end and the translator
- Added on the coordinator's order: instruction 5 and two acceptance rows. The task still waits for T-P6-493 and T-P6-499.
- Until this lands, the leader of a gate with a change in one of the two folders runs `89-generality-proofs` by hand.

### 2026-12-28T12:35Z · obj-O1-rev-262 · the tests that list the test files
- Added on the coordinator's order, from the case that ab8aa09ce4c03d8c2 found: instruction 6 and three acceptance rows. Size M now.
- Of the 16 files in that report nine are started already: `blocking-calls-guard` by `guards`, the others by `source-readers` or `source-rows`.
- The gate has a check `gate-readers` since T-P6-480. It runs for a changed test, with `--any`: beside the suites, and by the records of any tree. Instructions 2 to 4 change that check; they do not add a second one.

### 2026-12-28T15:13Z · obj-O1-rev-262 · claimed
- T-P6-493 and T-P6-499 are on main (8ef64b8a6). Touches: without `run-check.mjs` and `hand-mutants.mjs`, with `tests/gate-table.test.ts` and `tests/support/gate-world.ts`, which T-P6-493 made of `tests/gate.test.ts`.
- One more case (coordinator): three new tests that read the goldens (T-P6-464, T-P6-434) had no row, and the check turned red only in their second gate.
