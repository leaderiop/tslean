---
id: T-P6-315
title: "Lean issue 16887 (compiled `partial_fixpoint` code returns a value where the function never ends) is tested on our version, and `native_decide` is refused"
phase: P6
lane: lean
status: in-progress
owner: wf194-impl-T-P6-315
claimed_at: 2026-12-26T16:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-419
---

# T-P6-315 — Lean issue 16887 (compiled `partial_fixpoint` code returns a value where the function never ends) is tested on our version, and `native_decide` is refused

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know whether our Lean has the defect, and no verdict can rest on it.

## Why
Oracles and the DRT run compiled code. The issue says that compiled code can answer where the logical definition has no value. A kernel proof is not affected; `native_decide` would be.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/lean/source-scan.ts`

## Instructions
1. Reproduce the issue on the pinned toolchain with a function of the emitted shape.
2. If it is there: decide what the DRT may conclude from a value of such a function, and write it in the spec.
3. The source scan refuses `native_decide` and `Lean.ofReduceBool` in generated, library and proof files; add the rows that show it.

## Acceptance criteria
- [ ] a proof that uses `native_decide` is refused by `ts-lean verify`
- [ ] `npx vitest run packages/cli/test/compiled-fixpoint.test.ts` → exit 0, red before the change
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
