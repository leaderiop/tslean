---
id: T-P9-12
title: "A builder that is returned, wrapped, read by a function or mapped after its last write is refused (TSL-E313)"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P9-11]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/order-of-uses.test.ts"
  - "packages/front/test/fixtures/order-of-uses/**"
  - "packages/translate/test/order-of-uses.test.ts"
  - "packages/translate/test/fixtures/order-of-uses/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-012]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-12 — A builder that is returned, wrapped, read by a function or mapped after its last write is refused (TSL-E313)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A use after the last write is harmless, and a use by a function that only reads never matters.

## Why
The analysis does not look at the order of uses. Most refused mutation is this precision gap, not a missing heap.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/local.ts`
- `packages/front/src/ownership/captures.ts`
- `packages/front/src/lower/receiver-mutation.ts`

## Instructions
1. A move into a result: `return { items: out }`.
2. A pass to a function that neither keeps nor writes it; the callee's summary says so.
3. A capture by a closure that is only called after the last write.
4. A loop repeats: the last write in a loop is not before a use earlier in its body. Test that first.

## Acceptance criteria
- [ ] A02, A03, A05, B04 to B08, B10, B11, B13 and O04 of appendix D equal Node
- [ ] for each rule, the program one step beyond it is still refused
- [ ] `npx vitest run packages/front/test/order-of-uses.test.ts packages/translate/test/order-of-uses.test.ts` → exit 0, red before the change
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
