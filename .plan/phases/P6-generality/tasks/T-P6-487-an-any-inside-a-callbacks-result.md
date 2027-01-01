---
id: T-P6-487
title: "An `any` inside the result of a callback is refused with a reason about a record"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T06:06Z
size: S
priority: normal
depends_on: [T-P6-334]
human_gate: null
touches:
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/fixtures/panic-any-given-back/**"
  - "fixtures/provenance/packages_front_test_fixtures_panic-any-given-back.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/any-given-back-by-a-callback.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-825.md"
  - "packages/front/test/element-of-narrowed-unknown.test.ts"
  - "packages/front/test/fixtures/element-of-narrowed-unknown/refused.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-825
---

# T-P6-487 — A callback that gives an `any` back, at any depth, is refused for the `any`

> **Filed 2026-12-28T08:26Z under PROTOCOL §16** by obj-O1-rev-401, a slice of O9, on the coordinator's order. Found by agent a868d9042a7000864 in the review of the repair of T-P6-334 (f923f9d30).

## Goal
A call whose callback gives back a type with an `any` anywhere in it is refused with the reason that the program without T-P6-334's rule had: it names the `any`, or the part of the type that cannot be read.

## Why
T-P6-334 types a call by the type its place demands when the checker's own type of the call has no TSIR type. That is meant for a result that is inferred too narrow (`kids: never[]`). A result with an `any` has no TSIR type either, so the place decides, and the later flow check refuses the call with a reason about a record that the program does not have. The repair in T-P6-334 asks only the inferred type itself.

`v` is `unknown`, proved a list by `Array.isArray(v)`:

| callback | demanded | before T-P6-334 | with it |
| --- | --- | --- | --- |
| `v.map((x) => x)` | `readonly unknown[]` | `TSL-E100` | `TSL-E100`, repaired |
| `v.map((x) => [x])` | a list of `unknown` values | `TSL-E100` | `TSL-E305` |
| `v.map((x) => ({ x }))` | `unknown[]`, `{ x: unknown }[]` | `TSL-E214` | `TSL-E305` |
| `v.map((x) => ({ x, k: [] }))` | a list of `unknown` values | `TSL-E116` | `TSL-E305` |

A wrong text, no wrong result: each is refused before and after. Where the `any` comes from `JSON.parse` inside a record or a list, the reason is `TSL-E100` and fits.

## Read first
- `demandedResult` in `packages/front/src/lower/expr/callback-place.ts`; `libraryCallFlowRefusal` in `packages/front/src/lower/call-flows.ts`, which writes the reason that does not fit

## Instructions
1. The class is an `any` anywhere in the callback's result: in a list, a record, a union, a type argument, at any depth, also in a type that contains itself.
2. The forms T-P6-334 accepts stay accepted, `{ ...q, kids: [] }` in all its places, also where another field of the record is refused for a reason of its own.

## Acceptance criteria
- [ ] A row for each form of the table, and for an `any` in a union and in a type argument, red before
- [ ] No status of a fixture program changes, and the list of the codes and texts that change is in the handoff
- [ ] No recording changes

## Handoff notes
