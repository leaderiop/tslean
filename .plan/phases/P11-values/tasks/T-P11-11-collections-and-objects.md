---
id: T-P11-11
title: "New `Set` methods, `groupBy`, `Object.assign`, `fromEntries` and `JSON.stringify` with key order"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P11-18]
human_gate: null
touches:
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/front/test/collections-and-objects.test.ts"
  - "packages/front/test/fixtures/collections-and-objects/**"
  - "packages/translate/test/collections-and-objects.test.ts"
  - "packages/translate/test/fixtures/collections-and-objects/**"
  - "fixtures/README.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-11 — New `Set` methods, `groupBy`, `Object.assign`, `fromEntries` and `JSON.stringify` with key order

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The collection functions of ES2024 and ES2025 and the key-order functions are modelled.

## Why
The key order cases of S6 are refused after T-P6-293; the record with a hidden rest makes them true.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 6.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Set.lean`
- `lean/TsLean/Map.lean`
- `lean/TsLean/Object.lean`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/adapters/json.ts`

## Instructions
1. Key order: integer keys first in order, then the texts as inserted.
2. `JSON.stringify` with indent, `undefined` members, `toJSON` of dates, arrays with nils; a replacer function is refused.

## Acceptance criteria
- [ ] the S6 key-order programs give Node's value
- [ ] `Object.groupBy` keeps the order
- [ ] `npx vitest run packages/front/test/collections-and-objects.test.ts packages/translate/test/collections-and-objects.test.ts` → exit 0, red before the change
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
