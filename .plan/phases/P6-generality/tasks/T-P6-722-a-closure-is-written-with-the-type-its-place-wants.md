---
id: T-P6-722
title: "A closure that a name or a call gives is written with the type that its place wants, and Lean compiles every recorded program that we call translated"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: "2026-12-30T20:03Z"
size: M
priority: critical-path
depends_on: [T-P6-354]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/test/**"
  - "packages/cli/test/**"
  - "scripts/lean-of-recordings.mjs"
  - "tests/**"
  - "vitest.config.ts"
  - ".github/workflows/nightly.yml"
  - ".reports/tsl/nightly/README.md"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-722 — A closure has the type that its place wants

> **Filed 2026-12-30T18:55Z under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. For obj-O6. Found by T-P6-354, which compiled the 53 recorded programs that have a recursion.

## Goal
No function that the translator calls translated is refused by Lean because of the type of a closure, and every recorded program is asked once, not only those with a recursion.

## Why
Lean refuses three functions that main (a60008fb8) emits and calls translated. Nothing false is claimed of them, but they count as covered and are not.
- `packages/front/test/fixtures/ways-out-of-a-program`, `ownLater` and `builtInLoopAfter`: with `const later = (c: C) => () => c`, the call `later(c)` gives `Unit → JsResult ε C`, and the field of the record that takes it wants `Unit → JsResult TslValue C`: "Type mismatch".
- `packages/front/test/fixtures/function-parameter-determinism`, `viaEitherMaker`: `const a = () => () => 1; const b = () => f; const h = c ? a : b` becomes a `let a := (fun () => …)` without a type: "stuck at solving universe constraint".

Both seem to have one root, which is to be confirmed first: the type of a closure behind a `let` or a call is not written from the place that takes it.

## Instructions
1. Prefer one rule to two special cases: write the type at every binding whose value is a closure, and convert the thrown type where a field or an argument wants another one.
2. A conversion of the thrown type must not change an outcome: a value that the closure throws is the same value after it, and a failure of the model stays a failure. State this as a lemma of the library.
3. Look at each place that takes a closure: a field, an argument, an element of an array or a map, a result, a branch of a choice, a captured name; and at closures that give closures.
4. Compile once all recorded programs that we call translated. `.tmp/calls2.mjs` of T-P6-354 did so for 53 of 764.

## Acceptance criteria
- [ ] The three functions are accepted by Lean, with rows that were red before the change
- [ ] A row for each place of instruction 3, compiled by Lean; the DRT compares the ones that throw
- [ ] All recorded programs that we call translated were compiled by Lean once. The list of the functions that Lean refuses is empty, or each one is named with its reason and its task
- [ ] The cost of that run is given, with the place where it may live (the daily run rather than each landing), and it runs there
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
