---
id: T-P6-382
title: "A tuple type that mentions another twice is written out at every place: the TSIR type of a chain of tuple aliases has a size exponential in its depth"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/nested-tuples-written-out.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-382 — a chain of tuples, not written out

> **Filed 2026-12-26 by wf196-impl-T-P6-348**, found while measuring the other walks of `packages/front/src` for T-P6-348 (not its cause: that one was a yes/no search that forgot what it had read).

## Goal
The time and the size of an extraction do not double with each level of a chain of tuple aliases.

## Why
`type A0 = readonly [A1, A1]`, `type A1 = readonly [A2, A2]`, … over a record, and `function f(x: A0): A0`: 8 levels 0.6 s, 12 levels 3.0 s, 13 levels 4.1 s, 15 levels 32 s, all extracted. A tuple has no declaration in TSIR, so `mapTuple` writes the whole tree of 2^n nodes at each use, and each later pass walks it. The depth bound of the mapper (32, TSL-E118) stops no such type in time.

## Read first
- `packages/front/src/types/structural.ts`: `mapTuple`
- `packages/front/src/types/map-type.ts`: the depth bound, and how an alias of a tuple is answered (no reference to the alias)

## Instructions
1. Red first: the chain above, with a bound on the number of nodes of the TSIR type or of the calls of `mapTuple`, not on the time.
2. Measure first which of the two can go: the mapping of one tuple type again (an answer per type), and the tree in the TSIR text (a reference to the alias). The second changes the form of the output: read who compares tuple types by their text before you choose it.
3. Look at the other types without a declaration: a list, an option, a map and a function type with two mentions of an alias of the same kind.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nested-tuples-written-out.test.ts` → exit 0, the new case red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Records, unions and what a tuple means in Lean.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
