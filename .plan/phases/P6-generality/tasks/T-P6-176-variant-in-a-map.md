---
id: T-P6-176
title: "A `Map` built from entries of one variant is refused at a map of the union (TSL-E512)"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-166]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/fixtures/variant-in-map/**"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-176 — a map of one variant at a map of the union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf156-impl-T-P6-166`, which met it in a probe. It is loud, never a wrong value.

## Goal
A `Map` whose values are narrower than the declared map's lands at the declared map, its keys and their order kept.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const one = (n: number): ReadonlyMap<string, U> => new Map([["k", { _tag: "A", a: n }]])
```

`TSL-E512`, "result at body[0].value: Map<str, RecordA> → Map<str, U> has no conversion". The conversion catalogue converts an array, a tuple (T-P6-166) and a record's fields, and no map, but into `unknown`.

## Read first
- `plan` and `tupleIntoTuple` in `packages/translate/src/convert.ts`
- `missingField` in `packages/front/src/ownership/exact.ts`: it does not look into a map's values, so a value conversion that fills a field with `none` has no exactness check behind it

## Instructions
1. Record the failure red through the real compiler: a map literal of one variant, one beside a nil, and a `Record<string, U>`.
2. Convert the values, the keys kept in order. Refuse a value conversion that fills a field with `none` (`absent`), unless the front end is taught to report its path first.
3. A mutable `Map` is a shared object: check that the front end refuses or models a write through either name before converting one.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/variant-in-map.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The elements of a `Set`: they are primitives.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
