---
id: T-P6-329
title: "The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test"
phase: P6
lane: evidence
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T14:42Z
size: M
priority: normal
depends_on: [T-P6-296]
human_gate: null
touches:
  - ".plan/phases/P5-adapters/tasks/T-P5-10-json-stringify-records.md"
  - "docs/README.md"
  - "docs/unsupported-features.md"
  - "packages/front/test/construct-coverage.test.ts"
  - "packages/front/test/fixtures/construct-coverage/changes/math.ts"
  - "packages/front/test/fixtures/construct-coverage/changes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/classes/generic.ts"
  - "packages/front/test/fixtures/construct-coverage/classes/input.ts"
  - "packages/front/test/fixtures/construct-coverage/classes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/codes/contracts.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/effect.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/front.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/state.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/translator.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/permanent/other.ts"
  - "packages/front/test/fixtures/construct-coverage/permanent/refused.ts"
  - "packages/front/test/fixtures/construct-coverage/permanent/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/rows/declarations.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/default-expression.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/default-name.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/effects.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/jsx.tsx"
  - "packages/front/test/fixtures/construct-coverage/rows/other.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/statements.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/toplevel.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/tsconfig.json"
  - "packages/front/test/fixtures/construct-coverage/rows/types.ts"
  - "packages/front/test/support/construct-samples.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "packages/front/test/support/unsupported-page.ts"
  - "scripts/check-steps/73-construct-coverage.mjs"
  - "scripts/gen-unsupported-features.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/changes/CCR-EL-628.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/process/definitions-of-done.md"
  - "tests/gate-table.test.ts"
  - "tests/source-rows-guard.test.ts"
  - "tests/step-lanes.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-628
---

# T-P6-329 — The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The table says what the tool does, on every commit, and it is the page a user reads.

## Why
Rows 1 to 22, 24, 32 to 34 and 50 of appendix H. TScert's best public asset is a list of refusals with a test for each. We take the idea, not the code: its licence is not cleared (D-31).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 18, 3.3 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. One sample per row and per listed form, with the expected outcome: modelled, opaque, refused with its code, or partial. Add the column "opaque".
2. The step fails when an outcome differs from the table.
3. Generate `docs/unsupported-features.md` from the table: what is refused, why, and what to write instead.
4. Correct the other documents named by those rows. ADR status flips stay with the exit tasks.
5. Permanent refusals are per declaration: one `eval`, `Proxy`, `WeakRef`, `with` or computed `import()` in a file leaves its other declarations, and the other files, accepted. One row for each.
6. Correct the note in T-P5-10 that leaving `JSON.stringify` external is a refusal (appendix H, row 29).

## Acceptance criteria
- [ ] changing one row of the table by hand makes the step fail
- [ ] every `TSL-E` code that can refuse has at least one sample
- [ ] `npx vitest run packages/front/test/construct-coverage.test.ts` → exit 0, red before the change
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
