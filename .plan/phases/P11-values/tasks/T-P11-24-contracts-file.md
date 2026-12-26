---
id: T-P11-24
title: "Users write contracts for external code in a project file, each with a witness that Lean checks"
phase: P11
lane: evidence
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332, T-P6-331]
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/translate/src/externals.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/contracts.ts"
  - "packages/front/test/contracts-file.test.ts"
  - "packages/front/test/fixtures/contracts-file/**"
  - "packages/translate/test/contracts-file.test.ts"
  - "packages/translate/test/fixtures/contracts-file/**"
  - "fixtures/README.md"
  - "docs/contracts.md"
  - "spec/behaviors/005-p2-translation.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-023]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-24 — Users write contracts for external code in a project file, each with a witness that Lean checks

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A package with only types can be used, under a contract that cannot contradict itself.

## Why
17 of 21 npm samples are refused, and E309 asks for a contract that nobody can write.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/external-reads.ts`
- `packages/translate/src/externals.ts`
- `packages/cli/src/claims.ts`

## Instructions
1. The file names the function by its declaration origin, its pre- and postcondition, what it writes and what it throws.
2. The witness is a function that satisfies the contract, best a small TypeScript version: it is also the test oracle.
3. A contract is an assumption of each theorem that uses it, printed with its test status.
4. The person writes the contract, the witness and its proof in the project file only; the generated `External.lean` holds the condition and the `opaque` constant made from it (ADR-EL-023). This ends the clause of ADR-EL-013 that a contract is a theorem hypothesis: change the text of BEH-EL-019 that rests on it.

## Acceptance criteria
- [ ] a contradictory contract is rejected by Lean
- [ ] a theorem that uses a contract prints it, with "not tested" until the test task lands
- [ ] `npx vitest run packages/front/test/contracts-file.test.ts packages/translate/test/contracts-file.test.ts` → exit 0, red before the change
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
