---
id: T-P6-142
title: "A field that a module augmentation adds to a class is read or passed on without a refusal"
phase: P6
lane: front
status: in-progress
owner: wf148-impl-T-P6-142
claimed_at: 2026-12-24T22:04Z
size: S
priority: normal
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/test/fixtures/panic-classes/augmented.ts"
  - "packages/front/test/fixtures/panic-classes/tsconfig.json"
  - "packages/front/test/augmented-class.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-142 — a class augmented from another module

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-120`; the rule of T-P6-120 does not reach this case.

## Goal
No function is `extracted` over an instance of a class whose type has a field, added by `declare module "./a.ts" { interface C { … } }`, that the class's record does not hold.

## Why
TypeScript accepts:

```ts
// a.ts
export class C { readonly n: number = 1 }
// b.ts
import { C } from "./a.ts"
declare module "./a.ts" { interface C { readonly inner: number } }
export interface I { readonly inner: number }
export const element = (c: C): boolean => c["inner"] === undefined
export const widened = (c: C): I => c
export const made = (): I => new C()
```

The record of `C` is the class's own, `{ n }`, so `C.constructor` is `extracted` and rightly builds it. The other three are `extracted` too. Measured on the branch of T-P6-120 (base `ca0c0a0ad`):

- `c["inner"]`, also with a `const` key, becomes an array index read of a record; the Lean does not compile (type mismatch). Without the augmentation such a key is refused `TSL-E214`.
- `C` into a record that requires `inner` (a returned or passed value, an array of `C`, `Pick<C, "inner">`): `extracted`; the translator refuses each (`TSL-E512`, no conversion).
- `new C()` into a record where `inner` is optional or may be `undefined`: Lean holds `none`, which is what the instance holds.
- Refused already: `c.inner`, `c?.inner`, `this.inner`, a destructuring, `"inner" in c`, a spread, `Object.keys(c)`, and a parameter `c: C` into a record where `inner` is optional.

No silent wrong result was found: the translator or the Lean compiler stops each case, after the front end counted it as extracted.

## Read first
- `refusedMergedRecord` and `lowerClassConstructor` in `packages/front/src/lower/module.ts`; `recordElementKey` in `packages/front/src/lower/expr.ts`; T-P6-96 (the same for functions), T-P6-120

## Instructions
1. Prefer one rule at the class: refuse the class with its members when the checker's instance type has a property that is in neither the class body nor its base. Two script files that declare the class and the interface are the same case.
2. If the class must stay, refuse each position of *Why* instead, and amend `touches` (`lower/expr.ts`, `ownership/exact.ts`).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, red before the fix: the program above, a script-file merge, and an augmentation that adds nothing (extracted)
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A class merged with an interface of its own file (T-P6-106, T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
