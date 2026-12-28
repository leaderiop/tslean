---
id: T-P6-494
title: "A new test that reads a data file has no record when the gate asks, so the gate is green and the full check red"
phase: P6
lane: process
status: done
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
- [x] The new test of instruction 1 turns the gate red, and the message names the test, the file and the row to change
- [x] With the row added the same gate is green
- [x] A new test that can have a record and has none turns the gate red by name; one that can have none does not
- [x] The readers check makes the gate of a branch that brings no test no longer than the check itself takes
- [x] A row names step 89 (`generality-proofs`) for a change in `packages/front/src/` and for one in `packages/translate/src/`, and not for a change in `docs/`
- [x] In the gate step 89 runs beside the other checks, and the builds of its libraries keep the order of T-P6-499
- [x] A change in `tests/mutation-incremental.test.ts` starts the row of `tests/run-check.test.ts` that was red on 987b2fbe8
- [x] Each of the seven files of instruction 6 is started by such a change, or has its reason written down
- [x] A new test that lists the test files and that no check starts turns a row red, by name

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

### 2026-12-28T15:26Z · obj-O1-rev-262 · ready for review
- **The readers.** `gate-readers` is `last`: it runs after every other check, when all are green. It gets the changed test files and judges each by a record of this tree. One without a record (a package suite makes one, a plain `vitest` of a check does not) is run there, in the queue. One whose reads nobody can list is named with the reason: known failures, a profile that leaves it out, green only without the tracer.
- **A test that asks git has no key but a list of what it read,** so it is judged like the others.
- **The records of declared tests** (T-P6-493) now count as records of this tree here: `keysOf` in place of `keyMaker`.
- **The lists.** New check `test-lists`, 11 rows of 7 files, about 10 s, for a changed test file. `listers` compares it with the records: a test that looked at half of the test files of a folder and that no check starts is red.
- **The seven files.** Rows: `run-check`, `check-plan`, `gate-readers`, `stryker-lean-skip`. Reason in `LISTS_ELSEWHERE`: `front-hygiene`. Nothing to do: `load-flakes` (git compared the worktree for it; its declared list has no test files) and `lean-toolchain` (its newest record looks at fewer than 60 test files). Found beside them: `gate-table`, `recorded-tsir-shares`, `feature-runners` (rows), `ownership-integration` and the four `recorded-tsir-fresh` (reasons).
- **Step 89** starts for `packages/front/src/` and `packages/translate/src/`. It is not marked `compiles`, as T-P6-499 left it.
- **Planted, on branches that do not land** (`tsl/plant-494`, `tsl/plant-494-b`), with the real check: a new test that lists `tests/`, asked through `gate.mjs --only`: red by name. A new test that reads a golden and `docs/cli.md`: red, with the test, both files and the row. With its row added the first is green. A new test that reads `stryker.config.gate.mjs` and names it is not red, rightly: `script-tests` starts it.
- **Not shown:** a whole gate that is red for a planted test. That the check runs last, and not after a red one, is shown on the fake table (`tests/gate.test.ts`).
- **Time:** 14 s on a busy machine, as before. One that has to measure waits in the queue too.
- Ran: the files `tests/gate*`, `long-run-options`, `vitest-projects`, `blocking-calls-guard`: 290 of 290 in 12 files; steps 60 and 11. No mutant. `pnpm check` is left to the sentinel.

### 2026-12-28T15:27Z · obj-O1-rev-262 · after the review of a1633c41cdf09db76
- `tests/recorded-tsir-shares.test.ts` has a second row over the test files, on the names and the text of `recorded-tsir-fresh-*`: it is in `TEST_LISTERS` now.
- A record whose log broke off lists the imports of the test and not its reads: named with that reason, no longer green without a word.
- **Limits of the guard over the lists.** It sees that a file is started, not that all of its rows over the test files are. And a test that looks at fewer than half of the test files of every folder is not seen.

### 2026-12-28T15:29Z · obj-O3-rev-409 · review → done
- Approved at a78fe5fc3. I read the whole change against main 620c128da and its repair, and asked `pick` which rows a new `recorded-tsir-fresh-5.test.ts` starts: that showed the missing second row of `recorded-tsir-shares`, which is named now. I ran no test; the runs are those of the implementer.
- `findRecord` in place of `lookUp` is stricter: a reason without a key counts for this tree only with the same inputs, else the commit decides. The three reasons in `LISTS_ELSEWHERE` are true. `last` is a stage of its own and does not start after a red one.
- A log that broke off beside a second reason ("...; the log of the run is not whole") is not excused by name; both at once is rare, and accepted.
- Accepted as named: half of a folder as the bound, a file that is started counts for all its rows, and no whole gate with a planted test.

### 2026-12-28T22:03Z · obj-O1-rev-262 · three rows for tests that came to main, or come with T-P6-551, without one
- The joint gate of a1633c41cdf09db76 was red in `gate-readers`, and rightly so. `DATA_READERS`: `verify-shipped-build` (T-P6-513) runs `verify`, so it stands where `verify` stands: the goldens, `fixtures/DEVIATIONS.md`, the DRT report. `report-size` (T-P6-448) runs `drt` over the goldens of the repository, as `drt-nothing-compared` does. Both use what is in the files, so `NAMES_ONLY` would be wrong.
- `TEST_LISTERS`: `affected-tests` (T-P6-551), the four rows that ask which tests name or reach a script; chosen by a6787355dd8cca3ec, read by me against the file. The fifth row asks for none.
- Tried on 9fd7c6dc6 (main with T-P6-519, 531, 473, 551): without the rows red with exactly these three, with them green (976 of 1073 test files have a record that counts).
- **Do not halve this check in a joint gate.** It judges only tests whose record was made with this very code (`speaksForTree`). On a smaller tree such records are missing, so it is green there because it judged nothing, and the search named T-P6-473, which only changes the code that the records fit. Whoever next changes `blame` in `scripts/gate-together.mjs`: for `gate-readers`, print its lines and name the branch that changes the test file they name; if none does, the row is missing on main.
- **No `ok` over an open finding** (asked for by a1633c41cdf09db76, who took "NOT JUDGED" with exit 0 for a note, and whose gate was red over the same files later). The last line is now `OWED`: how many test files need a row, that a gate which runs them will be red, and the command that asks now. The exit stays 0: the record is of other code, and red would throw a branch out for what another one reads. A row in `tests/gate-readers.test.ts`, red first; tried with the rows taken out and a source edited.
- Next: somebody other than me reads the change of the last line (`lastLine`) and the row of `affected-tests`; the rows of T-P6-513 and T-P6-448 are read by a1633c41cdf09db76. Then `done`.

### 2026-12-28T22:05Z · obj-O3-rev-409 · review → done
- Approved at bf0bda229, by reading: the five commits approved before are equal by range-diff, the rows of `verify-shipped-build` and `report-size` are those of 5d2573623, and the four rows of `affected-tests` are those in its file that ask which test names or reaches a script. The runs are the author's (68 of 68, and 27 of 27 after the last commit); the rows of `verify-shipped-build` and `report-size` I have seen green in `gate-readers` on main with T-P6-519, 531, 473 and 551.
- `OWED` with exit 0 is right: the record is of other code. The row in `tests/gate-readers.test.ts` holds the text of `lastLine` alone. That a finding reaches it (`owed.push` in `isRed`) was tried by hand and has no row: without it the run would say `ok` again. Named, and accepted.
