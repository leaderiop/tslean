---
id: T-P6-259
title: "A call with no argument of a function a module constant holds (`const held: () => number = five`) is emitted without `()`, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: wf190-impl-T-P6-259
claimed_at: 2026-12-26T16:14Z
size: S
priority: normal
depends_on: [T-P6-232]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/mutation-stmt-backward.test.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/backward-mode.ts"
  - "packages/translate/test/constant-held-function-call.test.ts"
  - "packages/translate/test/fixtures/constant-held-function-call/**"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-418
---

# T-P6-259 — a call of a function a constant holds

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-impl-T-P6-232, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A call with no argument of a function value is applied to `()` wherever the value is held, a module constant included.

## Why
```ts
const five = (): number => 5
const held: () => number = five
const maybe: (() => number) | undefined = five
export const zero: number = held() + 1
export const opt: number = maybe === undefined ? 0 : maybe() + 1
export function inFunction(): number { return held() + 1 }
```

`held` is emitted as `def held : Unit → JsResult ε JsNum := fun () => five`, and each call as `let held_2 ← held`: "Type mismatch, `held` has type `Unit → JsResult …`". `expr.ts#emitExprInner`, the `call` case, passes `()` only to a callee that is a local (`callee.startsWith("l:")`). A constant whose initialiser is the arrow itself is a module function with no binder, and is called as it is.

## Read first
- `packages/translate/src/expr.ts`: the `call` case (`unit`, `calleeDeclared`, `own`), `localType`
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `heldA`, the same calls with an argument

## Instructions
1. Red first: the three calls above, a constant of another module, a call in a callback, in an Effect computation and in a function that writes its parameter back.
2. Ask whether the callee is a function value, not how its id is spelled. Read the other tests of `callee.startsWith("l:")` in that case (`own`: the error type) for the same defect.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-held-function-call.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A constant whose function is chosen by an expression, which is refused (`TSL-E502`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
