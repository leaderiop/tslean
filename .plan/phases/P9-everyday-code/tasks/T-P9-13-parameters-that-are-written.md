---
id: T-P9-13
title: "A function that writes its parameter is refused, although the translator can return the changed value"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P9-12]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/translate/src/backward-mode.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/parameters-that-are-written.test.ts"
  - "packages/front/test/fixtures/parameters-that-are-written/**"
  - "packages/translate/test/parameters-that-are-written.test.ts"
  - "packages/translate/test/fixtures/parameters-that-are-written/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-012, ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-13 — A function that writes its parameter is refused, although the translator can return the changed value

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A written parameter becomes an extra result, and each caller rebinds its argument.

## Why
ADR-EL-012 plans it and the front end refuses first (appendix H, row 19).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/params.ts`
- `packages/front/src/ownership/callers.ts`
- `packages/front/src/lower/call-flows.ts`
- `packages/translate/src/backward-mode.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. The argument must be unique at the call. Two arguments that may be one object are refused inside the project.
2. An exported function records "the arguments are different objects", and the text must be false of the aliasing caller (assumption-texts test).
3. The write before a `throw` survives: state it with D1.
4. A callee that writes and then can throw, called inside a `try`: refuse it here. P10 lifts that with the state that survives a throw.

## Acceptance criteria
- [ ] P01 and P02 of appendix D equal Node
- [ ] `f(o, o)` is refused in the project
- [ ] `try { f(a) } catch {} return a.n`, where `f` writes `a.n` and throws, is refused, never answered with the old value
- [ ] `npx vitest run packages/front/test/parameters-that-are-written.test.ts packages/translate/test/parameters-that-are-written.test.ts` → exit 0, red before the change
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
