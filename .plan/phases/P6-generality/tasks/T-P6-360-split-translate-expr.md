---
id: T-P6-360
title: "Split `translate/src/expr.ts` (4,350 lines) into one module per kind of expression, without changing one byte of output"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-293]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/translate-form-guard.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/declaration-lens-guard.test.ts"
hub_exclusive: ["packages/translate/src/expr.ts"]
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-360 — Split `translate/src/expr.ts` (4,350 lines) into one module per kind of expression, without changing one byte of output

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
`emitExprInner` is a table that names one small module per kind of expression; a new feature edits one of them.

## Why
68 tasks changed this file in 14 days and 51 of them the same 867-line function. Only two may hold it at once, so tasks wait for each other.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. Seams: one module per `case` of the switch, with `eq`, `field`, `call`, `libCall`, `logic`, `typeTest`, `lambda`, `spreadMerge`, `index` and `object` as the large ones; narrowing and landing claims are leaf modules. The dispatch stays exhaustive by type: a missing kind is a compile error.
7. `packages/translate/test/conversion-point-guard.test.ts` names a file by its last part (`path.basename`): a new `expr/stmt.ts` or `model-run/expr.ts` would get the permissions of `src/stmt.ts` or `src/expr.ts`. Name each file by its path below `src` instead, in `violationsIn` and `importViolationsIn`, with a test that a file of the same name in a directory has no permission (found by T-P6-362, whose modules have no such name and no import of `convert.ts`).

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
