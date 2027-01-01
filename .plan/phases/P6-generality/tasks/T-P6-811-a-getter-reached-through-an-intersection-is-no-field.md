---
id: T-P6-811
title: "A getter that an intersection reaches is a plain field in the model: two reads count as equal, and in Node they are not"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-01T06:38Z
size: S
priority: critical-path
depends_on: [T-P6-807]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/names.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/member-names.test.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_panic-no-field.md"
  - "packages/front/test/fixtures/panic-no-field/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-826.md"
  - "tests/random-numbers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-826
---

# T-P6-811 — A getter that an intersection reaches is no field

> **Filed 2027-01-01T06:38Z under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. A false result, older than the slice that found it (the names that the checker gives to members).

## Goal

A getter, a setter, `valueOf`, `toString` or `[Symbol.toPrimitive]` of a data type is refused TSL-E310 by whatever way its type reaches it, as in the record alone.

## Why

`class C { get x(): number { return Math.random() } }` and `(o: C & { readonly z: number }): number => o.x`: extracted, with `x` as a plain field. The model proves two reads equal, and in Node they differ. `(o: C)` alone is refused. The mapping of a record asks the question at three of the five places that make fields.

## Plan

1. The question is asked where a field gets its name (`fieldNameOf`), so no builder of fields can leave it out.
2. A mapped type (`Pick`, `Readonly`) makes a new member of a getter: the declaration says what it was.
3. The slice on member names (a `#` member is refused TSL-E107, and no number of the checker reaches a field, a name or a message) is on the same branch. It has no task of its own.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/getter-is-no-field.test.ts packages/front/test/member-names.test.ts` → exit 0, the new rows red before the repair
- [ ] Each form that stays accepted is shown against Node, with a getter that answers otherwise at each read
- [ ] What covers an object with a getter that is given where `{ x: number }` is asked is named here
- [ ] The cost on qadi and `fixtures/generality` is measured
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
