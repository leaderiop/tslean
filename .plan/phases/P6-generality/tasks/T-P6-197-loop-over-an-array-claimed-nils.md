---
id: T-P6-197
title: "A loop over an array a false predicate claims holds only nils reads each element as that nil"
phase: P6
lane: translate
status: in-progress
owner: wf168-impl-T-P6-197
claimed_at: 2026-12-25T06:46Z
size: S
priority: critical-path
depends_on: [T-P6-191]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/**"
  - "vitest.config.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/refused.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-197 — a loop over an array claimed to hold only nils

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-rev-T-P6-191`: found by a review probe, on `main` before and after T-P6-191.

## Goal
A `for … of` over an array that a written type predicate claims holds only nils gives Node's answer, or fails the model. It never gives the answer of the claimed nil.

## Why
A silent wrong value, measured in the real compiler:

```ts
const isNull = (x: string | null): x is null => x !== ""
const allNull = (xs: readonly (string | null)[]): xs is readonly null[] => xs.length > 0
function forEvery(xs: readonly (string | null)[]): number { if (xs.every(isNull)) { let n = 0; for (const x of xs) { if (x) n = n + 1 } return n } return 0 }   // f(["q"]): Node 1, Lean 0
function forAll(xs: readonly (string | null)[]): number { if (allNull(xs)) { let n = 0; for (const x of xs) { if (x === null) n = n + 1 } return n } return 0 }  // f(["q"]): Node 0, Lean 1
```

`emitForOf` declares the loop's local at the element type the checker narrowed the array to (`null`), while the Lean list keeps the declared elements (`List (Option JsString)`). A place declared at a nil has nothing to check (`narrowedNil`), so the check of T-P6-191 does not see it. `xs.map((x) => (x ? 1 : 2))` over the same array is loud (Lean rejects it), and `xs[0]` is refused (`TSL-E103`).

## Read first
- `emitForOf` and `iterableElem` in `packages/translate/src/stmt.ts`; `storedType`, `narrowedNil` and `narrowedPayload` in `packages/translate/src/expr.ts`; `Run.claimsNil` in `packages/translate/src/model-run.ts`; T-P6-133, T-P6-191

## Instructions
1. Record the failure red, for `every` with a written predicate and for a predicate of the array, over a local, a field and an array of `T | null | undefined`; with a loop that a labelled jump leaves, and with `[...xs]`, `xs.map`, `xs.some` and a destructured element beside it.
2. Declare the loop's local at the element type the list holds, or check the claim. Do the same for an array claimed to hold one kind or one variant, if a probe shows a wrong value there.
3. Make the reference run follow the choice for a module constant.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/array-claimed-nils.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0

## Out of scope
- A single value claimed a nil (T-P6-191).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
