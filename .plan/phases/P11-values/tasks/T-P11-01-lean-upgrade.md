---
id: T-P11-01
title: "Upgrade Lean from 4.34 before P12"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-332]
human_gate: null
touches:
  - "lean-toolchain"
  - "lakefile.toml"
  - "lake-manifest.json"
  - "packages/cli/src/lean/version.ts"
  - ".plan/reports/P11-lean-upgrade.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-01 — Upgrade Lean from 4.34 before P12

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The project builds on a newer stable Lean, with every proof and axiom check unchanged.

## Why
Large mutual blocks are slow on 4.34; the fix of December 2026 is in 4.38.0-rc2. A kernel soundness bug was fixed in 2026. Dispatch in P12 multiplies recursion.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 8.1, 8.2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/cli/src/lean/version.ts`

## Instructions
1. Take the newest stable version, not a release candidate. Read its release notes for `Float`, `partial_fixpoint` and `vcgen`.
2. Compare build times of the corpus and of the scale project before and after.
3. Run the compiled-fixpoint test again.

## Acceptance criteria
- [ ] `pnpm check` is green on the new version, and the axiom list of each theorem is the same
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
