---
id: T-P10-02
title: "Module `let`, caches and registries as named cells"
phase: P10
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P9-26, T-P10-01, T-P9-15]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/test/module-variables.test.ts"
  - "packages/front/test/fixtures/module-variables/**"
  - "packages/translate/test/module-variables.test.ts"
  - "packages/translate/test/fixtures/module-variables/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P10-02 — Module `let`, caches and registries as named cells

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function that reads or writes a module variable takes and returns the cells it uses.

## Why
139 refused declarations wait for module state, and it alone gives +15.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step B
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/module-init.ts`
- `packages/front/src/lower/module.ts`

## Instructions
1. Compute the cells each function reads and writes over the call graph; a function that uses none stays pure and keeps its proofs.
2. `Map` and array caches held by a module are cells whose content never escapes; one that escapes is P12's.
3. A theorem speaks about any reachable state, or names the state it starts from; the report says which.
4. Lift the two refusals of P9 for a write that is followed by a throw and caught: the parameter and the callback.

## Acceptance criteria
- [ ] zod's `overrideErrorMap` equals Node for a sequence of calls
- [ ] a memo cache has a theorem "the same answer as without it"
- [ ] emitted code: a module variable written before a `throw` that a caller catches has the written value, and the two refused programs of P9 equal Node
- [ ] `npx vitest run packages/front/test/module-variables.test.ts packages/translate/test/module-variables.test.ts` → exit 0, red before the change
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
