---
id: T-P6-62
title: "An object literal of a record class type that carries members beyond the record's fields is refused, not silently narrowed to the record"
phase: P6
lane: front
status: in-progress
owner: wf95-impl-T-P6-62
claimed_at: "2026-12-16T13:46Z"
size: M
priority: critical-path
depends_on: [T-P6-49]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/record-class-literal*.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/admitted.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-62 — An object literal of a record class type that carries members beyond the record's fields is refused, not silently narrowed to the record

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-49](T-P6-49-drt-record-class-members.md)
> **Filed by:** T-P6-49 (wf88-impl-T-P6-49), from the whole-corpus DRT run of the T-P6-09 fixture.

## Goal

A function that builds an object literal at the type of a class the front end admits as a record (T-P6-05, T-P6-09) is translated only when the literal's own properties are exactly the record's fields. A literal that also gives the class's get accessors, methods or other members own properties is refused, located, instead of being lowered to the record of its fields (which drops those own properties).

## Why

T-P6-49 runs the DRT over the whole module `packages/front/test/fixtures/class-member-kinds/admitted.ts`. `literalRect` (`return { w: 1, h: 2, kind: "rect", area: 7, perimeter: 0, scaledArea: () => 0, sumWith: () => 0 }`, result `Rect`) is extracted (pinned by `packages/front/test/class-member-kinds.test.ts`, "a literal of the class type is the record of its fields, with its own `area`"), and the model returns the record `{ w: 1, h: 2, kind: "rect" }`. Node returns an object with four more own properties, two of them functions: the DRT reports a confirmed `unencodable/ok` divergence (`() => 0 could not be cloned`). TypeScript's excess-property check does not fire, because the class type declares those members. The model silently drops observable own properties: a wrong translation (critical-path). `packages/cli/test/drt-class-member-kinds.test.ts` pins that divergence as the only one in the module, until this task.

## Read first

- `packages/front/src/types.ts` `recordClassShape` (what the record of a class is) and the object-literal lowering in `packages/front/src/lower/expr.ts` (how a literal is checked against a record type)
- the T-P6-09 and T-P6-49 handoff logs; `packages/cli/test/drt-class-member-kinds.test.ts`

## Deliverables

- the refusal (an existing code if one fits, else a new one in the front block with its row in `spec/components/008-tsl-diagnostics.md` and a CCR, amending touches per PROTOCOL §6 step 3): a literal at a record class type with an own property that is not a field of the record
- tests: `literalRect` refused, located at the extra property; a literal with exactly the record's fields still admitted (and agreeing in the DRT)
- `packages/cli/test/drt-class-member-kinds.test.ts`: no divergence left in the module (`verdict` pass)

## Acceptance criteria

- [ ] `literalRect` is refused with the chosen code, located (front test)
- [ ] a literal with only the record's fields at the class type is admitted (front test)
- [ ] `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → the whole module: 0 divergences, 0 harness, verdict pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/types.ts` and `packages/front/src/lower/expr.ts` are §8.1 shared hubs: local edits only, cap 2.
- A literal at an interface or alias record type is unaffected: TypeScript's excess-property check already covers it (verify rather than assume).

## Out of scope

- How the DRT compares an instance of a record class (T-P6-49).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
