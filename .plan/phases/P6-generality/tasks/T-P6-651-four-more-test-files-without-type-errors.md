---
id: T-P6-651
title: "Four more test files have no type error, and a step without qadi is skipped and not red"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T18:58Z
size: S
priority: normal
depends_on: [T-P6-629]
human_gate: null
touches:
  - "tests/type-errors-open.json"
  - "tests/compare-outputs.test.ts"
  - "tests/spec-changes.test.ts"
  - "tests/step-record.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-651 — Four more test files have no type error, and a step without qadi is skipped and not red

> **Filed 2026-12-29T18:58Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order, out of T-P6-630: these four files are held by no open task of others.

## Goal
`compare-outputs`, `spec-changes`, `step-record` and `tsl-census-e2e` are off `tests/type-errors-open.json`: 74 of its 155 errors.

## Why
A repair that waits for the other eight files goes stale. One of the errors shows a test that did not do what it says.

## Instructions
1. The type is repaired, as T-P6-630 says: no cast, no `any` in a test, no comment and no `!` silences an error. What a script does stays the same.
2. `step-record.test.ts`, "every declared path exists": without a checkout of qadi, three rows end with a `TypeError` where they should be skipped, since `it.each` gives a test no context. A commit of its own.
3. `compare-outputs.test.ts` passes `jobs: 1`, which nothing reads; `parts: 1` is meant.

## Acceptance criteria
- [ ] The four files are off the list, and `check-test-types` is green
- [ ] With `QADI_ROOT` at a folder that is not there, the three rows are skipped
- [ ] Every changed test file was run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
