---
id: T-P6-177
title: "An array of functions that nothing calls, a dropped optional parameter, a returned function and a function called in and after a try leave a type open in Lean"
phase: P6
lane: translate
status: claimed
owner: wf161-impl-T-P6-177
claimed_at: 2026-12-25T04:03Z
size: S
priority: normal
depends_on: [T-P6-169]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/open-function-types.test.ts"
  - "packages/translate/test/fixtures/open-function-types/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-177 — function types that a container or an omitted argument leaves open

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-P6-169`.

## Goal
The functions below are emitted so that Lean accepts them.

## Why
Extracted and emitted with no refusal, rejected by Lean ("don't know how to synthesize implicit argument"). Loud, never a wrong value. Measured on T-P6-169's branch, and the same on main before it:

```ts
export function arrayOfFns(v: number): number { const xs = [(n: number): number => n + 1]; return xs.length }
export function droppedOption(v: number): number { const f: (n?: number) => number = () => 1; return f() }
```

T-P6-169 ascribes a local whose own type is a function. In the first the function is an item of an array; in the second the call passes a bare `none`, which does not name the type of the parameter the value drops.

The review of T-P6-169 found four more, the same on main (added 2026-12-25 by `wf157-impl-T-P6-169`):

```ts
function pos(n: number): number { if (n < 1) throw new Error("p"); return n }
export function returnedFn(v: number): number { const f = (a: number) => (b: number): number => a + b; f(v); return v }
export function returnedThrower(v: number): number { const f = (a: number) => (b: number): number[] => { throw new Error("x") }; const g = f(v); return v > 1 ? v : g(v).length }
export function destructured(v: number): number { const [f] = [(n: number): number => n]; return v }
export function inAndAfterTry(v: number): number { let r = 0; const f = (n: number): number => n; try { r = 1; r = f(pos(v)) } catch { return r } return f(r) }
```

- `returnedFn`, `returnedThrower`: the call fixes the outer function, and nothing the one it returns.
- `destructured`: the array of functions again, read by a pattern.
- `inAndAfterTry` ("Type mismatch"): in a `try` that carries locals the block's error type is a pair, and the first call gives it to `f`, which the later call needs at the function's own error type. A `let` of Lean has one error type. An ascribed `f` is accepted (the block's lift carries its errors: `throwsIntoTry` of T-P6-169's fixture). A function called only inside such a `try` needs nothing.

The last review of T-P6-169 found one more, the same on main (added 2026-12-25 by `wf157-rev-T-P6-169`): a comparison with a nil is emitted as `false` or `true` without its operand, so a use inside that operand names no type, though `usesFixResult` counts it. Any result type that fixes the operator is affected:

```ts
export function notUnderNil(v: number): number { const f = (n: number): number => { throw new Error("x") }; return !f(v) === undefined ? 1 : 2 }
export function concatUnderNil(v: number): number { const f = (n: number): string => { throw new Error("x") }; return "a" + f(v) === null ? 1 : 2 }
```

An arithmetic or relational operand (`f(v) + 1 === undefined`, `f(v) < 3 === null`) is bound before the comparison and is accepted.

## Read first
- `leavesFunctionOpen`, `usesFixErrorType`, `usesFixResult` and `holdsOnlyNils` in `packages/translate/src/stmt.ts` (T-P6-163, T-P6-169)

## Instructions
1. Record the failures red through the real compiler (every function above), with a tuple and a nested array of functions, and with an argument that is a nil.
2. Ascribe the declared type to these locals. Any other local keeps its text.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/open-function-types.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A local whose own type is a function that nothing calls or that only throws (T-P6-169).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
