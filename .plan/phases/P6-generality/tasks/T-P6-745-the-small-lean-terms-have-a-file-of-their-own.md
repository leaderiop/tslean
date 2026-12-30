---
id: T-P6-745
title: "The small Lean terms of the tests have a file of their own, so a change of the value printer ends 104 records less"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: "2026-12-30T22:33Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/**"
  - "packages/cli/test/cross-module-ref.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-745 — The small Lean terms have a file of their own

> **Filed 2026-12-30T22:33Z under PROTOCOL §16** (O7) on the coordinator's order. Found by a92d7a85af4dcdf1b.

## Goal
A test that writes only numbers, strings and the like as Lean terms does not depend on the printer of typed values.

## Why
`packages/translate/test/support/value-printer.ts` is an input of 254 test files, and eight commits on main have changed it since 27 December. Each ends all 254 records. 104 of these files take only the small terms, and reach the printer in no other way. Their records hold 650 s of runs. Four of the eight changes left the small terms as they were, among them the last two.

The split is clean: `NotOfItsType`, `inWords`, `numberTerm`, `stringTerm`, `scalarTerm`, `optionTerm`, `pairTerm` and `unknownTerm` use each other, no type of TSIR and nothing of the printer. The printer uses them. Since T-P6-680 `numberTerm` also uses `leanNumLiteral` of `packages/translate/src/print.ts`, which each of the 104 reads anyway.

## Scope
1. These eight move, unchanged, to `support/scalar-terms.ts`. The printer imports them from there and does not export them again.
2. Every file that takes one of them takes it from there, also one that needs the printer too.

## When
It ends all 254 records once. So it lands in place 2's round with T-P6-717, 718, 720, 723 and 737, which ends them anyway, and not later.

## Acceptance criteria
- [ ] The text of the eight is the same as before, compared by a script; there is no second one of any of them
- [ ] 104 test files no longer read the printer
- [ ] A test is red when `scalar-terms.ts` imports anything but the translator's writer of a number
- [ ] `node scripts/check-test-types.mjs` and the guard of the printer are green; all files that take a term have run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
