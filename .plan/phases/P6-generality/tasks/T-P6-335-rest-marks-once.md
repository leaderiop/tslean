---
id: T-P6-335
title: "`restMarks` writes the marks of a declaration again on every path to it: the translation takes a time exponential in the depth of types that mention another twice"
phase: P6
lane: translate
status: review
owner: obj-O7
claimed_at: 2026-12-26T21:37Z
size: S
priority: normal
depends_on: [T-P6-295]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-335 — the marks of rest functions, once per declaration

> **Filed 2026-12-26 by wf191-impl-T-P6-295**, found while measuring T-P6-295 (the same on the tree before it: 11.0 s before, 11.9 s after).

## Goal
A conversion between two types compares their rest functions in a time linear in the number of declarations.

## Why
14 unions, each with a variant that has two fields of the union before it (`type U1 = { k: "a"; l: U0; r: U0 } | { k: "b"; n: number }`), and 40 functions on the last one: `translate` takes 12 s, and twice as long for each further union. The profile gives `restMarks` (`packages/translate/src/convert.ts`) nearly all of it. The text it builds is as long as the number of paths. T-P6-295 found the same shape of walk in `shapes.ts` and made it one answer per declaration.

## Read first
- `packages/translate/src/convert.ts`: `restMarks`, `plan`
- `packages/translate/src/shapes.ts`: `programShapes` (one answer per declaration)

## Instructions
1. Red first: the chain above, with a bound on the number of declarations read, not on the time.
2. Answer once per declaration: most declarations hold no rest function and mark nothing. Keep the rule that a recursive type marks nothing more.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/mutation-convert.test.ts` → exit 0, the new case red before the fix (exit 0, 103 passed; 3 of its new cases fail on the old source: `U5 was read more than 1000 times`)
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (exit 0)
- [x] Hand-applied mutants of the changed rule are killed (10 of 10, listed in the handoff)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What a rest function converts to.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:28Z · obj-O7 · claimed → review
First slice of O7: T-P6-335 and T-P6-381. T-P6-380 was claimed with them and is blocked by T-P6-293; it is on `tsl/O7-mapped-once`, on top of this branch.
- Did: the defect is the same in each case. A walk over a graph of types keeps only the path it is on, so it visits a shared node once per path. The rule: an answer is kept per node together with all it depends on, and is taken again wherever that is the same.
  - `translate/src/convert.ts` `restMarks`: the marks of a declaration are found once per program. Those of a recursive group hold for one reading, since they depend on where it was entered. Marks longer than 100 characters are named by their digest, so the text no longer has the length of the number of paths.
  - `translate/src/held-types.ts` `sameType`: a pair of records met before is not compared again. It is the same walk; the first difference ends the search, so this gives the same answer. Exported for its test.
  - `front/src/mono.ts` `unifyAgainst`: a comparison gives what it binds instead of writing it, and records which formals it asked for. Two types compared at the same depth, with the same answers, bind the same. The first of equal candidates stands for all. No inference changes: neither the order, nor the depth bound of 16, nor the fresh visit per union member (T-CHK-43).
- Acceptance:
  - `npx vitest run packages/translate/test/mutation-convert.test.ts packages/translate/test/held-types-compared-once.test.ts packages/front/test/type-arguments-inferred-once.test.ts` exit 0, 115 passed. On the old source 7 of them fail, each by its count or by the length of the text.
  - `npx vitest run` of the test files that import `convert.ts` or `held-types.ts`, and of the `mono*` files: exit 0, 652 passed. `lower-panic.test.ts` exit 0 on the source of this branch before it was moved onto 837de7d6d; `lower-panic-*` and `emission-throw-sweep` exit 0 (266 passed) with T-P6-380 on top, at the same base.
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`: exit 0.
- Output unchanged: every tracked fixture project (612 tsconfig files, 5 generality projects among them) extracted and translated with the sources of the base and of this branch. The digests of the program with its outcomes, and of the Lean files, are equal for all 612. Left out: `nil-key-at-open-union/recursive`, whose translation does not end on main either (T-P6-388).
- Growth: 14 unions and 20 functions, `translate` takes 0.1 s, and 0.05 s at 20 unions (12 s in the report, for 40 functions). `pick(x, 1)` over 12 generic unions: 1.2 s to extract with T-P6-380 on top, where 4 took 36 s.
- Tree: base 837de7d6d
- Baseline-only: no
- Probes: 20 hand-applied mutants, 20 killed.
  - `restMarks`: answers not kept → the chain is read more than 1000 times; the open check gone → "do not depend on which was asked for first"; no digest → "long marks are named by a digest"; group answers kept for the program → "do not depend on which"; every declaration taken as inside → the same; a declaration left open → the same; alias re-entry unchecked → "an alias is read through"; an alias left open → "an alias that is being read"; marks per call → the chain.
  - `sameType`: pair not kept → "no declaration is read more often".
  - `unifyAgainst`: asked formals ignored, and not recorded → "made again where it has not"; the actual type out of the key → the chain; the depth out of the key → "failed below the depth bound"; no fresh visit → the same; visits not passed on → "the first property decides"; nothing kept, and only the last kept → the chain; candidates per path → "one candidate"; the first union member wins → "binds what that one has".
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. no whole package suite before review, as the slice was ordered (the owner's processor rule). 2. T-P6-388 not taken: `depends_on` T-P6-360 is open and T-P6-293 holds `translate/src/expr.ts`. 3. T-P6-382 not taken: what stays of it is the form of the output.
- Open: see *Found on the way* of O5, O7 and O9.
- Next: `lackedField` and `#heldAt` of `held-types.ts` have the same walk; they fit T-P6-388. Their answer depends on the path, so they need what they asked of it kept, as `Visited` in `mono.ts` does.

### 2026-12-26T22:38Z · obj-O7 · review → review (the slice is one branch: T-P6-335, T-P6-381, T-P6-380)
Replaces what the entry above says of T-P6-380 and of the branch: `tsl/O7-mapped-once` is the one branch of the slice, for one review and one merge. `tsl/O7-one-visit` is contained in it.
- Did: T-P6-380 joined the slice (what it changes and its probes: its own file). `packages/front/test/lower-panic.test.ts` line 314: `read: 34` → `read: 29`, the one number the orchestrator shares with T-P6-293.
- Acceptance, on the rebased tree:
  - The named kill of line 314 passes. With its `certain` removed it fails: `applyCallIdx: refused:TSL-E230 -> extracted:`.
  - `npx vitest run --maxWorkers=4` of `lower-panic*`, `panic-survivors`, `catch-panic-not-defect`, `emission-throw-sweep`, the front test files that touch the mapper or the inference, `mutation-convert` and `held-types-compared-once`: exit 0, 53 files, 2338 passed.
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`: exit 0.
- Output unchanged: the comparison was not made again. It was made at 837de7d6d, which holds T-P6-218 and T-P6-367, with all three cases on top; from there to 1188fe777 main changed three plan files and no source or fixture.
- Tree: base 1188fe777
- Baseline-only: no
- Probes: the 48 mutants (20 here, 28 in T-P6-380) were run on the same sources before the rebase, not again.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: `--touches-diff` of one case names the files of the other two; together they cover every path.
- Open: as above
- Next: as above
