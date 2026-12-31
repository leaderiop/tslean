---
id: T-P6-330
title: "Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)"
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-430
claimed_at: 2026-12-31T18:09Z
size: M
priority: normal
depends_on: [T-P6-321, T-P6-322, T-P6-323, T-P6-252]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/external-reads.ts"
  - "docs/unsupported-features.md"
  - "packages/front/src/form-names.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/effect-row-handoff.test.ts"
  - "packages/front/test/error-constructors.test.ts"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/front/test/field-callee.test.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/mutation-ownership-params-external.test.ts"
  - "packages/front/test/mutation-specs-effects-throws.test.ts"
  - "packages/front/test/operand-of-a-spread.test.ts"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/tuple-builders.test.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "scripts/lib/census-generality.mjs"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/census-generality.test.ts"
  - "packages/front/test/messages-name-the-cause.test.ts"
  - "spec/changes/CCR-EL-792.md"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/mutation-mono.test.ts"
  - "packages/front/test/record-keys-and-index-signatures.test.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-792
---

# T-P6-330 — Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A message says what is not supported, at the place that has to change, and never sends the user to something impossible.

## Why
Rows 23 and 35 to 49 of appendix H. E313 blames the `push`, not the later use. E309 asks for a contract that nobody can write. Two messages name tasks that are done. Two print internal numbers ("SyntaxKind 50").

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 19 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/diagnostics.ts`
- `packages/front/src/types/classes.ts`
- `packages/front/src/types/collect.ts`
- `packages/front/src/mono.ts`
- `packages/front/src/lower/receiver-mutation.ts`

## Instructions
1. One row per message: program, old text, new text, position.
2. No message names a task id; a guard refuses it.
3. Where the study found that the reason itself no longer holds, name the phase that lifts it in the coverage table, not in the message.

## Acceptance criteria
- [ ] the rows are red before
- [ ] a guard finds no `T-P` and no `SyntaxKind` in user messages
- [ ] `npx vitest run packages/front/test/messages-name-the-cause.test.ts` → exit 0, red before the change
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

### 2026-12-31T18:09Z · obj-O1-rev-430 · todo → claimed
- By order of the coordinator, before T-P6-323 has landed: branch `tsl/T-P6-330` starts on cd0a0b482 (T-P6-323 over T-P6-265 and T-P6-787) and is rebased when it lands. Reviewer: obj-O5.
- `touches` narrowed to the files that no active task holds. `classes.ts` is now `class-shape.ts`. Messages in files that are held: `types/collect.ts`, `types/structural.ts`, `mono.ts`, `lower/expr/call.ts` (T-P6-327); `lower/expr/var.ts`, `lower/expr/lib-call.ts`, `spec/components/008-tsl-diagnostics.md` (T-P6-323); `types/naming.ts` (T-P6-265); `lower/module.ts` (T-P6-325); `lower/claimed-results.ts`, `ownership/exact.ts` (T-P6-786). They are added when the holder has landed or the coordinator allows it.

### 2026-12-31T18:32Z · obj-O1-rev-430 · touches + the tests that hold a replaced text
- Found by a search for each phrase that the branch takes out: 19 test files, one line or a few in each.
- `packages/front/src/ownership/external.ts`, row 42 of the study: TSL-E309 spoke of a contract that no user can write. `packages/front/src/form-names.ts` is new and gives the names of the forms.
- `scripts/lib/census-generality.mjs`: the census takes its groups from the messages; an operator stays in the key, and the line of a reason does not.
- `docs/unsupported-features.md` and `spec/components/008-tsl-diagnostics.md` follow the titles and hints (named as work by the coordinator). The tasks before this one hold both; this one lands after them.
- `compiler-options.ts` is out: its table is in no message.

### 2026-12-31T23:42Z · obj-O1-rev-430 · touches + the files that were held
- Their holders have landed, but for `lower/module.ts`: T-P6-325 has it, and this branch stands on that one and lands after it.
- Six places read a value for their text (a commit of their own); every other change in these files is of a text only.
