---
id: T-P6-331
title: "Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type"
phase: P6
lane: process
status: claimed
owner: wf194-impl-T-P6-331
claimed_at: 2026-12-26T12:30:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "spec/decisions/018-checked-any.md"
  - "spec/decisions/019-binary64-numbers.md"
  - "spec/decisions/020-state-and-heap-by-type.md"
  - "spec/decisions/021-classes-as-closed-sums.md"
  - "spec/decisions/022-async-yield-points.md"
  - "spec/decisions/023-contracts-with-a-witness.md"
  - "spec/decisions/024-one-lean-type-per-type.md"
  - "spec/decisions/index.yaml"
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/decisions/007-jsresult-carrier.md"
  - "spec/decisions/008-jsnum-checked-safe-integers.md"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/decisions/012-tier1-ownership.md"
  - "spec/decisions/013-generated-external-proof-files.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/decisions/015-claim-levels-and-untrusted-z3.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-018, ADR-EL-019, ADR-EL-020, ADR-EL-021, ADR-EL-022, ADR-EL-023, ADR-EL-024]
evidence: []
ccr: CCR-EL-415
---

# T-P6-331 — Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The binding decisions D1 to D8 of the study are written as Proposed ADRs, before code depends on them.

## Why
D-31 records what was decided; an ADR says what the code must keep. A late change of any of the eight is expensive: every later definition rests on them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 to 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. 018 (D5): `any` and `unknown` are one universal value, tested at each typed use; a failed test is a fault, never an answer. It replaces ADR-EL-006 clause (d) when P13 lands; until then the clause holds.
2. 019 (D4): `number` is Lean's `Float` with proved shortcuts for integers. It replaces ADR-EL-008 only if the branch trial of P11 passes; write the stop rule in it.
3. 020 (D1, D2, D7): writes survive a `throw` (`ExceptT E (StateM S)`); a type is a value or an address for the whole program, and the report names the line that caused it; `===` on unknown objects gives a fresh unknown bit for each comparison.
4. 021 (D3): one sum per hierarchy, a dispatcher per method, a method receives the whole object; the claim is about the classes of the project.
5. 022: a guard first, then yield points. 023: a contract comes with a witness and a test against the real package; `.d.ts` files are never trusted.
6. Each ADR lists the rejected options with their reasons (report section 4), and D6 where it applies. 024 is D8: one identity, one Lean type; a conversion between two copies of one type is not enough. Check each cited Lean experiment again on the pinned version.

## Acceptance criteria
- [ ] `check-registries` and `check-ccr` pass
- [ ] each ADR says which clause of an older one it changes, and when
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
