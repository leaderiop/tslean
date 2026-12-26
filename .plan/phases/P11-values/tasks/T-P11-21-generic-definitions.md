---
id: T-P11-21
title: "One Lean definition with a type variable for a generic that only moves values"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/types.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/test/generic-definitions.test.ts"
  - "packages/front/test/fixtures/generic-definitions/**"
  - "packages/translate/test/generic-definitions.test.ts"
  - "packages/translate/test/fixtures/generic-definitions/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-21 — One Lean definition with a type variable for a generic that only moves values

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`map`, `pipe`, `groupBy` are one definition, and a theorem holds for every `T`.

## Why
107 declarations wait for generics. A generic that nobody calls is refused, and 16 copies are the limit.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/mono.ts`
- `packages/translate/src/funs.ts`
- `packages/translate/src/types.ts`
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`

## Instructions
1. Decide per body: only moves values of `T`. A body that uses `keyof`, a conditional type or a run-time test of `T` keeps the copies.
2. The red samples of T-P6-265 are rows of this task.
3. Existing copies of such functions disappear: their theorems move to the general one. List each.
4. `T` can be `undefined`, a function or an object: no equality on `T` without the dictionary.
5. Functions that keep copies keep the limit of 16 too: make the limit an option, and refuse only the instance beyond it, not the function.

## Acceptance criteria
- [ ] an exported `groupBy` that nobody calls has a theorem for every `T`
- [ ] `x ?? d`, a truth test, `typeof x` and `x === undefined` on a `T` that is instantiated at `undefined`, at a nilable type and at a function equal Node, or the function keeps its copies
- [ ] `npx vitest run packages/front/test/generic-definitions.test.ts packages/translate/test/generic-definitions.test.ts` → exit 0, red before the change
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
