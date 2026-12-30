---
id: T-P6-668
title: "The gate asks for a test in tests/ when the code of packages/ that it loads or reads changes"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T22:55Z
size: M
priority: critical-path
depends_on: [T-P6-595]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/gate.mjs"
  - "scripts/tests-of-packages.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/tests-of-packages.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/declared-inputs.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-668 — The gate asks for a test in tests/ when the code of packages/ that it loads or reads changes

> **Filed 2026-12-29T22:55Z under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order.

## Goal
A change of `packages/*/src` that breaks a test in `tests/` is red in the gate of the landing, not on main after it.

## Why
`script-tests` starts for changes in `scripts/` and `tests/` only. T-P6-643 changed `packages/front/src/extract.ts`, and `tests/noted-extractions.test.ts`, which loads it in a process of its own, was red on main after the landing.

## Instructions
1. Take what each test loads and reads from the records of the runs, which hold the files that a run opened, and from its imports where there is no record. No list by hand.
2. Say what it costs for a gate, in seconds.
3. T-P6-595 changes `gate-rules.mjs` too: agree with its author.

## Acceptance criteria
- [ ] For the change of T-P6-643 the gate asks for `tests/noted-extractions.test.ts`; red before
- [ ] A test without a record is asked for, not left out
- [ ] The cost is in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T23:11Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the readers are found by a new script, `scripts/tests-of-packages.mjs`, which `script-tests` starts; there is no `gate-table.mjs`.
- Scope (coordinator): the test files with a declared list of what they read stay with the check of main. The gate names them with the reason, and the full check runs them first.
