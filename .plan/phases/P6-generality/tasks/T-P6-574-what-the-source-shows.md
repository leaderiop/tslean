---
id: T-P6-574
title: "What the source shows of a value: a text behind `typeof`, an object that is no function, a member of the library"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-560]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-574 — What the source shows

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order, with the landing of T-P6-560.

## Goal
Three more lines in the closed list of what the source itself shows, so that the entry of T-P6-560 on `iso8601Match` goes, or this task says which place still keeps it.

## Why
T-P6-560 lets no type decide what a value is. What the source does not show costs an entry `a:unwritten.<name>.<n>`. In tempo 4 constants have one, and 20 of the 82 proven theorems (6 of the 7 functions with a theorem) rest on the one of `iso8601Match`. It names 23 places: 15 reads or calls under a computed key (`l[ampm]`, `d[u]`, `partMap[partName]`, `Math[method]`), 4 uses of a regular expression by a text that is a parameter or comes from one (`date.match(iso8601Match)`), and 4 other methods of such a text (`dateStr.substring(pos)`). All 20 theorems also rest on an older entry of the same kind.

## Instructions
1. A value behind `typeof x === "string"` (`"number"`, `"boolean"`) is that primitive, as long as it is not written between the test and the use. Look first at `tzDate.ts:23` of tempo.
2. `o[k]` where every source of `o` in the program is an object or list literal, a `Map`, or a constant that is never a function: no key gives the Function constructor in one step. Look at `partMap`, `l` and `d` in tempo. Two steps (`o[k][j]`) are another matter: `o["constructor"]` is a function.
3. A known object of the library, such as `Math`: agent ae7abec53ee039d37 ran all 56 members in Node. Use that table, do not write a second one.
4. What the list forgets costs an entry and never a false result. Keep it so: each line has its reason in the code.
5. T-P6-571 takes the entry away by another way (nobody claims the false type). Do not do its work here.

## Acceptance criteria
- [ ] Each of the three lines has rows that run in Node, with the form next to it that keeps its entry (`x` written between, one source of `o` that is a function, a second step).
- [ ] The entry on `iso8601Match` is gone, or the handoff names each place that still keeps it and why.
- [ ] Entries and proven theorems that rest on one, before and after: tempo, std-semver, luxon, zod, qadi and the programs of `compare-outputs`.
- [ ] Each changed recording, golden and census number has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
