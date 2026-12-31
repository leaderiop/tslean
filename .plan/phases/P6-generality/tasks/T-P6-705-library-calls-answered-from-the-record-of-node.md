---
id: T-P6-705
title: "A library call without a body in Lean answers from the record of Node, so that the rest of the function is compared"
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
  - "packages/translate/test/support/throw-free-given.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/throw-free.mjs"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/*"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-705 — Library calls answered from the record of Node

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator. Found in T-P6-597.

## Goal
A recorded function that reaches a library function without a body in Lean is compared with Node by its value too, and by the library calls that it makes.

## Why
On main 04e5b693d, 391 of 9,172 functions are compared only by whether they throw, because they reach such a function (`External.ext_…`). It is the largest group that is not compared by value. What the program does around the call is not checked there: the arguments, the use of the answer.

**Corrected 2026-12-30 (T-P6-704):** 338, not 391. The other 53 are functions that call themselves or each other: their definitions stand in a `mutual` block, where the reader did not see them, and took them for functions without a body. T-P6-704 repairs that, and compares 51 of them by value.

## Instructions
1. Node runs the function. For each call of a library function without a body, record which one it is, what it got, and what it gave or threw.
2. Lean gets, in place of the function without a body, one that answers from that record. Compare the value and the throw of the whole.
3. A call that Lean makes and Node did not make, with these arguments, is a difference and not a gap. So is a call that Node made and Lean did not, unless the model says that it leaves it out.
4. What cannot be recorded or encoded (an answer without a copy, a callback that the library calls) is counted by its reason, not passed over.
5. The product does not change: the replaced function exists only in the comparison.
6. Measure what it costs in the daily run (check `throw-free`), with `TSL_TEST_FRESH=1` and `TSL_LEAN_PROBE_CACHE=off`, before and after. The answers change the Lean text, so say also what the kept answers of Lean still save.

## Acceptance criteria
- [ ] The handoff has the 338 by result: compared by value, compared in part and why, not compared and why.
- [ ] A row each for: a wrong argument, a call that only Lean makes, a call that only Node makes, two calls with the same arguments and different answers, and a library call that throws. A mutant of each is killed.
- [ ] Each difference from Node that is found is repaired or has a task.
- [ ] The cost of the daily run, before and after, stands in the handoff.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
