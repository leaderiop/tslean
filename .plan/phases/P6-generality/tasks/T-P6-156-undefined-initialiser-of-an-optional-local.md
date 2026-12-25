---
id: T-P6-156
title: "`const x: number | undefined = undefined` emits `let x := none`, whose type Lean cannot infer"
phase: P6
lane: translate
status: claimed
owner: wf152-impl-T-P6-156
claimed_at: 2026-12-25T00:06Z
size: S
priority: normal
depends_on: [T-P6-138]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/undefined-initialised-local.test.ts"
  - "packages/translate/test/fixtures/undefined-initialised-local/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-156 — a local initialised with a value that is only `undefined`

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-rev-T-P6-138`.

## Goal
A local declared at `T | undefined` (or `T | null`) and initialised with a value whose type is only the nil is emitted at its declared type.

## Why
Extracted and emitted with no refusal, rejected by Lean ("don't know how to synthesize implicit argument `α`", "failed to infer `let` declaration type"). Loud, never a wrong value:

```ts
export function a(): number | undefined { const x: number | undefined = undefined; return x }
export function b(ys: undefined[]): number | undefined { const y = ys[0]; const x: number | undefined = y; return x }
export function c(ys: undefined[]): number | undefined { const xs = [...ys]; const x: number | undefined = xs.pop(); return x }
```

The emission is `let x := none`, and every read of `x` is narrowed to `undefined` by the checker, so nothing fixes the type.

## Read first
- The `let` case of `emitStmts` in `packages/translate/src/expr.ts`, T-BLT-35 (the typed empty array local)

## Instructions
1. Record the failures red through the real compiler, for `undefined` and for `null`.
2. Ascribe the declared type to the initialiser, as T-BLT-35 does for an empty array.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/undefined-initialised-local.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A `let` that is assigned later and already elaborates.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
