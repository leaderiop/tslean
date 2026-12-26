---
id: T-P6-208
title: "A function whose result is annotated with a type alias that is a variant of a union gets another record than the variant, and a return of its call as the union is rejected by Lean"
phase: P6
lane: front
status: done
owner: wf189-impl-T-P6-208
claimed_at: 2026-12-26T04:08Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/context.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/fixtures/result-annotated-variant/**"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/fixtures/result-annotated-variant/**"
  - "packages/front/test/effect-type-alias.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/effect-type-alias/input.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-404                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-208 — the result of a function is not the variant its annotation names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf172-impl-T-P6-203: found by the probe of that task, in plain code with no type predicate. Loud: the whole module fails in Lean.

## Goal
One TypeScript type has one TSIR record, whether it is read at a parameter, a result, a call or a constant.

## Why
```ts
type UA = { readonly k: "a"; readonly n: number }
type UU = UA | { readonly k: "b"; readonly s: string }
function make(n: number): UA { return { k: "a", n } }
export function asUnion(n: number): UU { return make(n) }
export const a = make(1)
```
The result of `make` is recorded as a structural record that holds the tag (`RecordKN-4abc3ffd2811`), while the calls of `make`, the constant `a` and a parameter annotated `UA` are the variant's record (`UUA`, without the tag). The flow sites compare the type of the call with the target and convert nothing, so Lean gets a `RecordKN` where a `UUA` is wanted: "Application type mismatch" in `asUnion` and in `a`. With `interface UA` in place of the alias every type is the same record and both elaborate.

The same reading types a cast (added 2026-12-25 by wf182-impl-T-P6-223, from its probes): `x as UA` is the structural record that holds the tag, whatever `x` is, a true `UA` included. `Array.of(a as UA)[0]?.k` passes that record to an external declared to give back the variant's: "don't know how to synthesize implicit argument", and the module is lost. `Effect.succeed(a as UA)` is refused (`TSL-E500`, the channel is the variant's record).

## Read first
- `packages/front/src/lower/module.ts`: how the result of a function is typed, beside its parameters
- `packages/front/src/types/map-type.ts`, `collect.ts`: when a member of a union becomes a variant's record, and what a type mapped before that gets

## Instructions
1. Record it red: the two declarations above, a method, a lambda, a cast (`a as UA`) given to an external call and to `Effect.succeed`, a result inside an array, an option and a `Promise`; each with the union declared before and after its use.
2. Find why a result is typed apart from a parameter, and make both one reading. Do not add a conversion that hides two records of one type.
3. The TSIR of the corpus may change: list every golden that does, with the reason.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The reference run of a constant (T-P6-203).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:24Z · wf180-impl-T-P6-208 · claimed → in-progress → review
- State of main at the claim: both examples of the Why still failed, after T-P6-154 and T-P6-206.
- Cause: `mapAliasTargetNode` registered the record of an alias's type literal by itself, without the identity rule that a value of the type goes through. The same second record came from every type read before its declaration was mapped: a member while its union waits or is being mapped, and an object with the fields of a variant or an interface.
- Did, in `packages/front/src/types/`:
  - `naming.ts`: an alias's type literal is read as its values are. A literal with a member that is no property, or with a computed name, is left to its uses, as before.
  - `map-type.ts`: `declaredVariantOf`. The unions the module declares, in source order, decide the variant of a member. A named union chooses the records of its variants before its fields map.
  - `structural.ts`, `context.ts`, `collect.ts`: a record that its fields alone decided is asked again once everything is mapped (`unsettledRecords`), and the collection runs again with the answer. This replaces the trial mapping of T-P2-77 (`pendingVariantRecordOf`, `onDemandTrial`), which is deleted.
  - EL-COMP-018 1.13, CCR-EL-404.
- Newly admitted: a member of a declared union that names itself (`type A = { k: "a"; next?: A }`), which was `TSL-E118`.
- Acceptance:
  - `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → exit 0, 12 passed. With `packages/front/src` of main: 10 of the 10 rows written then failed. The two rows added later (a data class; a panic) were not run on main.
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical. No golden changes.
  - `pnpm check`: deferred to the sentinel (§9.2); not run.
- Gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-208` (33 paths); `gen-loop-examples.mjs --check`; `check-registries`, `check-links`, `check-ccr`; steps 71-tsir-determinism, 72, 73, 85. Step 88 (generality census) passed before the last source edits, and was not repeated.
- Step 71-census-freshness failed once: a declaration of `DecisionLog.ts` moved from `TSL-E102` to `TSL-E310`, because the accessor check had moved ahead of the fields. The check is back in field order. After that, `tsl-census.mjs --out` gave a file byte-identical to the committed `qadi.json`; the step itself was not run again.
- Tests on the rebased tree: 58 files (those that read a changed fixture, and the front files on types, unions, aliases, generics, recursion, classes) → 777 passed, 1 failed: the panic register lists the line of the `TSL-E310` refusal, which I had reworded. The line is restored; the four `lower-panic*` files, `effect-type-alias` and both task tests then passed, 458. The other files were not repeated after that edit, which changes no behaviour. Before the last simplification, 86 front files with inline sources: 3786 passed, 1 failed, an expectation of the new test that was wrong and is corrected.
- Every fixture project of the repository, extracted with main and with the branch (TSIR, outcomes, findings, reliances): 564 projects, 503 of them well-typed. 15 well-typed ones differ, only by the second record that is gone, or by the order of the declarations; no outcome or code changes. Of the 61 ill-typed ones, compared through `extractProgram`, 2 differ in TSIR and none in an outcome.
- Existing tests changed: the last row of `effect-type-alias.test.ts` pinned the second record of such an alias (T-P6-237), and now pins the variant. `lower-panic.test.ts` loses the entry `types.ts:882`, whose read is deleted; in its sweep list `nodeText` moves from `checker-string-fidelity` to `types`, the first target that reaches the read now.
- Baseline-only: not measured (no full check, §9.2).
- Mutants: 21, 20 killed. By `result-annotated-variant` (front): no declared variant; a waiting union not mapped first; an unclaimable union asked; the claim of a member not noted; the last union in place of the first; the records chosen but not told; a derived union not waiting; nothing settled; no interface settles; an instance settled at an interface; settled records kept after a panic; the accessor of a variant, and of a record, not refused; a literal with other members read; the record chosen twice; a data class not noted; a variant never settles; instances not collected; the alias literal with its own record. By `types-detached`: the unions asked before the collection. Survivor, equivalent: `namedInstanceRecord` answers nothing for a settled instance, and the structural record in its place is settled one pass later. A first run of the list was void, as its base was red; the list was run again with a control.
- Regenerated artifacts: unchanged. Hubs: none held.
- Flakes: one run of front tests hit its time limit at a load of 120 to 170, with 5 files red (`merged-enum-refused-part`, `named-default-export-class`, `field-named-union`, `class-member-kinds`, `class-type-positions`). The five were run again on the final tree: exit 0, 117 passed, load 52.
- Deviations: the claim replaced `lower/module.ts`, which decides nothing here, by the type mapper's files.
- Open: T-P6-279 (a member of a union no alias declares, or an imported one) and T-P6-280 (an intersection as a member of a union), filed.
- Next: the reviewer runs the pre-merge gate of §9.2, step 71-census-freshness included.
- Tree: b76a57ec4f08350aec63757f71c310e81015d10f before this entry; base 48038c8f40437386c3e0039dd95ac1a074bbec57.

### 2026-12-26T06:33Z · wf180-rev-T-P6-208 · review → in-progress (changes requested)
- Base: main 48038c8f4, unmoved. Tracker diff empty; `check-plan.mjs`, `--touches-diff`, `check-front-hygiene.mjs`, `pnpm typecheck:packages`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`: exit 0 each. Both task tests: exit 0, 12 passed. `effect-type-alias` and `vitest-projects`: exit 0. The pre-merge gate of §9.2 was not run.
- Probe: 960 random modules (aliases, interfaces, unions, inline literals, a generic interface), each in 3 orders of the non-union declarations with the unions kept in order, extracted with main and with the branch. Parameter and result of `f(x: T): T` at two records: main 1365, branch 4. Functions extracted: 4205 gained, 10 lost. The approach is right; two defects of the on-demand mapping in `declaredVariantOf` remain, both dependent on the declaration order that EL-COMP-018 1.13 says does not count.
- Findings:
  - [x] **F1, regression: a union reached by its own name while it is pending is mapped twice, and values of a member are at a record that is no variant of it.**
    ```ts
    type Forest = { readonly trees: readonly Tree[] }
    type Leaf = { readonly k: "leaf"; readonly n: number }
    type Fork = { readonly k: "fork"; readonly left: Leaf }
    type Tree = Fork | Leaf
    export function leaf(n: number): Leaf { return { k: "leaf", n } }
    export function asTree(n: number): Tree { return leaf(n) }
    ```
    `leaf` is at `TreeLeaf-fd4bf91a241d`, `Tree` has the variant `TreeLeaf`, five records exist for the union, and `asTree` is refused by the translator: `TSL-E512 … TreeLeaf-fd4bf91a241d → Tree has no conversion`. It is the shape of the task's own example with a list of the union declared first. Cause: `Forest` maps `Tree` through `mapType`, not through its pending step, so `Tree` is in flight and still in `pendingUnionAliases`; its field `left` then runs the pending step. In the probe, 32 of the 960 modules have such a hashed variant, and none on main. Trying the pending step only when `ids` has no such union removes it in this example; check that this also holds after a refusal or a rollback.
  - [x] **F2, regression: a union is refused because a member of it is met inside an object that a later member holds.**
    ```ts
    type Node1 = { readonly kids: readonly Leaf[]; readonly label: string }
    type Tree = Leaf | Branch
    type Branch = { readonly k: "b"; readonly node: Node1 }
    type Leaf = { readonly k: "l"; readonly n: number }
    export function leaf(x: Leaf): Leaf { return x }
    ```
    Nothing here is recursive. The branch refuses `Tree` with `TSL-E118`; main admits it, and so does the branch with `Tree` declared before `Node1`. Cause: `Node1` is in flight when `Leaf` maps `Tree` on demand, and `Branch` meets `Node1` again. When a function then names `Tree`, the use maps the refused union after all, and the defect of this task is back: `leaf` is `TreeL -> RecordKN-…`. The same with an inline literal (`{ head: { first: Leaf } }`), and between two unions (`Move` holds `{ step: Step }`, `Action = Move | …`, `Plan = Step | Move | …`: `Plan` is `TSL-E118`). The 4 records left in the probe have this cause.
    Direction: the records of a declared union's variants depend on its name and its tags alone, so they can be chosen for every declared union before any field maps; a member in flight then needs the record's name, not the mapping of its union. A union that is refused in the end must have no variants, by the rerun that `unclaimableUnions` has already. An alias refused in the collection and admitted at a later use must not be possible for a member's record.
  - [x] **F3: rows for F1 and F2**, front (the records) and Node-vs-Lean, each in both orders, and a check over several orders that the parameter and the result of `f(x: T): T` are one record, and that it is a variant of the first declared union with that member. The 12 rows of today pass with both defects.
  - [x] **F4: the comment of `declaredVariantOf` and EL-COMP-018 1.13** ("The declarations decide it, not their order") are true only once F1 and F2 are fixed.
  - [x] To check after the fix, not caused by this task (main has it too): `type A1 = { v0: number; n1: Box<U0> }` with `U0` refused (`TSL-E109`, a map that holds it) leaves a reference to a `Box` instance that is not declared (seed 1, module 24). File a task if it stays.
- Probe scripts and inputs, in the worktree (gitignored): `.tmp/rev208/fuzz.mjs <seed> <modules>` (with `REPO=$PWD V=1`), `one.mjs <dir>`, `shrink.mjs <file>`, and the examples in `a/`, `c/`, `d/`.
- Deviations claimed (touches, the pins of T-P6-237 and of the panic register): accepted.
- Mutations by the reviewer: none, as the findings above decide; the next review runs them.
- Baseline-only: not measured.

### 2026-12-26T10:55Z · wf189-impl-T-P6-208 · in-progress → review
- Taken over from wf180-impl (its wave ended with the reboot; plan commit 062725ece). It had written the fix, the rows, the spec text and the census before that, without a handoff. This session read them, checked them again, and added three rows and one reworded comment.
- F1 and F2: `declaredVariantOf` maps nothing on demand any more, and the pending step (`pendingUnionAliases`) is gone. `chooseVariants` (`map-type.ts`) chooses the name of every declared union and the records of its variants before any alias or interface maps. They depend on the alias and its tags alone, so a member in flight needs only the record's name. A union the collection refuses leaves `ids`, and its refusal is kept (`refusedUnions`): a later use is refused with the same cause and never mapped again. If a member had been read as its variant, the collection runs again without that union.
- F3: `ORDERS` in the front test has 15 sets of declarations, each extracted in every order that keeps the order of the unions (252 modules). It checks that parameter and result of `f(x: T): T` are one record, the expected one, and that no reference lacks its declaration. Node-vs-Lean: `holders-first.ts` and `holders-last.ts`. Added in this session: a nil alias before its union, a variant whose name a refused union had taken, tags of two kinds.
- F4: the comment and EL-COMP-018 1.13 state the rule as it is now.
- F5: gone, so no task is filed. An instance that refers to a refused declaration is dropped with it; the row "an instantiation that holds a refused union" covers it.
- Probe `.tmp/rev208/fuzz.mjs`, seeds 1 to 16, 960 modules in 3 orders each, main and branch:
  - parameter and result at two records: main 1324, branch 0. A reference without its declaration: main 42 files (14 modules), branch 0.
  - Functions extracted: 4425 gained, 73 lost. The 73 are in 13 modules, and in each of them main emitted a `Box` instance that refers to a declaration it does not have.
  - 7 modules (main 102) still differ between orders. Each refuses the same declarations in every order, and only the code differs: a union with two causes of refusal reports the one met first (`TSL-E118` or `TSL-E103`).
  - The reviewer's examples in `a/`, `c/`, `d/`: nothing refused.
- Acceptance:
  - `npx vitest run packages/front/test/result-annotated-variant.test.ts packages/translate/test/result-annotated-variant.test.ts` → passed, inside the 71-file run below.
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0.
  - `pnpm check`: deferred to the sentinel (§9.2); not run.
- Gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-208`; `gen-loop-examples.mjs --check`; `check-registries`, `check-links`, `check-ccr`; steps 71-census-freshness, 71-tsir-determinism, 72, 73, 85, 88-census-generality-fresh. After them only the comment and the rows changed; typecheck, hygiene, goldens and `check-ccr` were run again.
- Tests, exit 0 each: 82 front files (types, unions, aliases, records, classes, interfaces, generics, schemas, enums, panics, recursion, guards), 1852 passed, before the three rows were added; 71 files of translate, front and tests/ (`mutation-expr-s*` and the translate guards included), 737 passed, with them; `scale-bound` and `pipeline` of the CLI, 70 passed. No failure, no flake.
- Regenerated artifact: `.reports/tsl/census/generality/**`. `ZodErrorMap` of zod is refused for the cause its alias is refused for.
- Pin changed: `mixedResult` in `effect-type-alias.test.ts`, `TSL-E102` → `TSL-E401`: a use of a refused union gives the union's own cause.
- Mutants of the new rule: 31, 24 killed (one of them only by a row added in this session), 7 survive:
  - an alias that adds a nil also chooses variants: equivalent, the collection finds it is no declaration and runs again without it;
  - the identity refusal skipped: not reachable, the alias has its own id from the same function, and the other case is a digest collision;
  - the chosen tag field not used: equivalent, both scans try the same candidates in the same order, unless a schema member hides an earlier one; no such case was found;
  - tags of two kinds: equivalent, the union is refused with the same message by the candidates' own check (the row stays);
  - the tag of a schema member that its property table hides: the fallback of T-P1-17, moved here unchanged. Neither the goldens nor the schema tests in front, translate and tests/ reach it. Not proved unreachable;
  - no type for a property (`TSL-E116`), and no type for a member's node: only if the checker gives no type for a symbol or a node it has just listed. By reading, not by a test.
- Hubs: none held. Baseline-only: not measured.
- Next: the reviewer runs the pre-merge gate of §9.2, the whole suites of front and translate included.

### 2026-12-26T11:55Z · wf189-rev-T-P6-208 · review → done (approved, merged under §9.2)
- Diff: inside `touches` of main (`--touches-diff` exit 0), tracker diff empty. F1 to F5 are closed: nothing is mapped on demand any more. Deviations accepted: the census change is one alias of zod with the cause of its alias; the pin `TSL-E401` is the union's own cause.
- Acceptance, re-run: both task tests exit 0, 15 passed; `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` exit 0. `pnpm check`: deferred to the sentinel (§9.2), not run.
- Random probe with other seeds (101 to 106, 360 modules, 3 orders each): parameter and result at two records main 587, branch 0; references without a declaration main 18 files, branch 0; functions gained 1482, lost 28, every one of them in a module where main emitted such a reference. A second generator (480 modules: equal shapes, `a` and `A`, nil aliases, `Exclude`, aliases of aliases): 0 and 0. In the few modules that differ by order, only the refusal code differs, or one record nothing refers to.
- Hand-written module, run in Lean on main and on the branch (chains of aliases, `Readonly`, `Pick`, a generic alias, boolean tags, a member that names itself, `satisfies`, a callback, a second module that imports the member): main has the type mismatch of this task and five `TSL-E118`; the branch refuses nothing and elaborates.
- Mutants by the reviewer: 22, 20 killed by `result-annotated-variant` or `effect-type-alias` (one by the time limit: a settled record not read makes the collection repeat for ever). Survivors, both on the implementer's list and equivalent: an alias that adds a nil also chooses variants; no type for a member's node.
- Pre-merge gate: `packages/front` 10788 passed (record c978a1ee8646b80a), run before T-P6-254, T-P6-227 and T-P6-294 merged. `packages/translate` 4497 passed (record 23eeb990fbabeb87), run after the first two. After T-P6-227: the front files that import the translator, 1445 passed. After T-P6-294 (front ownership): 111 files on ownership, builders, unions, variants and aliases, both task tests and the guards included, 4811 passed.
- On the last code tree, exit 0: typecheck, front hygiene, goldens, corpus and loop `--check`, `check-registries`, `check-links`, `check-ccr`; the static steps of §9.2 rule 3 with 71-census-freshness and 88 (exit 3, their pass; 13-idiom-freeze ran on the tree before). Before T-P6-294: steps 71-tsir-determinism, 72, 73; the listed guard files, 312 passed; the digest test; `scale-bound` and `pipeline`, 70 passed.
- R4: the generality census is unchanged after the rebase (step 88). `spec/README.md`: both entries kept, revision 1.411.
- Baseline-only: not measured (no full check, §9.2). No failing test, no flake.
