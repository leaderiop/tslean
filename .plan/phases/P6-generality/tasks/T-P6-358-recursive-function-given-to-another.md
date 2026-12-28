---
id: T-P6-358
title: "A recursive function that gives itself to another function of the program is emitted, and Lean rejects the module (`Could not prove … to be monotone`)"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T10:21Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Tests/Loop.lean"
  - "packages/translate/src/lean-tokens.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "lean/TsLean/Monotone.lean"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Backward.lean"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean.lean"
  - "scripts/lib/tslean-imports.mjs"
  - "packages/translate/src/monotone.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/test/random-recursion.test.ts"
  - "packages/translate/test/support/random-recursion.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/translate/test/fixtures/recursive-function-given-to-another/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-358 — a recursive function that gives itself to another

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-262, from its probes. Loud (the module does not elaborate), never a wrong value. The same on main.

## Goal
A recursive function that gives itself to a function of the program is emitted in a form Lean accepts, or is refused where it does so, and the rest of the module elaborates.

## Why
```ts
const app = (f: (n: number) => number, n: number): number => f(n)
const down = (n: number): number => (n <= 0 ? 0 : app(down, n - 1))
```

`down` is emitted with `partial_fixpoint` and `app down sub_7` in its body. Lean stops with `Could not prove 'down' to be monotone in its recursive calls: Cannot eliminate recursive call 'down' enclosed in app down sub_7`, and the whole module is lost. A callback of a library operation (`xs.map(down)`) has a monotonicity lemma; a function of the program has none.

## Read first
- `packages/translate/src/funs.ts`: the group of `emitOrder`, `partial_fixpoint`
- `packages/translate/src/program.ts`: `emitOrder` (its groups are closed over call and value edges)
- The `partial_fixpoint_monotone` lemmas of `lean/TsLean/**`

## Instructions
1. Red first: the module above, a mutual recursion through the function given, a lambda that calls the recursive function and is given, one that is named, listed or stored first, a function of another module, and one that a type predicate is asked about (`isNum(down) ? down(n - 1) : 0`).
2. Prefer an emission: a monotonicity lemma of the function that takes the callback, where that one is not recursive itself. Refuse the rest by a located refusal.
3. A callback of a library operation keeps its emission.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/recursive-function-given-to-another.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for what is emitted and the rest of each module elaborated by real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T10:21Z · obj-O6 · todo → claimed
- One branch with T-P6-276 (its own commit). `funs.ts` is left to T-P6-262: the rule is a module of its own, asked by `translation.ts`.

### 2026-12-27T11:03Z · obj-O6 · amend
- `touches`: the lemma command is a module of the library (Monotone.lean) and the order lemmas of Loop, Backward and Array hold in any universe; funs.ts is shared with T-P6-262 (only the result of emitFunction: the names of the parameters), translation.ts too (T-P6-262 edits one line of translate)

### 2026-12-27T12:10Z · obj-O6 · amend
- `touches`: `funs.ts` is not edited after all, it is T-P6-262's alone. The lemma is a macro and no elaborator, because the axiom audit refuses one; for that a carrying `try` says itself that its lift is monotone (`Loop.lean`, and three `#guard`s of its test name the class). A new source file has a layer; the new word `tsl_monotone` is a token.

### 2026-12-27T14:22Z · obj-O6 · amend
- `touches`, for the findings of the review: whether the text of a test has the value of its operand is decided where the test is written (`conditions.ts`, `type-test.ts`, `eq.ts`, through one function of `emission.ts`; the set is in the scope, and `model-run/questions.ts` builds one). `funs.ts` is edited after all: two fields of `FunctionEmission` and the return line of `emitFunction`, none of the lines T-P6-262 needs.

### 2026-12-27T16:19Z · obj-O6 · amend
- `touches`, for the hole of the second review: a function the body holds and never uses is taken out of the body before it is emitted (`dead-functions.ts`, new), `cond.ts` notes a choice that is written as a step, and the random programs are a test.

### 2026-12-27T17:40Z · obj-O6 · amend
- `touches`: `program.ts`, the one file of the translator that may walk TSIR without its kinds, holds the walk over the blocks of a body; and the test of T-P6-169, two of whose locals hold a function the caller gave and are read by nothing, so that they are not in the text now.
