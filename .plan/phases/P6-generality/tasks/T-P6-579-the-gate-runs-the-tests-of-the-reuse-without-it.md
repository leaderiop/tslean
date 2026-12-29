---
id: T-P6-579
title: "The gate runs the tests of the reuse once more without it"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-29T00:14Z
size: S
priority: normal
depends_on: [T-P6-577]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-579 — The gate runs the tests of the reuse once more without it

> **Filed 2026-12-28T23:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change that breaks a test only where nothing is reused (`TSL_TEST_FRESH=1`) is red in the gate and not first in the daily check.

## Why
Red in the check of 9c71f40be (T-P6-577): only the daily check sets the variable, so no gate could see it.

## Instructions
1. A check of the table that runs, with `TSL_TEST_FRESH=1`, the test files that set the variable themselves, when the change reaches one of them. The files come from a rule over their text, not from a list by hand: today `sweep-program-reuse`, `kept-checker-panic-runs` and `extract-cache` of `packages/front`.
2. The records of a run with the variable never stand for one without it, nor the other way round.

## Acceptance criteria
- [x] The change of T-P6-577 taken back is red in this check
- [x] A new file that sets the variable is run without an edit of the table
- [x] Its cost, in processor seconds
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:14Z · obj-O3-375 · ready for review
- **Head** c8c6689bc on `tsl/T-P6-579-reuse-in-the-gate`, one commit on main, worktree /home/yopu/Project/Perso/tsl-O3-pool.
- **What it does.** A row `tests-of-the-reuse` in `scripts/lib/gate-rules.mjs`, asked for by a change below `packages/*/test/`. It runs, with `TSL_TEST_FRESH=1`, the test files that set the variable themselves (`stubEnv("TSL_TEST_FRESH"`) and that changed or reach a changed helper. When none did, it runs nothing. Today these are the three files of `packages/front`.
- **The fault of T-P6-577 taken back** (`sweep-program-reuse.test.ts` as before it): red with the command of this check, 1 of 25; green with the file as it is on main.
- **Records.** The command starts vitest through `env` and with files, so it is no suite of a package: neither the record of a suite nor the records of single files are read or written.
- **Cost,** processor seconds with one worker: sweep-program-reuse 17, kept-checker-panic-runs 19, extract-cache 14. All three run when `kept-checker.ts`, `extract-cache.ts` or `reuse.ts` changed; most changes of a test run nothing.
- **What it does not find:** a new test about the sharing that forgets to set the variable, and a test that needs the work of another. Both stay with the daily check, which T-P6-583 lets name them without turning the reuse off.
- **Run:** gate-table, gate, gate-readers, gates-on-the-repository, 92 of 92. Two rows of gate-table list the checks of a changed test file and got the new name. Not run: a whole gate, the full check.

### 2026-12-29T00:21Z · obj-O3-375 · the review's findings, repaired; head 3f4b3c89a
- A changed fixture of a package is found by the name of its folder, in `aboutTheReuse` alone. A change of `packages/translate/test/support/no-defects.ts`, which every test loads, asks for all; the row is red when vitest gets another `setupFiles`.
- The reviewer's comparison with the records of the three files: nothing missed any more but the two scripts of the recorder, which the tests do not read themselves.
- The row in `tests/gate-table.test.ts` has a fixture of two files, one of the third, one that nobody names, and the set-up file; red without each of the two parts. 38 of 38.

### 2026-12-29T00:28Z · obj-O3-rev-409 · review, approved
- Read: c8c6689bc and 3f4b3c89a, here moved onto main without a change (range-diff "=").
- The question that decides it: can a change below `packages/*/test/` reach one of the three files without being found? I held `aboutTheReuse` against what their records say they read, one changed file at a time. At c8c6689bc it missed the fixtures of all three and the set-up file of vitest; at 3f4b3c89a nothing below `packages/*/test/`.
- The command of the check on the three files: green, 55 of 55. With `sweep-program-reuse.test.ts` as before T-P6-577: red, 1 of 25, and the same file is green without the variable. `tests/gate-table.test.ts` at 3f4b3c89a: 38 of 38. A new test file in another package that sets the variable was asked for without an edit of the table.
- A limit that stays: a fixture is found when the test itself names its folder, not when only a helper does. Today none of the three is in that case; the daily check would see it.
- The cost is the author's number; I did not measure it again. Not run: a whole gate, the full check.
