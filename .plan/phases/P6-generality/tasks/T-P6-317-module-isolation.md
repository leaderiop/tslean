---
id: T-P6-317
title: "One module that Lean rejects sets its whole library to 0 in the score and fails `verify`"
phase: P6
lane: translate
status: in-progress
owner: wf200-impl-T-P6-317
claimed_at: 2026-12-27T00:49Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/pipeline/module-builds.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "spec/components/013-tsl-report.md"
  - ".plan/KPI-GATES.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-426                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-317 — One module that Lean rejects sets its whole library to 0 in the score and fails `verify`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A module Lean rejects, and the modules that import it, are reported as not built; every other module keeps its result.

## Why
std-semver, rewritten by hand into supported forms, extracted 77 values and then scored 0 of 90 for one type mismatch.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/pipeline/verify.ts`
- `packages/cli/src/tsl-c3.ts`
- `packages/cli/src/lean/workspace.ts`

## Instructions
1. Build the generated modules so that one failure does not stop its siblings, and read the result per module.
2. A rejected module is still a defect of the translator: `verify` names it, with the Lean error at the TypeScript line, and its exit code stays non-zero.
3. The score counts the declarations of the built modules and lists the rejected ones.

## Acceptance criteria
- [ ] a fixture library with one bad module reports the other modules as built, and the importers of the bad one as not built
- [ ] `npx vitest run packages/cli/test/module-isolation.test.ts` → exit 0, red before the change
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
