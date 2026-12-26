---
id: T-P10-04
title: "Top-level statements and registries: `register(\"a\", f)` at module level"
phase: P10
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P10-02]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/program.ts"
  - "packages/front/test/module-statements.test.ts"
  - "packages/front/test/fixtures/module-statements/**"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/fixtures/module-statements/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P10-04 — Top-level statements and registries: `register("a", f)` at module level

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The run of a module's top level is a definition, and the cells start with its result.

## Why
Module code does not run in the model today, so an exported mutable constant gives a false statement (S12, closed by refusal in T-P6-302).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Modules
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/module-init.ts`
- `packages/front/src/lower/module.ts`
- `packages/translate/src/program.ts`

## Instructions
1. Modules run once, in the order of the standard; a cycle is refused until the cyclic-module task.
2. A write from another module of the project is part of the run; a write from outside is an assumption with a location, false of the program that does it.

## Acceptance criteria
- [ ] a registry filled by two modules equals Node
- [ ] `npx vitest run packages/front/test/module-statements.test.ts packages/translate/test/module-statements.test.ts` → exit 0, red before the change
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
