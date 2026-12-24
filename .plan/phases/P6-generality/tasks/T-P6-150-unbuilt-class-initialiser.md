---
id: T-P6-150
title: "A field initialiser of a class without a constructor function is carried by no row, and the state it writes stands"
phase: P6
lane: front
status: in-progress
owner: wf148-impl-T-P6-150
claimed_at: 2026-12-24T19:53Z
size: S
priority: critical-path
depends_on: [T-P6-130]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/unbuilt-class-initialiser.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-150 — the field initialisers of a class with no constructor function

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-rev-T-P6-130`, which met it in a probe of the module-state pass.

## Goal
Module state that a field initialiser can write is refused `TSL-E244` (its readers `TSL-E217`) when the class has no `Class.constructor` row to carry that initialiser.

## Why
Measured on `main` `da183844c`; both projects are type-valid:

```ts
export const K: number[] = [1]
export class C { readonly v!: number; readonly n: number = K.push(1) }
export const r = (): number => K.length
```

```ts
export const K: number[] = [1]
export class B { readonly v!: number }
export class C extends B { readonly n: number = K.push(1) }
export const r = (): number => K.length
```

Every row is `extracted` and there is no diagnostic. The model says `r()` is 1; after a client's `new C()`, `r()` is 2. The program's own `new C` is refused (`TSL-E205`, or construction through `super`), so no row speaks of the initialiser. `unmodelledCode` in `packages/front/src/lower/module-init.ts` takes a class whose rows are all `extracted` as modelled, although `lowerClassConstructor` returned `undefined` for it.

With a constructor function the same initialiser is judged: `C.constructor` is refused `TSL-E313` and `K` `TSL-E244`. A class whose record is refused and that has no member is judged too (T-P6-130); one with a refused record and an extracted static member is not.

## Read first
- `ModuleInit.unmodelledCode` in `packages/front/src/lower/module-init.ts`; `refuseUnmodelledModuleState`, `hasConstructorFunction` and `lowerClassConstructor` in `packages/front/src/lower/module.ts`

## Instructions
1. Read the initialisers of an admitted class without a constructor function as code the model does not run: the initialisers only, not the bodies of its extracted members (T-P6-130 shows what a scan of the whole class costs).
2. Check the constructor body and `super` arguments of a derived class the same way.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unbuilt-class-initialiser.test.ts` → exit 0, red before the fix: both examples, and each with a static method that stays `extracted`
- [ ] A class whose initialisers write nothing keeps its outcomes
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Extracting the constructor of a derived class.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
