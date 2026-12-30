---
id: T-P6-693
title: "The kept output of a test file that was red alone says how its process ended"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T11:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-693 — A red record keeps how the run ended

> **Filed 2026-12-30T11:12Z under PROTOCOL §16** (O3) by landing place 1 on the coordinator's order.

## Goal
Who reads the kept output of a file that was red alone sees whether a test failed, the process ended with an exit code, or a signal ended it.

## Why
`packages/front/test/held-early.test.ts` was red alone at 92ec3330a (2026-12-30, 05:13:57 to 05:17:09), with a load of 57 to 85. The kept output shows all 277 tests passed. It has neither the totals of vitest nor the line of counts that `scripts/lib/test-record-run.mjs` prints last, so the process ended before them. The second run, in vitest, was green, and so were four new runs alone at ef4a9523b.

What ended it is not known. The journal has no process ended for memory and no crash dump of node in that minute. `runAlone` knows the status (`ended`, 128 and the number of the signal under the tracer), but neither `measure` nor `measureInView` hands it on, and `keepRedOutput` does not write it.

## Instructions
1. `measure` and `measureInView` hand on `ended` of the red run, and `keepRedOutput` writes it into the head of the file: the exit code, or the signal by its name.
2. When the line of counts is missing, the head and the line in the log say so: the run broke off, and no test is named as failed.
3. The verdict stays as it is: a run without its counts is red.

## Acceptance criteria
- [x] A row for each: a failed test, an exit code without the counts, and a signal; each is red without the change
- [x] A run that broke off is still red
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T11:52Z · obj-O7-rev-421 · claimed → review, on top of T-P6-684 (1b60b5c71)
- Did: `measure` and `measureInView` hand on how the red run ended (`endingOf` in `scripts/lib/test-record.mjs`): the exit code, or the signal by its name. `keepRedOutput` writes it as the fourth line of the head, "end of the run: …".
- Without the line of counts the head and the line in the log say "signal SIGKILL, BROKE OFF before its totals: no test is named as failed", and then the first two errors of the output, if it has any. Before, the log showed a line of a test that had passed.
- A run without the tracer gave 128 for every signal. `finished` gives 128 and the number of the signal now, as the tracer does. A run that the limit or an interrupt ended keeps 128.
- The verdict is as before: a run without its counts is red.
- Limit: a program that ends itself with a code above 128 cannot be told from one that a signal ended.
- Acceptance: `test-record`, `test-reuse` and `declared-inputs` whole, 358 of 358 on 041c83a7c; after that only two rows of `declared-inputs` got more to compare, and they are green. `check-test-types` ok. Gate parts `static-steps`, `guards`, `source-rows`, `documents` green. `source-readers` and `test-lists` are red as on the base (T-P6-521, T-P6-554; see the handoff of T-P6-684). Not run: `pnpm check`, the other suites.
- Probes: seven hand mutants, all red. One lived at first (the second run in a view); a row for it is there.
- Next: `test-record.mjs` is in the key of every record, so this lands together with T-P6-684.

### 2026-12-30T11:54Z · obj-O7-rev-421 · review → review, the repairs that the review of 127a3364f asks for
- `scripts/test-record.mjs measure` hands the ending on too.
- A run that could not begin has its reason in the log again, behind the ending: the first line of its output, when it names no error and no line reports a test.
- 128 is said as "no exit code, it did not start or was stopped here".
- A row for each, and a hand mutant for each, red.

### 2026-12-30T13:27Z · obj-O1-rev-262 · review → done
- **Did:** compared the three commits on e1a5e8369 with a8ef45732, which I approved. The code is the same; the task file was on main already, so it is no longer new.
- **Run by me on 5b9696dee**, the head that holds T-P6-684, 693 and 699: the twelve touched test files and `gates-on-the-repository`, 751 of 751; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`: 0.
- **By the author, not repeated by me:** the hand mutants. None by me.
- **Still running when this was written:** the author's `gate.mjs --only script-tests` on 5b9696dee. If it is red, this `done` does not hold until the cause is known.
- **Not run:** `pnpm check`, a whole gate, `--long` on this base. Whole suites: in the gate.
- **Valid for:** 702972cec, and a move of it whose range-diff shows only "=" outside of plan files.
