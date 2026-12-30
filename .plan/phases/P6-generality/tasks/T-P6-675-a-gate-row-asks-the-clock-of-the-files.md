---
id: T-P6-675
title: "The rows of the gate that look at a time ask the clock that the gate asks"
phase: P6
lane: process
status: done
owner: obj-O6
claimed_at: 2026-12-30T00:20Z
size: S
priority: normal
depends_on: [T-P6-668]
human_gate: null
touches:
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-675 — The rows of the gate that look at a time ask the clock that the gate asks

> **Filed 2026-12-30T00:20Z under PROTOCOL §16** (O3) by obj-O6, on the coordinator's order.

## Goal
`tests/gate.test.ts` is green in a run for a record too, so it gets a record and runs only when what it reads changes.

## Why
A row of T-P6-595 compares the time that the gate gave to its early question with `Date.now()` of the test. The gate takes that time from the files. A run for a record has its date 1000 days ahead (`test-record-clock.mjs`), the files do not, so the row is red there and green in vitest. The file has no record and runs in every gate.

## Instructions
1. The row takes its bounds from the clock of the files. The file stays in the rule: no `clock: true`, no entry in a list.
2. Look with one search whether another test file compares with the real clock of a program that it starts.

## Acceptance criteria
- [x] The file is green with the date of a record run; red before
- [x] A gate that gives its question another clock turns the row red
- [x] What the search found is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T00:53Z · obj-O6 · claimed → review
- Did: tests only. The row in `tests/gate.test.ts` holds the time that the gate gave to its question between two times of the files (`timeOfFiles`), one from before the gate and one from after it. The row in `tests/gate-readers.test.ts` gives the end of a run by the clock of the process and the time of its file by the clock of the files.
- Acceptance: with the date of a record run (`NODE_OPTIONS=--import=…/test-record-clock.mjs`) both rows are red before and green now; without it both are green. `node scripts/test-record.mjs run tests/gate.test.ts tests/gate-readers.test.ts`: exit 0, both green alone, 59 passed; at the second call `gate.test.ts` is reused and not run.
- `gate-readers.test.ts` still runs each time, for another reason that is right: it asks git about this repository. Before, it ran twice, the first time red.
- The search: the uses of `Date.now()`, `new Date()` and `mtimeMs` in all test files, read, and 19 of the files that compare times run with the date moved (977 of 994 rows green, 17 red). One red row is that of `gate-readers.test.ts`. The other 16 are in `packages/cli/test/build-store.test.ts`: there the store of the product compares the times of its files with its own clock, and no program that the test starts is meant. That is code of the product, so it is not changed here.
- Tree: code head 706d036d0, on T-P6-668 (8156d7533).
- Baseline-only: no
- Probes: 2 mutants by hand, 2 killed: the gate gives its question `Date.now()` (`gate.mjs`, with the date moved); `--since` asks for the end of the run in place of the time of the file (`check-gate-readers.mjs`).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: f4db81401, 706d036d0
- Deviations: none
- Open: `build-store.test.ts`, as above; the file runs in half a second.
- Next: lands after T-P6-668.

### 2026-12-30T00:59Z · obj-O1-rev-262 · review → done (head c2123c6d9)
- **Read:** the whole diff to 8156d7533. The bounds in `gate.test.ts` are closer than before: the time lies between two times of the files around this gate, not in the last ten minutes. In `gate-readers.test.ts` the end of the run and the time of the file have a clock each, as in a real record.
- **Run by me on c2123c6d9:** both files, 59 of 59 with the real date and 59 of 59 with the date moved. With the two test files of 8156d7533 and the date moved, 57 green and exactly the two rows red. `static-steps`, `guards` (489), `source-readers` (315), `source-rows` (74) green.
- **By the author, not repeated by me:** the two mutants, the record run with its reuse at the second call, and the search over the other test files.
- **`build-store.test.ts`:** open here, filed as T-P6-676.
- Whole suites: in the gate. The change touches two test files only.
- **Valid for:** c2123c6d9, and a move of it whose range-diff shows only "=".
