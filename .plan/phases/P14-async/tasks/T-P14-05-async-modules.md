---
id: T-P14-05
title: "Top-level `await` and `import(\"./x\")` with a literal path"
phase: P14
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P14-04]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/program.ts"
  - "packages/front/test/async-modules.test.ts"
  - "packages/front/test/fixtures/async-modules/**"
  - "packages/translate/test/async-modules.test.ts"
  - "packages/translate/test/fixtures/async-modules/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-05 — Top-level `await` and `import("./x")` with a literal path

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Both forms extract.

## Why
A literal path is known before the run; a computed one is a permanent refusal.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Modules
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/module-init.ts`
- `packages/front/src/lower/module.ts`
- `packages/translate/src/program.ts`

## Instructions
1. A module that awaits delays its importers, not its siblings.
2. `import()` runs the module once and gives its exports.

## Acceptance criteria
- [ ] the module order equals Node
- [ ] `npx vitest run packages/front/test/async-modules.test.ts packages/translate/test/async-modules.test.ts` → exit 0, red before the change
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
