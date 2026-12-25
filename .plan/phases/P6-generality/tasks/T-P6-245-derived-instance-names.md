---
id: T-P6-245
title: "A function named like an instance Lean derives (`instReprRecord_Holder`) is declared twice: Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf183-impl-T-P6-245
claimed_at: 2026-12-25T21:51Z
size: S
priority: normal
depends_on: [T-P6-211]
human_gate: null
touches:
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/type-decls.ts"
  - "fixtures/README.md"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/fixtures/derived-instance-names/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-245 — a declaration that has the name of a derived instance

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-211, from a probe of T-P6-211. Older than that task. Loud: Lean rejects the module.

## Goal
A function or a constant may have any name a JavaScript module can give it, beside any type of the module.

## Why
```ts
export interface Holder { readonly held: string | number }
export function instReprRecord_Holder(x: Holder): number { return typeof x.held === "string" ? 1 : x.held }
```

`structure Record_Holder … deriving Repr, BEq` makes Lean declare `instReprRecord_Holder` in the namespace of the module, so the `def` of the function is "already been declared" (measured in the emitted module). `instBEqSum_S` beside a derived `Sum_S` is rejected in the same way (measured in hand-written Lean).

The cause is not T-P6-211's: there a declaration of an enclosing module captures a name the emission reads. Here two declarations of one namespace have one name.

## Read first
- `packages/translate/src/lean-names.ts`: `EMITTER_VOCABULARY`, `TYPE_NAME`, `declLeanName`
- `packages/translate/src/unions.ts`: `LEAN_DERIVED`, the same question for the constructors of a union
- `packages/translate/src/type-decls.ts` and `packages/translate/src/typeof-unions.ts`: the two `deriving` clauses in a module

## Instructions
1. Red first: a function and a constant with the name of each instance, for a structure and for a union, in Lean and in Node. List every name Lean adds to the namespace of the module for a `deriving` clause (read it from the environment), and keep the list tested against Lean.
2. One rule in `lean-names.ts`, by the shape of the name, as `TYPE_NAME` has it. A name of another shape keeps its text.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/derived-instance-names.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A name captured by a declaration of an enclosing module (T-P6-211) or by a field (T-P6-242).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
