---
id: T-P6-746
title: "The checks for the readers of a data file take kept results, and leave out what a suite of the same gate runs"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T22:41Z
size: S
priority: critical-path
depends_on: [T-P6-733]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "scripts/check-gate-readers.mjs"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-746 — The checks for the readers of a data file take kept results

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
`data-readers`, `document-readers` and `support-readers` run no test file that a suite of the same gate runs, and none that was green with the inputs it has now.

## Why
The table says of `data-readers`: "One that a suite of this gate runs too is not run twice: the second takes the record." It does not. `scripts/heavy.mjs` takes records for the command of a whole package alone (`isPackageSuite`), and these checks give vitest a list of files.

The gate of round 3 (2026-12-30, 23:11:26): `data-readers` ran 62 files in 523 s, 1,913 s of processor time. `cli-suite` had just reused 20 of them (1,172 s of test time) and ran 3 itself (437 s). `support-readers` ran again the one file that `cli-suite` had just run (113 s of processor time). Together 26 % of the processor time of the checks, and `data-readers` was the last long check, 95 s after `cli-suite`. The gate of 22:24 paid the same.

## Scope
1. These checks leave out each file whose package suite runs whole in the same gate, as `within` does for a whole check. So two checks never want one file at the same moment. The gate says how many files it left to which suite.
2. The others run through `node scripts/test-record.mjs run`, with the rules for a record that the suites and the check of main have.
3. `scripts/lib/test-record.mjs` and what else is in every key stays as it is.

## What applies
- **No changed golden loses its reader.** A golden is an input of the suite (`reads: CODE`), so a kept green suite does not count after it changed, and the file's own record names the golden.
- Asked alone, for the branch at fault, a check runs the same files as in the gate that was red.

## Acceptance
- [ ] Rows: a changed golden still makes its reader run, in the suite when that is asked for, else in the check itself; no file stands in two commands of one gate; a file of a package whose suite is not asked for, or runs in part, stays in the check
- [ ] The files that were not in cli, one line each: which suite runs it, has it a key
- [ ] Why a record of `verify-shipped-build.test.ts` did not count for "the machine changed"
- [ ] The clock and the processor time of one real gate beside the calculated gain. Less than half of it: it does not land
- [ ] `pnpm check` exits 0
