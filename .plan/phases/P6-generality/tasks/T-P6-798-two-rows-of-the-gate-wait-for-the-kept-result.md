---
id: T-P6-798
title: "Two rows about the gate wait until the gate has kept a result, and a mutant is never lost in a folder that cannot be written"
phase: P6
lane: process
status: claimed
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

- [ ] With a longer time between the line and the end of a check, the old rows are red and the new ones green
- [ ] The row for hand-mutants is red when the start version is removed before the file is back

## Handoff log
