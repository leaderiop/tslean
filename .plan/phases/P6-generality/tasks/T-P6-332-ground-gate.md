---
id: T-P6-332
title: "Gate 1: one Lean type per type, no accepted program that Lean rejects, honest levels"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-316, T-P6-331, T-P6-317, T-P6-318, T-P6-319, T-P6-320, T-P6-321, T-P6-322, T-P6-323, T-P6-787, T-P6-324, T-P6-325, T-P6-326, T-P6-327, T-P6-786, T-P6-328, T-P6-329, T-P6-330, T-P6-314, T-P6-208, T-P6-228, T-P6-235, T-P6-241, T-P6-251, T-P6-252, T-P6-256, T-P6-258, T-P6-259, T-P6-262, T-P6-267, T-P6-273, T-P6-274, T-P6-276, T-P6-279, T-P6-281, T-P6-283, T-P6-287, T-P6-291, T-P6-292, T-P6-295, T-P6-296, T-P6-299, T-P6-304, T-P6-305, T-P6-312, T-P6-315, T-P6-333, T-P6-306, T-P6-341, T-P6-349, T-P6-399, T-P6-413, T-P6-722, T-P6-731, T-P6-741, T-P6-742]
human_gate: null
touches:
  - ".plan/reports/P6-ground-gate.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-332 — Gate 1: one Lean type per type, no accepted program that Lean rejects, honest levels

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
One report shows that the base is solid, so that P9 and P11 may start.

## Why
Every later type multiplies the copies of an unsolved one, and a Lean error hides every gain (D-31).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5.1, phase 1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Every row of report sections 2.2 and 2.3 is run again: accepted and equal to Node, or refused with the right reason.
2. Repeat the hand rewrite of std-semver: it no longer fails for a type that has two Lean copies. Report what stops it next.
3. Run the adversarial study of about 50 programs that ts-lean accepts and Lean might reject.

## Acceptance criteria
- [ ] a table with one line per row of 2.2 and 2.3
- [ ] the score of D-32 is published, valid, with a level for each declaration
- [ ] `pnpm check` exits 0 (on the final tree)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Fixing what the measurement finds: file it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:13Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-341 and T-P6-349: accepted programs that Lean rejects.
