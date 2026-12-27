---
id: T-P6-335
title: "`restMarks` writes the marks of a declaration again on every path to it: the translation takes a time exponential in the depth of types that mention another twice"
phase: P6
lane: translate
status: done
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
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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

### 2026-12-26T23:02Z · obj-O7-rev-1 · review → in-progress (changes requested in T-P6-380; T-P6-335 and T-P6-381 are sound)
Not merged. `mappedOnce` (T-P6-380) takes an answer where a second mapping would give another one. Both cases give an outcome or a declaration that depends on the order of the source, where main gives the same in either order.

Findings:
- [x] **F1. A program that main refuses is accepted, depending on the order of the fields.** What the key lacks: `expandingInstances`. The comment there ("a mapping that meets one of them changes `recursiveInstances`, or counts in `reentered`") covers an answer *made* while a type is being expanded, not one *taken* then. `polymorphicRecursion` refuses by what is being expanded, and a taken answer never asks it.
  ```ts
  // types.ts
  export interface G<T> { readonly v: T; readonly k: T extends number ? { readonly p: G<T[]> } : null }
  // input.ts
  import type { G } from "./types.js"
  type A = { readonly x: G<number[]>; readonly y: G<number[]>; readonly z: G<number> }
  export function b(q: A): number { return q.z.v }
  ```
  main: `A` and `b` refused TSL-E118 (polymorphic recursion). This branch: `A` typeOnly, `b` extracted. With `z` written before `x` and `y`: refused TSL-E118 in both. The same with `interface A`, and in the TSIR of `function b(x: G<number[]>, y: G<number[]>, z: G<number>)` and of `a(x, y: G<number[]>)`, `c(x, y: G<number[]>)`, `b(z: G<number>)`. The record it accepts has the right shape (the inner instance does close), so no false statement was found; the rule and the order of the source are what break. A generic of the module itself does not show it: it is in `instances` by then.
  Idea: keep with an answer the generic instances its mapping expanded, and take it only where `polymorphicRecursion` refuses none of them. Not taking any answer while an instance is being expanded restores the output of main (tried), but would lose the chains of generic interfaces.
- [x] **F2. An answer that swallowed the depth bound is taken where the bound is not met.** `height` says where the levels are *enough*; it does not say that a deeper level was refused and the refusal dropped. `namedInstanceRecord` drops it: an argument the body never reads that does not map leaves the structural record.
  ```ts
  interface P<T> { readonly n: number }
  type D = number[][]… // 30 times []; written out at each use below
  export function a(x: { readonly a: { readonly a: P<D> } }, y: { readonly a: { readonly a: P<D> } }): number { return 1 }
  export function b(x: P<D>): number { return x.n }
  ```
  main: the parameter of `b` is `P__arr(…)` in either order. This branch: `RecordN-c0673b76f27a` when `a` is first, `P__arr(…)` when `b` is first.
  Idea: count the refusal at the depth bound in `mapType` as `reentered` is counted, so that such an answer is not kept. Tried: the TSIR and the Lean text of 24 such programs are those of main again.
- [x] Correct the comments of `mappedOnce` and `expandingInstances` with it, add both programs as rows in both orders, and compare the output again.

Added by the reviewer (missing rows; the code is unchanged):
- `generic-union-mapped-once.test.ts`: 17 rows, a write to each cache a mapping reads is a new state, and its rollback the old one. Before, marking any of 13 caches `unread` survived the file (`ids`, `aliases`, `recursiveInstances`, `instances`, …); now each of the 17 is killed.
- `held-types-compared-once.test.ts`: a record met again beside another one. Kills "the pair holds one side only", which survived.

What was checked:
- Mutants: 38 of 53 killed by the tests as they were, 14 of the rest by the rows above. One is left, "the members of a formal union share what they visited" (`#unifyFormalUnion`): no program was found that shows it, since the argument of a union parameter stays a union (`never | …`) and each of its members is a fresh visit. It is the rule of main, not a key.
- T-P6-335: 6000 random graphs of declarations, most with a copy whose rest flags and references were changed at random; 416 000 pairs. `restMarks` never calls two types of one shape and other rest flags equal, does not depend on the order of the questions, and `sameType` answers as on main for every pair.
- T-P6-381: `planMonomorphization` of main and of this branch over 240 random files of 25 generic calls each (1656 generics resolved, 4344 not): the same instances, bindings, checker types and refusals.
- Extraction and translation of main and of this branch: 164 own programs (recursion through generics, mutual recursion entered from each member, types at and beyond the bound by a short and a long path, equal names in two modules, a refused member beside an accepted one, all orders of the declarations), 300 random programs of one or two modules in both orders, 300 more that are mostly accepted, all in one process per source, and 60 fixture projects chosen at random. The only differences are F2 and, in 8 more programs written for it, F1.
- Line 314 of `lower-panic.test.ts`: with its `certain` removed the kill fails with `applyCallIdx: refused:TSL-E230 -> extracted:`; with it, it passes.
- `npx vitest run` of the four test files of the slice exit 0 (145 passed; 163 with the new rows), `gen-tsir-goldens --check` exit 0, `gen-corpus-lean --check` exit 0, `pnpm typecheck:packages` exit 0, `check-front-hygiene` exit 0. The pre-merge gate was not run.
- T-P6-335 and T-P6-381 (commit 7880ee075, with the new row of `held-types-compared-once.test.ts`) can merge alone after their own gate; nothing in them reads `mappedOnce`.

### 2026-12-26T23:45Z · obj-O7 · in-progress → review (F1, F2 and their cause)
- Done: what the mapping reads, writes, refuses and drops was listed from `mapType` and all it calls, and the comment of `mappedOnce` says for each how an answer holds it. The two programs show two of four gaps:
  - **The expansions under way (F1).** An answer keeps the object types it asked `expanding` about, with the instantiation each is (`asked`), and which of them were being expanded around it (`within`). `sameExpansions` asks again when it is taken: those of `within` are being expanded, no other is, and no instantiation it expanded repeats one under way at a larger argument (`repeatedExpansion`, the test `mapObject` itself makes). So chains of generic interfaces of another module stay fast.
  - **Refusals (F2).** `mapType` counts each refusal, whatever its reason, and an answer is not kept when its mapping met one. No place that drops a refusal has to say so: `namedInstanceRecord`, `libTypeFor`, `mapDateMember`, `mapArrayMember`, `withoutEmptyLists`. This replaces `reentered`. It also covers the refusal of a class whose module is still being collected, which is another one later.
  - **The alias `at` names**: part of the answer. `mapType` takes it for the type, so a part of a type at such a node is mapped otherwise.
  - **`settledRecords`, `unclaimableUnions`**: they outlive a rollback, which gives the state its old number back. A write forgets every answer.
  - Default: a cache is part of the state unless it is declared `unread`, and any refusal prevents keeping.
- Stays slow: a chain over an instantiation with an argument that does not map and that no field reads (`interface P<T> { readonly n: number }`, `P<any>`, `P<symbol>`). Its name drops a refusal, so nothing above it is kept: 57 342 reads on main and 69 629 here for 12 levels of `type N<T> = readonly [M<T>, M<T>]`; over `P<number>`, 36 867 and 136. To keep these, a refusal would have to say that its place did not cause it.
- Tests (`generic-union-mapped-once.test.ts`): F1 in all orders of the fields and of the functions, F2 in both orders; 11 families in all 24 orders of 4 uses, inline and apart, equal with and without reuse (the test hides the answers in the tables; no switch in the product), each required to take an answer; a row for each new dependency; one more chain under the count bound. Red before the change: both F1 rows and F2. Two reviewer rows on `reentered` now name `refused`, with the same assertions.
- Commands:
  - `npx vitest run` of `lower-panic*`, `panic-survivors*`, `emission-throw-sweep`: exit 0, 440 passed. Line 314 as before. The file sweeps contained reads, and first failed on a second copy of one: `mapType` and `aliasNamedAt` now share `nameSpelledAt`.
  - `npx vitest run` of the 38 other test files that use the mapper, the monomorphizer or the comparison of types: exit 0, 2102 passed.
  - `tsc -p packages/tsconfig.json`, `check-front-hygiene`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`: exit 0.
- Output against main's source at 350dff9cc: 612 fixture projects and the reviewer's 796 programs (`hand`, `hand2`, `ph`, `fz`, `fy`), TSIR, outcomes and Lean text: no difference.
- Random modules, reuse against no reuse, bounds 4, 7 and 12: 1600 modules, no difference. The generator finds the defects of F1 and F2 when their dependency is taken out (11 and 5 differences in 400 modules). It finds none for the alias or for `within`: only the rows show those two.
- Mutants: 41 of 41 killed (24 of the slice, 17 new). 38 of them ran before `nameSpelledAt` was split off, which moves lines only. One survived at first (an instantiation the answer refers to is asked for growth too); it has a row now.
- Tree: base 350dff9cc for the runs, rebased since; see the commit
- Baseline-only: no
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: `pnpm check`, deferred to the sentinel
- Next: the same reviewer

### 2026-12-27 · obj-O7-rev-1 · review → done (second review of T-P6-380; T-P6-335 and T-P6-381 as in the first)
- F1 and F2 are fixed. The questions about the expansions under way are asked in the state of the one who takes the answer, and asking writes no cache.
- Source programs of this branch and of main (TSIR, outcomes and Lean text), no difference: the 8 programs of F1, the 24 of F2, 72 new ones near them (aliases at the bound, claimed unions, mutual recursion through another module, types held by the generic that holds them; all orders of three functions) and 200 new random ones.
- The alias: a source program shows it now (`type L` of 20 levels, `x?: L`, and `L | undefined` 20 levels down). It is a new row. Without the alias in the answer, the deep use is accepted where main refuses it (TSL-E118). It calls `mapType` directly; no extraction was found that differs.
- `within` and "a type it expanded is being expanded": no source program was found, only the unit rows show them.
- Mutants: 18 of the new and old dependencies run again on this head, 17 killed. The survivor, "the alias counts at any node", is killed by the new row since its second parameter is called `L`.
- "The last refactor moves lines only" could not be checked by a diff: the author's kept copies are equal to the head. The mutants run again stand for it.
- The two rows that now read `refused`: one tests that an answer whose mapping met a refusal is not kept, the other that a type that re-enters itself is counted. Both still test their rule.
- Found by the gate and corrected: `stryker.config.skip.json` named the panic kill of `structural.ts` by its old read number (34, now 29); check-step 65 failed on it.
- Slow chains over `P<any>`: numbers measured again (69 629 reads here, 57 342 on main), one line under O7 in `.plan/OBJECTIVES.md`. The plain chain of tuples over `P<any>` also reads more than main (147 454, 122 894).
- Gate of §9.2 on the rebased tree: `heavy.mjs --parts` exit 3, so both suites whole: `packages/front` 11 664 passed, `packages/translate` 4796 passed; the 17 static steps exit 3 (their pass); guards 273, `scale-bound` and `pipeline` of the CLI 71, the corpus digest 1, tree purity and open unsound programs 38 passed; `record-tsir --check` 400 recordings; `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples --check` exit 0 (run before the last rebase, which brought no source they read).
- Also found by the gate and corrected: both new front tests wrote their projects in the repository (`tests/test-tree-purity.test.ts`). They write under the temporary directory now, and the mapper gets the folder of the project as its root. Six mutants run again after it: 6 killed.
