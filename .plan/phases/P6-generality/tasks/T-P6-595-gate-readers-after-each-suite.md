---
id: T-P6-595
title: "The gate asks for the readers of data files after each suite, not only at its end"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-29T18:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "scripts/lib/test-record.mjs"
  - "tests/support/gate-world.ts"
  - "tests/type-errors-open.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-595 — The gate asks for the readers after each suite

> **Filed 2026-12-29T01:30Z under PROTOCOL §16** (O1) by obj-O1-a091, on the coordinator's order.

## Goal
A test that reads a file the gate's table does not name makes the gate red as soon as the suite with that test has ended.

## Why
`gate-readers` runs last, because it judges the records that the suites make. In the gate with T-P6-472 it was red after about an hour of suites: `lean-wall` read files without a row, and its record was there long before.

Without the names of test files the command starts no test and judges the records there are, in seconds (`node scripts/check-gate-readers.mjs --any`). Until this is built, the leader of a gate can ask it by hand after each suite.

## Instructions
1. After each suite the gate runs `check-gate-readers.mjs --any` without names. A red answer stops the gate like a red quick check, and says which test and which file.
2. The run at the end stays as it is: it alone measures the changed tests that have no record yet, and only it makes the check green.
3. The same tree and the same records are not asked twice.

## Acceptance criteria
- [ ] A row: a suite leaves a record with an unnamed file; the gate is red before the next suite begins, and names the test and the file
- [ ] A row: a changed test without a record does not make the early question red, and the one at the end measures it
- [ ] A row: the early question alone never counts as the check `gate-readers`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
