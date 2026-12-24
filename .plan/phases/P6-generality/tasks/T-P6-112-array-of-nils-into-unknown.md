---
id: T-P6-112
title: "An array literal of only `undefined` and `null` passed as `unknown` emits Lean that does not build"
phase: P6
lane: translate
status: claimed
owner: wf147-impl-T-P6-112
claimed_at: 2026-12-24T19:33Z
size: S
priority: normal
depends_on: [T-P6-107]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/front/src/lower/expr.ts"
  - "fixtures/README.md"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/fixtures/array-of-nils-into-unknown/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-112 — An array literal of only `undefined` and `null` passed as `unknown` emits Lean that does not build

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf137-impl-T-P6-107.

## Goal
An array of nils that lands at an `unknown` slot is converted to the carrier element by element, or is refused.

## Why
Measured on the branch of T-P6-107, whose diff does not touch the emission:

```ts
function isList(v: unknown): boolean { return Array.isArray(v) }
export const NILS = isList([undefined, null])
```

The emission passes `TsLean.List.ofArray [(), ()]`, a `List Unit`, where Lean expects `TsLean.Unknown`: "Application type mismatch". The module does not build. Loud, never a wrong value. The same argument at an `unknown[]` slot compiles.

## Read first
- `intoUnknown` and `plan` in `packages/translate/src/convert.ts`; the type the front gives the literal; T-P0-45

## Instructions
1. Record the failure red through the real compiler, in a constant and in a function body, for `[undefined, null]`, `[null]` and `[undefined]`.
2. `null` and `undefined` must stay distinct in the carrier. If the type of the literal has lost which is which, refuse, or fix the type (then amend `touches` first, PROTOCOL §6 step 3).

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/array-of-nils-into-unknown.test.ts` → exit 0: the constants above, Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Arrays that hold any other value.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
