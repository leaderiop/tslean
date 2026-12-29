---
id: T-P6-645
title: "A test whose verdict rests only on reading source or test files runs at the start of the gate, and a guard keeps the list whole"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-29T16:49Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "scripts/lib/source-rows.mjs"
  - "scripts/lib/source-rows.d.mts"
  - "scripts/check-gate-readers.mjs"
  - "tests/source-rows-guard.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-645 — What only reads sources runs first

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by obj-O1-rev-262 on the coordinator's order. Reviewer: a868d9042a7000864.

## Goal
A gate that will be red because of the text of a source or test file is red in its first checks, before any long suite.

## Why
`packages/front/test/program-config.test.ts` judges the text of the other test files in milliseconds. It ran only inside `front-suite`, and turned landing place 2 red after 69 minutes, for two test files of T-P6-605 that write a `tsconfig.json` of their own.

`source-readers` and `source-rows` in `scripts/lib/gate-rules.mjs` are lists written by hand, one entry for each `main` that turned red. `scripts/check-gate-readers.mjs` asks of a test that lists the others only whether some check starts it. A suite of an hour is such a check.

## Read first
- `source-readers`, `source-rows` and `TEST_LISTERS` in `scripts/lib/gate-rules.mjs`
- `listers` and `LISTS_ELSEWHERE` in `scripts/check-gate-readers.mjs` (T-P6-494)

## Instructions
1. Find every test whose verdict rests only on reading source or test files, and let it run at the start. Of a long file only its rows of this kind.
2. A guard, itself at the start: a new test of this kind that no first check runs is red by name, unless a reason is written down.
3. Measure what the start costs before and after. It should stay within about a minute.
4. No other change to what the gate runs. The suites keep their files.

## Acceptance criteria
- [ ] The row of `program-config.test.ts` runs in a check with `first: true`, and is red there with a test file that writes its own configuration
- [ ] `npx vitest run tests/source-rows-guard.test.ts` → exit 0; with a planted test of this kind it is red and names the file and the row
- [ ] The guard runs at the start of each gate
- [ ] The handoff lists the tests that were moved to the start, those that stay with their reason, and the cost of the start before and after
- [ ] Hand-applied mutants of the guard are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Tests that read data files, goldens or `spec/`: `DATA_READERS` and `DOCUMENT_READERS` have them.
- Tests that start a program or extract one.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
