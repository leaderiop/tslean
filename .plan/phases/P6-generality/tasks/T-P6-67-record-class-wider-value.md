---
id: T-P6-67
title: "A value of a wider record type that flows to a record class type is refused, not silently narrowed to the class's record"
phase: P6
lane: front
status: in-progress
owner: wf98-impl-T-P6-67
claimed_at: 2026-12-16T20:21:17Z
size: M
priority: critical-path
depends_on: [T-P6-62]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/record-class-wider-value*.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-67 — A value of a wider record type that flows to a record class type is refused, not silently narrowed to the class's record

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-62](T-P6-62-record-class-literal-extra-members.md)
> **Filed by:** T-P6-62 (wf95-impl-T-P6-62), from its probe of the positions a record class value reaches.

## Goal

A value whose type is a record with keys beyond the fields of an admitted record class (T-P6-05, T-P6-09), and that flows to a position of that class type (a return, an argument, an annotated binding, a field, an element), is refused, located, instead of being converted to the class's record (which drops the extra own properties the JavaScript object keeps).

## Why

T-P6-62 refuses an object LITERAL at a record class type that gives a member of the class (a get accessor, a method) its own property. The same narrowing happens without a literal at the class type: TypeScript does not excess-check a non-fresh value. In T-P6-62's probe (a temporary fixture with `class Rect { readonly w; readonly h; get area(); scaled(k) }` and `class Pt { readonly x = 0; readonly y = 0 }`), both of these are `extracted`:

```ts
export function viaLocal(): Rect { const o = { w: 1, h: 2, area: 7, scaled: (k: number) => k }; return o }
export function widePtLocal(): Pt { const o = { x: 1, y: 2, z: 3 }; return o }
```

`o` lowers to the anonymous record (`RecordAreaHScaledW-…`, `RecordXYZ-…`) and the return converts it to the class's record, dropping `area`/`scaled` and `z`. Node returns the object with those own properties; the DRT compares an instance of a record class by its own data properties (T-P6-49), so it would report a divergence: a silent wrong translation (critical-path). An interface or alias record target is unaffected as far as the DRT is concerned (it compares a plain record by its declared fields); confirm that rather than assume it.

## Read first

- `packages/front/src/lower/expr.ts` `recordClassMemberProperty` (T-P6-62) and `plainObject`; `packages/front/src/types.ts` `recordClassOf`
- the T-P6-49 and T-P6-62 handoff logs; `packages/cli/test/drt-class-member-kinds.test.ts`

## Deliverables

- the refusal (an existing code if one fits, as T-P6-62 used `TSL-E214`; else a new one with its row in `spec/components/008-tsl-diagnostics.md` and a CCR, amending touches per PROTOCOL §6 step 3) at each flow of a wider record value to a record class type
- tests in `packages/front/test/record-class-wider-value*.test.ts`: `viaLocal` and `widePtLocal` refused, located; a value of exactly the class's record (a fresh instance, a parameter of the class type) still admitted at every position
- a DRT row (a temporary fixture or an amendment of `packages/cli/test/drt-class-member-kinds.test.ts`, by §6.3) showing the divergence before and none after

## Acceptance criteria

- [ ] `viaLocal` and `widePtLocal` are refused with the chosen code, located (front test)
- [ ] a value of the class type and a fresh instance flow to every class-typed position unchanged (front test)
- [ ] the DRT reports no divergence on the admitted functions of the new fixture
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2.
- The flow positions are many (return, argument, binding, field, element, spread); prefer one check at the conversion the lowering already makes over one per syntax site.

## Out of scope

- A literal at a record class type (T-P6-62).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
