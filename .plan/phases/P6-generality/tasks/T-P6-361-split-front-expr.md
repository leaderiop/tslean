---
id: T-P6-361
title: "Split `front/src/lower/expr.ts` (5,334 lines) into one module per kind of expression, without changing one byte of output"
phase: P6
lane: front
status: in-progress
owner: wf198-impl-T-P6-361
claimed_at: 2026-12-27T01:23Z
size: L
priority: critical-path
depends_on: [T-P6-218, T-P6-263, T-P6-293]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/expr/call-claims.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/checker-types.ts"
  - "packages/front/src/lower/expr/class-members.ts"
  - "packages/front/src/lower/expr/compound-assignment.ts"
  - "packages/front/src/lower/expr/cond.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/date-operand.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/eq.ts"
  - "packages/front/src/lower/expr/ext-call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/from-entries.ts"
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/lib-const.ts"
  - "packages/front/src/lower/expr/lit.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/expr/lowered.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/member-symbols.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/open-record.ts"
  - "packages/front/src/lower/expr/origins.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/expr/regex.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/str-concat.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/lower/expr/to-string.ts"
  - "packages/front/src/lower/expr/total-pure.ts"
  - "packages/front/src/lower/expr/type-facts.ts"
  - "packages/front/src/lower/expr/type-test.ts"
  - "packages/front/src/lower/expr/unary.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/front/src/lower/expr/yield-star.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/test/lower-panic.test.ts"
  - "stryker.config.skip.json"
  - "tests/mutation-scope.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/id-grammar-guard.test.ts"
  - "spec/README.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
hub_exclusive: ["packages/front/src/lower/expr.ts"]
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-428
---

# T-P6-361 — Split `front/src/lower/expr.ts` (5,334 lines) into one module per kind of expression, without changing one byte of output

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
`lowerExpr` is a table that names one small module per kind of expression, with the same names as the translator's modules where the kinds match.

## Why
5,334 lines, about 89,000 tokens to read once. 58 open tasks list it.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. Read the handoff of T-P0-80 first: it did the same for `types.ts`, with the site-keyed panic tests and the stryker names to rewrite.
7. Seams: calls (`lowerCall`, 288 lines), lambdas, binary and logical operators, member and index reads, literals and objects, record flows, templates and spreads.

## Acceptance criteria
- [ ] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [ ] `pnpm typecheck:packages` exits 0
- [ ] Every guard test and script that names the old file by path covers every new module: put a forbidden line in one new module and see the guard fail
- [ ] No new file above about 1,000 lines and no function above about 150
- [ ] The handoff has a table: old function → new module, for every exported name and every case. The orchestrator re-points the open tasks with it
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `lower-panic.test.ts`, `panic-survivors.test.ts` and `support/lower-panic-sweep.ts` are shared with T-P6-279 (obj-O5) and T-P6-383 (obj-O7) by a decision of the orchestrator. Claim as soon as T-P6-360 is `done` or releases `tests/t-p5-08-adapter-boundary.test.ts`; their later amendments that name these three files again do not block this task.
