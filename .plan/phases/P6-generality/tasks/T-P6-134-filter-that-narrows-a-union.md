---
id: T-P6-134
title: "`xs.filter` with a callback that narrows a union (`filter((u) => typeof u === \"string\")`) emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf148-impl-T-P6-134
claimed_at: 2026-12-24T23:47Z
size: M
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/**"
  - "fixtures/README.md"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/recursive.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-134 — a filter that narrows its elements

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-108`, which met it in a probe. The unions of T-P6-108 are not needed to reproduce it.

## Goal
A `filter` whose result element type is narrower than the receiver's gives the list of the narrowed elements.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Type mismatch: `filterM` has type `List Sum_StringOrNumber` but is expected to have type `List JsString`"):

```ts
export function texts(us: readonly (string | number)[]): string[] { return us.filter((u) => typeof u === "string") }
export type S = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
export function as(us: readonly S[]): number[] { return us.filter((u) => u.k === "a").map((u) => u.n) }
```

The checker infers a type predicate for the callback (or reads the written `u is T`), so the call's type is the narrowed array; `TsLean.Array.filterM` keeps the element type. The failure is loud, never a wrong value.

## Read first
- the `Array.filter` row of `packages/translate/src/facade.ts`, `typeofNarrowing` of `typeof-unions.ts`, `variantNarrowing` of `expr.ts`, T-P6-104

## Instructions
1. Record the failures red through the real compiler: a union of primitives, one with a `Date`, an array or a record member, a discriminated union, and an option (`u !== undefined`), each with an inferred and a written predicate.
2. Take each kept element through the narrowing a read of it uses, a wrong one a model failure; refuse what has no narrowing.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowing-filters.test.ts` → exit 0: Node-vs-Lean rows for each case of instruction 1
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `find` and `findLast`, unless the measurement shows the same defect.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
