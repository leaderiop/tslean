---
id: T-P6-314
title: "The three scored libraries are compared with Node, and the report says how many declarations were"
phase: P6
lane: drt
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:22Z
size: L
priority: critical-path
depends_on: [T-P6-313, T-P6-315]
human_gate: null
touches:
  - "scripts/tsl-census-generality.mjs"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-S3, TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-314 — The three scored libraries are compared with Node, and the report says how many declarations were

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each end-to-end declaration of std-semver, tempo and zod has a differential verdict: equal, different, outside the model, or not run with a reason.

## Why
The 124 declarations of today's score are "accepted by Lean", not "tested": no Node run of them was found. Level L3, on which the new score rests (D-32), needs it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/commands/drt.ts`

## Instructions
1. Run the DRT over each library's end-to-end functions with generated inputs of their types; clock paths stay excluded (H-18).
2. A difference is a new critical-path task, filed before this one closes.
3. Store the verdicts beside the census, and make the census read them. Keep the run incremental: only changed declarations run again.

## Acceptance criteria
- [ ] a table per library with the four counts
- [ ] a seeded defect in one library function is reported
- [ ] `npx vitest run packages/cli/test/libraries-against-node.test.ts` → exit 0, red before the change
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
