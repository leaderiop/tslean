---
id: T-P6-436
title: "95 % of the calls the tracer looks at say what its log already holds, and it resolves their paths again each time: it skips a call it has recorded, as long as no name has changed since"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T03:30Z
size: M
priority: normal
depends_on: [T-P6-420]
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-436 — The tracer does not read a path again

> **Filed 2026-12-27T21:39Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
The tracer costs a `ts-lean verify` about 3.5 s instead of 8.2 s, and every key stays the same.

## Why
Measured in T-P6-420: 452,600 calls of one verify make 21,800 different records.

## Read first
- The handoff of T-P6-420, `scripts/lib/test-record-trace.c`.

## Instructions
1. A call with the same kind, answer, flags and path as written, seen since the last call that changed a name, is not looked at again. When in doubt, look.
2. Rows for: a file read, then written, then read again, by the same process and by a child; a listing before and after a file appears; a path that is missing and then there; the same path as written from two working directories; two threads. Also a link that is pointed elsewhere, and a folder that is renamed.
3. A mutant for each kind of call that changes a name.
4. The old and the new tracer give the same key for every test file.
5. A change of the tracer ends every record once: it lands on a day of its own, shortly before the daily run of main.

## Acceptance criteria
- [ ] The rows of instruction 2 and the mutants of instruction 3
- [ ] The same key for all test files, or the reason for each that differs
- [ ] The time of a verify, before and after, three rounds
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
