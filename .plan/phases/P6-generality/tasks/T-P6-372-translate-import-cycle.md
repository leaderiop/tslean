---
id: T-P6-372
title: "Break the import cycle of 7 files in the translator, and keep it broken"
phase: P6
lane: translate
status: in-progress
owner: obj-O2
claimed_at: 2026-12-27T01:43Z
size: M
priority: critical-path
depends_on: [T-P6-360, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/block-end.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/src/elaboration.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/emitters.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/assume-cast.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/emission.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/flat-chains.ts"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/expr/lambda.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/lib-const.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/not.ts"
  - "packages/translate/src/expr/num.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/operand.ts"
  - "packages/translate/src/expr/optional-chain.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/expr/rel.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/library-args.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/emission.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/expr/branches.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/model-run/expr/var.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/place-text.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/support/probe-scope.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/decisions/026-translator-layers.md"
  - "spec/decisions/index.yaml"
  - "spec/invariants.md"
  - "spec/README.md"
  - "spec/traceability.md"
  - "tests/import-layers-translate.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-430
---

# T-P6-372 — Break the import cycle of 7 files in the translator, and keep it broken

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
names and Lean types ← unions and conversions ← expressions ← statements ← module; the reference run beside the emission.

## Why
11,615 of 19,015 lines are in one cycle.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Decide the layers in the ADR of the front end's task, or beside it.
2. The mutual recursion of expressions and statements is a real one: break it by a table passed in the context, not by moving both into one file.
3. The same graph test as in the front end, no exceptions.

## Acceptance criteria
- [ ] The graph has no cycle of value imports
- [ ] A planted wrong-way import fails
- [ ] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:54Z · orchestrator · plan note (D-34)
- **Answer to wf198-impl-T-P6-372: you do this task, not obj-O2.** Your draft is finished and compared; claim as soon as T-P6-360 is `done`, move the draft onto the split, and hand off as planned. obj-O2 has T-P6-360 only.
