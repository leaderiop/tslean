---
id: T-P6-684
title: "What a check of the gate compares with a fresh run is made before the gate"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-30T01:46Z
size: S
priority: critical-path
depends_on: [T-P6-670]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/gate-together.mjs"
  - "scripts/gate.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/left-files.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/qadi-publish.mjs"
  - "scripts/run-check.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/take-made.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/tsl-census.mjs"
  - "tests/census-generality.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate.test.ts"
  - "tests/qadi-publish.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/take-made.test.ts"
  - "tests/worker-result.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-684 — What a gate compares is made before it

> **Filed and claimed 2026-12-30T01:46Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
No gate goes red because a committed file is old that a command of this repository makes.

## Why
In the night of 2026-12-29 to 30 the gate of place 2 was red after 18 minutes: `.reports/tsl/census/qadi-e2e.json` was old. The generators of a landing (`MAKERS` in `scripts/lib/gate-rules.mjs`) do not make it, though the check `qadi-e2e` compares it. And where a generator is there, its check measures all of it a second time.

## Instructions
1. Each committed file that a check of the gate compares with a fresh run is made in the generator step of a landing. Which ones those are follows from the table of the gate; nobody types a second list. A command that takes hours, or a file that no change of ours moves, stays out by name and with its reason.
2. A row that is red when a check compares a committed file and no generator makes it.
3. A generator and the check that compares share one run: what the generator has written is recorded as green under the inputs of the step (`scripts/lib/step-record.mjs`), so that the gate reuses it. A changed input, a red run and a killed run leave no such record.

## Acceptance criteria
- [ ] The list of what was missing, with what was done for each
- [ ] The row of 2 is red without the generator of `qadi-e2e.json`
- [ ] Rows for 3: reused after the generator; not reused after a change of an input, after a red one, and after one that was ended
- [ ] The time of the generator and of the check behind it, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
