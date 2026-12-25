---
id: T-P6-166
title: "A variant of a tagged union in a tuple literal is refused at the union's tuple (TSL-E512)"
phase: P6
lane: translate
status: in-progress
owner: wf156-impl-T-P6-166
claimed_at: 2026-12-25T02:12Z
size: S
priority: normal
depends_on: [T-P6-152]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
  - "packages/translate/test/fixtures/variant-in-tuple/**"
  - "fixtures/README.md"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-386                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-166 — a variant of a tagged union in a tuple literal

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf152-impl-T-P6-152`, which met it in a fixture. It is loud, never a wrong value.

## Goal
A tuple literal that holds one variant of a tagged union, alone or beside a nil, is emitted at a declared tuple of the union.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const one = (n: number): readonly [U, number] => [{ _tag: "A", a: n }, n]
export const nil = (n: number): readonly [U | undefined, number] => [n > 0 ? { _tag: "A", a: n } : undefined, n]
```

`TSL-E512`, "result at body[0].value: [UA, num] → [U, num] has no conversion". The same value as a record field or an array element is emitted (T-P6-152 has a row for each).

## Read first
- `plan` in `packages/translate/src/convert.ts`: the conversions of an array and of a record's fields

## Instructions
1. Record the failure red through the real compiler: the variant alone, with `undefined`, with `null` and with both.
2. Convert a tuple component by component, evaluating the tuple once. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/variant-in-tuple.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A tuple member of type `unknown` narrowed at the read (T-P6-149).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
