---
id: T-P6-574
title: "What the source shows of a value: a text behind `typeof`, an object that is no function, a member of the library"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-560, T-P6-490]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/built-in-unshown.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-574 — What the source shows

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order, with the landing of T-P6-560.

> **Amended 2026-12-29** by the coordinator: critical-path, starts right after T-P6-490, by obj-O5. T-P6-490 says of nearly every declaration of tempo that a built-in it uses could be changed (63 of 67). That is true and tells a reader little.

## Target
Entries `a:realm.1.<name>.unshown` in tempo: from 63 to **fewer than 10**. The handoff names each place that stays and why.

First, before the three lines below, since these places cause most entries (each reaches every built-in, because the function read could be `__defineGetter__`):
- **A member read under an unknown key, whose value is never called.** `table[name]` goes only where a function does nothing: into a text, a comparison, an arithmetic, a value that `typeof` checks. A function from the prototype does harm only if it is called, or handed to code that can call it. Follow the result that far, by a closed list of the places that are harmless; anywhere else the entry stays.
- **A table that the program made and left as it was, with no inherited member in reach**: asked by `Object.hasOwn` before the read, or made with a null prototype.

The places of tempo that reach every built-in today: `ap.ts:10`, `ap.ts:25`, `common.ts:184`, `:214`, `:282`, `:324`, `:445`, `formatDuration.ts:74`, `:91`, `:94`, `:127`, `parse.ts:236`, `parts.ts:64`, `:144`, `:252`, `:269`, `:274`, `:283`, `relative.ts:121`. Three of them write under or from an unknown key and are likely to stay: `ap.ts:25`, `common.ts:282` and `parts.ts:252` (`Object.assign`).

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
- [ ] tempo has fewer than 10 entries `.unshown`, and each place that stays is named with its reason. The same numbers, before and after, for luxon, zod, std-semver, compare-versions and qadi.
- [ ] No program of the reviews of T-P6-490 that changes a built-in in Node becomes silent.
- [ ] Each of the three lines has rows that run in Node, with the form next to it that keeps its entry (`x` written between, one source of `o` that is a function, a second step).
- [ ] The entry on `iso8601Match` is gone, or the handoff names each place that still keeps it and why.
- [ ] Entries and proven theorems that rest on one, before and after: tempo, std-semver, luxon, zod, qadi and the programs of `compare-outputs`.
- [ ] Each changed recording, golden and census number has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
