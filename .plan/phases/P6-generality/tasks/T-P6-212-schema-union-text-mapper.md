---
id: T-P6-212
title: "The text of an Effect Schema constant types an alias, and a union member that shares its name: a member `A` is extracted with the tag and the fields of `const A = Schema.Struct(…)`"
phase: P6
lane: front
status: done
owner: wf189-impl-T-P6-212
claimed_at: 2026-12-26T11:56Z
size: S
priority: critical-path
depends_on: [T-P6-154, T-P6-206, T-P6-208, T-P6-215, T-P6-237]
human_gate: null
touches:
  - "packages/front/src/types/schema.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/context.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "stryker.config.skip.json"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/fixtures/schema-union-text-mapper/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/checker-string-fidelity/schema.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-414                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-212 — the text mapper of a Schema union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf171-impl-T-P6-154`. Extended 2026-12-26 by `wf180-impl-T-P6-212`: the first reading ("no wrong translation: code that nothing reaches") was wrong, see *Measured*.

## Goal
The type of a Schema constant is the one the checker gives it, at an alias as at a value. No type is read from the text of an initializer.

## Why
Since T-P6-154 `type V = typeof V.Type` is mapped by the members the checker gives the type. `mapSchemaUnionMembers` (`packages/front/src/types/schema.ts`), which reads the members from the initializer's text, is asked only when the checker gives no union of object types. With a trace in it, no TSIR golden, no test over a fixture with a `Schema.Union` and no front `schema*` test calls it (2026-12-25, `packages/front` and `packages/translate`).

### Measured (2026-12-26, `main` 234965b82)
- **A silent wrong type.** `schemaMemberShape` (`types/schema.ts`, asked by `mapDiscriminatedUnion`) reads a union member from the constant of the member's NAME:
  ```ts
  export interface A { readonly n: number }
  export const A = Schema.Struct({ _tag: Schema.Literal("a"), n: Schema.String })
  export interface B { readonly _tag: "b"; readonly s: string }
  export type U = A | B
  ```
  `U` is extracted tagged by `_tag`, its member `A` with the tag `"a"`, which no value of it has, and `n: string`.
- `mapSchemaUnionMembers` is reached: a `Schema.Union` of primitives, literals, one member, nested primitives or with a nil refuses its alias `TSL-E103` while a value of the type maps. Of one struct it declares a union that the value does not have.
- `mapSchemaTypeText` answers other than the checker too: an array is not `readonly`, a field named `toString` is not refused (`TSL-E310` at a value), a program's own object named `Schema` is taken for Effect's.
- `isUnionAliasTarget` reads the text as well, so the variant of a union declared LATER is not found through a generic instance, `Exclude`, `(typeof S)["Type"]` or `typeof o.S.Type`: the field gets a second record (T-P2-77).
- With all three mappers off, no TSIR, outcome or diagnostic code of 529 fixture projects changes, except `union-capability/schema.ts`, whose `import { Schema } from "effect/Schema"` does not type-check.

## Read first
- `mapAliasTargetNode` (`TypeQuery` case) in `packages/front/src/types/naming.ts`, `mapSchemaUnionMembers` in `packages/front/src/types/schema.ts`, `isUnionAliasTarget` in `packages/front/src/types/collect.ts`

## Instructions
1. Look for a type that reaches it: a `Schema.Union` of one member, of primitives, of literals, of nested unions and with transformations. For each, compare its answer with the one the checker path gives the type of a value.
2. The same argument holds for every path of `types/schema.ts`: delete the file, the `TypeQuery` case of `mapAliasTargetNode` (its last lines map any node by its checker type), the second tag scan of `mapDiscriminatedUnion` and `cookQuotedLiteral`.
3. Ask the checker whether an alias names a union of objects (`isUnionAliasTarget`).
4. `lower-panic.test.ts`: move the entries of the tag scan, and drop those of the deleted reads.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/schema-union-text-mapper.test.ts` → exit 0: each form of step 1 at its alias and at a value; the example of *Measured*; the later union through each spelling of its alias
- [x] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of what stays are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The Schema reading of a boundary's input domain.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T06:35Z · wf186-impl-T-P6-212 · todo, not claimed (waits on T-P6-208)
- Did: waited two hours for T-P6-208, which holds `types/{map-type,collect,naming,structural}.ts`; its review of 06:33Z asked for changes in the same functions. The draft is rebased on its commit 75ba6e503: `/home/yopu/.local/state/tslean-drafts/T-P6-212/on-208.patch` (code and tests), `spec-T-P6-212.py <root> <CCR>` (EL-COMP-018 1.14, the Change History and the provenance row), `mutants-T-P6-212.py`, `affected-tests.sh`, `claim.sh`.
- Measured on that tree: `schema-union-text-mapper.test.ts` 16 passed; `lower-panic.test.ts` 150 passed; 25 affected files, 293 tests passed; `pnpm typecheck:packages` exit 0. The qadi census is the one of T-P6-208 alone, so `qadi.json` needs no place in `touches`. Both differ from the committed file by one code (`DecisionLog.ts#presented`, `TSL-E102` to `TSL-E310`); step 71 was red on T-P6-208's commit 4e0f7c838 for it.
- Mutants on that tree: 13 of 14 killed. The survivor, `=== name` to `!== undefined` in `declaresUnion`, is equivalent there: only the alias that declares a union is ever asked for.
- Changed from the first draft: `isObjectUnionTarget` is `declaresUnion`, on the rule of T-P6-208 (the alias that declares the union). New fixture `same-shape.ts`: without it a mutant of that rule survived, because the second pass of T-P6-208 hides the order.
- Open: T-P6-288, filed (the outcome of a constant is told by the spelling `Schema.`).
- Next: when T-P6-208 is done, apply the patch with `git apply --3way`, check whether the fix of its F2 still needs `pendingUnionAliases` (delete `declaresUnion` with it if not), and run the mutants again.

### 2026-12-26T12:31Z · wf189-impl-T-P6-212 · in-progress → review
- Did: applied the draft on what T-P6-208 merged. `types/schema.ts`, the `TypeQuery` case of `mapAliasTargetNode` and `cookQuotedLiteral` are deleted. `discriminantOf` (`types/map-type.ts`) replaces `discriminantCandidates` and `memberTags`: one scan gives the tag field and the tag of each member, and both `chooseVariants` and `mapDiscriminatedUnion` read it. `mapDiscriminatedUnion` has no loop over candidates any more: a refused field already refused the union, so the second candidate was never tried. `chosenVariants` (`types/context.ts`) keeps the records only. EL-COMP-018 1.14, CCR-EL-414.
- Not needed from the draft: `declaresUnion` and the change of `types/collect.ts` (instruction 3). T-P6-208 deleted `isUnionAliasTarget`: a union alias is known by its members there. The rows of `order.ts` and `same-shape.ts` stay as its guard.
- Red before: `schema-union-text-mapper.test.ts` with `packages/front/src` of `main`: 5 failed, 11 passed (the 11 are the tag order, the inexact tag and the later unions, which `main` already has right).
- Acceptance:
  - `npx vitest run packages/front/test/schema-union-text-mapper.test.ts` → exit 0, 16 passed
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Affected tests: 45 files, 805 passed, exit 0 (the front and translate files of the draft's list, `types-detached`, `type-map-checkpoint`, `cli/test/{pipeline,scale-bound}`, `tests/mutation-scope`, every `*guard*`). After the last rebase: 6 files, 221 passed. `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0.
- Gates, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-212`; `gen-corpus-lean --check` (158 files); `gen-loop-examples --check`; `check-registries`, `check-links`, `check-ccr`; steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh. The static steps of §9.2 rule 3: exit 3, its pass. The censuses, both generators' first run and the 45 files ran before the rebase over T-P6-235; the goldens, the corpus, the typecheck and the 6 files after it.
- Tree: base bc577be50, code at 436a99c23
- Baseline-only: no full check run (§9.2)
- Probes: 15 mutants, all killed (test in brackets; `new` = `schema-union-text-mapper.test.ts`):
  - first tag by name, conventional names ignored → `new`, "`_tag`, `kind` and `type` before the other names"
  - last of the other names → the same row
  - only conventional names → the same row, and the field of `OfExclude`
  - the tag kept as a field → `new`, 8 rows
  - the tag of the first member for all → `new`, 8 rows
  - inexact tag under any name; under none → `new`, "a literal the checker cannot give exactly"
  - a field's refusal overwritten by the inherited-field check; ignored → `synthesized-names`/`types`, "a checker-path named union refused after reserving a variant name releases it on rollback"
  - no rollback of a refused union → `types-detached` (e)
  - every member of a declared union at the record of the first tag → `result-annotated-variant`, "members that name each other"
  - no record chosen → `new`, the three members of `same-shape.ts`
  - a property that is a tag in only some members qualifies → `new`, 13 rows
  - `certain` removed at the properties of the scan, and of the fields → `lower-panic`, the named kills
- Panic register: `types.ts:1238` (the type of a member's field) is no kill since T-P6-208: a miss refuses the union `TSL-E116`. With the wrap removed no fault was accepted (`PANIC_STATIC=0`, 143 passed, 7 skipped). Its entry is a `proof` now and its named kill is gone.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. `touches` amended on `main` before the edits: `types/context.ts`, `.plan/mutation-scope.json`, `tests/mutation-scope.test.ts`, `stryker.config.skip.json`. `.plan/mutation-scope.json` and the skip list name a deleted file and a moved line; the draft had missed both. 2. `types/collect.ts` is in `touches` and not edited.
- Open: T-P6-288 (the outcome of a constant is told by the spelling `Schema.`).
- Next: review.

### 2026-12-26T13:44Z · wf189-rev-T-P6-212 · review → done
- Verdict: approved, merged on the pre-merge gate of §9.2.
- Did: read the diff against the deliverables; no tracker edit; every path is inside `touches` on `main`. One reviewer row, below. Two rebases with one conflict each, in `spec/README.md` (append-only): the entry of this task is revision 1.415 now.
- Acceptance, re-run by the reviewer:
  - `npx vitest run packages/front/test/schema-union-text-mapper.test.ts` → exit 0, 17 passed (16 and the reviewer row)
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0 (in one run with `union-capability` and `checker-string-fidelity`: 172 passed)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Pre-merge gate, on the first rebase (base f1367b03c): `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 249 files, 11004 passed, a fresh run; steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh → exit 0; `gen-corpus-lean --check`, `gen-loop-examples --check`, `check-front-hygiene`, `check-plan` → exit 0; every `*guard*` test → 267 passed; the eight pinned files of the wave's prompt → 312 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0; `cli/test/{scale-bound,pipeline}` with the three Schema files of `packages/translate` → 74 passed.
- After the second rebase (`main` moved by T-P6-281: drt, smt, cli replay; nothing `packages/front` reads): typecheck, goldens, the spec checks, `--touches-diff` → exit 0; the static steps of §9.2 rule 3 → exit 3, their pass; the task's test, `vitest-projects`, `mutation-scope` and the three test files of T-P6-281 it could meet → exit 0.
- Tree: base 2867e5683, code at eb8113404
- Baseline-only: no full check run (§9.2)
- Probes: 19 mutants of `map-type.ts`, none from the implementer's list by copy. 17 killed, one of them only by the reviewer row. Killed: the optional, mixed-kind and repeated-value tests of `discriminantOf`; its sort; the order of the conventional names; the tags of another qualifying name; the choice of T-P6-208 ignored; the inexact-tag refusal; the failures of the message; the number reason; a symbol-keyed member; the inherited-field refusal; the sites of the members; the fields of a data class; `noteClassMembers`; the id at the early choice. Killed by the new row: a field whose name is inexact is left out in place of a refusal.
  - 2 survivors, both on lines `main` already has: the pre-registration of a declared union's id (redundant since T-P6-208, `chooseVariants` sets it), and the rollback after `registerVariantRecords` refuses. Neither can accept a wrong program by itself: the first sets the same id twice, the second follows a refusal.
- Reviewer row: `schema-union-text-mapper.test.ts`, "a field whose name the checker cannot give exactly refuses the union, and is never left out of the variant" (fixture `tags.ts`, `InexactName`).
- Public-interface probe, `main` against the branch: 7 unions, 6 `typeof` aliases, a Schema class and a recursive Schema. The one difference is a type alias `A1` beside a constant `A1`: `main` gives its member the tag "a" and `n: string`, the branch the fields of the type. An own type or an imported one, `.Encoded`, optional or non-literal `_tag`, and nested unions are the same on both.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 accepted (the scope and skip lists name the deleted file and the moved line). 2 accepted: reproduced, `lower-panic.test.ts` with `PANIC_STATIC=0` and the `certain` of the field read removed → 141 passed, 7 skipped, no violation. 3 accepted (T-P6-208 deleted `isUnionAliasTarget`).
- Open: T-P6-288, as filed.
