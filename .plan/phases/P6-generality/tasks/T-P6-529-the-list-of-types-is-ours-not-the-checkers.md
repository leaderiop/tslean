---
id: T-P6-529
title: "The sequence of a module's types, and the fault a refused type names first, do not follow the checker's order"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-401
claimed_at: 2026-12-28T17:55Z
size: S
priority: normal
depends_on: [T-P6-504]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/member-order.ts"
  - "packages/front/test/type-order.test.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "stryker.config.skip.json"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-discriminated-unions.md"
  - "spec/changes/CCR-EL-529.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-529
---

# T-P6-529 — The list of types is ours, not the checker's

> **Filed 2026-12-28T16:48Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order: what T-P6-504 leaves open.

## Goal
The same source gives the same TSIR, byte for byte, in whatever order the checker lists properties and union members.

## Why
T-P6-504 takes the order within a type from the source. Two things still follow the checker: the sequence of the declarations in a module's `types`, because types are registered as they are met, and which of several faults a refused type names first. A list that depends on the checker changes keys and recordings without a reason, when TypeScript has a new version or a file moves.

Measured on 2026-12-28, on every 8th fixture project (81 of 646), with the lists of the checker reversed:
- Properties reversed: 5 projects differ. `adapter-async`, `field-callee`, `library-container-names/class` and `other-modules` name another refusal code; in `translate/false-theorems` the types are in another sequence.
- Union members reversed: 7 projects differ. `nil-key-at-open-union/calls` and `untagged-record-union` have the types in another sequence; `library-container-names/class` names another code; `adapter-async`, `literal-or-record-union`, `string-or-array-unions` and `enum-collision` have another message text.
- In none of the sample does a declaration differ, or whether something is accepted. No golden of the corpus differs.

In general a declaration can differ (review of T-P6-504, ab8aa09ce4c03d8c2). Two spellings of one record with no name share a declaration, and the first one mapped gives its order: `interface Z { readonly f: { readonly a: number; readonly b: string }; readonly g: { readonly b: string; readonly a: number } }` gives `RecordAB` as `a b`, and with the properties reversed as `b a`. No other checker is needed for it: with `Z` merged from two files, one with `f` and one with `g`, swapping the names of the files swaps the fields.

## Read first
- T-P6-504, `packages/front/src/types/member-order.ts`, and the row of `type-order.test.ts` that reverses the properties

## Instructions
1. Walk the properties and the union members in the order of T-P6-504 already when they are mapped, or give the list of types an order of its own at the end. Compare the two: the first settles the refusals too, the second changes less.
2. The message texts that list members use the same order.
3. A row for the record in two spellings, with the properties reversed and with the two files swapped.
4. The test reverses union members as well as properties, and compares the whole output with its refusals.

## Acceptance criteria
- [ ] With properties reversed, and with union members reversed, every fixture project gives the same TSIR, codes and messages; red before the change
- [ ] Changed goldens and recordings differ in sequence, code or message only, each listed in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
