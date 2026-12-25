---
id: T-P6-182
title: "A tested `||` chain over a union of primitive members whose right operand negates an option does not elaborate"
phase: P6
lane: translate
status: in-progress
owner: wf162-impl-T-P6-182
claimed_at: 2026-12-25T04:04Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/negated-option-in-union-test.test.ts"
  - "packages/translate/test/fixtures/negated-option-in-union-test/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/nullish-binder.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-182 — the test of a union value with an `Option.any` in it is a `Bool`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-rev-T-P6-172`.

## Goal
The function below elaborates.

## Why
It is emitted, and Lean rejects it: `failed to synthesize instance of type class Decidable (match (if … then or_l_8 else .boolean !Option.any …) with …)`. Loud, never a wrong value. Measured with the real compiler on main 25b4b56aa's translator (T-P6-172 does not change the emission):

```ts
type Text = string | number | boolean
export function f(s: string, i: Text, b: string | null): number { if ((s || i) || !b) return 1; return 0 }
```

With `b: boolean` as the last operand, or with `&&` in place of the last `||`, the same function elaborates. The value of the `||` chain is pure, so `conditionOf` (`packages/translate/src/expr.ts`) leaves its `match` without the `: Bool` ascription it gives a bound one (T-P6-61), and here Lean elaborates the `match` against `Prop` first.

## Read first
- `conditionOf`, `testDoc` and `valueLogic` in `packages/translate/src/expr.ts`; T-P6-50, T-P6-61, T-P6-64

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/negated-option-in-union-test.test.ts` → exit 0, against the real Lean compiler: the function above and its `&&`, `!(…)`, `? :` and `undefined` variants elaborate and give Node's values
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Values with no single Lean carrier (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
