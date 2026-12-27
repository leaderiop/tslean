---
id: T-P6-399
title: "A test that is not a boolean is emitted raw in a conditional spread (`...(x.o ? { b: x.o } : {})`), and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T03:12Z
size: S
priority: normal
depends_on: [T-P6-274]
human_gate: null
touches:
  - "packages/translate/test/print.test.ts"
  - "packages/translate/test/mutation-names-leandoc.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/leandoc.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/not.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/every-test-is-a-boolean.test.ts"
  - "packages/translate/test/fixtures/every-test-is-a-boolean/**"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-399 — every test of the language is a boolean in Lean

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O6, from the finding of the review of T-P6-274. Loud (the module does not elaborate), never a wrong value.

## Goal
Whatever TypeScript tests (`if`, `? :`, `&&`, `||`, `!`, a loop, a conditional spread), Lean is given the `Bool` that ECMA-262 ToBoolean says, and the translator cannot emit the value itself as a test.

## Why
```ts
interface X { readonly o?: number }
interface Y { readonly a: number; readonly b?: number }
export function f(x: X): Y { return { a: 0, ...(x.o ? { b: x.o } : {}) } } // emitted: `if x.o then …`
```
Lean stops with `Option JsNum` where a `Prop` is expected, and the whole module is lost. `emitSpreadMerge` emits the test as a value (`ctx.emit.expr(source.test)`), where every other test goes through `emitTest`. Nothing in the types of the code tells the two apart.

## Read first
- `packages/translate/src/expr/truthiness.ts`, `expr/conditions.ts`: `truthiness`, `testDoc`, `emitTest`
- `packages/translate/src/expr/spread-merge.ts`: the two readers of `source.test`

## Instructions
1. Red first in real Lean, with a table: each place of a test against each kind of value (number, string, optional, null, boolean or absent, union, object, list, enum, literal types).
2. A test has a type of its own in the code, which only ToBoolean makes; what writes an `if` takes nothing else.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/every-test-is-a-boolean.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each place and each kind of value
- [ ] a value given to an `if` without ToBoolean does not type-check (`pnpm typecheck:packages`)
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T03:12Z · obj-O6 · filed and claimed
- `expr/spread-merge.ts` is shared with obj-O5 (T-P6-341): there the fields a spread gives (`mergeTerm`, `always`, `gives`, `plain`), here only the test of a conditional (`emitFrom`, `emitted`, the type `Conditional`).
