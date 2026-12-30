---
id: T-P6-691
title: "Two test files that start the tracer say so, and are no longer red alone in each check"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-30T11:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/noted-extractions-traced.test.ts"
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
  - "scripts/check-extract-callers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-691 — Two tests that start the tracer say so

> **Filed 2026-12-30T11:03Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
`tests/noted-extractions.test.ts` and `tests/shadow-extractions.test.ts` are not tried under the tracer, where they cannot be green.

## Why
A test file that runs alone runs under our tracer, and a process that is traced cannot trace another one. Both files start the tracer, and `DECLARED` in `scripts/lib/declared-inputs.mjs` does not name them, so they are traced, are red alone and run a second time in vitest:

- `shadow-extractions` loads `tests/support/reuse-repository.ts`, which says "this file starts the tracer, and is traced itself".
- `noted-extractions` has one row ("are kept by a test of this repository that imports the front end itself …") that calls `runAlone`: "ptrace: Operation not permitted". The other 39 rows are green alone.

Seen in the checks of main at 5447ffa53 and ac255a029 (2026-12-30). Every other test file that starts the tracer is declared with `reads`.

## Instructions
1. `shadow-extractions` gets a list with `reads`, as the `test-reuse*` files have.
2. The row of `noted-extractions` that starts the tracer moves to a file that is declared, so that the other rows keep a list from the tracer. That row loads the front end: if its list by hand is too long to be worth it, the row stays in vitest alone, and the file says so.
3. A row in `tests/declared-inputs.test.ts` that is red when a test file starts the tracer (by `buildTracer`, `runAlone` or `tests/support/reuse-repository.ts`) and is not declared with `reads`, nor named as one for vitest alone.

## Acceptance criteria
- [ ] `node scripts/test-record.mjs run` over both files: none is red alone
- [ ] The row of 3 is red without the entry of `shadow-extractions`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
