---
id: T-P11-04
title: "Trial on a branch: the whole corpus with doubles, against a stop rule"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-683, T-P11-03]
human_gate: null
touches:
  - ".plan/reports/P11-double-trial.md"
kpis: []
adrs: [ADR-EL-019]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-04 — Trial on a branch: the whole corpus with doubles, against a stop rule

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know the cost of doubles before `main` changes.

## Why
The report adopts doubles only after this test (D-31).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8 and 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. The stop rule is in ADR-EL-019 (section "Stop rule of the trial"). Commit the baseline of `main` it asks for before the run; a limit is changed only by an amendment of that ADR made before the measurement.
2. Rebuild the corpus, the proofs and the three libraries on the branch. Report each proof that changed and why.
3. Over the limit: keep `JsNum` for integers and use doubles for fractions only, and say what that costs. Then amend ADR-EL-019.

## Acceptance criteria
- [ ] the stop rule is committed before the measurement
- [ ] a verdict: adopt, or the narrower form
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:43Z · obj-O1 · plan amendment (PROTOCOL §6.3, coordinator's decision)
- The baseline is the model after T-P6-680 and T-P6-683: whole numbers as `int`, a fraction with its value, `-0` as a value. That is the narrower form of the stop rule in ADR-EL-019, without arithmetic on fractions.
