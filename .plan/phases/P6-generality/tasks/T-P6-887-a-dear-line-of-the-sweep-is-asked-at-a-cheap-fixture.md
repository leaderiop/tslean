---
id: T-P6-887
title: "A dear line of the panic sweep is asked at a cheaper fixture, where that proves the same"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T09:21Z
size: M
priority: normal
depends_on: [T-P6-884, T-P6-886]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/lower-panic-places.json"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-alias-names/**"
  - "packages/front/test/fixtures/panic-packages/rest/**"
  - "fixtures/provenance/packages_front_test_fixtures_panic-alias-names.md"
  - "stryker.config.skip.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-887 — A dear line of the sweep is asked at a cheaper fixture

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the count of `lower-panic-fixtures` for T-P6-851.

## Goal

`lower-panic-fixtures` loses a large part of its time, and no protection that a row holds today.

## Why

- Each line of our code that asks the checker is tried with a panic at the first fixture that reaches it, dear or cheap. The sweep of this file makes 872 runs in 520 s.
- Counted from those runs: for 240 lines another fixture that reaches the line is cheaper, 194 s in all. 80 of them make up 136 s, 70 %. Three dear fixtures have 82 of the 240 lines and 123 s: `expr`, `unknown-inspection`, `literal-node-text`.
- The cost of a run at the new fixture is taken as the median of its runs there. The numbers are of main before T-P6-884 and T-P6-886 and have to be counted again after them.

## Conditions (of the coordinator)

- A line moves only if the row at the new fixture is red too when the protection of that line is taken out. That both fixtures reach the line proves nothing.
- Only the few lines that make up most of the saving move.
- A fixture that was built for its line keeps it.
- The choice stands in a table with a check. It is not made anew at each run, or a new fixture would move lines without a word.

## Acceptance criteria

- [ ] The count again on main with T-P6-884 and T-P6-886
- [ ] For each line that moves: what was taken out, red at the old fixture, red at the new one
- [ ] A line whose row stays green at the old fixture with its protection taken out is reported by itself: it is a hole of today
- [ ] The 31 rows of `NAMED_KILLS` in `lower-panic.test.ts`, each shown red with the wrap of its line taken out (counted 2027-01-02 by the reviewer of T-P6-882: 15 stay green, 7 since the read has moved, 8 since no read of the line lets anything through at that fixture). The 7 get the right read. For the 8 first a fixture where the protection matters, also a small one of its own; only if there is none by construction the row goes, with the reason, and with a word whether the protection is still needed. No wrap is taken out because of this
- [ ] Each of these rows states how many reads its line has at its fixture and is red when that number changes
- [ ] The table, and a check that is red for a line that no fixture of the table reaches, for one that is gone, and for one that has moved without an entry
- [ ] Processor time of the file before and after

## Progress log

- 2027-01-02 (obj-O1): the part about `NAMED_KILLS` does not wait for T-P6-884 and T-P6-886: it is an alarm that is missing today. Branch `tsl/O1-named-kills`.
