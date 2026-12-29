---
id: T-P6-603
title: "The output of a test file that was red alone is kept, and the next round does not delete it"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-29T18:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/test-reuse.test.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/type-errors-open.json"
kpis: []
adrs: []
evidence: []
---

# T-P6-603 — The output of a red run alone is kept

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O3).

## Goal
When a test file is red alone and green in vitest, its whole output of the red run can still be read the next day, and the report says where it is.

## Why
In the first round of gate A (2026-12-29, 04:35 to 05:00, commit 18afa1b5e) `packages/cli/test/lean-wall.test.ts` was red alone and green in vitest. The reason stood only in the log of the cli suite. The second round of the gate wrote a new log with the same name, so nobody can say which row was red. The record keeps the words "red alone, green in vitest" and no reason. The file tests the wall that the gate was about to land, so the merge had to wait for new runs.

## Instructions
1. Keep the whole output of each run alone that was red, not its last 4,000 characters, beside the records, in a file of its own for each run. The name holds the test file, the commit and the time.
2. The record "red alone, green in vitest" and the "NOT JUDGED" of `check-gate-readers.mjs` name that file.
3. Keep the load of the machine during the run with it.
4. Old outputs are removed by age and by number, as the records are, never because a new run starts.
5. Test it with files made for the purpose in a folder of the test. No planted mistakes in the wall, or in any program outside the closed box.

## Acceptance criteria
- [x] A row: a file that is red alone and green in vitest; its whole output is in the file that the report names.
- [x] A row: a second run of the same file, green or red, leaves the first output as it is.
- [x] A row: old outputs are removed by age and number.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T18:46Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-603` on `tsl/T-P6-595`. Each run alone that is red writes its whole output to `red-outputs/<test file>.<commit>.<time>.<process>.txt` beside the records, with the lowest and highest load of the machine during the run. The line of the check names it, for a red that is final too. So does the record "red alone, green in vitest", and with it the "NOT JUDGED" of `check-gate-readers.mjs`, which prints the reason of the record. `scripts/test-record.mjs`, which the gate starts for a changed test without a record, does the same.
- **Removal:** by age, as the records, and of the rest all but the newest 200 (`pruneRecords`). An existing file is never written over. When an output cannot be kept, the line says so and the check goes on.
- **Files outside the first list:** `declared-inputs.mjs` has red runs of its own; `scripts/test-record.mjs`; `tests/test-record.test.ts` for the row about removal. Amended on main.
- **Commands:** `test-reuse`, `test-reuse-commands` and `test-reuse-during` 104 of 104; `test-record.test.ts` 226 of 226. The static steps are run on the commit.
- **Note:** with TMPDIR in `/tmp`, 18 rows of `test-record.test.ts` about mounts are red, on main too: their boxes put an empty `/tmp` over the tree of the test. With TMPDIR in the worktree, as every check sets it, they are green.
- **Mistakes planted, 12, all found:** only the end kept; one name per test file; written over; the record, the line and the final red not naming the file; not kept ends the check; the number and the age not looked at; the newest removed; a new run removing; the load left out.
- **Not run:** no row has a file with a declared list, or the command `test-record.mjs`, that is red. No `pnpm check`.
- **Next:** review. It lands after T-P6-595.

### 2026-12-29T19:22Z · obj-O7 · the four findings of the review
- **Limits in bytes:** one output 4 MiB, above that its beginning and its end with a line that says how much is left out; all together 256 MiB, the newest that fit. The number stays at 200. The folder is cleaned when a check begins, so it can be larger than that until the next one.
- **Not kept is said, and nothing ends:** the guard is in `keepRedOutput` itself, so `scripts/test-record.mjs` has it too.
- **Only the owner reads them:** the folder is 0700, the files are 0600.
- **`tests/test-record.test.ts`:** the import in the text of the made-up tests is back as it was.
- **Mistakes planted, 9 more, all found:** one output or the folder without a limit; only the beginning kept; the sizes not added up; the file or the folder open to all; not kept ends the check; written over; the number not looked at.
- **Commands:** `test-record`, `test-reuse` and `gate-readers.test.ts` on the head that stands on the repaired T-P6-595; the static steps on the commit.

### 2026-12-29T22:04Z · obj-O7 · rebased, and the type errors of one test file
- **Rebased** onto T-P6-595 on main. In `test-reuse.mjs` main had changed the same lines (T-P6-580: a file whose extractions do not say runs again; the time of a file). Both stand: the whole output is kept for the red run, and the time and the loads are those of that run, not of the runs after it.
- **Types:** the 6 errors of `tests/test-reuse.test.ts` are gone from `tests/type-errors-open.json`. `finished` (`test-record.mjs`) says what it takes and gives. A comment and tests only.
- **Commands:** `node scripts/check-test-types.mjs` ok, 9 files open with 130 errors; `test-reuse`, `test-record`, `gate-readers` and `shadow-extractions.test.ts` 358 of 358.

### 2026-12-29T22:08Z · obj-O1-rev-262 · review → done
- **Read:** `git range-diff` of the two reviewed commits, and f9c526a61 whole (comments on types, three lines of the test).
- **The place where T-P6-580 had changed the same lines** (`startReuse`) is joined rightly: the whole output is taken from the first run, before the file runs again for the shadow. The time and the loads are those of that first run. The runs again keep only the end of their output, as on main, so no whole output gets into the notes of the shadow.
- **Ran on f9c526a61:** `static-steps`, `guards` (489), `source-readers` (315) and `source-rows`, green; `gate-together` and `temporary-room` 51 of 51.
- **By the author on f9c526a61:** `test-reuse`, `test-record`, `gate-readers` and `shadow-extractions` 358 of 358. The review before the rebase, with a red output of 7 MB, was on 6ebb8d504.
- **Not run:** a real gate, and a file that is red alone and has to run again for the shadow at the same time; that was only read.

### 2026-12-29T22:56Z · obj-O7 · two red rows of tests/declared-inputs.test.ts, found at the landing
- **What was red:** both rows come from this task. I had not run that test file after the rebase, and the entries above do not name it.
- **"name a script with all that it imports":** `tests/test-reuse.test.ts` imported `check-gate-readers.mjs` for one assertion, and with it `gate-rules.mjs`, which must not be on its list (T-P6-622). The import is gone. The row now asserts what the record holds: the reason, and nothing but the test on its list. That such a record is excused is a row of `tests/gate-readers.test.ts` already.
- **"that names a file which is not there gives no key":** the place of the output stood between "spoiled" and the reason. It now stands before "with every file outside its declared list spoiled".
- **Commands:** `declared-inputs`, `test-reuse` and `gate-readers.test.ts` 136 of 136.
- **Not from this task:** two rows of `tests/noted-extractions.test.ts` are red on main without it too (T-P6-643).

### 2026-12-29T23:04Z · obj-O1-rev-262 · the repair after `done`, read: right, stays done
- **Read:** c6a58ba05, two files of code and tests. The place of the output now stands before the words about the declared list; no script reads that line, and the rows that look for its parts still hold. `git diff 4a02f6586 2dd6f48b3` is empty: below the repair stands what I approved.
- **The row in `tests/test-reuse.test.ts`** now holds that the record gives its reason and names nothing but its test. `unmeasured` excuses exactly such a record, and its row for `tests/b.test.ts` in `tests/gate-readers.test.ts` says so. No single row goes the whole way any more; two rows that meet at the same shape are enough.
- **Ran on c6a58ba05:** `declared-inputs` and `test-reuse` whole, 103 of 103; `static-steps`, `guards` (489), `source-readers` (315) and `source-rows` (74), green.
- **Not asked before:** my entry above did not name `tests/declared-inputs.test.ts` as not run after the rebase. It should have.
- **Not run:** mutants of this repair; `gate-readers` by me (by the author, on the same text). Whole suites: in the gate.
