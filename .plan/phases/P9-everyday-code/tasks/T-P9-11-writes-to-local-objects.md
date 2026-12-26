---
id: T-P9-11
title: "`const a = {…}; a.n = 1`, `a.b.c = 1`, `o[i] = v` and `o.sort()` on an object the function owns"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332, T-P6-313]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/test/writes-to-local-objects.test.ts"
  - "packages/front/test/fixtures/writes-to-local-objects/**"
  - "packages/translate/test/writes-to-local-objects.test.ts"
  - "packages/translate/test/fixtures/writes-to-local-objects/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-012]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-11 — `const a = {…}; a.n = 1`, `a.b.c = 1`, `o[i] = v` and `o.sort()` on an object the function owns

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A write to an owned local place rebinds it, whatever its depth.

## Why
`const` is refused for no safety reason (T-P0-48). 27 declarations wait for writes to owned values.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/lower/receiver-mutation.ts`
- `packages/front/src/ownership/local.ts`
- `packages/translate/src/stmt.ts`

## Instructions
1. Each write becomes an update of the root local, with the reads of index and key in order.
2. The object must be unique at the write; ask the ownership analysis, not the syntax.
3. `sort` and `reverse` as statements; a write past the end makes a hole and stays refused.

## Acceptance criteria
- [ ] A06 to A09, O02, O03 and O05 of appendix D equal Node (`o.length = 0` too)
- [ ] the DRT with aliases finds no difference
- [ ] `npx vitest run packages/front/test/writes-to-local-objects.test.ts packages/translate/test/writes-to-local-objects.test.ts` → exit 0, red before the change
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
