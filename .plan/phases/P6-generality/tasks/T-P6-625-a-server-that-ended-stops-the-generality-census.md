---
id: T-P6-625
title: "the generality census stops when the TypeScript server of a library was ended, and writes no row for it"
phase: P6
lane: evidence
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T14:17Z
size: S
priority: normal
depends_on: [T-P6-602]
human_gate: null
touches:
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/worker-result.mjs"
  - "tests/worker-result.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-625 — A server that ended stops the generality census

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O2, from the review of T-P6-602 by ab8aa09ce4c03d8c2. It is older than T-P6-602.

## Goal
A TypeScript server that was ended from outside, or by its memory, never gives a number in the generality census.

## Why
`tsl-census.mjs` stops when the server of a worker ended too early (T-P6-446, T-P6-602). `measureLibrary` and `verifyLibrary` in `scripts/tsl-census-generality.mjs` run `ts-lean extract` and `ts-lean verify`. These turn the front end's `CheckerEndedError` into `NoResult`, with an exit code of its own. The census asks only `requireEnded`, which sees signals, and writes any other exit code than 0 and 1 as a row: "extraction failed", or a library without its end-to-end stages. So one kill makes a library look worse than it is, and the file is written. This is read in the code; it is not tried yet.

## Instructions
1. Try it first with the real command: end the server while a library is extracted, by its number and only the one that this run started.
2. The exit code for "no result" stops the census with `WorkerStopped`, in both functions, and nothing is written. A refused project (exit 2) stays a row.

## Acceptance criteria
- [ ] A row for each of the two functions, red on the code before: the command ends without a result, the census stops, no file is written.
- [ ] A refused project and a library with refused functions give the same rows as before; the committed census files do not change.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:40Z · obj-O2 · note, the committed census files hold no such row today
- `.reports/tsl/census` on main has one row with a problem, "project refused by extract (exit 2)", which is a refusal and no ended server. "extraction failed" was never in a committed generality census (`git log -S`). Two commits of 2026-09-28 (a9e8f8a59, 597d382c5) added and removed `extraction-failed` in the files of qadi.
- So nothing that is written now is false by this. A later run can still write one: it is a visible failure, and not a library that looks better than it is. Not tried yet.
- **Order** (the coordinator): after T-P6-616.
