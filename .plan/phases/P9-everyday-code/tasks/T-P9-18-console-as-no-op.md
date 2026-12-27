---
id: T-P9-18
title: "`console.log` refuses the function; its output is not modelled and changes no value"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/test/console-as-no-op.test.ts"
  - "packages/front/test/fixtures/console-as-no-op/**"
  - "packages/translate/test/console-as-no-op.test.ts"
  - "packages/translate/test/fixtures/console-as-no-op/**"
  - "fixtures/README.md"
  - "packages/cli/src/claims.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-18 — `console.log` refuses the function; its output is not modelled and changes no value

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function with a log line is accepted, and the report says "output is not modelled".

## Why
0 of 65 host samples are accepted. `console` is the only one with no effect on a result.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/builtins/catalogue.ts`
- `packages/tsir/src/builtins/forms.ts`
- `packages/front/src/lower/expr.ts`
- `packages/cli/src/claims.ts`

## Instructions
1. The arguments are still evaluated, with their throws and effects.
2. A `toString` or a getter that the console calls can run user code: only accept arguments where that cannot happen.
3. The note stands in the report of each such function.

## Acceptance criteria
- [ ] `console.log(f())` runs `f`
- [ ] the note is in the text and the JSON report
- [ ] `npx vitest run packages/front/test/console-as-no-op.test.ts packages/translate/test/console-as-no-op.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/ext-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
