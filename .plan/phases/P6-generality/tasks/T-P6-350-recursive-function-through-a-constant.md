---
id: T-P6-350
title: "A constant that calls a recursive function through another constant (`const held = down; const n = held(3)`) is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: review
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
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/recursive-function-through-a-constant.test.ts"
  - "packages/translate/test/fixtures/recursive-function-through-a-constant/**"
  - "fixtures/README.md"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "spec/changes/CCR-EL-464.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-464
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
- [x] `npx vitest run packages/translate/test/recursive-function-through-a-constant.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:54Z · obj-O6 · claimed → review
- Did: the reference run (`packages/translate/src/model-run/calls.ts#callFunction`) refuses a constant where its evaluation calls a function Lean computes no value of: a recursive one, or an asynchronous one. It judges the call, whatever holds the function: a constant of this module or another, an optional one, an alias, a parameter. `funs.ts#evaluationBlocker` no longer judges recursion by name, so a constant that only reaches a recursive function without calling it is emitted. `program.ts#recursive` answers from the emission order. Text of `TSL-E502`: EL-COMP-008 1.137, EL-00 1.454 (CCR-EL-464).
- Red first, real Lean: of the constants of the fixture, 8 were emitted and rejected ("Tactic `decide` failed"): `cDown`, `cEven`, `cElsewhere`, `cAgain`, `cMaybe`, `cApplied`, `cThrough`, `cReduced`. A recursion that never ends (`endless.ts`) stopped the translator with a `RangeError`.
- Acceptance:
  - `npx vitest run packages/translate/test/recursive-function-through-a-constant.test.ts packages/translate/test/mutation-stmt-constants.test.ts` exit 0, 26 passed: 11 constants refused naming the callee, 8 equal to Node in Lean
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files
  - `node scripts/hand-mutants.mjs` 7 mutants, 7 killed
  - `pnpm check` deferred to the sentinel (PROTOCOL §9.2)
- Tree: 0ae880ce63cc5744773ac0a2ae60233eedb6aa08; head 452ed3345 of `tsl/O6-constants-that-hold-functions`, on `tsl/train-303-358-382` (73a6a3b21), not on main
- Baseline-only: no
- Probes: loops, throws, an unmodelled external, a library call with no form and a dead zone, each through a constant: refused before and after. A constant that holds a function that writes its parameter is refused itself (`TSL-E500`).
- Regenerated artifacts: one recording added; corpus unchanged. `compare-outputs --base HEAD~1 --filter constant`: 3 of 85 programs changed, only the wording of four refusals that were refusals before
- Flakes: none
- Evidence: commit 452ed3345
- Deviations: 1. steps 12, 60, 70 and 84 are green; step 83 is red on the base itself (`packages/tsir/src/written-value.ts:44`), reported to the owner of the train. 2. `packages/translate/test/call-callee-guard.test.ts` is red on the base (44 for 43: `andCall` is emitted now), reported too. 3. two expectations of tests changed their wording with the refusal; no row was removed.
- Open: a loop that is reached by name and not run is still refused (`evaluationBlocker`), as is a constant that meets a function in a record field.
- Next: after the train is on main: rebase, the complete `compare-outputs`, `record-tsir --check`, the affected test files.
