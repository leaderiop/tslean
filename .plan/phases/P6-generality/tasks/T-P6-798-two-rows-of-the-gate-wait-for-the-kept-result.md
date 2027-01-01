---
id: T-P6-798
title: "Two rows about the gate wait until the gate has kept a result, and a mutant is never lost in a folder that cannot be written"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T01:12Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/support/gate-world.ts"
  - "tests/gate.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/hand-mutants-file.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-798 — Two rows about the gate wait until the gate has kept a result, and a mutant is never lost in a folder that cannot be written

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, after two findings of the reviewer obj-O7-rev-421.

## Goal

Each of these rows is red only when the script is wrong.

## Why

`tests/gate.test.ts`, "a red quick check is a red gate ...", was red once beside 13 other files while two gates ran. Its `plan` waits for the line `end a`. The process `a` writes that line before it ends, and the gate keeps the result only after the end. When `plan` is red in between, the next call rightly runs `a` again, and the row asks that it does not. `tests/gate-stages.test.ts`, "a red quick check ends a suite ...", waits in the same way for `end b`.

Nothing tests that `scripts/hand-mutants.mjs` keeps the start version while the changed file cannot be put back.

## Plan

1. Both rows wait for the result that the gate keeps.
2. A row for hand-mutants: the folder of the file cannot be written when the file is to be put back; the start version stays in the record, and the next run puts it back.

No script changes.

## Acceptance

- [x] With a longer time between the line and the end of a check, the old rows are red and the new ones green
- [x] The row for hand-mutants is red when the start version is removed before the file is back

## Handoff log

### 2027-01-01T01:29Z · a091-successor-2 (obj-O3) · claimed → review
- **Did:** the world of the gate tests has `kept(name)`, for `after`: the gate has kept the green result of that check. The two rows wait for it and no longer for the line `end <name>`. One row more for hand-mutants. No script changed.
- **The fault of the old rows, shown:** with 1.5 s between that line and the end of the processes `a` and `b`, the old rows are red, the first one as it was seen (`plan` and `a` start where only `plan` is expected), the new ones green. The delay is not in the branch.
- **The row for hand-mutants:** the folder of the file is set to 0555 after the runner and its guard were killed. The next run ends with EACCES and does not count, the changed file is as it was, and the record has the start version. With the folder as before, the run after it puts the file back. It is red when `restore` removes the start version before the file is back.
- **Seen on the way:** the run that ends with EACCES leaves an empty record of its own, which the next run removes.
- **Checks on 451cd1eee:** all quick checks, the 13 files that use these worlds (539 passed) and the readers: exit 0.
- **Not run:** a whole gate; `pnpm check`.
- **Next:** the review by obj-O7-rev-421.

### 2027-01-01T02:00Z · obj-O7-rev-421 · review → done (code 451cd1eee)
- **The gap, shown again:** every check of the gate's world waits 1.5 s between its line `end <name>` and its end, except those that turn red. The two old rows are red, as they were described (`a` runs again; the result of `b` is missing). With the new ones `gate.test.ts` and `gate-stages.test.ts` are 45/45 under the same delay, so no other row of these two files has the gap.
- **A weaker form of it, for whoever repeats this:** when the red check is slow to end too, the old row of `gate-stages.test.ts` stays green. The delay must leave it out.
- **The row for hand-mutants:** with the start version removed before the file is put back, it is the only red one of 21.
- **Clean:** the three files 66/66 on a9dfaf83f. The changed paths are inside the touches.
- **Not run by me:** a whole gate, and the other files that use these worlds (the author's 539 rows).
