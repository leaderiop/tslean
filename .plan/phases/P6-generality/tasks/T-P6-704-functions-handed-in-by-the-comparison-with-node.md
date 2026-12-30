---
id: T-P6-704
title: "The comparison of all recorded programs with Node hands in functions, and compares the calls they get"
phase: P6
lane: drt
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: L
priority: normal
depends_on: [T-P6-597]
human_gate: null
ccr: null
touches:
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-results.ts"
  - "packages/translate/test/support/throw-free-given.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/throw-free.mjs"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/*"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-704 — Functions handed in by the comparison with Node

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator. Found in T-P6-597.

## Goal
A recorded function that takes a function, or an object that holds one, is compared with Node like the others: its value, its throw, and the order and the arguments of the calls that it makes.

## Why
On main 04e5b693d, 283 of 9,172 functions are not compared, because no function can be handed to Node. How a function that is handed in is called is what T-P6-291 and T-P6-698 changed in the emission.
`tsl drt` hands functions in already (T-P6-610, `packages/drt/src/handed.ts`, `TsLean.Oracle.callback`): three answers, picked by a number of the arguments. It does not see how often and in which order they are called, nor what happens when one throws (`notComparedOf` in `packages/drt/src/as-called.ts`).

## Instructions
1. Draw a function as a finite table: arguments to result, one default result, and now and then a throw. Build the same table in Lean and in Node. Use what `handed.ts` has, where it fits.
2. Compare value, throw, and the list of calls with their arguments, in order. Say how the model's calls are seen; where the emitted type leaves no room for a record or a throw, count the function by that reason and do not call it compared.
3. A function inside a record, a list or a class field is drawn as well.
4. Look through the 269 functions whose model stops at every call that was tried, one by one or by a rule, and list each that stops where Node gives a value and nothing false was claimed. 246 of them are in the fixtures `unsound-programs`, `contradicting-constants`, `text-cast-to-a-tag` and `field-added-by-predicate`.
5. Measure what it costs in the daily run (check `throw-free`), with `TSL_TEST_FRESH=1` and `TSL_LEAN_PROBE_CACHE=off`, before and after. For T-P6-597 share 1 took 455 s before and 374 s after.

## Acceptance criteria
- [ ] The handoff has the 283 by result: compared by value, compared in part and why, not compared and why.
- [ ] A row each for: a wrong argument, a wrong order, one call too many, one too few, and a throw of the function that was handed in. A mutant of each is killed.
- [ ] The list of step 4 stands in the handoff; each entry that is a fault has a task.
- [ ] Each difference from Node that is found is repaired or has a task.
- [ ] The cost of the daily run, before and after, stands in the handoff.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
