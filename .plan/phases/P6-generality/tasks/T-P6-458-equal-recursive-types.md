---
id: T-P6-458
title: "A recursive type that two modules declare alike is two Lean types: which calls are refused TSL-E512 depends on the order of the imports"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-28T02:39Z
size: M
priority: normal
depends_on: [T-P6-413]
human_gate: null
touches:
  - ".reports/tsl/drt/mutation.json"
  - "packages/translate/src/index.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/components.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/translate/test/equal-recursive-types.test.ts"
  - "packages/translate/test/fixtures/equal-recursive-types/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/claimed-tags-once.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
  - "packages/translate/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/random-recursive-types.test.ts"
  - "packages/translate/test/shapes.test.ts"
  - "packages/translate/test/fixtures/recursive-type-of-another-module/**"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/MatcherRefs.lean"
  - "proof/TsLeanProofs/MatcherUnion.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PredicateTree.lean"
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/RulePolicyMutual.lean"
  - "docs/getting-started.md"
  - ".plan/reports/T-P6-458/**"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/alias-groups.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/callback-recursion.test.ts"
  - "packages/translate/test/permission-provenance.test.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/mutation-type-decls.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/translate/test/shared-types.test.ts"
  - "spec/changes/CCR-EL-484.md"
  - "tests/import-layers-translate.test.ts"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/judge-built.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-484
---

# T-P6-458 — Two equal declarations are one Lean type, also where they hold themselves

> **Filed 2026-12-28T02:39Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the third review of T-P6-413.

## Goal
Two declarations that TypeScript takes for one type are one Lean type, whatever their names, their modules and the order of the imports, also where the type is recursive. Each name stays readable in the module that declares it.

## Why
```ts
// base.ts
export interface Lit { readonly k: "l"; readonly n: number }
export interface Neg { readonly k: "g"; readonly of: Lit | Neg }
// m.ts                          // o.ts
export type E = Lit | Neg        export type F = Neg | Lit
```
A third module that gives an `F` to a function of `E` is refused `TSL-E512` (`F → E has no conversion`), and with the imports the other way round the other calls are. A declaration that reaches itself has no canonical shape, so Lean compares it by its name.

## Read first
- `packages/translate/src/shapes.ts` (the canonical shape of a declaration) and `lean-key.ts` (when two types are one Lean type)
- T-P6-413 for the types that stay in their module

## Instructions
1. One rule for every declaration, not for unions alone: records, tagged unions and unions told apart by `typeof`.
2. Equal is what TypeScript compares, also where one is unrolled once more than the other.
3. The text of a module does not depend on a module it does not import (T-P6-119). So every recursive declaration has its shape in `Shapes.lean`, also one that is alone. *(Amended 2026-12-28 with the coordinator: it said that a program without two equal ones keeps its text, which breaks this.)*
4. The name that the front end gives an equal union of two other modules does not depend on the order of the imports.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/equal-recursive-types.test.ts` → exit 0, red before the change
- [x] Functions equal Node in real Lean: both orders of the imports, three modules, a union that is equal but for one literal, generic types, a union that holds itself, records that hold themselves, a type unrolled once more
- [x] Both names are readable in the emitted text, and a proof can use them
- [x] compare-outputs: no program without a recursive declaration changes
- [x] No theorem of the proof library says anything else: the statements before and after, printed with the names of the fields, are the same
- [x] A line in the docs and in the change history: build a generated record by its field names, never by position
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Modules whose types name each other (T-P6-445).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T04:51Z · obj-O5 · handoff (review)
- **Tree:** branch `tsl/O5-equal-types-of-two-modules`, worktree `../tsl-O5-equal-types-of-two-modules`, code ffd2a0b66, tree c60f781b54ff7cc8753e8c0f89a41888f77c5d57, on T-P6-413 at 9c0b1c4df. It lands after the second train; `shapes.ts` meets T-P6-382 there. Spec: CCR-EL-484, EL-COMP-018 1.19, `spec/README.md` 1.457 (to renumber at the landing).
- **Rule** (`shapeRecursive`, `classesOf` in `packages/translate/src/shapes.ts`): two recursive declarations are one Lean type unless something they unroll to differs. All start in one class, and a class is divided by its members' own text and by the classes of what they mention, until nothing divides. The name's hash is taken from what the type unrolls to. The types of a cycle are one `mutual` block of `Shapes.lean`. Only what reaches a type that is not declared, or an alias of nothing but itself, stays in its module.
- **Every recursive type has its shape, not only one with a twin** (coordinator, 2026-12-28). With a shape for twins alone, the text of a module changed when a module it does not import declared an equal type.
- **Functions inside two types** (`packages/translate/src/same-calls.ts`): a rest parameter and a list have one Lean type and are called differently. The marks that `convert.ts` and `type-relations.ts` compared as text refused a type written out once more, and missed two cycles that differ from their second round on. Now the two types are read side by side, and a pair met again below itself agrees.
- **Front end** (`other-modules.ts`): the modules reached are read by name, so an equal union of two of them has one name in both orders of the imports.
- **Acceptance:**
  - [x] 17 functions equal Node in real Lean, 7 inputs each where they take them, and a wrong answer is rejected: both orders of the imports, three modules, generic types, a union that holds itself in a list, records that name each other, a record written out once more, a cast. A union equal but for one literal is another type, and a claim between the two is refused `TSL-E512`.
  - [x] Both names stay: each module has its `abbrev` with the constructors and helpers under it. The proof library uses them.
  - [x] compare-outputs against 9c0b1c4df, 652 programs: 52 changed, 1 new. Every one of the 52 has a recursive shape after the change.
    - Outcomes: four functions refused `TSL-E512` before are accepted, `small`, `medium` and `large` of `nil-key-at-open-union/recursive` (each set of types written twice) and `cross` of `recursive-type-of-another-module`. No function is refused that was accepted. One fixture type is new.
    - Function texts: 29 definitions differ. In the programs I read, one of each, a record is no longer copied field by field into an equal type; the others are the codec of a changed fixture and the entry of a function accepted now.
    - All else is the place of the types.
  - [x] Mutants: 36 on `shapes.ts`, `same-calls.ts`, `type-decls.ts` and `other-modules.ts`. Of the first round's survivors, four got a row (`outerName`, `order`, `rethrow`, `emptyLines`) and the code of four is removed, because it did nothing or only saved time (`alone`, `sameId`, `differ`, `kind`). `callKind` survives: the next comparison gives the same answer, and the types of TypeScript need the check.
  - [x] The line in `docs/getting-started.md` (section 4), in EL-COMP-018 and in the change history. The lint is a line under O9.
  - [ ] `pnpm check`: at the landing.
- **Proofs: no theorem says anything else.** The fields of a recursive record are in the order of their names now, so `⟨x, y⟩` could mean another record without an error.
  - The search elaborates each of the 52 files of `proof/TsLeanProofs` and `lean/TsLean/Examples` and lists every `⟨…⟩` whose type is a generated structure of two fields or more. 73 were left, 64 of them of a recursive type, in `ChainSafety`, `DecisionFold`, `RolePermissions` and `RulePolicyMutual`. All 73 are written with field names, also those that built.
  - `.plan/reports/T-P6-458/statements.lean` (the printer of the review) prints each theorem and definition of the proof library, with a record as its fields by name and a generated type as what it is made of, the types of its fields included, six declarations deep; and the generated functions they are about. The result before (9c0b1c4df) and after is the same text: 964 theorems, 118 definitions, 390 generated functions, `cmp` says equal, SHA-256 35a6f32edf525af3. To repeat it: `lake env lean --run .plan/reports/T-P6-458/statements.lean` in both trees after a build.
  - `statements.txt` beside it has the 108 statements that build a recursive record. The first printer, whose text it held, left out the types of the fields, so a changed one would have stayed hidden.
- **Tests that read a recursive type in its module** read it in `Shapes.lean` now, and keep their row on the form in the module through a field that has no shape. No row is removed. Three expectations changed: the record of a recursive union has a shape, `cross` is accepted, and only `linked` of `claimed-tags-once` is refused.
- **Added after the review:** `packages/translate/test/random-recursive-types.test.ts`, the random test of the review with a fixed seed: groups of types, and rings of records written alike, against an unrolling of its own. It turns red when the refinement stops after two rounds or after five, and when a name comes from the first declaration alone.
- **Checks:** the tests that read shapes or recursive types, 1657 passed, none failed; `record-tsir --check` 433 clean; steps 12, 60, 70, 71 (both), 72, 75, 76, 82 and the five spec checks: 0.
- **Known limits:** a recursive instantiation of a generic type is still named only by the module that declares it (T-P6-413). Modules whose types name each other: T-P6-445.
- **Not run:** the gate, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-28T21:49Z · obj-O1-rev-430 · review → done (head ff17eb59e)
- Did: read the approved code (0e6c29f66), then the join with T-P6-448 (2806d1969) and the test commits up to a890b4745. Against 0e6c29f66 the only new lines of code there are those of T-P6-448 and the skip of a large declaration in `Skeletons`. The move onto ad5b52d05 (gate 2 is in it): range-diff of 18 commits, all "=".
- Acceptance: on ff17eb59e, exit 0: `npx vitest run --maxWorkers=2` on `equal-recursive-types`, `random-recursive-types`, `shapes`, `mutation-emit-shapes`, `gave-up`, `shared-types` and `recursive` of `packages/translate/test`, 139 of 139; `tsc -p packages/tsconfig.json`; `check-plan --touches-diff T-P6-458` (86 paths, all inside).
- Tree: 57dc07a86215c365172abcf0239ef44d3d59ec70 (ff17eb59e)
- Probes: my random comparison with the types unrolled, seed 31, 800 rounds on this head: no wrong pair. Nine cases of equal recursive types beside a type over the limit or given up on by Lean: what is refused is refused with all that holds it, the equal type of the other module keeps its shape, no name of a shape is missing. `declarationsAt` on each line of a `mutual` block (on a890b4745): right for each `structure`, where Lean gives its error.
- By the author, not repeated by me: `record-tsir --check` (484 recordings); the statements of the proof library, equal before and after (1512 lines, SHA-256 8e2d05cfc9749a84), where "before" is the tree of T-P6-490, whose Lean output is that of gate 2; step 89, 27 and 82 theorems PROVEN; compare-outputs, 58 programs changed, none newly refused; 54 mutants, 46 killed.
- Mutants left: deleteAlways, agree2, agreeAdd, classBig, aliasMemo, opened, measureOnce, unrolledIn. Each costs only time or changes a text that is still the same for equal types: accepted.
- Not run: the whole suites; the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Valid for a move onto a later main if the range-diff shows only "=" and `record-tsir --check` is clean there.
- Baseline-only: no
- Flakes: none
- Next: the gate.

### 2026-12-29T04:48Z · obj-O5 · handoff (review), one more commit
- **Tree:** f7e61a4c9, tree 585e17bb3f3a5ecfc36d415eefb77ccdfa376974, on the head of the review (its later commits: range-diff). Only `packages/cli`, its tests and the spec change.
- **Why:** the first gate showed a loss in `ts-lean verify`. With every recursive type in `Shapes.lean`, a statement or a definition can name the shared declaration alone, and no source map knew it. Declarations with a proven theorem fell from 253 to 245, though every theorem was still proven.
- **Rule** (`declarationsBehind`, `typesByShape` in `packages/cli/src/pipeline/locate.ts`): the introspection says of each type which shared declaration it is a name of (`shape`), and `verify` finds the types by it, for `about`, for `deps` and for the place of a failure. Lean sees no difference between equal types. So of several those count that the module of the definition declares, else those of the modules that the other names say, else all of them.
- **Result on the corpus** (`ts-lean verify`, verdict pass): 266 declarations with a proven theorem, more than the 253 before, because a record that was shared already had the same gap. 956 theorems, the same names and levels. 101 theorems are about more types than before and 9 about fewer; no assumption of a declaration changes.
- **What is still less:** the nine theorems, and 24 lists of `deps`, no longer name aliases that are a plain text in Lean (`Enum_X := JsString`): the shared type says `JsString` itself. Three of these aliases (`EnumAllowDeny`, `EnumDenyOverridesFirstApplicable`, `EnumFirstIntersectionUnion` of `apps/simplify-policy.ts`) are left without a theorem.
- **Checks:** `verify-matcher-deps`, `pipeline`, `cross-module-ref`, `verify-project`: 116 of 116; the 12 Lean scenarios recorded again; `tsc`, hygiene, `check-ccr`, `spec-changes --check`: 0.
- **Mutants:** 8 on the new code, 8 killed (`.tmp/m458.json` in the worktree).
- **Not run:** the gate. The report and the digest on the branch are still the old ones: they are made again when the branch is moved onto main, after T-P6-498, which changes `verify.ts` too.

### 2026-12-29T05:15Z · obj-O5 · handoff (review), the finding of the review
- **Tree:** e5dc3334a, tree f613cee5c2d9e706c0822c773e952f814d3c02c7.
- **Finding (a868d9042a7000864):** the choice between equal types could name a type nobody uses and leave out the one in use, so an assumption of its module could be missing at a theorem.
- **Rule now:** for `deps` the TSIR decides: of equal types those count that the declaration refers to, itself or through what it refers to (`reachedDeclarations` in `packages/translate/src/program.ts`). Where it refers to none of them, all count. A statement has no source; for `about` the modules of the other names decide as before, else all count.
- **Row in real Lean** (`cross-module-ref.test.ts`): the three files of the finding, and a function that names no type and reaches it by calls alone.
- **Report** (`ts-lean verify`, verdict pass) against that of f7e61a4c9: 49 lists of `deps` are shorter by equal types that the source does not name, none is longer; no theorem and no assumption changes. In the digest only the size and the hash of the report differ.
- **Aliases without a theorem:** EL-COMP-013, *About*, says in one sentence why.
- **Mutants:** 6 on the new code, 6 killed. `tsc`: 0. `pipeline`, `verify-matcher-deps`, `verify-project`, `program`, `mutation-emit-program`: 208 of 208, and the new row of `cross-module-ref`.
- **Not run:** the gate; the report on the branch is still the old one, as above.

### 2026-12-30T11:38Z · obj-O5 · review → review (on the main with T-P6-574 and its followers)
- **Tree:** cf72723a1 on main 3ef05d720. Against the head of the last review (3f403f029) the code differs only where another task had changed the same place; against 828fc6471 on 00295a3c6 the range-diff shows 25 commits "=" and three new ones.
- **Joined with other tasks:** T-P6-635 and T-P6-357 in `locate.ts`, `commands/verify.ts`, `pipeline/verify.ts` and `packages/translate/src/index.ts`: names are compared by their parts, and what a theorem rests on is looked up behind a shared type too (`declarationsBehind(index, types, t.about)`). T-P6-572: a claim that differs in a literal is a conversion, so the test of the claims says so.
- **Test repaired:** the wrong answer in `equal-recursive-types.test.ts` is rejected with the message that is meant (`expectRejected(wrong, FALSE_GUARD, { times: 1 })`), as the check 82-lean-seam wants.
- **Made again on this main:** goldens, corpus Lean, loop examples, 0 changed; `lake build` 0; `record-tsir --all`, 0 written; the report and the digest, unchanged; `lean-scenarios --check`, 12 equal.
- **Report** (`ts-lean verify --gate`, verdict pass) against main without this task: the same 956 theorems, all proven, 15 of them under the condition of the keyed reads. Declarations with a proven theorem: 254 before, 267 now. No assumption of a declaration changes. `about` names more for 101 theorems and fewer for 9; `deps` more for 84 declarations and fewer for 24. 119 statements and the premises of three theorems are printed otherwise, by the shared name of a type or the order of the fields. The three aliases named above are still the only ones that lose their theorems.
- **Checks:** the changed test files of the task and five more, 32 files, 1399 of 1399 (on de7cf5f83; since then only the mutation report changed). Static steps: the log of the last run of `gate.mjs --only static-steps` on the head of the branch.
- **DRT mutation report:** the Lean of recursive types changed, so 147 of 717 results were outdated. They are repeated (`drt-mutation.mjs --jobs 3 --scope program`): no status moved, 672 killed, none survives. `apps/predicate-tree.ts#evalTreeDirect:rel-swap:ge->le:0` is killed by the nightly profile alone now; the pr profile had found it by one case of 600. The fields are in the order of their names, so the same seed probably draws other values.
- **Not run:** the whole suites (the gate), and the comparison of all statements of the proof library (`statements.lean`), which was last run before these moves.
- **Flakes:** none. **Baseline-only:** no.

### 2026-12-30T11:41Z · obj-O1-rev-430 · review → done (head 12b69a0fe)
- **Did:** read the move from 3f403f029, my last head, to main 3ef05d720. Approved.
- **Acceptance:** as in my entry of 2026-12-28. Whole suites: in the gate. `pnpm check` stays open (PROTOCOL §9.2).
- **Tree:** 12b69a0fe.
- **Read:** the range-diff 3f403f029 to 12b69a0fe: 21 of 24 commits "=", the other three differ where T-P6-635 and T-P6-357 changed the same lines. The five commits after them, and the joined `locate.ts`, `commands/verify.ts` and `pipeline/verify.ts` as a whole. What a theorem rests on is looked up through `declarationsBehind`, which gives at least every declaration that `entryOf` gave, so the join hides no unknown name.
- **Probes:** a project of my own through `verify`: three modules with one recursive type, two of them named `theorem` and `structure`, functions named `end` and `open`, and two theorems over them. Both PROVEN; `about` and `deps` name the right types.
- **Report against main 3ef05d720:** the same 956 theorems, no status and no assumption differs. The three aliases of `apps/simplify-policy.ts` are the only declarations that lose their theorems. DRT mutation report: the same 717 mutants, no status differs.
- **Commands:** 9 test files (`pipeline`, `cross-module-ref`, `verify-matcher-deps`, `equal-recursive-types`, `shared-types`, four guards of `tests/`): 255 passed. The static steps passed (partial run).
- **By the author, not repeated by me:** 32 test files, 1399 passed, on de7cf5f83; the recordings, goldens and corpus Lean; the 147 DRT mutants.
- **Not run by me:** whole suites, the DRT mutants, `random-recursive-types.test.ts`.
- **Limits:** the comparison of all statements of the proof library was not run after the moves. `apps/predicate-tree.ts#evalTreeDirect:rel-swap:ge->le:0` is killed by the nightly profile alone (T-P6-696).
- **Recordings, regenerated artifacts, flakes, baseline-only:** those that the handoff names; no flakes.
- **Valid for:** 12b69a0fe, and a move of it whose range-diff shows only "=" outside of generated files.

### 2026-12-30T13:29Z · landing-2 · done → done, one commit after the review, and who read it

- **After the `done`:** faf1a9c81, two source tests that were red on the join (`spread-calls`, `random-numbers`; found by a16a6959638695214, repaired by ae7abec53ee039d37). `same-calls.ts` uses `pushAll`, and the random test draws from `tests/support/random.ts`.
- **Read by** a868d9042a7000864: yes to that commit and to the move from b8dc45699 to 22730e3c7, by reading; he ran nothing on that head.
- **Made again on the join:** the recordings, the verify report and its digest, which the move had left as the base has them.
