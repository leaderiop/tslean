---
id: T-P6-100
title: "`const x = xs[i]` over `unknown[]`, then `typeof x === \"string\"`: the emitted Lean reads the name as if it were already a string"
phase: P6
lane: translate
status: in-progress
owner: wf136-impl-T-P6-100
claimed_at: 2026-12-23T13:16Z
size: S
priority: normal
depends_on: [T-P6-90, T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-100 — a name bound to an element of `unknown[]`

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf134-impl-T-P6-90.

## Goal
A name bound to an index read of `unknown` elements and narrowed by `typeof` emits Lean that compiles and agrees with Node, or is refused.

## Why
Measured with `noUncheckedIndexedAccess` on; extracted with no diagnostic, emitted with no refusal, rejected by Lean:

```ts
export function f(xs: unknown[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
```

"Application type mismatch: The argument `x_some_2` has type `Unknown` but is expected to have type `JsString`". The declaration keeps the option the read returns, and the read of the name unwraps that option without taking the string out of the carrier. The failure is loud (the module does not build), never a wrong value. With the flag off, T-P6-90 keeps such a name refused (`TSL-E246`).

## Read first
- `narrow` in `packages/translate/src/expr.ts` (§8.1 hub), `declaredIndexKeepsOption` in `packages/translate/src/convert.ts`, T-P0-45, T-P6-90 (`bindName` in `packages/front/src/lower/stmt.ts`)

## Instructions
1. Record the failure red through the real compiler, for a string, a number, a boolean, `null` and `undefined`, and for a name of an array pattern.
2. An out-of-range read is the carrier's `undefined`, as an element that is `undefined` is.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unknown-element-names.test.ts` → exit 0: Node-vs-Lean rows for each kind of instruction 1, out-of-range reads included
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The same names with the flag off.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
