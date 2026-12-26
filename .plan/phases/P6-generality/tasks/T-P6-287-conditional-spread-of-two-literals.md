---
id: T-P6-287
title: "An object literal that spreads one of two literals (`{ a: 1, ...(x ? { b: x } : { b: false }) }`) crashes the translator"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/front/test/fixtures/conditional-spread-of-literals/**"
  - "packages/translate/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-287 — an object literal that spreads one of two literals

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf185-impl-T-P6-227`, which met it in a generated probe. It is loud, never a wrong value, but it stops the whole translation, and it is older than T-P6-227.

## Goal
An object literal with a conditional spread is the record its position demands.

## Why
```ts
type R = { readonly a: number; readonly b: boolean }
export function f(x: boolean): R { return { a: 1, ...(x ? { b: x } : { b: false }) } }
```

The checker gives the literal the type `{ b: true; a: number } | { b: false; a: number }`: `x` is `true` in the branch taken when it holds. Both members have a literal `b`, so the front end reads the type as a union tagged by `b` (`UnionTrueFalse-…`) and gives it to the `spreadMerge` node, where the position demands `R`. `emitSpreadMerge` then throws `ts-lean internal error: spreadMerge needs a record type`. The same happens with `{ ...(x ? { a: n, b: x } : { a: 1, b: false }), a: 2 }`, returned or assigned. With a variable on one side (`x ? o : { … }`) the type is `R` and the literal is translated.

## Read first
- The end of `lowerObjectLiteral` in `packages/front/src/lower/expr.ts` (`landedType`, `recordContext`, `demandedRecord`); `emitSpreadMerge` in `packages/translate/src/expr.ts`; `packages/translate/test/emission-throw-sweep.test.ts`, which lists the throw

## Instructions
1. Record the failure red: the two forms above, returned, assigned, passed as an argument, held in a list, and in a position that demands nothing (`({ … }).a`).
2. Give the literal the record its position demands whenever its sources fit that record. Where nothing demands one, give it the record of the joined fields, or refuse it with a code of the front end. A literal that lands at a union the program declares keeps its meaning: probe `{ k, ...(x ? { … } : { … }) }` at a tagged union.
3. No TSIR the front end emits may reach the throw.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/conditional-spread-of-literals.test.ts packages/translate/test/conditional-spread-of-literals.test.ts` → exit 0, red before the fix: the TSIR of each form, and Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field that nested literals give twice: T-P6-283.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
