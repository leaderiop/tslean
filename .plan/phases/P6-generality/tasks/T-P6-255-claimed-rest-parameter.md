---
id: T-P6-255
title: "A function that a type predicate claims takes a rest list is called with one Lean list: `f(1, 2)` gives another value than Node"
phase: P6
lane: translate
status: in-progress
owner: wf186-impl-T-P6-255
claimed_at: 2026-12-26T05:57:51Z
size: S
priority: critical-path
depends_on: [T-P6-225]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/fixtures/claimed-rest-parameter/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-255 — claimed rest parameter

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-impl-T-P6-225, from a probe. Silent: another value than Node, with no refusal. Older than T-P6-225 (the direct call of a local has no container in it).

## Goal
A claim that changes how a function takes its arguments (a rest list where it is declared with one list, or the reverse) is refused where the function is used at the type claimed.

## Why
```ts
type L = (xs: readonly unknown[]) => number
type R = (...xs: readonly unknown[]) => number
const isR = (f: L, n: number): f is R => n > 1
export function rLocal(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f(1, 2); return 0 }
```

`f(1, 2)` is emitted as `f (TsLean.List.ofArray [1, 2])`, which is 2. In Node `xs` is the number 1 and the result is `undefined`. The same holds of a name given to `f`, of `f` passed where an `R` is taken, of the elements of a `readonly L[]` claimed `readonly R[]`, and of the field `f` of a record.

`L` and `R` have one Lean type, `List Unknown → JsResult ε JsNum`, so `expr.ts#sameHeldType` says that nothing is claimed. The conversion of a value that lands asks one thing more, `convert.ts#restMarks`: a rest list is not the parameter of a function that takes one list. A claim does not ask it.

Added 2026-12-26 by wf185-impl-T-P6-255, from probes on the branch of T-P6-225. Also silent, with the same cause:
- **A constant whose initialiser takes other parameters than its type says**, with no claim: `const f: (...xs: readonly unknown[]) => number = (x) => (typeof x === "number" ? 1 : 2)`; `f(1, 2)` hands `x` the list, so it is 2 in Lean and 1 in Node. The constant is a function of the module, which `localType` does not know.
- **An `Effect` that holds the function** (`e is Effect<R>` of an `Effect<L>`): `convert.ts#restMarks` answers nothing for a library type, so it needs a case for its arguments (`touches` +convert.ts, held by T-P6-234 on this date).
- **A variant of a tagged union**: `sameShape`, `classNarrowing` and `memberFieldReceiver` compare Lean types without the marks. So does the comparison by which `emitExpr` passes a claimed container as it is stored.

A `call` has no type for its callee, and the front-end has packed its arguments by the type claimed. The packed list has the span of the call, which no written argument has, so the two are told apart: `f([1, 2, 3])` of an `f` claimed an `R` is 3 in Node and can be emitted.

## Read first
- `packages/translate/src/expr.ts`: `sameHeldType`, `claimsTag` (the case of a function), `claimedContainer`, `elementNarrowing`; `packages/translate/src/convert.ts`: `restMarks`, `conversion`
- `packages/translate/src/held-types.ts`: `sameType`, the same question about two TSIR types
- `packages/translate/test/fixtures/field-added-by-predicate/refused.ts`: `fnRest`, `fnRestInto`, `fnRestFixed`

## Instructions
1. Red first: the forms above, each direction of the claim, a cast (`f as R`), a function inside a list, a tuple, a map, a record and an option, and a call through `?.`.
2. Let the one comparison of a held type with a claimed one include the marks, in both files. Do not add a case per use.
3. A claim that leaves the marks as they are keeps its emission.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-rest-parameter.test.ts` → exit 0, red before the fix; the forms that stay emitted give Node's value in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A spread argument (T-P6-249).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
