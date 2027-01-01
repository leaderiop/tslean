---
id: T-P6-800
title: "The long row of kept-library is three rows with one shared build"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2027-01-01T02:24Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/kept-library.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-800 — The long row of kept-library is three rows with one shared build

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

No row of this file comes near its limit of 600 s in a gate.

## Why

One row does three things one after the other: another project changes a compiled file of the library behind a wall, in a run that trusts it, and in such a run that is killed. Place 2 counted eight rounds since 2026-12-31 11:00 in which that row ran into its 600 s. Each time the whole file ran once more at the end of the cli suite.

## Plan

1. One row for each of the three ways. The changed file of the library is built once.
2. Each row has its own copy of the library and its own copy of the changed file.
3. No case is dropped and no limit is raised.

## Acceptance

- [x] Every assertion of the old row is in the new rows, and each row passes when it runs alone
- [x] A row that damages its copy changes nothing for the next one
- [ ] The time of each row before and after, alone and in a gate

## Handoff log

### 2027-01-01T02:59Z · a091-successor-2 (obj-O3) · claimed → review
- **Did:** `it.each` over the three ways. Each row copies the library for itself. The changed `Num.olean` is built once, in the time of the first row that asks, and stays in the memory of the process; each row writes its own file from there. Every assertion is the old one, and no limit changed.
- **A row's damage stays with it, shown:** the walled row destroyed its library, its sources and its changed file at its end: the other two stayed green. The experiment is not in the branch.
- **Times alone, at low weight on a busy machine (load about 106):** the old row 327 s (build 10, walled 79, trusted 129, killed 109). The new rows in one run of the file: 79, 171 and 108 s; each started alone: 73, 144 and 77 s, the build included. So the longest row is about half of the old one; the sum is not smaller.
- **Times in a gate, before:** 123 to 281 s when it was green, and over 600 s in eight rounds of place 2 since 2026-12-31 11:00. The times after come from the first gate with this commit, so the last point is open until then.
- **A type error of mine, repaired in e9a51eff3:** the row's function took one of its two words. Nothing that runs changed with it.
- **Checks:** on 029907346 the quick checks other than the types, exit 0, and the file (13 passed; the reviewer's own run as well). On e9a51eff3 the static steps with the types and the readers, exit 0. The file did not run once more on e9a51eff3.
- **Not run:** a whole gate; `pnpm check`.
- **Next:** the review by ab8aa09ce4c03d8c2.
