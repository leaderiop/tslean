---
id: T-P11-25
title: "A contract is tested against the real package on generated inputs"
phase: P11
lane: drt
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P11-24]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/contracts.ts"
  - "packages/drt/test/contracts-tested.test.ts"
  - "packages/cli/test/fixtures/contracts-tested/**"
  - "fixtures/README.md"
kpis: []
adrs: [ADR-EL-023]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-25 — A contract is tested against the real package on generated inputs

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The report says for each contract: tested on n inputs, or not tested.

## Why
A witness stops contradictions, not mistakes. A study found mismatches in 49 of 54 `.d.ts` files.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/drt/src/run.ts`

## Instructions
1. Run the package in the DRT's worker with the resource limits it has; no network.
2. A failed test makes every theorem that uses the contract "not valid".

## Acceptance criteria
- [ ] a wrong contract for a real function of a vendored package is found
- [ ] a contract the real package breaks is found, and every theorem that uses it is "not valid"
- [ ] `npx vitest run packages/drt/test/contracts-tested.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
