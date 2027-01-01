---
id: T-P6-815
title: "A new name in a list of the gate runs only the tests that read the list"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T09:12Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-words.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-paths.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "scripts/lib/made-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/support/gate-world.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/made-record.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/gate-readers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-815 — A new name in a list of the gate runs only the tests that read the list

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A change of a list in `scripts/lib/gate-rules.mjs` no longer runs the test files that never use that list.

## Why

The step script-tests took 5,573 s of processor time in the round of 2027-01-01 09:24 and 1,949 s in the one before. Two lines had been added to lists of `gate-rules.mjs`, and with that the dearest files of the step ran again: `gate-together`, `gate-landed-before`, `gate-together-made`, `gate-main-moved` and others. These work in small repositories with a table of their own. From the real file they take only the functions. 18 to 41 commits a day changed it from 12-27 to 12-31.

## Plan

1. The functions and words that need no list stand in `scripts/lib/gate-words.mjs`. Those that work on a table get it as an argument. `gate-rules.mjs` exports them as before, with the real tables as defaults.
2. Who needs only those imports the new file: the fake table of `tests/support/gate-world.ts`, `gate-paths`, `gate-rebase`, `made-record`.
3. The rows about the real table that stood in files with such repositories move to `tests/gate-table.test.ts`.

The record of what a test read decides as before, with no exception.

## Acceptance

- [ ] Each test file that ran because of `gate-rules.mjs` in the two rounds: free of it or not, by its own record
- [ ] No row is lost, and the rows about the real table run at each change of it
- [ ] Trial: one more name in a list, and the files that would run before and after, with their seconds
- [ ] The other files that change daily and that many tests read: changes a day times cost

## Handoff log

### 2027-01-01T10:01Z · a091-successor-2 · handoff, to review
- **Did:** `scripts/lib/gate-words.mjs` holds the functions and words of the gate that need none of its lists. `gate-rules.mjs` exports them as before, with the real lists as defaults. `gate-paths`, `gate-rebase`, `made-record` and the fake table of `tests/support/gate-world.ts` import the new file. Three rows about the real table moved to `tests/gate-table.test.ts`. Two rows about the worker counts of `vitest.config.ts` moved from `heavy-queue` to `vitest-projects`, for that file ran again at each new name in the lists of the config.
- **Branch:** tsl/T-P6-815 at c7a8f97eb, on 0382def24 (the candidate of place 2, with T-P6-728). Before the join it stood on main; the traced runs below are from there.
- **Each file that read the lists, by the list of its own record before and after.** Running time of its newest record before:
  - Free: gate-together 1,062 s, gate-landed-before 866, gate-together-made 700, gate-main-moved 469, gate 189, gate-stages 132, gate-merge 63, run-check-known-failures 40, temporary-room 32, gate-again 12. made-record 100 s is free too.
  - Free by its declaration, which was wrong at first: declared-inputs, 296 s. The run in the view was red, since one of its rows read the text of files that are only there. Repaired in 869893338; its run on the joined head is going on.
  - Not free: gate-readers 27, run-generators 15, handed-over 32, long-run-options 11, ci-scope 10, check-dod-table 9, vitest-projects 9, required-tools 2, script-limits 0, and those that I did not run again: stryker-lean-skip 238, gates-on-the-repository 47, import-reader 46, gate-table 40, source-rows-guard 29, test-tree-purity 25, random-numbers 17, check-plan 16, affected-tests 12, check-step-10-adapter 10, test-variables 5, id-grammar-guard 1.
  - Together: 4,582 s of running time before, 613 s after.
- **gate-stages, gate-again and temporary-room run in every check all the same:** they read the disk or the load and have no declaration. This task changes nothing there.
- **Trial:** one more name in `DATA_READERS`, and `test-record.mjs keys`: the records of gate, gate-landed-before, gate-main-moved, gate-merge, gate-together, gate-together-made, made-record and run-check-known-failures still count; those of gate-table, gate-readers and gates-on-the-repository do not.
- **heavy-queue** under the tracer with the moved rows: `vitest.config.ts` is no input any more (353 inputs, 890 before).
- **Mutations, each red in the new row of gate-table:** gate-rebase imports the lists; the fake table imports the lists; gate-words imports the lists.
- **Not changed:** no row is lost, no check has another `when`, `reads` or command. `testsThatName` leaves the text of gate-words out as it does with the lists, since it names commands that it does not start; its imports count.
- **Other such files** (commits a day from 12-28 to 12-31, tests that read it, their running time): `lower/module-init.ts` 22, 506, 27,300 s; `commands/verify.ts` 17, 99, 10,400 s; `scripts/lib/test-record.mjs` 15, 69, 9,600 s. All three are code that these tests run.
- **Open:** on the joined head the types are green; the named tests, the static steps and gate-readers are running.
- Evidence: c7a8f97eb

### 2027-01-01T10:43Z · a091-successor-2 · note after the review, head 4b09072e7
- **Found by the reviewer, repaired:** a change of `gate-words.mjs` did not ask for the check `gate-readers`, though that check decides with functions that now stand there. The file is in its `when`. The row in gate-readers asks the table with `pick`, and is red without the entry.
- **Found by the runs, repaired:** the new row of gate-table was not named in `SOURCE_ROWS`. And the row of heavy-queue about a group of low weight (T-P6-799) wrote its counter in two steps, so under load a reader met an empty file; it is replaced in one step now.
- **Proof on 4b09072e7:** declared-inputs green under the tracer and again with nothing but its list; heavy-queue green under the tracer; the record of made-record (green on c7a8f97eb) still counts. gate-readers, gate-table, source-rows-guard, heavy-queue, vitest-projects, random-numbers 265 tests green; types, static steps, gate-readers green.
- **Correction of the handoff:** declared-inputs has its key, so it is free of the lists.
- **No row holds** the filter in `namesInCode` that leaves the text of gate-words out. Without it more tests are chosen, never fewer.
- Evidence: 4b09072e7

### 2027-01-01T11:19Z · obj-O6 · review → done (code head 4b09072e7, on the branch of the place 7f42badb3)
- **Read:** the whole change and each repair. The nine commits are the same on the branch of the place.
- **Two findings, both repaired:** a change of `gate-words.mjs` did not ask for the check `gate-readers` (repaired in 182d130f4), and the first row for that did not ask the table for it (853ac9644).
- **No row or rule is lost, by own comparison:** the sorted lines of the old and the new files differ only in defaults and in the argument of `runOnce`. A change of `gate-rules.mjs` asks for 14 tests fewer in `script-tests`: five of them run always by another check, and the others do not import the lists. Six files still load the lists.
- **Own test runs:** 7 files at c7a8f97eb, 216 of 216. At 4b09072e7 `gate-readers`, `gate-table` and `source-rows-guard`, 155 of 155; without the entry in `when`, `gate-readers` is red in one row.
- **Own mutants:** 9, of which 5 were killed. Of the other four, the entry in `when` has its row now; two can only ask for more runs (the filter in `namesInCode` among them); and where `gate-paths` imports the lists, its copy in a small repository loads the lists of that repository, so nothing changes.
- **The three files that the tracer runs, by the author:** `declared-inputs` (36) and `heavy-queue` (66) green on 4b09072e7, `made-record` green twice on c7a8f97eb. I checked that none of the three files that changed between is an input of it.
- **Gate of landing place 1 on c6a966aa1 (T-P6-805, 673, 815, 817 and the early slice of T-P6-505), as the place reported it:** script-tests 113 files run and 2 reused, front, cli, drt and the quick checks green. Translate was red in one test, the control of `concatenation-of-many-parts.test.ts`, which belongs to T-P6-236. `gate-readers` did not run because of that red. The place runs both again on 8eef32e83 (main fcb8aff82, which has the repair, with this round and ff743ea52) and merges only when that is green. This entry was written before it ended.
- **Acceptance:** the four boxes are open in the text; the handoff answers each, and I accept them so. Files that the author did not run again are named there.
- **Not run by me:** the traced runs, the trial with one more name, the running times and the whole suites. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** `gate-stages`, `gate-again` and `temporary-room` run in every check, as before.
