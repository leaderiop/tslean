---
id: T-P6-791
title: "A test file without a usable record does not hold the net open, and each run names its worktree"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T19:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/net.mjs"
  - "scripts/lib/net.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/heavy.mjs"
  - "scripts/low.mjs"
  - "tests/net.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-791 — A test file without a usable record does not hold the net open, and each run names its worktree

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the count of this day.

## Goal

The net of T-P6-749 can be full, so that main's check reuses the records again; and the journal says which worktree a run belongs to.

## Why

The net has never been full. Four test files (`analyze-module-form`, `drt-module-form`, `emitted-form`, `written-export`) read `node_modules/.pnpm-workspace-state-v1.json`, which holds the path of the worktree and a time, so no record of another worktree counts in that of the net. Eight more read `.plan`, which changes with nearly every commit. Such a file kept the net open, and an open net makes every check of main run everything, six hours after the last such check: 34,000 s of processor time instead of about 3,300.

A file without a usable record in the worktree of the net can have one that counts in another worktree. So the net notes it, and then no check of any worktree reuses a record of it until a comparison held.

## Plan

1. A file without a usable record is no longer open. It still is when its record was wrong, when a run that did it again has not ended green, and when its record is too old.
2. The net names each such file with the reason. More of them than `MAX_WITHOUT_RECORD` hold it open.
3. The scope of a run has the name of its worktree in its description, beside the command.

Nothing about the reuse changes: `.pnpm-workspace-state-v1.json` stays an input. `scripts/lib/test-record.mjs` and `record-key.mjs` are not touched, since each record has their text in its key.

## Acceptance

- [ ] A test shows that a file without a usable record in the worktree of the net runs in every check while the net is full, that of a gate, of main and of the queue, also where it has a record that counts, until a comparison held
- [ ] A test shows that a file whose comparison or record is too old, or whose record was wrong, holds the net open
- [ ] The net names the files without a record and the reason; one more than the limit holds it open
- [ ] The description of a scope names the worktree and the command

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T20:13Z · a091-successor-2 · claimed → review
- Did:
  1. `scripts/lib/net.mjs`: a file without a usable record is no longer in `open`, but in `without`, a list of its own. It runs in every check that reuses, so it has no kept answer that could be wrong. The net is full only while that list has at most 46 files (`MAX_WITHOUT_RECORD`, the most that the net counted on 2026-12-31).
  2. These still hold the net open: a file in use that nobody compared within 30 hours, as before; a file whose records are all too old or cannot be read; one whose record was run again without a green end; and one whose record was wrong (`noteWrong`), until a comparison of a new record holds. `withoutRecord` in `scripts/lib/test-reuse.mjs` decides the second and the third, the note in `net.json` the last.
  3. `scripts/net.mjs` prints each file without a record with the reason, and says how many there are and how many may be.
  4. `describeRun` in `scripts/lib/memory-scope.mjs`: the journal now says `Started <scope> - in <worktree>: <command>` for the runs of `heavy.mjs`, `low.mjs` and the checks that move into a scope themselves. Seen in the journal with `low.mjs`.
- The reuse is not looser: `findRecord`, the keys and the inputs are as they were, `.pnpm-workspace-state-v1.json` among them. No file that is a part of every key has changed.
- Acceptance:
  1. Runs in each reusing check while the net is full: `tests/test-reuse-commands.test.ts`, "a file with an input that is another one each time …": the net says FULL and names the file; then the command of a gate, the test phase of the check of main and the gate's command again each run it. The same at the level of `startReuse` in `tests/test-reuse.test.ts`, "a file without a usable record runs in every check …".
  2. Too old, not green again, wrong: `tests/test-reuse.test.ts`, "a file whose record is too old …" and the row of the wrong record; `tests/net.test.ts`.
  3. 46 may and 47 may not: `tests/net.test.ts`. The reasons in the output: the first row above.
  4. `tests/memory-scope.test.ts`, "the journal gets the worktree and the command …".
- Runs before the rebase: the 30 test files that name a changed file, `node scripts/low.mjs -- node scripts/test-record.mjs run <files>`: exit 0, 30 passed, 1159 tests, 5 files reused. After that only the types of one row in `tests/test-reuse-commands.test.ts` changed.
- Runs on the rebased code: the 18 steps of `static-steps`, exit 0, with the types of the tests (61); `check-gate-readers.mjs --any`: ok, 1286 of 1287 files judged; the rows of the net in `tests/net.test.ts` and `tests/test-reuse-commands.test.ts`: green, 7 passed.
- `tests/source-rows-guard.test.ts`: 54 passed. The trial join of landing place 1 found it red: my new row there reads a helper and starts programs, so it is now in `LATER` with the reason. No tool on the branch had named this test.
- Whole suites: in the gate. No verdict changes.
- Tree: 307195928616edba4d0db9a2bffb7ea1480db387; base 95b053945, before this entry
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: none
- Open:
  1. A gate that takes the green record of a whole suite (`REUSED`: same tree, packages and shell) runs no file of it, so also none without a record. That was so before. The check of main uses no records of suites.
  2. The limit is close: the net counted 46 at 16:17, and 37 about 20:38. With more than 46 it says OPEN and names them.
- Next: the text of PROTOCOL §9.2 about this is on main already (52cf0021d).

### 2026-12-31T20:55Z · a091-successor-2 · review → review (change requested by ab8aa09ce4c03d8c2)
- The fault: whether a file has a usable record was judged in the worktree of the net, and is not true in others. The net said FULL, and another worktree reused a record that nobody had compared.
- Did:
  1. `noteFull` in `scripts/lib/net.mjs` writes in one step that the net is full and, as `runs`, which files it had no usable record of. Both places that can say full use it: `scripts/net.mjs` and the complete check of main in `scripts/lib/test-reuse.mjs`.
  2. `startReuse` takes no record of such a file, in any worktree: the check of main, both gates and `test-record.mjs run` go through it. The reason in the output is "the net had no record of it to compare". A comparison that held clears the note (`noteCompared`); a wrong record does not.
  3. `scripts/heavy.mjs` takes no record of a whole suite that holds such a file. This closes point 1 under "Open" of the entry before for these files.
  4. The net compares a noted file as soon as it has a record of it, before those that are only due.
- While the net is not full nothing is noted, on purpose. An uncompared file then keeps it from becoming full again, and the check of main is the complete one at most 36 hours after the last time. Noting there would, after a change of a part of every key, make every check run all files until the net had compared each.
- The second way (a file compared more than 30 hours ago, without a record at the commit where the net looks) has the same answer: it is noted when the net becomes full.
- A `net.json` that cannot be read has no notes and is not full: the next check of main is complete.
- Rows: `tests/test-reuse-commands.test.ts`, "a file whose record counts in one worktree and not in that of the net …": two fixed values of the file, the last comparison 31 hours old, then the gate's command, the check of main, the queue and the gate again each run it; after `--fresh` they reuse it. It takes the place of my row that changed the input after each check and so hid the fault. `tests/test-reuse.test.ts`, "a file without a usable record when the net became full …"; `tests/net.test.ts`, "a file that the net had no record of has to run …".
- `.plan/TRACKER.md` is main's version again.
- Not covered, as before: a gate that goes on in its own worktree keeps the result of a check whose inputs did not change (`tsl-gate`), and runs no file of it.
- Runs: `tests/net.test.ts`, `tests/test-reuse.test.ts`, `tests/test-reuse-commands.test.ts` and `tests/source-rows-guard.test.ts` in full: 201 passed and 2 red, both in the last file for the old title of my row in `LATER`; after that correction the last file alone is green. Six static steps, with both typechecks: exit 0. `check-gate-readers.mjs --any`: ok, 1283 of 1287. The other test files that name a changed file were not run again; the gate runs them.
- Next: review; then the sentence of PROTOCOL §9.2 on main.

### 2026-12-31T21:08Z · obj-O7-rev-421 · review → done (head 5d312219e)
- Read: the whole change over 41b814e6c. No way was found to have a file counted as compared, or left out without a note, when nobody ran it fresh.
- Run on 5a7873808: `net`, `test-reuse`, `test-reuse-commands`, `source-rows-guard` 203/203; the 13 other tests that name `heavy.mjs` or `net.mjs` 595/596. The one red, `memory-scope`, ended at its own limit of 60 s at a load of about 88; alone it is 80/80. On 5d312219e, which adds one test only: the rows of this task in `test-reuse` and `net`, 5/5.
- Hand mutants, each against the rows of this task on 5a7873808: four killed (a check reuses a noted file; the queue reuses a suite with a noted file; the net notes nothing; the complete check of main notes nothing). One survives: `net.mjs` does not note the files that can have no key. Such a file has no record in the net's worktree and runs there in every check anyway, so the note matters only where another worktree does give it a key. The code is right; only a row is missing, and it does not hold the change.
- Accepted: nothing is noted while the net is open (the complete check comes within 36 h of the last full net), and a file whose record never counts in the net's worktree runs in every check, which costs time and no safety.
