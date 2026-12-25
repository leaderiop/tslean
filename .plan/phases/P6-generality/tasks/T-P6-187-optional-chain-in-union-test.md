---
id: T-P6-187
title: "The test of a union value that holds an optional chain (`i || !o?.a`) does not elaborate"
phase: P6
lane: translate
status: in-progress
owner: wf163-impl-T-P6-187
claimed_at: 2026-12-25T04:50Z
size: S
priority: normal
depends_on: [T-P6-182]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/optional-chain-in-union-test.test.ts"
  - "packages/translate/test/fixtures/optional-chain-in-union-test/**"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-187 — an optional chain inside the test of a union value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf162-rev-T-P6-182`.

## Goal
Each function below elaborates.

## Why
Each is emitted, and the real compiler rejects it, on main and on T-P6-182's branch. Loud, never a wrong value:

```ts
type Text = string | number | boolean
interface O { readonly a: string; readonly n: number; readonly xs: readonly string[] }
export function c1(o: O | null, i: Text): number { if (i || !o?.a) return 1; return 0 }            // failed to synthesize Decidable (match …)
export function c2(o: O | null, i: Text): number { if (i || !o?.n) return 1; return 0 }
export function c4(o: O | null, i: Text): number { if (i || !o?.xs.length) return 1; return 0 }
export function c5(o: O | null, i: Text): number { if (i || !o?.a.trim()) return 1; return 0 }
export function c6(o: O | null, i: Text, j: Text): number { if (i ? j : !o?.a) return 1; return 0 }
export function c8(o: O | null, i: Text): number { if (i || o?.a === "x") return 1; return 0 }
export function d1(o: O | null, i: Text): number { if (i || !(o?.a ?? "")) return 1; return 0 }    // Invalid field notation
```

It is the cause T-P6-182 fixed for `Option.any`: the chain is `_root_.Option.map (fun o => o.a) o`, whose binder has no type, so Lean postpones its body and the `match` around it is elaborated against the `Prop` of its `if`.
An optional field (`!o?.q`), a chain bound to a `const` first, and `!o?.a` alone elaborate.

## Read first
- `optionTest` in `packages/translate/src/expr.ts` (T-P6-182), and there every `_root_.Option.map` / `_root_.Option.bind` of an optional chain (the field read, `emitOptionalChainCall`)
- A typed binder breaks where Lean keeps the value at a wider type than the read's (T-P6-182, mutant M2): run the narrowed-union tests

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/optional-chain-in-union-test.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy and an absent operand
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `scripts/gen-loop-examples.mjs --check` → exit 0 (a changed output is added to `touches` first)
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An `||` / `&&` with a `T | null | undefined` operand (T-P6-184).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
