---
id: T-P9-05
title: "With the strict index flags off, `xs[0]`, `d[\"a\"]` and `n += xs[i]` are refused (TSL-E246), and most projects have them off"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/index-flags-off.test.ts"
  - "packages/front/test/fixtures/index-flags-off/**"
  - "packages/translate/test/index-flags-off.test.ts"
  - "packages/translate/test/fixtures/index-flags-off/**"
  - "fixtures/README.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-05 — With the strict index flags off, `xs[0]`, `d["a"]` and `n += xs[i]` are refused (TSL-E246), and most projects have them off

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
An ordinary indexed loop extracts in a project with the default flags.

## Why
Report section 2.5, row 20. With the flag off the type says `T` where the value may be `undefined`.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 20
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/expr.ts`
- `packages/front/src/project.ts`

## Instructions
1. A read out of range at a place typed `T` is a fault, not an answer: the model claims nothing for that run.
2. A bound the code tests (`i < xs.length`) proves the read, so no fault remains in a normal loop.
3. The report says which reads can fault. Compare the outcome of every fixture with the flag on and off.

## Acceptance criteria
- [ ] `for (let i = 0; i < xs.length; i++) n += xs[i]` has a theorem with no assumption
- [ ] `[][0]` faults
- [ ] `npx vitest run packages/front/test/index-flags-off.test.ts packages/translate/test/index-flags-off.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/index-read.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
