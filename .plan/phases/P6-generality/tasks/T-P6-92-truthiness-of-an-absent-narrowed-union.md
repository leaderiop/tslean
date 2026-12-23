---
id: T-P6-92
title: "The truthiness of an absent union value narrowed to one member: `if (x instanceof Date) …; if (!x) …` emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf134-impl-T-P6-92
claimed_at: 2026-12-23T05:04Z
size: S
priority: normal
depends_on: [T-P6-85]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/fixtures/truthiness-of-narrowed-unions/**"
  - "packages/translate/test/mutation-expr-s05.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-92 — truthiness of an absent, narrowed union

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-85`, which met it in a helper of its own fixture and wrote the helper another way.

## Goal
A truthiness test of a `T | null | undefined` whose `T` is a union of primitive members (or with a `Date`), after the checker has narrowed `T` to one member, emits Lean that compiles and agrees with Node.

## Why
Measured on T-P6-85's branch (its translator is the one of `main`), extracted with no diagnostic and emitted with no refusal:

```ts
export function f(x?: string | Date | null): number {
  if (x instanceof Date) return x.getTime()
  if (!x) return 0
  return x.length
}
```

The test `!x` is emitted as `!(Option.any (fun present => !present.units.isEmpty) (Nilable.val? x))`: `present` has the declared sum type (`Sum_StringOrDate`), read as the narrowed member `string`, and Lean reports "Invalid field `units`". By reading the emitted text, `string | number | null` after `typeof x === "number"` has the same defect. Without the `null`/`undefined` the value is unwrapped first and the emission is right. The failure is loud (the module does not build), never a wrong value.

## Read first
- the truthiness emission of `packages/translate/src/expr.ts` (hub; search `fresh("present")`), T-P6-57, T-P6-56, T-P6-08

## Instructions
1. Record the failure red through the real compiler, for `option` and for `Nilable`.
2. Inside the `some` branch, narrow the payload to the member the test reads (as the direct case does) or test the truthiness of the whole declared union.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/truthiness-of-narrowed-unions.test.ts` → exit 0: Node-vs-Lean rows for `string | Date` and `string | number`, each with `null`, `undefined` and both; the empty string and `0` among them
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- New narrowings.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
