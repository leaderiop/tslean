---
id: T-P6-362
title: "Split `translate/src/model-run.ts` (2,724 lines, class `Run` 1,123) into modules, without changing one result"
phase: P6
lane: translate
status: in-progress
owner: wf198-impl-T-P6-362
claimed_at: 2026-12-26T18:10Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/emission.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/expr/branches.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/translate/src/model-run/expr/cond.ts"
  - "packages/translate/src/model-run/expr/eq.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/expr/lambda.ts"
  - "packages/translate/src/model-run/expr/lib-call.ts"
  - "packages/translate/src/model-run/expr/lib-const.ts"
  - "packages/translate/src/model-run/expr/lit.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/model-run/expr/not.ts"
  - "packages/translate/src/model-run/expr/num.ts"
  - "packages/translate/src/model-run/expr/object.ts"
  - "packages/translate/src/model-run/expr/plain-objects.ts"
  - "packages/translate/src/model-run/expr/rel.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/spread-update.ts"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/src/model-run/expr/table.ts"
  - "packages/translate/src/model-run/expr/type-test.ts"
  - "packages/translate/src/model-run/expr/undecided.ts"
  - "packages/translate/src/model-run/expr/var.ts"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/src/model-run/library/call.ts"
  - "packages/translate/src/model-run/library/globals.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/translate/src/model-run/library/texts.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/model-run/numbers.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "packages/translate/src/model-run/values.ts"
  - "tests/translate-form-guard.test.ts"
  - "packages/translate/test/codec-block.test.ts"
  - "packages/translate/test/funs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-362 — Split `translate/src/model-run.ts` (2,724 lines, class `Run` 1,123) into modules, without changing one result

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The reference run of a constant is a small state object plus modules for statements, expressions, claims, containers and the cost counters.

## Why
24 of 24 tasks that changed this file changed the class `Run`.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. `evaluated` (about 260 lines) becomes a table by kind of expression, with the names used by the split of `expr.ts`.

## Acceptance criteria
- [ ] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [ ] `pnpm typecheck:packages` exits 0
- [ ] Every guard test and script that names the old file by path covers every new module: put a forbidden line in one new module and see the guard fail
- [ ] No new file above about 1,000 lines and no function above about 150
- [ ] The handoff has a table: old function → new module, for every exported name and every case. The orchestrator re-points the open tasks with it
- [ ] The cost counters (peak, work, text, unread) give the same numbers for every constant of the fixtures
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
