---
id: T-P6-476
title: "A long chain of types that name each other ends in a stack overflow, or in 4 GB of comments"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-28T06:49Z
size: M
priority: normal
depends_on: [T-P6-435]
human_gate: null
touches:
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.codec.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-476 — A chain of types may be as long as the program is

> **Filed 2026-12-28T06:49Z under PROTOCOL §16** by obj-O7, a slice of O7. T-P6-464 catches what remains.

## Goal
No walk that goes from a type to the types its declaration names needs a stack as deep as the chain is long.

## Why
Counted at 938bac3f6 (T-P6-435), one process of 4 GB for each shape. Source nested deeper than 256 levels is refused (TSL-E006), and so is a deep structural type (TSL-E118); only a chain through names has no bound. A chain of 600 to 1,000 interfaces, each of which has the next one in a field, ended the run where a value of one chain is converted to another, or claimed to be of it. A chain of 3,200 lost its function to TSL-E241 without any conversion. A chain of 2,500 whose last type has no codec took more than 4 GB, since each type writes the whole path to the reason into a comment.

## Read first
- `packages/tsir/src/graph.ts` (`walked`, `deeper`); T-P6-435

## Instructions
1. Repair by the count, what an ordinary program reaches first.
2. Repeat the count after each repair: one overflow hides the next.
3. List what stays, for T-P6-464.

## Acceptance criteria
- [ ] Each shape of the count passes 3,200 types, with an overflow that extraction catches counted as a failure.
- [ ] No outcome and no Lean text of a recorded program changes.

## Out of scope
- Chains that are slow and do not overflow.

## Handoff notes
