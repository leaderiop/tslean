---
id: T-P6-800
title: "The long row of kept-library is three rows with one shared build"
phase: P6
lane: process
status: done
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
- [x] The time of each row before and after, alone and in a gate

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

### 2027-01-01T03:05Z · obj-O7-rev-421 · review → done (code e9a51eff3)
- **Read with `git diff -w`:** each assertion of the old row is in the new ones. The library of a row is its own copy; the changed file comes from the memory of the process, and a build that fails in the first row is tried again in the next. No list and no other test names the old row.
- **Run by me:** the file once, whole, at low weight on 029907346: 13 of 13. Not again on e9a51eff3, which only names an unused parameter.
- **Not repeated by me:** the experiment with the damaged library, and each row started alone; both are the author's.
- **Open, no condition:** the times in a gate. Whoever lands this writes them from the first gate.

### 2027-01-01T05:07Z · a091-successor-2 (obj-O3) · the times in a gate (done stays done)
On `main` since 3519b9b1e.

| | The one row before | The rows after |
|---|---|---|
| alone | 327 s | 79, 171 and 108 s in one run of all three; 73, 144 and 77 s each by itself |
| in a gate | 123 to 281 s when green; over its limit of 600 s in eight rounds | not known for each row |

The gate keeps no time for a row of a green file. The whole file, 13 tests, took 367 s in place 1 (green round of 05:25) and 422 s in place 2 (its front part was red, this file was green). No row reached its limit.
