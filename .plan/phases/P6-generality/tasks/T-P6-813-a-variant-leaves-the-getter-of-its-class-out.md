---
id: T-P6-813
title: "A class with a getter is refused as a member of a union or of an intersection even where nobody reads the getter, while the class alone is accepted without it"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-01T09:06Z
size: M
priority: normal
depends_on: [T-P6-811, T-P6-812]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/getter-of-a-variant.test.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-no-field/input.ts"
  - "packages/translate/test/getter-of-a-variant.test.ts"
  - "packages/translate/test/fixtures/getter-of-a-variant/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*getter-of-a-variant*"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-832.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-813 — The variant of a class leaves its getter out

> **Filed 2027-01-01T07:48Z under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. Programs that T-P6-811 refuses and that can be accepted.

## Goal

A class with a getter is accepted as a member of a union with a tag, or of an intersection, as it is alone: the record has its fields, the getter is none of them, and a read of the getter is refused.

## Why

`class A { readonly tag = "a"; readonly v: number = 0; get twice(): number { return this.v * 2 } }`: `(r: A): number => r.v` is extracted, with the record `{ tag, v }`, and `r.twice` is refused TSL-E310. `(r: A | B)` was extracted with `twice` as a plain field, which is false in Node. Since T-P6-811 it is refused TSL-E310 even where nobody reads `twice`. No declaration of qadi or of the measured packages of `fixtures/generality` is lost by it; three older test rows had the form.

## Plan

1. The variant of a class, and the part of an intersection that is one, has the fields that the class alone has (`ownFields` in `types/collect.ts`).
2. A record that leaves the getter out is **not exact**: the object in Node has a further name on its prototype. It stands on the rule of T-P6-812, so no optional field of that name is filled with "absent".
3. An interface or an object type with a getter (`{ get x(): number }`) has no class that says what its value holds: it stays refused.

## Acceptance criteria

- [ ] Each place where such a variant is converted, spread, compared or asked with `in` has a row against Node: the value of Lean is that of Node, or the program is refused
- [ ] A read of the getter through the union and through the intersection is refused TSL-E310
- [ ] `eitherTag` of `record-class-literal-extra-members.test.ts` is extracted again
- [ ] The cost and the gain on qadi and `fixtures/generality` are measured
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T09:06Z · obj-O7-rev-421 · claimed
