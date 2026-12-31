---
id: T-P6-720
title: "The lists of declared inputs hold no front end and no tsir, so a change there does not run the tests of our tools twice"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T18:26Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/extraction-recorder.mjs"
  - "scripts/lib/asked-again.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/front-doors.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/check-extract-callers.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/noted-extractions.test.ts"
  - "tests/test-record.test.ts"
  - "tests/tests-of-packages.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "scripts/lib/old-compiled.mjs"
  - "scripts/lib/made-record.mjs"
  - "tests/made-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-720 — The lists of declared inputs are shorter

> **Filed 2026-12-30T18:20Z under PROTOCOL §16** (O7) from the study of script-tests that the coordinator ordered.

## Goal
A change of `packages/front` or `packages/tsir` runs none of the tests of our own tools that do not read them. Before, it ran all thirteen files with a list by hand, twice each.

**Decided by the coordinator on 2026-12-30:** the second run stays in every landing, and no proof is kept by content. The sections about both below are the study that led to it.

## Why
Measured in the gate of landing place 1 of 2026-12-30 (7a25e493d; every file ran, as the settings had changed): 1,747 s on the clock, 4,640 s of processor time, 7.8 of 40 GiB of memory. It is the longest suite of that gate.

- 173 test files run alone, four at a time. For the first 580 s these are the same four: test-reuse, kept-results, declared-inputs, test-record.
- The files hold a place for 6,912 s in all. The runs that the output names take 4,963 s of that. 1,872 s are second runs of thirteen files whose inputs are declared by hand (`reads` in `scripts/lib/declared-inputs.mjs`), which the output does not show.
- From these times, longest first, one can work out the clock. With four places it gives 1,728 s, so it fits.

| | Clock, worked out |
|---|---|
| Four places, as now | 1,728 s |
| Eight places | 865 s |
| Eight places, and the second runs not in the landing | 631 s |

Not in the sum: with more at a time each file can take longer on a busy machine.

What the second run is for: the first one runs where every file outside the list is spoiled, the second where nothing but the list is there. Only both together give the record a key, so that a later check may reuse it.

## To decide first (coordinator)
- **For it:** the landing gets about 230 s shorter beside T-P6-719, and saves the processor time of the second runs. No proof is lost: without the second run there is no key, so nobody reuses such a record.
- **Against it:** a list that is not complete is found on main, not in the landing. And the check of main has to run these files itself, both times, where today it can take the record of the landing.

## A third way: keep the proof by content (asked by the coordinator, studied 2026-12-30)
The second run is made only when the list, the test file or something it loads has changed since the last proof.

- **With everything that a key holds in the identity of the proof it is sound and saves nothing:** the proof then has the identity of the record, and a record that stands is reused without any run. It can save only for what is left out: the packages, Node and the other tools, the environment, the settings of vitest, the scripts that make the run.
- **What a change of such a part could bring unnoticed** is a read that the first run does not see either: whether a tracked file outside the list is there (it is there, spoiled), and what a file says, or whether it is there, that git ignores (`.tmp`, `dist`; `.lake` is empty in the first run too). The content of a tracked file, a further name in a folder outside the list and git itself are seen by the first run.
- **What follows from such a miss:** a record that counts though its list is short, for at most three days (`MAX_AGE_MS`), or until the daily run that reuses nothing.
- **It would seldom hold.** Of 72 landings of four days (commits of one minute with at least five that change code; with the lists of today) 10 left these lists as they were, 3 that of declared-inputs.

**Why the lists change so often:** they hold about 290 files, 170 of them of `packages/front` and 44 of `packages/tsir`. `scripts/lib/test-record.mjs` imports `noted-extractions.mjs`, and that loads the front end in `askAgain`, which only its own test calls, and `packages/tsir` through `recorded-program.ts`. So a change of the front end runs all thirteen files twice.

| List of kept-results | Landings of 72 that leave it as it is |
|---|---|
| As now | 10 |
| Without the front end | 17 |
| Without the front end and tsir | 32 |

Where the list and the shared part both stand, neither run is made. That saves more than leaving out the second one, and takes no proof away: the second run itself shows whether the shorter list is complete.

## Scope
1. `askAgain` leaves `noted-extractions.mjs` for a module that only its own test loads.
2. What makes the notes leaves it too; a run loads that by its path. What reads them imports nothing of our packages.
3. It ends every record, so it lands in a round that ends them all.

## Acceptance criteria
- [ ] Both runs of every declared file are green with the shorter lists.
- [x] A row: no list holds a source of the front end or of tsir, but for the files that need them, each named with its reason.
- [x] A change of the front end still runs `tests/noted-extractions.test.ts` (T-P6-643), and the guards that name the old module name the new ones.


**2026-12-30, a note from a091-successor-2 (O3), on the coordinator's order.** Since this task changes `scripts/lib/test-record.mjs` and ends the records: please take along the reason without a key that names the old compiled file, "… not made from the sources (Say)". It is written and tested on `tsl/T-P6-712-land` (`oldBuild` in place of `builtFromSources`, about 15 lines, and its rows in `tests/test-record.test.ts`); that task is dropped. If it does not fit, say so here, and the next one that changes the file takes it. T-P6-728 later removes the notes of the extractions, which this task moves.

## Handoff log

### 2026-12-31T01:22Z · obj-O7-rev-421 · in-progress → review
- **What it does:** `askAgain` stands in `scripts/lib/asked-again.mjs`, which only its own test loads. What makes the notes stands in `scripts/lib/extraction-recorder.mjs`, which a run loads by its path. What reads the notes imports nothing of our packages, so the lists of the declared files hold no source of the front end or of tsir but where a file needs them, each named with its reason in `tests/declared-inputs.test.ts`.
- **Taken over from T-P6-712:** a run without a key names the compiled file that is old; `made-record.mjs` (T-P6-718) says it too, with a row.
- **A list that was too short:** the first run on these lists ended with exit code 0, and I took that for green. `tests/shadow-extractions.test.ts` was red alone in it and green in vitest: its stand-in notes extractions, so it needs the recorder and what that loads. Both are on its list now. The lines below are read file by file.
- **Both runs of the 14 declared files**, read line by line (a file has a key only when the run on its list alone is green too). On cdc7cb5e4, green in both: declared-inputs, load-flakes, made-record, memory-scope, noted-extractions-traced, shadow-extractions, test-record, test-reuse, test-reuse-answers, test-reuse-changes, test-reuse-commands, test-reuse-during, test-reuse-modules. `kept-results` was red there with the two rows that T-P6-718 has repaired since; its 41 other rows were green. On the new base it has not run yet, so criterion 1 stays open for this one file.
- **Beside them, green on cdc7cb5e4:** noted-extractions, tests-of-packages, front-doors, vitest-projects, check-extract-callers; the types of the tests.
- **Heads:** ba6be5da1 has the four commits of cdc7cb5e4, the same by range-diff, on T-P6-718's b7a480775. That base differs in a comment of `test-record.mjs` and in `kept-results.test.ts`.
- **On ba6be5da1:** static-steps and source-readers, green.
- **Not ended at this handoff, run by place 2 on the join or by its gate:** kept-results and check-gate-readers, which has no number yet.
- **Not run by me:** guards, source-rows, documents, test-lists and plan-state on this head; `old-compiled` and the other named files run once on the join of the round (place 2), the other affected files in its gate. No whole suite.

### 2026-12-31T01:22Z · obj-O1-rev-430 · review → done (head 890ae4a1d)
  - **Did:** read the four commits: what reads the notes of the extractions no longer loads the front end and tsir, the two new modules, the shorter lists with their reasons, and the reason without a key that names the old compiled file. Approved.
  - **Acceptance:** criteria 2 and 3 are met. Criterion 1 stays unticked for one file: `kept-results` has not run in both ways on the new base. It was red on the old one only at the two rows that T-P6-718 has repaired. Whole suites: in the gate. The test files that count or list what the round changes run once on its join, at landing place 2.
  - **Tree:** code ba6be5da1, whose four commits are equal by range-diff to those of cdc7cb5e4, which I read and ran; 890ae4a1d changes the task file only.
  - **Probes:** on a53cd5c4c, made-record recorded alone in both ways: its list has 15 files of `packages/cli/src/lean`, and none of the front end or of tsir. No mistake planted.
  - **Commands:** on cdc7cb5e4: declared-inputs, made-record, shadow-extractions, noted-extractions, test-reuse-commands, test-reuse-during, handed-over and source-rows-guard, 213 tests, exit 0. Static steps: the partial run passed.
  - **By the author, not repeated by me:** both runs of the 14 declared files, static-steps and source-readers on ba6be5da1, the types of the tests, noted-extractions-traced, tests-of-packages, front-doors, vitest-projects, check-extract-callers.
  - **Not run by me:** `check-gate-readers`, which had not ended at the author either and stays with the gate; the other affected files; the whole suites; `pnpm check`.
  - **Limits:** the change ends all records once, as its scope says.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 890ae4a1d, and each rebase of it whose range-diff shows only equal commits.
