---
id: T-P6-350
title: "A constant that calls a recursive function through another constant (`const held = down; const n = held(3)`) is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T20:44:03Z
size: S
priority: normal
depends_on: [T-P6-259]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/values.ts"
  - "packages/translate/test/mutation-stmt-constants.test.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "packages/translate/test/recursive-function-through-a-constant.test.ts"
  - "packages/translate/test/fixtures/recursive-function-through-a-constant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-350 — a recursive function reached through a constant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-259, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
The initialiser of a constant is judged on every function it runs, those that another constant holds included.

## Why
```ts
function down(n: number): number { return n === 0 ? 7 : down(n - 1) }
const heldDown: (n: number) => number = down
export const direct: number = down(3)        // refused, TSL-E502: `down` is recursive
export const cDown: number = heldDown(3) + 1 // emitted: "Tactic `decide` failed", the whole module is lost
```

`funs.ts#evaluationBlocker` walks what the initialiser reaches, and does not go on from a constant (`if (decl.kind === "constant" || …) continue`): the value of a constant is computed already, but a function it holds is not run until it is called. The reference run (`model-run.ts`) evaluates the recursion, which Lean does not reduce (`partial_fixpoint`).

## Read first
- `packages/translate/src/funs.ts`: `evaluationBlocker`
- `packages/translate/src/model-run.ts`: `callExpr` (a loop reached through a constant is refused there)

## Instructions
1. Red first: the constant above, a mutual recursion, a constant of another module, a function kept in a list, a record or an optional constant, and a constant that calls a function that calls the constant.
2. Judge every reason of `evaluationBlocker` through a constant, not the recursion alone. A constant whose value is read and whose function is never called stays emitted.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/recursive-function-through-a-constant.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
