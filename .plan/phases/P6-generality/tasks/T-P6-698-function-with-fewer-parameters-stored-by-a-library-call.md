---
id: T-P6-698
title: "A function with fewer parameters that a library call stores is converted to the type of its place"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T12:33Z
size: S
priority: normal
depends_on: [T-P6-291]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/test/converted-function-binders.test.ts"
  - "packages/translate/test/fixtures/converted-function-binders/**"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/rest-params.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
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

### 2026-12-30T13:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- T-P6-291 and T-P6-698 are one change on one branch, `tsl/T-P6-291`. `fs.push(f)` with a function of fewer parameters passed Lean only because the untyped binder of `[f]` let Lean give the whole list the type `Unit → …`; with the binder's type, the missing conversion of T-P6-698 fails that program (`dropping`, a row of T-P6-270). Both have the same `touches`: `library-args.ts` and the calls of `emitArgs` for T-P6-698, and five tests that state the text of an adapted function.
