---
id: T-P6-695
title: "A key of the type `number` is believed to be one: a write to a built-in object under a claimed number is assumed away, not refused"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: M
priority: critical-path
depends_on: [T-P6-692]
human_gate: null
ccr: null
touches:
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-695 — A key of the type `number`

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator. Found in T-P6-692.

## Goal
A write to a built-in object under a key of the type `number` refuses the users of the member where the object can be a built-in one and the source does not show the number.

## Why
`export const p = (k: number): void => { (globalThis as any)[k].abs = 1 }; p("Math" as any)` changes `Math.abs`, and a function of another file that uses `Math.abs` is extracted without TSL-E244. **Corrected:** it is not silent, as this task said first. The function has the entry `a:realm.1.abs.unshown`, and `a:realm.1.unshown` names the place of the write. So instruction 3 is met by what is there, and instruction 2 would turn the assumption into a refusal. T-P6-692 believes no type of a key but this one: `Source.namesOfKey` answers no name for it.

## Instructions
1. See what a number that is not believed costs: 13 of 515 recordings are outdated with it, 2 of them for another reason (`Math[method](x)`, solved in T-P6-692).
2. A write under such a key refuses only where the object can be the global object or a built-in one, and where the source does not show that the key is a number: a literal, the counter of a loop, arithmetic, `.length` and a `typeof` check show it.
3. What would still refuse real functions gets a named assumption at the users of the built-in: no caller passes a value that is not a number for `k`. The report says it.
4. Count over the corpora how many functions each step costs.

## Acceptance criteria
- [ ] The program above is refused, or `Math.abs`'s user holds the assumption by name; rows for each form that shows a number.
- [ ] The number of functions that each step costs stands in the handoff.
- [ ] A mutant for each condition is killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
