---
id: T-P6-184
title: "`a || b` with a `T | null | undefined` operand is emitted, and Lean rejects the function"
phase: P6
lane: translate
status: in-progress
owner: wf163-impl-T-P6-184
claimed_at: 2026-12-25T05:47Z
size: S
priority: normal
depends_on: [T-P6-182]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/fixtures/nilable-operand-of-or/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-184 — an `||` / `&&` beside a value that may be `null` and `undefined`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
Each function below elaborates, or is a located refusal.

## Why
Each is emitted, and the real compiler rejects it (measured on T-P6-172's branch, which does not change the emission). Loud, never a wrong value:

```ts
type A = { readonly k: "a"; readonly n: number }
export function f1(s: string, q: number | null | undefined): number { if (s || q) return 1; return 0 }      // `.string`: expected type not determined
export function f3(m: number, q: number | null | undefined): number | null | undefined { return m || q }
export function f5(s: string, q: string | null | undefined): number { if (s || q) return 1; return 0 }
export function f6(m: number, q: A | null | undefined): number { if (m || q) return 1; return 0 }
export function f7(q: A | null | undefined, a: number | undefined): number { if (q || a) return 1; return 0 }
export function f8(n: boolean, q: A | null | undefined): number { if (n && q) return 1; return 0 }
```

Two causes, inferred from the code. (1) With the option on the right, the result is a `TsLean.Nilable` and the left operand lands in it as `.val`; `landedTest` (`packages/translate/src/expr.ts`) tests that binding with `Option.any`, as if it were an `Option`. (2) With it on the left (`f7`), `nilableLogic` reads the left through `val?` at its own payload, which is not the result's when the result is a wider union.
`if (a || q)` with `a: number | undefined`, and `if (q || a)` with both over `number`, elaborate.

## Read first
- `landedTest`, `valueLogic`, `nilableLogic` and `conditionOf` in `packages/translate/src/expr.ts`; `Run.logicLands` in `packages/translate/src/model-run.ts`, which mirrors them for constants (T-P6-172); T-P6-56

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-operand-of-or.test.ts` → exit 0, against the real Lean compiler: each function above elaborates and gives Node's values for a present, a falsy, a `null` and an `undefined` operand, or is refused `TSL-E500`
- [ ] `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0 (`Run.logicLands` follows a changed rule)
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An `||` whose value is `T | null | undefined` and whose left operand may be both nils (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
