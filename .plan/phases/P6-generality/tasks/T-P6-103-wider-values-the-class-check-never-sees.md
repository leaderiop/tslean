---
id: T-P6-103
title: "A wider record value narrowed to a record class by a function literal's own parameter type, or by a union of classes below the value, is judged"
phase: P6
lane: front
status: in-progress
owner: wf137-impl-T-P6-103
claimed_at: 2026-12-23T17:27Z
size: S
priority: critical-path
depends_on: [T-P6-95]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/fixtures/wider-record-literals/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-103 — wider values the class check never sees

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-95`. T-P6-95 completed the walk over two types (`widerRecordFlow`). These two misses are outside it: in one the walk is never started, in the other the types it reads no longer name the class.

## Goal
No record class drops an own property at a function literal whose parameter is annotated with the class, nor at a union of record classes below a value.

## Why
Measured on T-P6-95's branch and on `main` `1271a55a7` with a scratch project. Every function is `extracted` and translated, and the Lean drops `z` (`Pt` is a record class of `x`, `y`; `W` has `x`, `y`, `z`):

1. **A function literal.** `WIDER_VALUE_KINDS` has no `ArrowFunction` or `FunctionExpression`, on the ground that a literal's parts are judged where they are lowered. Its result is; its annotated parameter is not:

   ```ts
   export function mapArrow(ws: readonly W[]): readonly Pt[] { return ws.map((p: Pt) => p) }
   // mapM (fun p_7 => (fun (p : Pt) => pure p) { x := p_7.x, y := p_7.y }): in JavaScript each element keeps `z`
   export function arrowRet(): (w: W) => Pt { return (p: Pt) => p }
   ```

2. **A union of record classes below the value.** `variantRecordIdentity` gives each variant a record of its own, which `recordClassOf` does not know. At the value itself the checker's union parts are related one by one, so the class is seen and the flow is refused; below it the walk meets only the variant's record:

   ```ts
   class TA { readonly k: "a" = "a"; readonly x: number = 0 }
   class TB { readonly k: "b" = "b"; readonly y: number = 0 }
   interface WTA { readonly k: "a"; readonly x: number; readonly z: number }
   export function clsUnion(o: { readonly h: WTA }): { readonly h: TA | TB } { return o } // { h := U.a { x := x.h.x } }
   ```

## Read first
- `widerRecordClassValue`, `WIDER_VALUE_KINDS`, `widerRecordFlow` and `variantsForRecord` (`lower/expr.ts`); T-P6-70 and T-P6-95 handoffs
- the union arm of `types/map-type.ts` and `recordClassOf` (`types/context.ts`)

## Instructions
1. Record both misses red first.
2. Function literal: judge its parameters against the contextual function type. Its result is already judged at the returned expression: do not report it twice, nor move that refusal's location. A literal that cannot let its argument out (`(p: Pt) => p.x`) can be excused as T-P6-70 excuses a direct call; state the choice in the handoff.
3. Union of classes: keep, in the mapper, which class a variant record stands for, and check the keys of the record against that class's fields and the tag.
4. Measure the generality census; explain each changed row.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/wider-record-literals.test.ts` → exit 0: both misses refused `TSL-E214`, the same flows that drop nothing extracted
- [ ] Hand-applied mutants of each new branch, each killed
- [ ] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: local edits only.
- A mapped class must keep its journal entry on a rollback (`checkpointTypeMap`).

## Out of scope
- A plain record target (T-P6-69's decision).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
