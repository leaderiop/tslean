---
id: T-P6-372
title: "Break the import cycle of 7 files in the translator, and keep it broken"
phase: P6
lane: translate
status: review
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
- [x] The graph has no cycle of value imports
- [x] A planted wrong-way import fails
- [x] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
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

### 2026-12-27T01:52Z · obj-O2 · in-progress → review
- Did: no value import of `packages/translate/src` is in a cycle (before: one of 88 files). The modules are in eight layers, lowest first: `text`, `types`, `scope`, `conversions`, `expressions`, `statements`, `run`, `module` (ADR-EL-026, Proposed). `tests/import-layers-translate.test.ts` holds them with no exception: it fails on a cycle of value imports, on an import against the layers (type imports too, for the packages of T-P6-373), and on a file in no layer.
- How the cycle is cut:
  - Expressions and statements meet through the scope: `scope.ts#Emitters`, filled by `emitters.ts`. A module of one kind of expression emits its operands with `ctx.emit.expr(…)`, so it does not import the dispatch `expr/emit.ts`. `field.ts` called the dispatch with a `field` node; it calls `emitField`.
  - What stood in the wrong file moved, with the same text:

    | From | To | Names |
    |---|---|---|
    | `expr/emission.ts` (whole), `stmt.ts` | `emission.ts` | all of the old module; `StmtEmission`, `renderDoc` |
    | `stmt.ts` | `block-end.ts` | `completesNormally`, `unreachableEnd` |
    | `stmt.ts` | `place-text.ts` | `placeText`, `placeRoot`, `assignPlace` |
    | `funs.ts` | `elaboration.ts` | the depth and compile limits: `ELABORATION_BUDGET`, `elaboration`, `NEST_COST`, `ELSE_IF_STEP`, `MATCH_ARM_STEP`, `LADDER_*`, `flatLadderCost`, `flatLadderFits`, `elementCost`, `elaborationDepth` |
    | `convert.ts` | `lean-key.ts` | `resolveTraced`, `leanKey` |
    | `effect.ts` | `effect-types.ts` | `LIB`, `EMPTY`, `isEffectScope`, `channel`, `Channels`, `effectChannels`, `channelsIn`, `channelsOf`, `sameLean`, `projectionOf`, `injectionOf`, `embedTerm`, `effectConversion`, `HANDS`, `effectRowOf`, `handedByRow` |
    | `codec.ts` | `types.ts` | `EFFECT_NO_CODEC` |
    | `external-operands.ts` | `library-args.ts` | `fixedDetails` |
    | `expr/emit.ts` | `expr/operand.ts` | `emitOperand` |
    | `model-run/emission.ts` (whole) | `model-run/questions.ts` | all; renamed, so that one module is called `emission.ts` |

  - Names that tests import from the old path are still exported there.
- The draft of wf198-impl-T-P6-372 is taken over, with these changes: the operands of every kind go through the scope (its base had one `expr.ts`), `expr/emission.ts` moves up whole instead of a second module beside it, `fixedDetails` moves so that the program index imports no conversion, and `leanKey` keeps a closed list of importers in `conversion-point-guard`, which it had while it stood in `convert.ts`.
- The reference run gets emitters that throw. That is safe: over the call graph, nothing the run asks reaches `emitExpr`, `emitStmts` or `ctx.emit` (`reach.cjs`). A type of its own for such a scope was considered and not taken (ADR-EL-026).
- Nothing else changed: of the 1,262 top-level declarations of `main`, 1,253 are there with the same text, comments included, `export` and the calls through the scope aside (`moved.cjs <tree> main`). The other nine: `DeclarationScope`, `declarationScope`, `emitFunction`, `emitConstant`, `questionScope` (they carry the emitters), `emitField` (above), `fixedDetails` (its type alias written out), `Emission` and `StmtEmission` (only the module comment beside them).
- **After a rebase, run `moved.cjs` against `main` again**: T-P6-279 and T-P6-388 edit files that functions moved out of, and git can keep an old copy without a conflict. The scripts are in `/home/yopu/.local/state/tslean-drafts/split-372/final/`; `redo.sh` and `part3.py` build the change again on a newer `main`.
- Acceptance (code commit cf47caf58, base ca8931662):
  - The graph has no cycle, and a planted wrong-way import fails: `npx vitest run tests/import-layers-translate.test.ts` → exit 0; the mutants are below
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0; `git diff --exit-code fixtures/golden` → exit 0; `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0
  - `node scripts/compare-outputs.mjs` → exit 0: `0 of 615 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides; ca8931662 → worktree; before 0 run, 615 from the store; after 615 run, 0 from the store`. So 613 have an output to compare.
  - `pnpm typecheck:packages` → exit 0
  - The 113 test files that import a module this changes, or the test scope, and the source guards: `npx vitest run --maxWorkers=4 …` → exit 0, 120 files, 3,538 passed. Run on the same change built on 44be470b5; no file of `packages`, `spec` or `tests` differs between that commit and the base.
  - `check-front-hygiene`, `check-translate-imports`, `check-builtin-ids`, `check-plan`, `check-plan --touches-diff T-P6-372` (89 paths), `check-registries`, `check-links`, `check-ccr` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full run).
- Probes, planted in the sources, 9 of 9 killed: a value import from an expression to `stmt.ts`; a type import from the scope layer to `expr/emit.ts`; `expr/lit.ts` importing the dispatch (a cycle inside one layer); the run importing `stmt.ts`; a dynamic import from `names.ts` to `stmt.ts`; a new file in no layer → `import-layers-translate.test.ts`. `leanKey` imported by `stmt.ts` → `conversion-point-guard.test.ts`. `effect-types.ts` imported by `expr/not.ts` → `t-p5-08-adapter-boundary.test.ts`. `emitOperand` without `read` → `function-value-in-place.test.ts`.
- Regenerated artifacts: unchanged.
- Flakes: none. The first start of the comparison stopped with exit 2, because the golden generator wrote its files at the same time; it was started again alone.
- Evidence: this entry.
- Deviations:
  1. §7(c) asks the implementer for the full check and the package suites on a rewiring; neither was run, on the coordinator's instruction. The reviewer runs the suite of `packages/translate`.
  2. Claimed at 23.6 % idle processor, below the 25 % of §14, on the coordinator's word.
  3. Files shared with T-P6-279, T-P6-388 and T-P6-361 on the coordinator's decision, as the claim commit says.
  4. ADR-EL-026 is registered before ADR-EL-025, which T-P6-371 writes for the front end: the numbers have a gap until then.
- Open: some comments still say `expr.ts#name` or `convert.ts#name` for names that moved.
- Next: T-P6-373 takes the layers from the table `LAYERS` of the test; the imports of each layer are the dependencies of its package.
