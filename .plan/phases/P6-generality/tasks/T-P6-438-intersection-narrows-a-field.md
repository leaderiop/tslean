---
id: T-P6-438
title: "An intersection that narrows a field of a record is refused TSL-E108: `Trace & { readonly allowed: true }`"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T21:49Z
size: M
priority: normal
depends_on: [T-P6-413]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/fixtures/intersection-narrows-a-field/**"
  - "packages/translate/test/recorded/requests/translate/intersection-narrows-a-field.json"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/components/016-construct-coverage.md"
  - ".reports/tsl/census/**"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-469.md"
  - "packages/translate/test/constants-of-a-type.test.ts"
  - "packages/translate/test/fixtures/constants-of-a-type/claims.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-469
---

# T-P6-438 — An intersection that narrows a field is a record with the narrower field

> **Filed 2026-12-27T21:49Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the census of T-P6-413.

## Goal
`A & B` of records is the record of all their fields, also where both have a field and its types differ: the field has the type that the checker gives it in the intersection.

## Why
```ts
export type AllowingTrace = Trace & { readonly allowed: true }   // TSL-E108: conflicting types for property allowed
```
In qadi 26 diagnostics follow from this and from `DenyingTrace`: `Decision`, `DecisionOutcome`, `SinkRecord` and `StoredRecord` hold them, so the refusal is named at each use of these types.

## Read first
- The refusal "conflicting types for property" in `packages/front/src/types`
- EL-COMP-018, and the widening of one record to another in `packages/translate/src/convert.ts`

## Instructions
1. One rule for every such intersection, not for these two types: the type of a shared field is the one the checker gives the property of the intersection, when that maps and is one of the types written, or a literal of it. Measure first which other forms occur.
2. A field that no value can have (`string & number`) stays refused.
3. A value of the intersection lands at each of its members by the conversion of records. A value of a member lands at the intersection only where the program shows the narrower field (a predicate, a literal).
4. A recursive member keeps its own type below: the children of an `AllowingTrace` are `Trace`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/intersection-narrows-a-field.test.ts packages/translate/test/intersection-narrows-a-field.test.ts` → exit 0, red before the change
- [ ] Values built, narrowed by a predicate and passed at both types equal Node in real Lean: a literal, a variant of a union, an optional field made required, a recursive record, a type of another module
- [ ] What no value can have, and a method or a function field whose types differ, stay refused with a clear message
- [ ] The census of qadi before and after, with the reason for each code that rises
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An intersection with a member that is no object (`ZodIssueOptionalMessage & …` over a union).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:45Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the coverage row of an intersection, and the census of qadi, whose outcomes change.

### 2026-12-28T01:03Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the spread of a record that a type predicate claims, and the recordings. An intersection that narrows a field makes the claim of three functions of `text-cast-to-a-tag` a checked one, and they ended in a model failure.

### 2026-12-28T01:34Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the helper that runs functions as Node, which can now say where the model must fail.
- `depends_on`: T-P6-426 is out. It was there for the order of the work alone: the branch stands on T-P6-413 without it, and no source file is changed by both.

### 2026-12-28T02:30Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, whose list has the new read of the checker.
