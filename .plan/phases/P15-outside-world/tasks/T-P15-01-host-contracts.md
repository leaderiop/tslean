---
id: T-P15-01
title: "Contracts for `fetch`, files, `process`, streams and the DOM"
phase: P15
lane: adapters
status: needs-human
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-25, T-P11-26, T-P14-04]
human_gate: H-21
touches:
  - "packages/cli/contracts/**"
  - "docs/contracts.md"
  - "packages/cli/test/host-contracts.test.ts"
kpis: []
adrs: [ADR-EL-023]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-01 — Contracts for `fetch`, files, `process`, streams and the DOM

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A library of tested contracts for the common hosts.

## Why
What a remote server answers can never be proved from the source; what the code does with any answer can.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.9 and 6.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Order by the counts of the application corpus.
2. A result is any value of its type or a rejection, new at each call. Only facts the host's standard gives are in the contract.
3. `import.meta.url` and `import.meta.env` are host inputs.

## Acceptance criteria
- [ ] each contract has a witness and a test
- [ ] `npx vitest run packages/cli/test/host-contracts.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Start condition
This task starts when the owner or a user asks for it (H-21). It is not picked up by itself.

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
