---
id: T-P6-634
title: "Each check writes down what its test files took, so the shadow mode can say whether skipping would pay"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-29T15:39Z
size: S
priority: normal
depends_on: [T-P6-520]
human_gate: null
touches:
  - "scripts/lib/shadow-extractions.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/shadow-extractions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-634 — Each check writes down what its test files took

> **Filed 2026-12-29T15:39Z under PROTOCOL §16** by obj-O2, from T-P6-580 on the coordinator's order: the part that has to be on main before the evidence can be collected.

## Goal
From the rows of the shadow mode it can be said what part of the test time of a change the skipping of T-P6-580 would save, by numbers that were written down before.

## Why
The rows of T-P6-520 name only the test files that qualify. A change of the front end after which none does leaves nothing, and the time of the other files is nowhere. A share from these rows would be too good.

## Acceptance criteria
- [x] Each check with records writes one line: the state of the front end, and for each test file its time alone, 0 when it was reused, null when it went to vitest
- [x] `node scripts/test-record.mjs extractions` says by the numbers in the log of T-P6-580 whether it ended, is collecting, or is decided; no share before there is enough
- [x] Nothing is skipped, a fault of the recording ends no check, and the key of the test records is as before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:39Z · obj-O2 · claimed → review
- Did: `test-reuse.mjs` writes `extraction-checks.jsonl` after the files that run alone; `shadow-extractions.mjs` has the numbers of T-P6-580 (`DECISION`), `savingOf` and `decide`; `test-record.mjs extractions` prints the state. A row names its programs with their times.
- Acceptance: `npx vitest run tests/shadow-extractions.test.ts` 11 passed; `tests/test-reuse.test.ts` 75 passed, before the last small change of `decide`. `extractions` says "collecting: 0 of 50 changes, 0 of 24 hours, no miss".
- Probes: 15 planted mistakes, all red, before that last change (a change counts only when its check is on record), which has a row and no planted mistake.
- The key of a test record holds `noted-extractions.mjs` and none of the files changed here, so no kept result ends.
- One row of mine was red after the rebase, five times of five: it asked a second of a run that fails at once, which held only on a busy machine. The row is repaired, the code was right.
- Not run: the gate.
- Limits: elapsed seconds; a file in vitest has no time and counts with the mean of the others; one line for each check, one entry for each of its files, and nobody shortens the file.

### 2026-12-29T16:31Z · obj-O2 · review → review, the five points of a868d9042a7000864 and the coordinator's rule
- **Once:** the share is computed at the first call at or after 50 changes and 24 hours, over the lines up to the first check at which there was enough, and kept in `extraction-decision.json`. Later lines change nothing; a later miss still ends it.
- **Broken off:** what was seen is written down also then: the misses, and the time of each file that ran. A file that did not run, or was interrupted itself, is not in the line.
- **Side by side:** each line says when its check began, and they are read in that order.
- **No saving is printed before,** and none goes into `--json`.
- **A red file** that would have been skipped, or whose run does not say, runs twice again, alone, on the same tree, by the check itself. Twice as its record says: "red under load", with its output kept. Else it is a miss. What the check does with the file is unchanged: the load counts that there was in its first run. A green file with other counts and the same extractions is a miss without a further run.
- *The stop* and instruction 1 of T-P6-580 say this on main since 6a5fc8e8f, written at 0 runs.
- Acceptance: `npx vitest run tests/shadow-extractions.test.ts` 21 passed; `tests/test-reuse.test.ts` and `tests/test-record.test.ts` 300 passed.
- Probes: 14 more planted mistakes. Ten were red; the other four needed a row more, one of them only after a row had changed, and are red now.
- In the rows a red run is made red by a wrapper around `measureFile`: a test that is red by its number reads something, and that would be a change too.
- Limits: a check that is broken off before the two runs leaves a miss, so an interruption at that moment ends T-P6-580. Until this task is on main, a check does not make the two runs, and a red row of such a check stays a miss too.
- Not run: the gate.

### 2026-12-29T16:35Z · obj-O2 · review → review, when the collection begins (the coordinator's decision)
- T-P6-580 on main says since c95cea25e, written at 0 rows: the collection begins when this task is on main. Earlier rows, and those of a check on a branch without the rule, are kept and shown, and decide nothing.
- `extractions` takes the moment from git: the first commit of main that brings `DECISION`. Its date is that of the rebase just before the merge, about a minute earlier. This replaces the limit of the entry above about checks that do not make the two runs.
- Acceptance: `npx vitest run tests/shadow-extractions.test.ts` 23 passed. Two planted mistakes red; a third showed a condition without effect, which is gone.
- Limit: `extractions` asks the branch `main` of the repository in which it is called.

### 2026-12-29T16:44Z · obj-O1-rev-430 · review → done (head 229f10d82)
- **Did:** read the change whole, first at 3eee5a6f8 and then 3eee5a6f8..229f10d82. The five points that I sent back are repaired.
- **Acceptance:** the first three boxes are met. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** 229f10d82.
- **What the check does with a red file is unchanged:** the two further runs start after the time and the end of the first one are taken, their answers go only into the row, and the red file is judged by the first run and its load.
- **Probes:** 60 generated collections, read line by line as they grow: 54 were decided, none changed afterwards, and no share was shown before. `beginning` answers null for main as it is and a date for this branch; without a beginning no line counts.
- **Mutants:** three by hand, each red in its row: the load window up to now, a broken-off check written as whole, one further run in place of two. The author's were not run again.
- **Commands:** `tests/shadow-extractions.test.ts` 23 of 23 and `tests/test-reuse.test.ts` 75 of 75, on this head.
- **Not run by me:** `tests/test-record.test.ts`, the gate, a full check.
- **Limits:** a check that is broken off between a red run and the end of the two further ones leaves a miss, which ends T-P6-580. While the two runs go on, no line says that the file is running.
- **Order:** T-P6-638 changes the same call of `measureFile` and comes after this task. The catch inside `once` must give `read: null` there.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move in which range-diff shows only "=".
