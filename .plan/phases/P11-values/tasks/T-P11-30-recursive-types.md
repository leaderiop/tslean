---
id: T-P11-30
title: "Types that are recursive through a function, a `Map` or modules that import each other"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/program.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/fixtures/recursive-types/**"
  - "packages/translate/test/recursive-types.test.ts"
  - "packages/translate/test/fixtures/recursive-types/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-30 — Types that are recursive through a function, a `Map` or modules that import each other

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`type Tree = { kids: Map<string, Tree> }`, a type that holds a function of itself, and two modules whose types name each other have a Lean form.

## Why
Lean accepts a recursive type only where it can see that the recursion is positive. 105 qadi declarations stop at the depth limit or here.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Effect, 6.3 and appendix I
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/collect.ts`
- `packages/front/src/types/structural.ts`
- `packages/translate/src/type-decls.ts`
- `packages/translate/src/program.ts`

> **Taken out 2026-12-27T18:50Z** by obj-O5 (T-P6-413, CCR-EL-456): the use in one module of a recursive type that another module declares, which was 102 of the 105 qadi declarations below. Here stay: recursion through a `Map`, through a function, and modules that import each other.

## Instructions
1. A `Map` of the type: a nested inductive over a list of pairs, with the map operations over it. Test first what Lean accepts.
2. A function that returns the type is fine; one that takes it is not positive: an opaque handle or a refusal with that reason.
3. Types that are recursive between modules go in one shared module, as the cyclic-module task does for functions.

4. Withdrawn by obj-O5: a class on a cycle of modules (`interface I { c: C | null }`, `class C { i: I | null }`) builds in Lean on main 70b9315de and equals Node, also in a list and in a field. It was seen on b14071749 alone.
5. From the review of T-P6-413, refused before it too: two modules each give an alias to the same union of imported interfaces (`type E = Lit | Neg`, `type F = Neg | Lit`); in a third module both are one of the two declarations, and a call with the other is refused `TSL-E512`.

## Acceptance criteria
- [ ] the three forms build, and a recursive function over the `Map` tree equals Node
- [ ] `npx vitest run packages/front/test/recursive-types.test.ts packages/translate/test/recursive-types.test.ts` → exit 0, red before the change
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
