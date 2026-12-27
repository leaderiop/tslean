---
id: T-P6-431
title: "One test file makes all 425 recordings of the front end again, 150 to 344 s when it runs: the recordings are checked in shares, one file each"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T21:17Z
size: S
priority: normal
depends_on: [T-P6-418]
human_gate: null
touches:
  - "scripts/check-extract-callers.mjs"
  - "scripts/record-tsir.mjs"
  - "tests/recorded-tsir-fresh*.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/record-tsir.test.ts"
  - "tests/support/recorded-shares.ts"
  - "tests/recorded-tsir-shares.test.ts"
  - "tests/support/recorded-tsir-copy.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-431 — The recordings are checked in shares

> **Filed 2026-12-27T21:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order (E of his list).

## Goal
No file of the recordings holds a check for more than about 60 s, and every recording is still made again whenever the front end changed.

## Why
`tests/recorded-tsir-fresh.test.ts` took 150 to 344 s in the runs of 2026-12-27 that left a record. A run alone has one tracer for eight threads.

## Read first
- `scripts/record-tsir.mjs` (`check`), T-P6-363, T-P6-418.

## Instructions
1. `check` takes a share: the requests whose name falls on it. What is missing, unused or broken is reported whatever the share.
2. The shares are the files that are there: a row fails when a share has no file or two.
3. The planted faults and the rows of `record` move to files of their own, unchanged.
4. Reuse per program is NOT part of this. Of about 1,100 landings since 2026-12-20, 275 changed the front end or TSIR, where every recording must be made again, and 40 changed recordings alone. Measure first how often one program is made twice by the same front end.

## Acceptance criteria
- [ ] Every recording is checked by exactly one share
- [ ] A changed program, recording, or source of the front end or TSIR runs what it should; hand mutants for each
- [ ] The time per file, side by side, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
