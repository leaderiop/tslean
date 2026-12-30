---
id: T-P6-456
title: "The rows of fixtures/README.md become one file for each fixture, so that two branches with new fixtures do not conflict"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T01:48Z
size: S
priority: normal
depends_on: [T-P6-439, T-P6-453]
human_gate: null
touches:
  - "tests/qadi-figure-guard.test.ts"
  - "tests/gate-table.test.ts"
  - "spec/process/definitions-of-done.md"
  - "THIRD_PARTY_NOTICES.md"
  - ".harness/04-behavior-testing/README.md"
  - ".harness/20-appendices/templates.md"
  - ".plan/PROTOCOL.md"
  - "fixtures/README.md"
  - "fixtures/provenance/**"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/spec-changes.mjs"
  - "scripts/spec-changes-compare.mjs"
  - "scripts/spec-changes.mjs"
  - "spec/changes/CCR-EL-501.md"
  - "tests/gate.test.ts"
  - "tests/spec-changes.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-501
---

# T-P6-456 — One file for each fixture row

> **Filed and claimed 2026-12-28T01:48Z under PROTOCOL §16** by obj-O3-rev-409: the second move of T-P6-453, which the coordinator ordered to land on its own.

## Goal
Two branches that each add a fixture never conflict in `fixtures/README.md`.

## Why
Of 368 past rebases that stopped, 102 stopped only in new rows of that file, and 21 only there and in `spec/` history. The code is in T-P6-453 and tested there on a small tree; this task makes the move.

## Read first
- T-P6-453, parts 3 and 4 and its decisions; `scripts/spec-changes.mjs --move fixtures`.

## Instructions
1. Find the readers of the file by running as well as by searching: a trace of the opened files.
2. The move, by the script, on the `main` of the landing; `scripts/spec-changes-compare.mjs` compares the rows byte for byte.
3. The verify reports and the censuses of all projects before and after, byte for byte, besides the text of the rows.
4. The gate knows the new folder as documents; the row "Fixtures" of PROTOCOL §8 names it.

## Acceptance criteria
- [ ] The comparison of the rows is exact
- [ ] The reports and censuses are the same
- [ ] The open branches of that day go through `--take`, and nothing is lost
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
