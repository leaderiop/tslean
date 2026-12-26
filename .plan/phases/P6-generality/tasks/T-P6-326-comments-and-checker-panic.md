---
id: T-P6-326
title: "`// @ts-ignore` is read as a specification comment, and `(s.match(/a/g) ?? []).length` stops at a panic of the checker"
phase: P6
lane: front
status: done
owner: wf196-impl-T-P6-326
claimed_at: 2026-12-26T17:04:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/fixtures/comments-and-checker-panic/**"
  - "fixtures/README.md"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/translate/test/comments-and-checker-panic.test.ts"
  - "packages/translate/test/fixtures/comments-and-checker-panic/**"
  - "packages/front/test/fixtures/panic/empties.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/refused.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-421
---

# T-P6-326 — `// @ts-ignore` is read as a specification comment, and `(s.match(/a/g) ?? []).length` stops at a panic of the checker

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A comment that is no specification is ignored, and a panic of the checker is contained and worked around.

## Why
`// @ts-ignore` gives TSL-E260 or E261. The TypeScript 7 checker panics on `typeAt` for the empty array of the second form (E241).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/specs.ts`
- `packages/front/src/tsapi.ts`

## Instructions
1. Only the documented specification tags are read. The use of `@ts-ignore` itself stays an assumption of the report.
2. For the panic: a minimal program, a check whether a newer checker has it, and the type taken from the enclosing expression meanwhile. File the panic upstream only if the owner agrees.

## Acceptance criteria
- [x] both forms extract, and a misspelled specification tag still gives its message
- [x] `npx vitest run packages/front/test/comments-and-checker-panic.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T17:49Z · wf196-impl-T-P6-326 · in-progress → review
- Did:
  - `specs.ts` (`isSpecLine`): `//@` with a space, or with no name, is a specification, as before. With no space the name decides: a tag, a tag with text run into it, or one misspelled by at most a third of its letters; any other name (`//@ts-ignore`, `//@jsx h`, `//@Input() x`) is a plain comment, also between two annotations. The task writes the form as `// @ts-ignore`; that one was never read, the refused form is `//@ts-ignore`.
  - `tsapi.ts` (`pastEmptyTuple`): the 7.0.2 checker panics when it writes the type of a literal that is an empty tuple. The literal's type is a copy of `[]`, marked as a tuple target while it holds a reference, and no other type is such a copy, so the panic says what the type is. `typeAt`, `typesAt`, `typeOfSymbol`, `contextualType` and `nonNullable` answer the type `[]`; `unionParts`, `typeArguments` and `tupleElements` read the widened type. Any other panic is contained as before.
  - `map-type.ts` (`withoutEmptyLists`): an empty list (`[]`, `never[]`) beside a member that maps to an array is dropped from the union. Without it the answered panic would only have become `TSL-E103`.
- Newer checker: a program of one line, `(m ?? []).length` with `m: RegExpMatchArray | null`, panics in 7.0.2 and is answered in 7.1.2 and in 7.2.0-dev.20261217.1. There is nothing to file upstream. A move to 7.1 renames the API (`typescript/unstable/sync` is `typescript/sync`), so it is no part of this task.
- Deviation from Instruction 2: the type does not come from the enclosing expression. That expression's own members panic too, and `const e: [] = []` has no such expression. The type `[]` is read where the library writes it (`Promise.all`); under a `lib` without it the declaration stays refused `TSL-E241`.
- Limits, by design: a literal in a `const` context is `readonly []` and is answered `[]`; neither has a TSIR type (`TSL-E115`), so no program is accepted by it. `//@pre x` with no space is a plain comment, since `pre` is no documented tag; `//@ pre x` has its message.
- Accepted programs lost: none. Refusals that changed code: a declaration that needs the type `[]` itself is `TSL-E115`, was `TSL-E241`.
- Acceptance:
  - `npx vitest run packages/front/test/comments-and-checker-panic.test.ts packages/translate/test/comments-and-checker-panic.test.ts` → exit 0; with the three source files of `main` both files fail. The second runs each function in Node and `#guard`s the emitted Lean.
  - the 24 affected test files in one run, `unsound-programs`, `false-theorems`, `lower-panic`, `lower-panic-queries`, `specs-wiring`, `pipeline` and `scale-bound` among them → exit 0, 1456 passed.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Cheap gates: `pnpm typecheck:packages` 0 · `check-front-hygiene` 0 · `check-plan` 0 · `--touches-diff T-P6-326` 0 · `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` 0, no file changed · `check-registries`, `check-links`, `check-ccr` 0 · steps `71-census-freshness`, `88-census-generality-fresh`, `89-unsound-programs` 0. No whole package suite (§9.2).
- Census (`node scripts/tsl-census.mjs --corpus generality`): tempo loses its three `TSL-E260` and three `TSL-E261`, all of `//@ts-ignore`; no declaration changes its outcome.
- Tests of others changed: `empty-tuple.test.ts` (the pin is `TSL-E115`; its control injects a panic) and `sibling-declarators.test.ts` (two tests used the real panic, they inject one now; a row pins the answer). `fixtures/panic/empties.ts` has three declarations that reach the new reads for the panic sweep.
- Mutations → killing test (all in `packages/front/test/comments-and-checker-panic.test.ts`):
  - each of the eight queries without its answer → "at every node…", "of a member…", "as the context…", "as a member of a union and of a tuple…"
  - every panic answered; `readonly []` or a longer tuple taken for `[]` → "read from the node `[]` itself…"
  - no panic answered; no throw where there is no answer; an empty tuple with unread flags → "at every node…", "but none where the library…"
  - never dropped, always dropped, a longer tuple dropped, `[]` or `never[]` not seen, any array seen as empty, a member that maps to no array counted, the single member left → "adds nothing to the array…"
  - no rollback → "the union is the array itself"
  - every `//@` line read; no name; no prefix; no distance; a larger one; distance 1; no swap; case; letters outside ASCII → the three tables; the start and the inside of a block → "a comment between two annotations…"
  - Survivors, equivalent: the two early returns of `withoutEmptyLists` and the `reference` test of `isEmptyList` (they only save queries: the rest gives the same members), and the node positions after a dropped member (an array is left in the union, and a union of objects with an array is refused before the nodes matter).
- Filed: T-P6-356 (a match array is refused where strings are expected, with an empty list or without), T-P6-357 (a line `//@` in a template literal or a block comment is read as a specification). T-P6-306 has one more row.
- Hubs: none held. CCR-EL-421. Estimate miss: no (one `src` file added).
- Open: none. / Next: review.

### 2026-12-26T18:48Z · wf196-rev-T-P6-326 · review → in-progress (changes requested)
- Verdict: the approach and the behaviour are right; the deviations are accepted (Instruction 2, `readonly []`, the touches). The pre-merge gate is red for three reasons that are this diff's: each test passes on `main`.
- Findings:
  - [ ] 1. `packages/front/src/types/map-type.ts:812`, `withoutEmptyLists`: `"k" in mapped` is an idiom `packages/tsir/test/walk-guard.test.ts` forbids. `mapped !== undefined && !isDiagnostic(mapped) && mapped.k === "array"` was tried: the guard, the task's tests and the typecheck pass.
  - [ ] 2. `packages/front/test/lower-expr.test.ts:377` ("an alias that hides `undefined` in an optional key…") fails: its fault is injected only where `new Error().stack` names `typeNodeMayBeUndefined`, and the frames `pastEmptyTuple`/`partsOf` add push that name past the 10 frames Node keeps. With `NODE_OPTIONS=--stack-trace-limit=60` it passes, so the product is right and the injection never happens. Make the test independent of the depth (raise `Error.stackTraceLimit` around the injection and restore it), and look at the other tests that read `.stack` to choose where to inject: one may pass now with nothing injected. Amend `touches` (§6.3).
  - [ ] 3. `packages/translate/test/throw-values.test.ts:206-211` pins `emptyThrower` at `TSL-E241`; it is `TSL-E115` now. Correct the pin, the title, the comment, and lines 1-2 of `fixtures/throw-values/refused.ts`. Amend `touches`.
  - [ ] 4. `packages/front/src/lower/module.ts:2410` and `:2460` say `tupleElements` answers `undefined` for the empty tuple, and `decodeTuple` has a fallback for it. It answers `[]` now, so the text is false and the fallback has no input left: remove both, or show an input that needs the fallback. Amend `touches`.
- Added by the reviewer (98349f64a): the row `//@exect x`; the mutant "a replaced letter costs 2" survived without it and is killed by it.
- Reviewer mutations: 24, 20 killed. Survivors: the one above, now killed; three equivalent (`break` on any `//@` line, which the `continue` before it has already taken; `present.length > 1`, since a union has two members; the node positions, whose length no longer matches after a drop).
- Probes: 34 declarations with an empty list in a union; 40 rows of those the translator accepts agree with Node in Lean. The refusals left (`n ? n : []`, `Array.isArray(n ?? [])`, a destructured `length`) are the same for a plain `number[] | null`, so they have another cause.
- Gate on the tree rebased onto 6d9e24026: `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1 (finding 2 only, 11149 passed) · `packages/translate` → exit 1 (finding 3 only, 4596 passed) · guards → exit 1 (finding 1 only, 266 passed) · the static steps of §9.2 → exit 3 (their pass) · steps 71 (both), 72, 73, 88, 89-unsound-programs, typecheck, front-hygiene, check-plan, touches-diff, the three generators' `--check`, the three `spec/scripts` checks, the digest, `scale-bound` and `pipeline`, and the wave's list of tests → exit 0.
- baseline-only: no. Not merged. / Next: the implementer. `main` has moved since; the next review rebases again.

### 2026-12-26T19:18Z · wf196-impl-T-P6-326 · in-progress → review (the four findings)
- Did:
  - 1. `withoutEmptyLists` tests `!isDiagnostic(mapped)`.
  - 2. New `packages/front/test/support/whole-stack.ts` (`wholeStack`: raises `Error.stackTraceLimit`, restores it in a `finally`); `lower-expr.test.ts` injects by it.
    The other tests that read `.stack` were measured with throwaway copies that count the reads each name matches, at ten frames and at all, on this branch and with the three source files of 6d9e24026. No other test lost an injection to this change: their matches are the same on both sources, and each asserts that its fault was made. One was blind before it: "whichever read of the collection panics" of `result-annotated-variant.test.ts` matched 186 of 410 reads. It uses `wholeStack` now and passes on the deeper ones. For `class-type-positions`, `empty-tuple`, `library-container-names`, `merged-enum-refused-part`, `refused-enum-member-names` and `sibling-declarators` ten frames match every read their predicate names, so they are unchanged. `own-nested-class-types` and the sweep read the nearest frames only. The `nthCollected` cases of `panic-survivors` do miss deeper reads (218 of 258), but name the declaration they hit.
  - 3. `emptyThrower` is pinned at `TSL-E115`; the title, the comment and the head of `refused.ts` say so.
  - 4. `decodeTuple` is `certain(() => tupleElements(type))`. The fallback had no input: a tuple of no type arguments is answered `[]`, and a panic on the way is thrown by `certain`. Both texts are corrected.
- Touches: amended on `main` before the edits (f395de0e7), no active task holds one of the paths.
- Tests: 44 files in one run → exit 0, 2282 passed: the task's two, every test named above, the four `lower-panic` files, `externals-params`, `throw-values`, `unsound-programs`, `false-theorems`, `pipeline`, `scale-bound`, `vitest-projects` and the guards (`tests/*guard*`, `packages/*/test/*guard*`). No whole package suite (§9.2).
- Gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-326`, the `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples`, steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh`, `89-unsound-programs`, the three `spec/scripts` checks → exit 0; the static steps of §9.2 → exit 3 (their pass).
- Mutations → killing test (4 of 4):
  - `certain` of `decodeTuple` removed → `lower-panic.test.ts` "every contained read of the swept files is certain…" (the static rule only; no fault of the sampled sweep reaches it)
  - `tupleElements` answers no `[]` → `externals-params.test.ts` "a tuple behind readonly, an alias, a brand…" and five of the task's tests
  - `isDiagnostic` inverted → "adds nothing to the array…", "the union is the array itself"
  - `wholeStack` keeps ten frames → `lower-expr.test.ts` "an alias that hides `undefined`…"
- `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Not rebased. `git merge-tree` with `main` conflicts in `fixtures/README.md`, `spec/README.md`, `008-tsl-diagnostics.md` and the `SPAWNING_TESTS` of `vitest.config.ts`: keep both entries (§8).
- Open: none. / Next: review.

### 2026-12-26T20:17Z · wf196-rev-T-P6-326 · review → done (approved)
- Verdict: approved, merged under §9.2. The four findings are closed; no path outside the touches on `main`, no tracker edit.
- Read: every caller of `tupleElements` with the answer `[]` for the empty tuple: none needs `undefined` there; the mapper refuses it `TSL-E115` before it asks. The extra test change (`result-annotated-variant`) is accepted: it makes the test see more reads and it passes on them.
- Rebase onto 72722d424: append-only conflicts in `fixtures/README.md`, `spec/README.md` (1.425), `008-tsl-diagnostics.md` (1.129) and `SPAWNING_TESTS`, every entry kept. The generality census is regenerated: against `main` it loses the three `TSL-E260` and three `TSL-E261` of tempo, nothing else.
- Reviewer mutations → killing test (6, 5 killed):
  - `decodeTuple` answers `undefined` for the empty tuple → `externals-params.test.ts` (2 rows)
  - a refused member counts as an array → "adds nothing to the array…", "the union is the array itself"
  - `wholeStack` keeps ten frames → `lower-expr.test.ts` "an alias that hides `undefined`…"
  - `unionParts` without the widened type → 3 rows of the task's test
  - the name decides after a space too → `//@ pre x > 0`, `//@ ts-ignore`
  - survivor, equivalent: any mapped candidate counts as an array. A candidate is an array or an ES match array, which map to an array or are refused.
- Pre-merge gate on the rebased tree:
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 11555 passed · `packages/translate` → exit 0, 4611 passed (record 74cfa6d599662496)
  - guards and the wave's list of tests → exit 0, 579 passed · digest of the corpus report → exit 0 · `scale-bound`, `pipeline` → exit 0, 70 passed · the task's two files and `throw-values` → exit 0, 65 passed
  - the static steps of §9.2 → exit 3 (their pass) · steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `88-census-generality-fresh`, `89-unsound-programs` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-326`, the `--check` of the goldens, corpus and loop generators, the three `spec/scripts` checks → exit 0
- After that `main` moved by plan commits only; the last rebase changes no source.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: no failure was seen.
