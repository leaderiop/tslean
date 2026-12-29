---
id: T-P6-603
title: "The output of a test file that was red alone is kept, and the next round does not delete it"
phase: P6
lane: process
status: claimed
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
- [ ] A row: a file that is red alone and green in vitest; its whole output is in the file that the report names.
- [ ] A row: a second run of the same file, green or red, leaves the first output as it is.
- [ ] A row: old outputs are removed by age and number.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
