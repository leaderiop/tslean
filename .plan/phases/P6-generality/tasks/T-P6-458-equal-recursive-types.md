---
id: T-P6-458
title: "A recursive type that two modules declare alike is two Lean types: which calls are refused TSL-E512 depends on the order of the imports"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T02:39Z
size: M
priority: normal
depends_on: [T-P6-413]
human_gate: null
touches:
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/components.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/translate/test/equal-recursive-types.test.ts"
  - "packages/translate/test/fixtures/equal-recursive-types/**"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-484
---

# T-P6-458 — Two equal declarations are one Lean type, also where they hold themselves

> **Filed 2026-12-28T02:39Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the third review of T-P6-413.

## Goal
Two declarations that TypeScript takes for one type are one Lean type, whatever their names, their modules and the order of the imports, also where the type is recursive. Each name stays readable in the module that declares it.

## Why
```ts
// base.ts
export interface Lit { readonly k: "l"; readonly n: number }
export interface Neg { readonly k: "g"; readonly of: Lit | Neg }
// m.ts                          // o.ts
export type E = Lit | Neg        export type F = Neg | Lit
```
A third module that gives an `F` to a function of `E` is refused `TSL-E512` (`F → E has no conversion`), and with the imports the other way round the other calls are. A declaration that reaches itself has no canonical shape, so Lean compares it by its name.

## Read first
- `packages/translate/src/shapes.ts` (the canonical shape of a declaration) and `lean-key.ts` (when two types are one Lean type)
- T-P6-413 for the types that stay in their module

## Instructions
1. One rule for every declaration, not for unions alone: records, tagged unions and unions told apart by `typeof`.
2. Equal is what TypeScript compares, also where one is unrolled once more than the other.
3. A program without two equal recursive declarations keeps its Lean text.
4. The name that the front end gives an equal union of two other modules does not depend on the order of the imports.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/equal-recursive-types.test.ts` → exit 0, red before the change
- [ ] Functions equal Node in real Lean: both orders of the imports, three modules, a union that is equal but for one literal, generic types, a union that holds itself, records that hold themselves, a type unrolled once more
- [ ] Both names are readable in the emitted text, and a proof can use them
- [ ] compare-outputs: no program without two equal recursive declarations changes
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Modules whose types name each other (T-P6-445).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
