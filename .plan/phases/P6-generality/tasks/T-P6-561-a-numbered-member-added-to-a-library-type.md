---
id: T-P6-561
title: "A member with a number for a name, added to a library type, is read as if it were there"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T20:01Z
size: S
priority: normal
depends_on: [T-P6-544]
human_gate: null
touches:
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/library-added-element.test.ts"
  - "packages/front/test/fixtures/library-added-element/**"
  - "spec/changes/CCR-EL-561.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-561 — A numbered member added to a library type

> **Filed 2026-12-28T20:01Z under PROTOCOL §16** by obj-O9 on the order of the coordinator, found by obj-O1-rev-262 in the review of T-P6-544.

## Goal
A read by a key that the checker types by a member which the program or a package added to a type of the library is refused, by the name of the file that adds it.

## Why
A value of a library type is made without the added member. A read by its name is refused already (T-P6-206, `s.first`, `s["first"]`); one by its number is not:

```ts
interface ReadonlyArray<T> { 5: T }
interface String { 0: "a" }
export const sixth = (s: readonly number[]): number => s[5]  // a list that is too short: failModel, Node gives undefined
export const first = (s: string): "a" => s[0]                // typed as if every string began with "a"
```

Both are extracted under `noUncheckedIndexedAccess`.

## Instructions
1. Refuse the read where the key can be such a number: by an element access, through a constant or a type of literals, and in an array pattern.
2. A read of the same value by a number that nothing added, or by an index the program does not fix, is not touched.

## Acceptance criteria
- [ ] Rows for lists, strings and patterns, red on the code before; rows for the reads that lose nothing
- [ ] Nothing is newly refused in the fixtures without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
