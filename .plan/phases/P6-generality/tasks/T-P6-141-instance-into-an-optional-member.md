---
id: T-P6-141
title: "A new instance passed as an interface with an optional member loses the method or getter that supplies it"
phase: P6
lane: front
status: in-progress
owner: wf147-impl-T-P6-141
claimed_at: 2026-12-24T19:33Z
size: S
priority: critical-path
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/instance-into-optional-member.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-141 — an instance whose prototype supplies an optional member

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-120`, which met it while probing the reads of a merged class. No merging is involved.

## Goal
A class instance that flows into a record type with an optional member is refused when the class has a method or a get accessor of that name. No extracted function reads such a member as absent.

## Why
A silent wrong translation. TypeScript accepts:

```ts
export class C { readonly n: number = 1; inner?(): number { return 1 } }
export interface I { readonly n: number; readonly inner?: () => number }
const r = (i: I): boolean => i.inner === undefined
export const p = (): boolean => r(new C())
```

Every declaration is `extracted`. The record of `C` holds `n` only, and the translator widens it with `({ n := x.n, inner := none } : Record_I)`. The Lean compiles and `#eval p` gives `true`; Node gives `false`, because `inner` is on the prototype.

- The same with a required method `inner(): number` in the class: Lean compiled, `true`; Node `false`.
- With `get inner(): number` and `readonly inner?: number` in `I`, the Lean text has the same `inner := none` (the evaluation was not run); Node gives `false`.
- With a parameter `c: C` in place of `new C()`, the caller is refused `TSL-E305`: only a value taken as exact passes.
- With a required member in `I`, the translator refuses `p` (`TSL-E512`, no conversion).

Measured on the branch of T-P6-120 (base `ca0c0a0ad`), which changes the constructor of merged classes only.

## Read first
- the widening check in `packages/front/src/ownership/exact.ts` (`wideningFlows`), T-P3-11, T-P3-14; `recordClassShape` in `packages/front/src/types/classes.ts`

## Instructions
1. Refuse the widening of an instance, a new one too, into a record with an optional member that the class or its base has as a method or a get accessor. An optional member the class does not have stays admitted: the instance lacks it.
2. Cover each flow position of T-P3-14, or say which are unreachable.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/instance-into-optional-member.test.ts` → exit 0, red before the fix: an optional method, a required method, a getter and an inherited method are refused; an absent member is extracted
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The constructor of a merged class (T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
