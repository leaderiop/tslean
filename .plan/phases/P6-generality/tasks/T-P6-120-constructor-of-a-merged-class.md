---
id: T-P6-120
title: "The constructor of a class merged with an interface builds a record without the interface's fields"
phase: P6
lane: front
status: in-progress
owner: wf145-impl-T-P6-120
claimed_at: 2026-12-24T17:50Z
size: S
priority: normal
depends_on: [T-P6-102, T-P6-106]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/merged-class-constructor.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-classes.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-120 — the constructor of a merged class

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-102`, which met it in its fixture `panic-classes/user.ts`.

## Goal
The constructor of a class merged with an interface is refused when the record it would return lacks a field the interface declares. No `extracted` function builds a record that misses a required field.

## Why
No checker panic is involved. TypeScript accepts:

```ts
export interface Merged { readonly inner: Holder }
export class Merged {}
```

The type mapper declares `Merged` as the interface's record, `{ inner: Holder }`. `lowerClassConstructor` reads the fields of the class body only, so `Merged.constructor` is `extracted` with the body `return { k: "object", decl: …#Merged, fields: [] }` (seen in the TSIR of the T-P6-102 fixture). At run time `new Merged().inner` is `undefined`. What the translator and Lean do with this TSIR was not measured.

## Read first
- `lowerClassConstructor` in `packages/front/src/lower/module.ts`, the merged-class branch of `packages/front/src/types/collect.ts`, T-P6-106

## Instructions
1. Compare the fields the constructor builds with the fields of the declared record, and refuse the constructor, located and naming the missing field. A caller is refused `TSL-E217`.
2. Decide an optional field of the interface from what `new` builds (the key is absent), and test it.
3. Update the `Merged` rows of the T-P6-102 test in `lower-panic.test.ts`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/merged-class-constructor.test.ts` → exit 0, red before the fix
- [ ] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A class merged with an interface the type mapper refuses (T-P6-106).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
