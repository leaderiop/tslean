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
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "scripts/tsl-census-against-node.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-against-node.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "tests/census-against-node.test.ts"
  - "tests/census-generality.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-633.md"
kpis: [TSL-S3, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-633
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

## Amendment, 2026-12-29 (obj-O7-rev-421)
- **On the coordinator's order:** the report gives for each function how many cases had an answer on both sides, and counts constants apart from functions. The number of compared values is guarded: the census is red when it falls. The end-to-end number has it beside it.
- **Instruction 3, "only changed declarations run again", is not built.** The sources of the libraries are pinned, so what changes is this repository, and nearly every part of it can change a verdict. The comparison of all three takes about a minute. A stored result that is out of date would hide a difference.
- `Date` and `null` have no form in the exchange format: T-P6-632.

## Acceptance criteria
- [ ] For each function the cases with an answer on both sides; functions and constants apart; a number that falls is red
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
