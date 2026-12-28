---
id: T-P6-484
title: "Each read of a value of a large union fetches all members of the union again, and the generator of test values needs a stack as deep as a chain of records"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-28T08:04Z
size: S
priority: normal
depends_on: [T-P6-476]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/test/large-unions.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-484 — A union of many members is read once

> **Filed 2026-12-28T08:04Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order after T-P6-476.

## Goal
1. The time of an extraction grows about in line with the members of a union, as far as the compiler of TypeScript itself does.
2. The generator of test values needs no stack as deep as a chain of records is long.

## Why
Measured at 850e74bb5 on a busy machine: one union of n records, one function that tells them apart.

| members | `switch`: `tsc` | `switch`: extraction | `if` for each: `tsc` | `if` for each: extraction |
| --- | --- | --- | --- | --- |
| 100 | 0.6 s | 1.2 s | 0.5 s | 1.9 s |
| 200 | 0.7 s | 2.3 s | 1.6 s | 9.5 s |
| 400 | 1.0 s | 4.4 s | 8.2 s | 38 s |
| 800 | 0.7 s | 16 s | 81 s | |
| 1,600 | 0.9 s | 45 s | | |

- **`switch`: the growth is ours.** At 800 members the parts of a union are fetched 7,213 times, 7,211 of them for a type that was asked before, and each answer lists all members. At 1,600 that is 2.1 GB of answers and 23 of the 45 s.
- **`if` for each member: the growth is TypeScript's.** To know the type of a value below i guards it goes through all of them, for each read, and it keeps the answer for one expression only. `tsc` alone needs ten times as long for twice the members. We ask about five such expressions for each guard (`u`, `u._tag`, the comparison, `u` and `u.v` after it), so we need four to five times what `tsc` needs. Below that floor nothing can be repaired here.
- `drt/src/arbitrary.ts` `visit`: 2,000 records that each require the next pass, 3,200 end in a stack overflow.

## Read first
- `unionParts` and `typeAt` in `packages/front/src/tsapi.ts`; T-P6-481 (what is fetched when a project is opened, and its warning on answers that differ); `walked`, `deeper` in `packages/tsir/src/graph.ts`

## Instructions
1. The members of a type are fetched once for a checker. A contained panic is not kept.
2. Do not ask for the type of an expression that needs none, where the answer is known without it (the comparison).
3. The generator as in T-P6-476.

## Acceptance criteria
- [ ] `switch` over 1,600 members takes about four times as long as over 400
- [ ] `if` for each member: the ratio to `tsc` before and after
- [ ] A row that counts the requests, red before
- [ ] The generator passes 3,200 records, and gives the same values for the same seed
- [ ] No outcome, TSIR or Lean text of a recorded program changes

## Out of scope
- How long TypeScript itself takes for a chain of guards.

## Handoff notes
