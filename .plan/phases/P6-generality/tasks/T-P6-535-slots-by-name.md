---
id: T-P6-535
title: "An object literal costs the square of its fields: the search for functions that are given more looks through all slots for each field"
phase: P6
lane: front
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T17:31Z
size: S
priority: critical-path
depends_on: [T-P6-303]
human_gate: null
touches:
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/slots-by-name.test.ts"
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
- [x] The parts are the same as those of the old search, for all generated types and literals.
- [x] Four times as many fields take less than five times the steps, for each of the places; red on the old code.
- [x] The processor time of the row before and after is in the handoff.

## Out of scope
- Other searches of this kind; they are named in the handoff.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:40Z · obj-O9 · claimed → done (review of b8a43590a, moved onto main unchanged)
- **review: approved.** Read: both places in `callback-arguments.ts` and the three callers in `ownership/exact.ts`. Each name keeps all its slots in their old order, the fields keep theirs, a place without slots still gives `undefined`, and the names come from a `Map`, so `constructor` and `__proto__` are names like others.
- Tree: 09a7ae4d1ce0f7c69d9df59c98b39c853c3955cb
- Run by the reviewer at b8a43590a: `slots-by-name`, `callback-signatures`, `ownership-exact` and `ownership-exact-alias-chain`, 687 passed. With the old `callback-arguments.ts` two rows are red.
- Hand mutants of the reviewer, 8, all killed: slots of a name lost, their order turned, an empty list for no slots, only the first slot in the walk, the last field of a name instead of the first, an optional field at its bare type, `some` for `every`, no slot type.
- By the author, not repeated: the extraction with 50,000 fields took 52.5 s of processor time before and takes 9.2 s now, on a busy machine (76.1 s in the gate before). The limit of the two rows is 40 s instead of 75.
- Not shown: that the counting row for `slotTypes` is red on the old `exact.ts`, which has no such function. The row covers the function, not its callers; for these there is the row with 50,000 fields.
- Read, not measured, not changed (author): `state` in `callbackArguments`, and `hiding` against `givesMore`. Both grow with the number of notes, not of fields.
- Not run: the rest of front-suite, the translate suite, `record-tsir --check`. The gate runs them.
- Flakes: none
