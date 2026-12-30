---
id: T-P6-742
title: "A generator that reads a local which is written later is refused, as a lambda is: every closure goes through the one place that asks TSL-E302"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: "2026-12-30T22:17Z"
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/closure.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/cli/test/**"
  - "tests/**"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-733.md"
  - ".plan/mutation-scope.json"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/016-construct-coverage.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-733
---

# T-P6-742 — A generator sees its locals as JavaScript does

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, before all other work of O6. Found by T-P6-731. A wrong value on main.

## Goal
No function or delayed computation holds the value that a local had when it was made, where JavaScript reads the value it has when it runs.

## Why
`let n = 0; const e = Effect.gen(function* () { return n }); n = 5; return e` gives 5 in Node. Our text gives 0. `TSL-E302` refuses this for a lambda, and `lower/gen.ts` does not ask it for the generator of `Effect.gen`. A generator that writes a local of the function around it is the same gap; there Lean refuses the text.

## Instructions
1. Run the wrong value in Lean before the repair: a local read late, a parameter, a loop variable, an object whose binding is replaced.
2. Go through every place that makes a closure or a delayed computation: `Effect.gen` with `this` or with options, `Effect.fn`, `function*` outside of Effect, async functions, methods and getters of object literals, class members, hoisted function declarations, default parameters, `Effect.sync`, `suspend`, `promise`, callbacks given to externals. A row with the value of Node for each, or a sentence why it cannot happen.
3. One place through which all of them go, so that a new one cannot forget the question, with a guard that holds it.
4. A generator that is run where it stands (`yield* Effect.gen(…)`) may read a local that is written afterwards. Show that it runs at once: beside it a later `yield* e`, a pipe between, a fork, a `yield*` in a branch and in a loop.
5. The price: how many declarations of the recorded programs, the fixture projects and the corpus are refused now.

## Acceptance criteria
- [ ] The wrong values of instruction 1 were run in Lean, and are refused with TSL-E302 now
- [ ] The table of instruction 2, each row with a test or a reason
- [ ] No other place of the front end can make a closure; a test is red when one does
- [ ] The forms of instruction 4 that are accepted agree with Node in the DRT or in a row that runs both
- [ ] The price is given
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
