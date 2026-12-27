---
id: T-P6-344
title: "A list built by a callback of the library is known by its type alone: `bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))` is refused at records with no tag"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-27T03:30:04+01:00
size: S
priority: normal
depends_on: [T-P6-297]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/front/test/callback-built-list.test.ts"
  - "packages/front/test/fixtures/callback-built-list/**"
  - "packages/translate/test/callback-built-list.test.ts"
  - "packages/translate/test/fixtures/callback-built-list/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/translate/test/support/runs-as-node.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-433
---

# T-P6-344 — a list built by a callback

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf192-impl-T-P6-297. T-P6-297 lost this form; nothing in it is unsound.

## Goal
What a library call builds from what the program writes in its arguments is known as if the program had written it in place.

## Why
```ts
type U = { readonly a: number } | { readonly b: string }
export function each(bs: readonly (string | undefined)[]): readonly U[] {
  return bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
}
export function entries(b: string | undefined): ReadonlyMap<string, U> {
  return new Map([["x", { a: 0, ...(b !== undefined ? { b } : {}) }]])
}
```
Both are refused `TSL-E305` (at `[].b` and `(value).b`) and were extracted before T-P6-297. The key `b` holds a value whenever it is there, but the walk of `nonRecordFlow` knows the result of a call by its type. `(b): U => …` and `bs.map<U>(…)` are admitted. No fact of the built-in catalogue says that the elements of the result are what the callback returns, or the elements of an argument.

## Read first
- `packages/front/src/ownership/exact.ts`: `Origin`, `originsOf`, `elementOrigins`, `resultOrigins` (T-P6-297)
- `packages/tsir/src/builtins/es/` and the `result` relation of `packages/front/src/value-sources.ts`

## Instructions
1. Red first: the two functions above, `flatMap`, `filter`, `Array.from` with a callback, and `new Map` with entries; beside each one the same call whose callback or argument may give a nil, which stays refused.
2. Give the catalogue a fact for where the elements of a result come from, and let `elementOrigins` read it. No list of names in the analysis.
3. A result that a later call changes in place (`fill`, `push`) is not what the callback returned.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/callback-built-list.test.ts packages/translate/test/callback-built-list.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A build kept in a local first.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T14:15Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: `runs-as-node.ts`: the test gives the opaque externals of its program a definition, so that a call the model does not have runs too.
