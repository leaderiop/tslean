---
id: T-P6-478
title: "A fact that only the front end reads makes the tests of every other package run again"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/front-facts.ts"
  - "packages/tsir/package.json"
  - "packages/front/src/builtin-at.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-478 — The facts that only the front end reads have a module of their own

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. Built after the first two landing trains of 2026-12-28, which change the catalogue.

## Goal
A new fact about a built-in that only the front end reads makes no test of `translate`, `drt`, `smt` or `cli` run that does not load the front end.

## Why
`packages/tsir/src/builtins/catalogue.ts` reaches about 870 of 970 test files. Over eleven landings (the last ten and the gate of T-P6-455/457), four changed it for facts of the front end only. With those facts apart, the mean landing asks for 465 files instead of 602 and about 9,660 processor seconds instead of 10,930; for a8006a580, 420 files instead of 891. Computed from the recorded inputs, not from runs.

## Instructions
1. By a search for their names, only `packages/front/src` reads `returnsOperand`, `duplicatesSlots`, `retainsArgs`, `membership`, `onlyCalls`, `choosesThisAt`, `rebinds`, `nullPrototype` and `handsOnNothing`. Let the type checker prove it: a reader outside the front end must not compile.
2. Move them, with their tables and tests, to a module that the index of `builtins` does not load. Nothing is declared unimportant: what does not need the facts does not load them.
3. A built-in without a row keeps the careful default it has today, in the new module too.
4. Complete `touches` in the claim with the callers.

## Acceptance criteria
- [ ] Every fact of every member is the same before and after
- [ ] The static import graph: no test file reaches the new module but through `packages/front/src` or by naming it
- [ ] The number of test files that a change of one such fact reaches, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
