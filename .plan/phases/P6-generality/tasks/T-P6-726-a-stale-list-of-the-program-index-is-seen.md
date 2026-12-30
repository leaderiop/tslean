---
id: T-P6-726
title: "A kept list of the program index is compared with a fresh one"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T19:56Z
size: S
priority: normal
depends_on: ["T-P6-711"]
human_gate: null
touches:
  - "packages/translate/test/program.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-726 — A stale list of the program index is seen

> **Filed 2026-12-30T19:56Z under PROTOCOL §16** (O7) on the coordinator's order, from the review of T-P6-711.

## Goal
A test is red when a list that the program index keeps for a declaration is no longer that of the declaration.

## Why
Since T-P6-711 `packages/translate/src/program.ts` keeps, for each declaration, what one walk of it found, as long as the declaration lives. If a pass changed a declaration in place, a later index would give the old list, and the emitted Lean could be wrong without a word. The reviewer of T-P6-711 compared all kept lists with fresh ones over 13 test files and found no difference, with a patch of the source that cannot stay. No row holds it.

## Scope
1. Over a small set of recorded programs: translate one, with its oracle, then ask the index with the kept lists and an index of the same declarations without them. Every answer is the same.
2. A declaration that is changed in place after the first index makes that comparison red.
3. The types of the recorded programs share parts. The comparison goes by identity and writes none of them out: as JSON, a run was killed at 16 GiB.

## Acceptance criteria
- [ ] The row over the recorded programs, with programs that have references, external uses, a clock read and a function in a field among them.
- [ ] The row with the change in place.
- [ ] The two rows take a few seconds together.

## Log
