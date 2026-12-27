---
id: T-P9-08
title: "The TSIR calls only a named function or a local: add a call of any value (`o.f(x)`, `t[k](x)`, `f(1)(2)`)"
phase: P9
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/front/test/call-of-a-value.test.ts"
  - "packages/front/test/fixtures/call-of-a-value/**"
  - "packages/translate/test/call-of-a-value.test.ts"
  - "packages/translate/test/fixtures/call-of-a-value/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-08 — The TSIR calls only a named function or a local: add a call of any value (`o.f(x)`, `t[k](x)`, `f(1)(2)`)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The callee of a call can be any expression of a function type.

## Why
The largest single cause: 159 of 286 refused declarations wait for it. Missing piece 1 of the report.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Calls, 4.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/call-flows.ts`

## Instructions
1. Callee first, then the arguments, then the call. `this` is not passed: a function that reads `this` through a record call is refused here.
2. Purity, throws and foreign writes of an unknown callee follow the rules of T-P6-302 and T-P6-303.
3. `f?.(x)` and `o.f?.(x)` too.

## Acceptance criteria
- [ ] C13 of appendix D (`u.arrow()`, `api.f(1)`) and the call forms of appendix C equal Node, with evaluation order tested
- [ ] a callee that writes an argument's object is not taken as pure
- [ ] S10 is refused or true through each new form: `o.f()`, `t[k]()` and `f()()` where the callee writes an object it captured, not one it was given; S13 through a record field too
- [ ] unsound program 9 (method bivariance) is a live row: `(t: "A") => …` stored at `(t: string) => …` and called with `"Q"`
- [ ] `npx vitest run packages/front/test/call-of-a-value.test.ts packages/translate/test/call-of-a-value.test.ts` → exit 0, red before the change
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
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
