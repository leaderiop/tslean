---
id: T-P6-413
title: "A recursive type of another module is refused TSL-E118: a use of it is unrolled to the depth bound instead of being a reference to its declaration"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T18:50Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/recursive-types.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/fixtures/other-modules/**"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/recursive-type-of-another-module.test.ts"
  - "packages/translate/test/fixtures/recursive-type-of-another-module/**"
  - "packages/translate/test/recorded/requests/translate/recursive-type-of-another-module.json"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "vitest.config.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/translate/test/mutation-emit-program.test.ts"
  - "packages/translate/test/types-of-a-module-cycle.test.ts"
  - "packages/translate/test/fixtures/types-of-a-module-cycle/**"
  - "packages/translate/test/recorded/requests/translate/types-of-a-module-cycle.json"
  - "spec/components/004-source-maps.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/census/**"
  - "packages/cli/test/drt-types-of-a-module-cycle.test.ts"
  - "packages/translate/test/recorded/requests/cli/drt-types-of-a-module-cycle.json"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/fixtures/generic-recursive-interfaces/other.ts"
  - "packages/front/test/fixtures/other-modules-routes/**"
  - "packages/translate/test/recorded/**"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-456
---

# T-P6-413 — A recursive type of another module is a reference to that module's declaration

> **Filed 2026-12-27T18:50Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Taken out of T-P11-30, which keeps recursion through a `Map`, a function and modules that import each other.

## Goal
A type that reaches itself is the one declaration of the module that declares it, in every module that uses it.

## Why
Gate T-P6-332 asks for one Lean type per type, and a use of an imported recursive type is unrolled to a depth limit instead. Of the qadi declarations 102 are refused TSL-E118 at b14071749: 80 at the depth bound, mostly `Matcher`, 20 at `Trace`, one at the generic `Role`.

## Read first
- `mapType`, `declaredUnionOf` and `declaredVariantOf` in `packages/front/src/types/map-type.ts`
- `importedClassType` in `packages/front/src/types/classes.ts`: a class of another module is already a reference
- EL-COMP-018, which states the refusal, and `packages/translate/src/shapes.ts`

## Instructions
1. A declaration that has no canonical shape (it reaches itself, or reaches one that does) stays in its module, and a use of its type in another module is a reference to it. One rule for interfaces and unions, their variants, and what a test leaves of a union.
2. Generic recursive types: in, if the rule is the same; otherwise the handoff says why not.
3. A type whose module refuses it is refused at the use, and the refusal names the module.
4. Amend EL-COMP-018 (CCR-EL-456).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/recursive-type-of-another-module.test.ts packages/translate/test/recursive-type-of-another-module.test.ts` → exit 0, red before the change
- [x] The type by import, renamed import, `import type`, namespace import, re-export and through a third module is one declaration; two types of one name from two modules are two
- [x] A type of a module that refuses it is refused at the use, with the module's name
- [x] Values built, narrowed and passed back in both modules equal Node in real Lean, and a theorem about one is proved
- [x] The census of qadi before and after: what is accepted now, and the next refusal of the rest
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Recursion through a `Map` or a function, and modules that import each other: T-P11-30.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T19:36Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, which gets a target for the reads of `other-modules.ts`, and the program of that target and of the front test.

### 2026-12-27T20:40Z · obj-O5 · handoff, first part (claimed; two whole runs are open)
- **Tree:** branch `tsl/O5-recursive-type-of-another-module`, worktree `../tsl-O5-recursive-type-of-another-module`, code f7c349ce2, tree cb63ca37d62f7bf232d20ee10bf370ed560c18a5, on b14071749.
- **Rule** (`packages/front/src/types/other-modules.ts`, new): a declaration that reaches itself, or that reaches one that does, stays in the module that declares it. Every use in another module is `ref t:<file>#<name>`: an interface, a union, a variant of it, what a test leaves of it, an object type without a name that holds one, an instantiation that the generic's module declares. A module learns these declarations from the collection of the module that declares them, before it maps a type of its own, so no order of the uses decides. Lowering emits only a module's own declarations.
- **Generic recursive types:** in, by the same rule, where the module of the generic declares the instantiation (`Role__str`). An instantiation that only another module writes stays `TSL-E118`, with the name of the module: no declaration exists that a reference could name.
- **Refusals at a use** name the module: the code of the module's own refusal of the type; `TSL-E118` for a module on a cycle of modules whose types name each other (T-P11-30).
- **Acceptance:** on the code of b14071749 the front test has 40 failed and 11 passed, without its panic test, which was not run there; on this branch both files pass (55 tests). The translate test is no red-first test: it reads the recorded TSIR, which only the new front end makes, so it passes with the old front end too. Recorded again on this code, the recording is unchanged. It compares 30 functions with Node in real Lean, proves `strip_not` and rejects a false theorem.
- **Census of qadi:** extracted 98 → 110, types accepted 292 → 306, refused 537 → 511; `TSL-E118` 102 → 1 (`Role`). No declaration has a worse outcome; the outcomes of the other generality projects are the same. After the simplifications the outcomes were compared again: identical. New: `allOf`, `anyOf`, `denyWhen`, `hasAttribute`, `hasCustom`, `hasPermission`, `hasResourceAttribute`, `hasSignature`, `not`, `obliged`, `permitWhen`, `rules` of `Policy.ts`.
- **What refuses the rest next** (48 of the 102 places are still refused): `TSL-E108` 5 → 26 diagnostics, from one cause, `AllowingTrace = Trace & { readonly allowed: true }` and `DenyingTrace` in `Decision.ts`, on which `Decision`, `SinkRecord`, `StoredRecord` and `DecisionOutcome` depend; `TSL-E101` 39 → 58, `unknown` in a field; `TSL-E213` 65 → 87, in part because the census reads each file alone; then `TSL-E217` on the `make…Name` functions, `TSL-E104`, `TSL-E103`.
- **Time:** the extraction of the whole census takes 24 s of processor time, before and after.
- **Found by the tests and repaired here:** a module whose import led back to the importer took that module's own type for a foreign one and declared it nowhere; `import("./m").T` in a function was not followed; a type of a `.d.ts` became a reference to a declaration nobody emits; a value with an extra key was admitted at a class below a foreign recursive type; a lost read of the checker made a local copy, in three ways. Each has a row.
- **Mutants** (hand-applied): of the branches as they are, one is not killed, `if (!owner.done) return undefined`: a collection under way is on a cycle, which is answered before; it stays as a guard. Guards and tables that no test needed are gone. After the last removals the test files were run again, the mutants were not.
- **Checks:** 144 affected test files, before the last edit of the panic sweep: 7455 passed, 8 failed. Six of the eight were the sweep's list of reads, corrected since, in `lower-panic-fixtures`; its two list tests and the tests of the targets `expr` and `other-modules` were run again and pass. `gen-tsir-goldens --check`, `gen-corpus-lean --check`, steps 12, 60, 70, 71 (determinism), 72, 83, 84, 85, `check-ccr`, `check-links`, `check-registries`, `check-subset-rules`, `check-doc-examples`: exit 0.
- **The other two** fail on b14071749 without this change (both files run alone there: 2 failed, 70 passed). `receiver-mutation`, line 771, `expected { …(2) } to be undefined`: the test builds a variant's record without its constant, repaired by 2d9f57f1c. `vitest-projects` (d): two test files are not in `SPAWNING_TESTS`, repaired by 2d9f57f1c and c6399aff6. Both commits are in 734fe08ad; with their diffs on this branch the two files pass (72 tests).
- **Open:** `record-tsir --check` (stopped twice, no result) and step 88 (stopped, no result): they wait for the train.
- **Not run:** `pnpm check`, a whole package suite, the DRT mutation run, Stryker.
- **Deviations:** `naming.ts`, `shapes.ts`, `type-decls.ts`, `program.ts` and `recursive-types.test.ts` are in `touches` and did not change.
- **After a rebase:** `node scripts/record-tsir.mjs --check`.

### 2026-12-27T21:47Z · obj-O5 · handoff, second part (review)
- **Tree:** the same branch, code 6f9bfc443, tree 5b2ad079a72957c485df6feb0cf67a35734b3248, rebased onto main 70b9315de, which has the train of 37494589a. The branch no longer stands on T-P6-306, 334, 386, 396 and 406. EL-COMP-018 is 1.18 here and `spec/README.md` 1.447.
- **Corrects the first part:** `if (!owner.done) return undefined` is no dead guard. A type that a module declares with `declare global` leads back to its module by no import, so no cycle is found before the collection. It has a comment and a row (`a-before.ts`, `m-*.ts`, `use-global.ts`) that fails without it. A loud error there would have ended the extraction of such a program.
- **Added since the first part:** types named through a namespace or an `import x = N.T` are followed. A class of another module is read by the imports of its types: a module that needs another only for a value, which holds its type, was refused without the `"types"` reach of `ownerCollection` (`use-value-back.ts`).
- **Mutants**, repeated on the final sources (`packages/*/src` is the same since 8936b3009): 51, all killed. One survived the first run, the reach of `ownerCollection`; the row above kills it.
- **`record-tsir --check`:** one recording was stale, that of this task: it gained the ninth realm assumption of T-P6-322. It was made again, and its test passes.
- **Step 88:** was stale by this change and is regenerated. No count of the generality census changes; two messages of zod name the module that refuses `Primitive`, and two rows of the report trade their text. **Step 71** (qadi): stale by this change and regenerated.
- **Census of qadi against main 70b9315de:** extracted 98 → 110, types 292 → 306, refused 537 → 511. 26 declarations are better, none is worse, none is missing. `TSL-E118` 102 → 1.
- **The codes that rise:** each declaration that has a code it did not have on main is refused there with `TSL-E118`, but five, which had `TSL-E116` or `TSL-E214`. So each is the next reason, not a new refusal:
  - `TSL-E108` 5 → 26: one cause. `AllowingTrace = Trace & { readonly allowed: true }` and `DenyingTrace` in `Decision.ts` are no merge of records, and `Decision`, `DecisionOutcome`, `SinkRecord`, `StoredRecord` and what holds them name that refusal.
  - `TSL-E101` 39 → 58: a stored `unknown` in a class or a generic instance (`EvaluationError`, `AllOf`, `DecisionRecord`), in a module constant (`NO_CHILDREN`, `DENIAL_TEXT`), or used in an expression.
  - `TSL-E213` 65 → 87: calls of functions of other modules (`evaluate`, `foldPolicyCases`, `mergeFields`). This comparison reads each file alone, so their modules are not there; the functions that call them were not reached before.
  - By one to three: `TSL-E104`, `TSL-E103`, `TSL-E115`, `TSL-E205`; `TSL-E217` and `TSL-E401` behind the `make…Name` functions.
- **Checks on this tree:** 137 affected test files: 7352 passed, 2 failed, both the sweep's list of reads (one pair too many since the rebase), corrected, and the list tests and the target `expr` run again: 12 passed. Steps 12, 60, 70, 71 (determinism), 72, 74, 83, 84, 85, `check-ccr`, `check-links`, `check-registries`, `check-subset-rules`, `check-doc-examples`: exit 0.
- **Found, the same on b14071749 without this change, not repaired here (T-P11-30):** in two modules that import each other's types, a record that holds a class of the cycle (`interface I { c: C | null }`, `class C { i: I | null }`) is accepted, and Lean rejects a call that passes one from a third module.
- **Not run:** `pnpm check`, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-27T22:20Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the link of the program, the layout, the source map and the location of a failure. A module that another imports back for a type alone lost functions; its types go to `Shapes.lean`. `program.ts` and `translation.ts` are held by other claimed tasks (T-P6-350, 351, 358, 382, 407, 410) at other functions; who lands second rebases.

### 2026-12-27T22:57Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the DRT of the types that `Shapes.lean` holds.

### 2026-12-27T22:57Z · obj-O5 · handoff, third part (two runs open, see the end)
- **Tree:** code 141eb038f, tree eb6272aca10546973f1f866836aad59f5d5e58d9, on main 70b9315de.
- **Why:** the review by a16a6959638695214 found a loss. `m.ts` calls `use.ts`, and `use.ts` has `import type { M }` of a recursive type of `m.ts`. On main only the uses of `M` were refused; with parts one and two the use was a real Lean import, so the functions of `m.ts` that call `use.ts` were refused `TSL-E511` too. They had built and equalled Node.
- **The rule:** a type is no part of an import cycle. Where a module of a cycle names a type of another one, the types of that module, their codecs, and those of every module that these types name are declared in `<Root>/Shapes.lean`, which every module imports. They keep their names, `<Root>.<M>.Record_M`. There is no new Lean module, so no name can clash with a file of the user. In a program without such a cycle nothing changes. `linkProgram` in `program.ts` decides it (`Linked.sharedTypes`), `translation.ts` lays it out.
- **Reports:** `leanFile` on the outcome and in the source map says that a type is in `Shapes.lean`; `verifySourceMap` reads it there, and a failure of Lean at such a line is reported at the TypeScript declaration (`locate.ts`). Spec: EL-COMP-008 1.135, EL-COMP-004 1.6.
- **Rows** (`types-of-a-module-cycle/**`): two modules and three; a type and a function each way (the programs H and K of the review); an instantiation of a generic; a class; a type through a re-export; a type that only a field names; modules as in zod. 17 functions equal Node in real Lean, a wrong answer is rejected. DRT on 10 functions, the oracle built as its own Lean modules: 0 divergences, 0 harness faults.
- **Names in proofs:** `verify` on a real project, then a proof that imports `TsLeanProject.M` alone: the module opened, the full name, the namespace of the module; a field, a structure literal, `.mk`, a pattern, a constructor of a union, `tsTag` and `tsAs_…`. A false statement is rejected.
- **What is still a cycle:** constants and functions that mention each other across modules are refused `TSL-E511` as before; a function beside them that names only a type is accepted.
- **Mutants of this part:** 20, all killed. Three survived the first run and got rows (`quiet/`, `odd.ts#first`, a refused type in `Shapes.lean`).
- **Checks:** 678 tests in the files of the translator's program, layout, source map and names, of `verify` and the location of failures, and of all recordings: passed. Steps 12, 60, 70, 71 (determinism), 72, 74, 79, 82, 83, 84, 85 and the five spec checks: exit 0.
- **Corrects the second part:** its "Found" is wrong for main. A class on a cycle of modules (`interface I { c: C | null }`, `class C { i: I | null }`) builds on 70b9315de and equals Node, also in a list and in a field; I had seen it on b14071749 and not repeated it after the rebase. T-P11-30 says it is withdrawn.
- **Deviation from the coordinator's condition 2:** modules whose TYPES import each other in a cycle stay refused `TSL-E118`, as on main. By his later order that is T-P6-445. No declaration of qadi or of the five foreign projects is refused for it now.
- **From the review, not lost against main:** two modules that each alias the same union of imported interfaces: noted at T-P11-30.
- **Open before review:** compare-outputs against main, which has not run (taken out of the queue for the joint gate), and the rebase with the spec numbers. The censuses of qadi and of the generality projects were made before this part and must be checked again.
- **Not run:** `pnpm check`, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-28T00:13Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the test of generic recursive interfaces, which asked for the refusal that this task removes.

### 2026-12-28T00:13Z · obj-O5 · handoff, on the new main (review)
- **Tree:** code 3c2d2f67a, tree 31ea5609d88d93a065d4b3de4a950bf58ebf9783, rebased onto main be0e1fce1 (after T-P6-423, T-P6-425 and the speed branch). `git range-diff 70b9315de..264e0e7fa` against it: the code commits are equal but for `spec/README.md`, which is 1.452 now; the task file keeps both sides.
- **compare-outputs against main be0e1fce1** (no result from the store): `5 of 647 programs changed (outcome 1, TSIR 5, Lean 1); 4 new, 0 gone`. The one Lean text is `linkValue` of `generic-recursive-interfaces`, refused `TSL-E118` before and extracted now. The four others are the text of refusals that stay: they name the type (and its module) that is refused. No program that was accepted before changed its Lean text, so nothing changes outside the cycles.
- **Found by it:** `generic-recursive-interfaces.test.ts` still asked for the old refusal of `linkValue`; two tests failed on this branch since its first commit, and my list of affected files did not have them. The two now ask for the reference to `other.ts#Link`, that nothing is declared for it in the importing module, and that every reference names a declaration of the program. The class merge stays refused. All 23 files that name one of the five programs or this refusal were then run: 1306 passed, 0 failed.
- **Censuses:** `71-census-freshness` exit 0 (110/986 extracted), `88-census-generality-fresh` exit 0; the committed files are unchanged. `record-tsir --check`: 430 recordings are what the front end gives.
- **Tests of the task on this tree,** with the panic sweep, the DRT of the cycle and the thrown dictionary of T-P6-430: 580 passed, and the 2 above.
- **With T-P6-430:** a thrown recursive record that holds a `Record<string, number>`, its type in `Shapes.lean`: Lean accepts the new structural encoder there, and the program equals Node (a probe, no row).
- **Steps** 12, 70, 82, 83, 84, 85, the typecheck and the registries, links and CCR checks: exit 0.
- **Not run:** `pnpm check`, a whole package suite (it waits in the queue for the second landing), the DRT mutation run, Stryker.

### 2026-12-28T00:20Z — obj-O1-rev-262 — second review, approved in code
- **The loss is gone.** The two programs of the first review (H: `m.ts` calls `use.ts`, which has `import type` of a recursive type of `m.ts`; K: the type sits in a type of `use.ts`) are accepted whole and equal Node in real Lean. Both were accepted in part on main and refused on the earlier head.
- **Tried besides:** five new programs on such a cycle, on this head and on 70b9315de: a recursive union, generics with a third module, a record of records, a type taken from a constant, a class of errors. Nothing that main accepts is refused here; what is new here (the union, a recursive record given to the other module) equals Node. A recursive interface with a field of a type taken from a constant (`(typeof KINDS)[number]`) stays refused `TSL-E118` in the other module, as on main.
- **Read:** the front end is line for line that of the first review. In the translator a module of `Shapes.lean` comes after those that its types name, and `Shapes.lean` needs no other generated module. The changed assertions of `generic-recursive-interfaces` ask for more than before: the reference itself, and that each reference names an emitted declaration.
- **Mutants:** 7 of this review in `program.ts` and `translation.ts`, all killed. Run: `types-of-a-module-cycle`, `generic-recursive-interfaces`, `cross-module-ref` and the DRT of the cycle, green.
- **Not repeated:** compare-outputs, the censuses, `record-tsir --check` (numbers of obj-O5). **Open before the merge:** the suites of front, translate and cli in the queue, and the gate.

### 2026-12-28T00:33Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the second fixture folder of the front test, the recordings themselves, and the mutation scope, where the new source file goes.

### 2026-12-28T00:33Z · obj-O5 · on main a6dd9e483, before the gate
- **Rebased** over the second landing (T-P6-433, 442, 440, 431, 446): `git range-diff` shows a change only in `spec/README.md` (1.454 now) and in this file.
- **The first run of `gate.mjs` was red and right**, in three places that no targeted run had asked: `packages/tsir/test/spread-calls.test.ts` (`pending.push(...x)` twice in `other-modules.ts`, over lists as long as the program: both walks now go through a growing `Set`. The set is the same, its order is not: where two modules declare equal unions, `knowOtherModules` keeps the last one, so another of the two names can win, as the order of the imports decided before; see the third review. The panic sweep on the new walks: `packages/front/test/support/lower-panic-sweep.ts`, 418 passed, 0 failed), `.plan/mutation-scope.json` (`types/other-modules.ts` is in `front-core`), and `touches`.

### 2026-12-28T00:34Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the test that pins the mutation scope.

### 2026-12-28T00:53Z · obj-O1-rev-262 · third review, e0b24d38a: approved in code
- **Read:** the one change of code since the second review, two walks in `types/other-modules.ts`. Both give the same set. `stayingDeclarations` is only asked for membership.
- **The order is not without effect:** `knowOtherModules` reads `reachedFrom` in its order, and the last module wins in `foreign.unions`. When two modules each give a name to the same recursive union, the order of the imports decides which name a third module uses, and so which of its functions is refused `TSL-E512`. The new walk turns that choice round. This was so before the change too.
- **Tried:** such a program with both import orders, one through a further module, and an instantiation of a generic, on this head, on 1f8c2ddb3 and on main c9be51a34. Main refuses every function that is refused here, and more; every function that was compared equals Node in real Lean (no divergence). So nothing is lost and no value is wrong.
- **Open, not for this gate:** one name for equal unions of two modules, whatever the order of the imports. **Open before the merge:** the suites of front, translate and cli, and the gate.

### 2026-12-28T01:20Z · a4acaf9379d5cf3d7 · landing with T-P6-321 → done
- Approved by a16a6959638695214 (reported by the coordinator); I did not review the code. It stands on T-P6-412, T-P6-421, T-P6-432 and T-P6-321. Conflicts: `spec/README.md` (1.459 now), EL-COMP-008 (1.136 now), the list of the panic sweep (`lower-panic-sweep.ts`, both sides' changes in each row) and the comment of `tests/mutation-scope.test.ts`.
- On the stack: `record-tsir.mjs --check` → 435 recordings fresh. The gate of both tasks comes next.

### 2026-12-28T03:42Z · obj-O6-rev-382 · what the front suite of the gate found
- `refused-enum-member-names.test.ts`: `part-module.ts` imports a type of `part-other.ts`, so it reads the types of that module before its own. A checker panic there leaves open which types stay in that module, and every use in `part-module.ts` of a type declared outside it is refused TSL-E241. That is the containment of EL-COMP-018; no member is admitted. The test says so exactly: with such a panic, `other`, `augA` and `augB` are all TSL-E241, and it is one read of `symbolAt` and `declarationsOf`, and two of `typeAt`.
- `panic-module-state` has `byKey`: a member by a key that can be any string, of a value of two types, the one read of `module-init.ts` that no fixture reached. 195 passed in the two files.

### 2026-12-28T03:50Z · obj-O6-rev-382 · plan amendment (PROTOCOL §6.3)
- `touches`: the test that injects a checker panic while enums are collected. A module now reads the types of the modules it imports, so a panic there refuses the uses in the importing module too.
