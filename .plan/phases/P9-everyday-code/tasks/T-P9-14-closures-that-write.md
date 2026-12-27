---
id: T-P9-14
title: "`xs.forEach(x => { t += x })`: a closure that writes a captured variable and does not escape"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P9-12, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/translate/src/loops.ts"
  - "packages/front/test/closures-that-write.test.ts"
  - "packages/front/test/fixtures/closures-that-write/**"
  - "packages/translate/test/closures-that-write.test.ts"
  - "packages/translate/test/fixtures/closures-that-write/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-14 — `xs.forEach(x => { t += x })`: a closure that writes a captured variable and does not escape

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A callback of a modelled loop function may write the locals around it.

## Why
21 declarations wait for it with `never`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/captures.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/loops.ts`

## Instructions
1. Turn the call into the fold it is; `forEach`, `map`, `filter`, `some`, `every`, `reduce`, also with an early `throw`.
2. A closure that is stored, returned or given to an unknown function escapes: it is P10's.
3. A callback that writes and then throws, caught outside the loop: refuse it here (P10 lifts it).

## Acceptance criteria
- [ ] the forms equal Node, also when the callback writes the array it runs over: refused or equal
- [ ] `try { xs.forEach((x) => { t += x; if (x > 1) throw e }) } catch {} return t` is refused, never answered with the old value
- [ ] B12 and P05 of appendix D equal Node
- [ ] `npx vitest run packages/front/test/closures-that-write.test.ts packages/translate/test/closures-that-write.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lambda.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
