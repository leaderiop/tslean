---
id: T-P6-372
title: "Break the import cycle of 7 files in the translator, and keep it broken"
phase: P6
lane: translate
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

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

### 2026-12-27T02:27Z · obj-O2-rev-372 · review → done
- Did: independent review; approved and merged. Three repairs (below), none of them in the code of the translator.
- That it is a move, by a script of my own over the syntax trees: of the 1,262 top-level declarations of `main`, 1,220 have the same text and 35 differ only in `emitExpr` → `ctx.emit.expr` and `emitStmts` → `ctx.emit.stmts`. The other seven were read: `DeclarationScope`, `declarationScope`, `emitFunction`, `emitConstant` and `questionScope` carry the emitters; `emitField` calls itself where it went through the dispatch with a `field` node; `fixedDetails` writes its type alias out. `Emission` and `StmtEmission` have the same text. Every cache and table has one definition, and `index.ts` is unchanged.
- The table of emitters: a scope is made in two places, `declarationScope` (the table is a required parameter; `funs.ts` twice, and the test scope) and `questionScope`; every other scope is a copy of one. The table is a constant of a module in no cycle, so it is there before any scope. A table that drops the third argument turns `function-value-in-place` or `expr` red.
- The reference run: my own call graph, with an edge for every identifier that names a declaration, reaches 363 declarations outside the run from it, and none of `emitExpr`, `emitStmts`, `emitOperand`, `EMITTERS` or an access to `.emit`. With the throwing emitter also writing a file, 70 test files (1,416 tests) wrote none.
- Repairs:
  1. The layer test did not see an import of the package by its own name (`from "@ts-lean/translate"`), which gives `index.ts` and closes a cycle. It does now, with a planted row.
  2. The comments `file.ts#name` in the touched files name the module the name is in (37 places).
  3. The table of ADR-EL-026 says what `types` (library rows and codecs too) and `scope` (`emission.ts`, `block-end.ts`, `place-text.ts` too) hold.
- Probes, each red and naming the file: `lean-key.ts` → `convert.ts` (a cycle inside one layer); `import type` from `names.ts` to `scope.ts`; `export … from` in `unions.ts` to `expr.ts`; `import("./stmt.ts")` in `loops.ts`; a new file in no layer; `held-types.ts` listed in `text`, `oracle.ts` listed in `statements`; the import by the package's name, after repair 1. `leanKey` in `expr/tags.ts` and `conversion` in `effect-types.ts` → `conversion-point-guard`. `effect-types.ts` from `open-functions.ts` and `effect.ts` from `stmt.ts` → `t-p5-08-adapter-boundary`.
- Acceptance and gate, on the branch rebased onto 2465a0ec6 (the suite: 32325e1b9):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4,862 passed in 345 files (record 59d8f1e1a01b13be), on 32325e1b9. It was not run again on 2465a0ec6: of the product, T-P6-317 (`packages/cli`) and T-P6-383 came between, and the second adds to `packages/front/src/tsapi.ts` a seam that only its own tests set. `packages/translate` and `packages/tsir` are the same bytes
  - the static steps of §9.2 rule 3 → exit 3 (its pass)
  - `node scripts/compare-outputs.mjs --package translate`, alone → `0 of 615 programs changed`, on both bases; on 32325e1b9 all 615 were run on the side of the change, on 2465a0ec6 all 615 on the side of `main`
  - all guards, the layer test, the adapter boundary, `spread-calls`, `mutation-scope` → exit 0, 1,035 passed (with `front-hygiene`, `suite-record`, `vitest-projects`)
  - `scale-bound`, `pipeline`, `module-isolation`, `claims` and `report` of `packages/cli` → exit 0, 311 passed; the report digest of `verify.test.ts` → exit 0
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `check-plan --touches-diff T-P6-372`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `test-tree-purity` and `unsound-programs-open-tasks` at status `done` → exit 0, Tests 38 passed (38)
  - `pnpm check`: deferred to the sentinel (§9.2). `node scripts/record-tsir.mjs --check`, for the front-end change the rebase brought → exit 0, 401 recordings.
- Baseline-only: not measured (no full run).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations: none of my own; the author's four are accepted.
- Open: comments in files this task does not touch still say `expr.ts#name` (`facade.ts`, `model-run/{places,values}.ts`, `model-run/expr/plain-objects.ts`, `model-run/library/call.ts`, some tests).
- Next: T-P6-373. `scope` holds three modules that are there because both `expressions` and a higher layer read them (`block-end.ts`, `place-text.ts`, `emission.ts`); the package needs a name that covers them.
