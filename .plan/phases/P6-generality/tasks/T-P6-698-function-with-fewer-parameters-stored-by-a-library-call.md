---
id: T-P6-698
title: "A function with fewer parameters that a library call stores is converted to the type of its place"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-291]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/function-stored-by-a-library-call.test.ts"
  - "packages/translate/test/fixtures/function-stored-by-a-library-call/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-698 — a function that a library call stores

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6. Found by the fixture of T-P6-291.

## Goal
A function with fewer parameters than its place asks for is adapted also where a library call stores it.

## Why
```ts
type Unary = (n: number) => number
export function a(v: number): number { const f = (): number => 1; const gs = new Map<string, Unary>(); gs.set("a", f); return gs.size + v }
export function b(v: number): number { const f = (): number => v; const gs = new Map<string, Unary>([["a", f]]); const g = gs.get("a"); return g === undefined ? -1 : g(4) }
```
The emitted Lean stores `f : Unit → …` where `TsLean.JsNum → …` stands, and Lean refuses the module (`Type mismatch`, `Application type mismatch`). It is loud, and every other declaration of the module fails with it. A `const`, a record, a tuple, a list literal and a map given to another name are converted (T-P6-291). `etaFunction` keeps the arity of the value for an argument of a library call, since a row picks its callback by that arity; a value that the call stores is no such callback.

## Instructions
1. Red first in real Lean: `set`, the entries of `new Map`, `push`, `unshift`, `splice`, `concat`, `fill`, each with fewer parameters, with none, and with a rest parameter, the stored function called and not called.
2. Adapt the function by what the call does with it: one that it stores takes the type of the place, one that it calls stays as it is.

## Acceptance criteria
- [ ] Every function of the fixture gives Node's value in real Lean; it is red before.
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0, or each changed file is explained.
- [ ] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
