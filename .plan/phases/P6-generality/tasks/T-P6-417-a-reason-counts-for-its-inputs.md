---
id: T-P6-417
title: "The reason why a test file can have no key counts only for the inputs it was found with, so a file whose code no longer gives that reason is tried alone again"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T19:50Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-417 — The reason why a file has no key counts for its inputs

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A test file that can have a key gets one, also when the reason against it was ended in the code it runs and not in its own text.

## Why
In the check of 6dc6873ef 14 files ran in vitest with "lists the processes of the machine", a reason T-P6-404 had ended. Their records were from before it, and were believed as long as the test file itself did not change.

## Read first
- `scripts/lib/test-reuse.mjs`, `lookUp` in `scripts/lib/test-record.mjs`, T-P6-409.

## Instructions
1. A record without a key holds the hash of its inputs; its reason counts only while they are the same.
2. A record without that hash is tried alone once.
3. No record of a file that has a key ends (`scripts/lib/test-record.mjs` stays as it is).

## Acceptance criteria
- [ ] A row in which the code that causes the reason changes and the test file does not
- [ ] A row for a record without the hash
- [ ] Mutants made by hand are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
