---
id: T-P6-190
title: "A function in an expression with no local, and a function handed on inside a try that carries locals, are emitted and rejected by Lean"
phase: P6
lane: translate
status: in-progress
owner: wf174-impl-T-P6-190
claimed_at: 2026-12-25T11:10Z
size: S
priority: normal
depends_on: [T-P6-177]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/test/declaration-scope.test.ts"
  - "packages/translate/test/fixtures/open-function-types/input.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/fixtures/function-value-in-place/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-190 — a function value that no `let` can type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-177`.

## Goal
Each function below is emitted so that Lean accepts it, or refused with a code.

## Why
Extracted and emitted with no refusal, rejected by Lean. Loud, never a wrong value. Measured on T-P6-177's branch, and the same on main before it. T-P6-177 ascribes a local; here no local holds the value, or its type is right and the place asks for another:

```ts
function pos(n: number): number { if (n < 1) throw new Error("p"); return n }
function apply(h: (n: number) => number, v: number): number { return h(v) }
// The error type is open, and no `let` holds the array ("typeclass instance problem is stuck"):
export function inPlace(v: number): number { return [(n: number): number => n].length }
export function iterated(v: number): number { let r = 0; for (const g of [(n: number): number => n]) r = r + 1; return r }
export function sliced(v: number): number { const xs = [pos, (n: number): number => n].slice(1); return xs.length }
// In a `try` that carries a local, a call lifts its result, but a function argument is asked for at the block's own error type:
export function passed(h: (n: number) => number, v: number): number { let r = 0; try { r = 1; r = apply(h, pos(v)) } catch { return r } return r }
export function mapped(h: (n: number) => number, v: number): number { let r = 0; try { r = 1; r = [pos(v)].map(h).length } catch { return r } return r }
export function passedLocal(v: number): number { let r = 0; const f = (n: number): number => n; try { r = 1; r = apply(f, pos(v)) } catch { return r } return f(r) }
```

The review of T-P6-177 found four more, the same on main (added 2026-12-25 by `wf161-rev-T-P6-177`):

```ts
type Unary = (n: number) => number
function increment(n: number): number { return n + 1 }
// The `try` carries the function itself: "The type of pattern variable contains metavariables" (accepted when the handler does not call `f`):
export function carriedFunction(v: number): number { let r = 0; let f: Unary = (n) => n; try { r = 1; f = increment; r = f(pos(v)) } catch { return f(r) } return r }
// The left operand of `??` is matched before `g(v)` fixes `o` (the same error):
export function optionBeforeUse(v: number): number { const fs = [(n: number): number => n]; const o: Unary | undefined = v > 1 ? increment : undefined; const g = o ?? fs[0]; return g === undefined ? 0 : g(v) }
// The same with the array in place of `fs` is no Lean syntax ("unexpected token '('; expected ')'"):
export function indexedInPlace(v: number): number { const o: Unary | undefined = v > 1 ? increment : undefined; const g = o ?? [(n: number): number => n][0]; return g === undefined ? 0 : g(v) }
// The text of `f` has the declared error type through its own parameter, which `hasDeclaredError` does not read ("Type mismatch"):
export function ownParameter(v: number): number { let r = 0; const f = (h: Unary): number => h(1); try { r = 1; r = f(increment) + pos(v) } catch { return r } return r }
```

An inline callback is accepted there (`[pos(v)].map((n) => h(n))`): its body lifts the call.

## Read first
- `opensErrorType`, `functionUses` and `leavesFunctionOpen` in `packages/translate/src/stmt.ts` (T-P6-177); `emitTry` there and `TsLean.Carry` in `lean/TsLean/Loop.lean`

## Instructions
1. Record the failures red through the real compiler. `sliced` was measured with a generic module function in place of `pos`: record both.
2. Ascribe an open value where it stands, and hand a function on in a carrying block through its lift. Any other text stays as it is.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/function-value-in-place.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any other local that holds functions (T-P6-169, T-P6-177).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
