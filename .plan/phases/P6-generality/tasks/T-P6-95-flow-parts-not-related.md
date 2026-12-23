---
id: T-P6-95
title: "A wider record value that a function parameter or a union variant below the value narrows to a record class is judged"
phase: P6
lane: front
status: in-progress
owner: wf134-impl-T-P6-95
claimed_at: 2026-12-23T10:10Z
size: S
priority: critical-path
depends_on: [T-P6-83]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/wider-record-parts.test.ts"
  - "packages/front/test/fixtures/wider-record-parts/**"
  - "packages/front/test/record-class-wider-value.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-95 — the parts of a flow `widerRecordFlow` does not relate

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf133-impl-T-P6-83`, from a probe of the other arms of `widerRecordFlow`. Neither miss is a class's field or a second gap, so T-P6-83 does not cover them.

## Goal
`widerRecordFlow` relates every part of a type that the translator's conversion rebuilds, so no record class drops an own property through a part the walk leaves out.

## Why
Measured on T-P6-83's branch with a scratch project; the code of these arms is the same on `main`. Both functions are `extracted`, and the Lean drops `z` (`Pt` is a record class of `x`, `y`; `W` has `x`, `y`, `z`):
1. **A function's parameters.** The `fn` arm relates the results only. The conversion also narrows each argument, from the target's parameter type to the value's:

   ```ts
   export function fnParamId(f: (p: Pt) => Pt): (w: W) => Pt { return f }
   // fun p => f { x := p.x, y := p.y }: an `f` that returns its argument returns an object with `z` in JavaScript
   ```

2. **A record into a union, below the value.** The `ref` arm needs a record on both sides; at the value itself the checker's union parts are related one by one, below it they are not:

   ```ts
   type V = { readonly k: "a"; readonly p: Pt } | { readonly k: "b"; readonly p: number }
   type WA = { readonly k: "a"; readonly p: W }
   export function recIntoUnionField(o: { readonly h: WA }): { readonly h: V } { return o }
   ```

A union into another union, or into a record, below the value is extracted by the front end too, but the translator refuses it `TSL-E512`.

## Read first
- `missingOnWidening` (`ownership/exact.ts`): it relates both parts (`alignFunctionParams`, `widenDeclaration`); T-P6-67, T-P6-70 and T-P6-83 handoffs

## Instructions
1. Record both misses red first.
2. Relate a function's parameters from the target's to the value's, aligned as `alignFunctionParams` does; relate a record to the variant of a union its discriminant names. A tag that only the variant record leaves out is no dropped key: the union's constructor holds it.
3. Decide a parameter whose function value cannot let the argument out (T-P6-70 excuses that for a direct call): state the choice and its reason in the handoff.
4. Measure the generality census; explain each changed row.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/wider-record-parts.test.ts` → exit 0: both misses refused `TSL-E214` with their path, the same flows that drop nothing extracted
- [ ] Hand-applied mutants: each new arm removed, and the parameter's direction swapped, each killed
- [ ] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: keep the edit inside `widerRecordFlow`.
- `okIntoUnion` (`record-class-wider-value.test.ts`) is a record into a union with nothing dropped: it stays extracted.

## Out of scope
- A plain record target (T-P6-69's decision).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
