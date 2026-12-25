---
id: T-P6-169
title: "A local function that is never called, or that only throws, leaves a type open in Lean"
phase: P6
lane: translate
status: in-progress
owner: wf157-impl-T-P6-169
claimed_at: 2026-12-25T02:18Z
size: S
priority: normal
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/fixtures/uncalled-local-function/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-169 — a local function that no call fixes

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf155-impl-T-P6-163`.

## Goal
A local function that is never called, or whose body only throws, is emitted so that Lean accepts it.

## Why
Extracted and emitted with no refusal, rejected by Lean ("failed to synthesize instance of type class"). Loud, never a wrong value. The error type of the function's `JsResult`, and a parameter its value drops, are fixed only by a call:

```ts
export function dropped(v: number): number { const f: (n: number) => number = () => 1; return v }
export function unk(v: number): number { const f = (): unknown => undefined; return v }
```

A function that only throws names no result type either, and here a call does not always fix it ("don't know how to synthesize implicit argument `α`"):

```ts
export function thrower(v: number): number { const f = (): void => { throw new Error("x") }; if (v > 1) f(); return v }
export function thrown(v: number): number { const f = (n: number): number[] => { throw new Error("x") }; return v > 1 ? v : f(v).length }
```

T-P6-163 ascribes the declared type where the result holds only nils; here no nil is involved. `lambdaThrow` (row 18 of `packages/translate/test/backward-mode.test.ts` and `mutation-stmt-backward-emit.test.ts`) is such a function that its call fixes, and its text is pinned.

## Read first
- `holdsOnlyNils` and the `let` case of `emitStmt` in `packages/translate/src/stmt.ts` (T-P6-163)

## Instructions
1. Record the failures red through the real compiler.
2. Ascribe the declared type to a function local that nothing calls, and to one that only throws and whose calls do not fix its result. Any other local keeps its text.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A result that holds only nils (T-P6-163).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
