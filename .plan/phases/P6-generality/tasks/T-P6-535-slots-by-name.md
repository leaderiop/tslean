---
id: T-P6-535
title: "An object literal costs the square of its fields: the search for functions that are given more looks through all slots for each field"
phase: P6
lane: front
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T17:31Z
size: S
priority: critical-path
depends_on: [T-P6-303]
human_gate: null
touches:
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-535 — The slots of a type are found by name

> **Filed 2026-12-28T17:31Z under PROTOCOL §16** by obj-O3-375, a slice of O7, on the coordinator's order. Reviewer: a506a7f575ffdb1ad.

## Goal
To compare the fields of a literal or of a record type with the slots of the place where it lands costs as much as there are fields.

## Why
The row "a 50,000-field object literal is extracted and walked" of `packages/front/test/scale-sweep.test.ts` turned the gate of T-P6-524 red on 2026-12-28: 76.1 s of processor time, limit 75 s. `partsOf` in `packages/front/src/callback-arguments.ts` looks through all slots for each field, since T-P6-303 (a2df4fb53). One extraction takes 2.0 s for 5,000 fields, 5.0 s for 10,000 and 14.4 s for 20,000. `noteLandings` in the same file does it for two record types, and `slotType` in `packages/front/src/ownership/exact.ts` for one more reading.

## Instructions
1. Take the slots from a `Map` by name, built once per call. All slots of one name stay, in their old order, and the fields keep theirs. A place without slots still gives `undefined`.
2. Compare with the old search on generated unions and literals. The old search stays in the test only.
3. Count the steps for one size and for one four times as large.
4. The limit of the 50,000 rows stays at 75 s or comes down, by what the row takes then.

## Acceptance criteria
- [ ] The parts are the same as those of the old search, for all generated types and literals.
- [ ] Four times as many fields take less than five times the steps, for each of the places; red on the old code.
- [ ] The processor time of the row before and after is in the handoff.

## Out of scope
- Other searches of this kind; they are named in the handoff.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
