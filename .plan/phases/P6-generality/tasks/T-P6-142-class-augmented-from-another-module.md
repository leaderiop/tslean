---
id: T-P6-142
title: "A field that a module augmentation adds to a class is read or passed on without a refusal"
phase: P6
lane: front
status: done
owner: wf148-impl-T-P6-142
claimed_at: 2026-12-24T22:04Z
size: S
priority: normal
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/test/fixtures/panic-classes/augmented.ts"
  - "packages/front/test/fixtures/panic-classes/tsconfig.json"
  - "packages/front/test/augmented-class.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-142 — a class augmented from another module

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-120`; the rule of T-P6-120 does not reach this case.

## Goal
No function is `extracted` over an instance of a class whose type has a field, added by `declare module "./a.ts" { interface C { … } }`, that the class's record does not hold.

## Why
TypeScript accepts:

```ts
// a.ts
export class C { readonly n: number = 1 }
// b.ts
import { C } from "./a.ts"
declare module "./a.ts" { interface C { readonly inner: number } }
export interface I { readonly inner: number }
export const element = (c: C): boolean => c["inner"] === undefined
export const widened = (c: C): I => c
export const made = (): I => new C()
```

The record of `C` is the class's own, `{ n }`, so `C.constructor` is `extracted` and rightly builds it. The other three are `extracted` too. Measured on the branch of T-P6-120 (base `ca0c0a0ad`):

- `c["inner"]`, also with a `const` key, becomes an array index read of a record; the Lean does not compile (type mismatch). Without the augmentation such a key is refused `TSL-E214`.
- `C` into a record that requires `inner` (a returned or passed value, an array of `C`, `Pick<C, "inner">`): `extracted`; the translator refuses each (`TSL-E512`, no conversion).
- `new C()` into a record where `inner` is optional or may be `undefined`: Lean holds `none`, which is what the instance holds.
- Refused already: `c.inner`, `c?.inner`, `this.inner`, a destructuring, `"inner" in c`, a spread, `Object.keys(c)`, and a parameter `c: C` into a record where `inner` is optional.

No silent wrong result was found: the translator or the Lean compiler stops each case, after the front end counted it as extracted.

## Read first
- `refusedMergedRecord` and `lowerClassConstructor` in `packages/front/src/lower/module.ts`; `recordElementKey` in `packages/front/src/lower/expr.ts`; T-P6-96 (the same for functions), T-P6-120

## Instructions
1. Prefer one rule at the class: refuse the class with its members when the checker's instance type has a property that is in neither the class body nor its base. Two script files that declare the class and the interface are the same case.
2. If the class must stay, refuse each position of *Why* instead, and amend `touches` (`lower/expr.ts`, `ownership/exact.ts`).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, red before the fix: the program above, a script-file merge, and an augmentation that adds nothing (extracted)
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- A class merged with an interface of its own file (T-P6-106, T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T22:51Z · wf148-impl-T-P6-142 · in-progress → review
- Did: one rule at the class (Instruction 1), in `recordClassShape` (`packages/front/src/types/classes.ts`), the predicate that the class lowering, the type collection, importers and `new` all read. A class whose instance type has a property, an index signature or a call signature that no class body declares is refused `TSL-E121` at the class; its uses are refused `TSL-E107` (a type position) or `TSL-E205` (`new`). `addedMember` asks the checker only when the class has another declaration or its base is merged in its own file. A class merged in its own file is skipped: its record is that of the whole type (T-P6-106, T-P6-120). `lower/module.ts`: one comment.
- Found and covered, beyond *Why*: an added index signature was `extracted` too (`c["foo"]`); an added call signature stopped the whole extraction (`ts-lean internal error: call of local l:c, which is not a function value`); a class that extends a class merged in its own file has a record without the interface's member, and is refused by the same rule.
- Measured, unchanged: an error class (`class C extends Error {}`) that is augmented keeps its row; every use tried (a widening, a read, a throw) was refused already.
- Acceptance:
  - `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, 20 passed. Red before the fix: with `packages/front/src` of `main`, 12 of the refusal rows then written failed; the two rows on merged bases further up were added later and were not run against `main`.
  - Mutants, 16 applied, 16 killed. By `augmented-class.test.ts`: rule off → "a field"; own-merge skip removed → "the merged base of a base"; own merge always true / any interface / any statement of the name → "a field", "the merged base of a base", "a field"; `mergedBase` ignored / its guard inverted → "the merged base of a base"; declaration count never asks → "a field"; `merged` dropped on a derived class → "a derived class merged in its own file"; `merged` dropped on a base → "the merged base of a base"; index signature → "an index signature"; call signature → "a call signature"; property → "a field"; `inClass` inverted → "a field"; `some` → `every` → "its own field again". By `lower-panic.test.ts` "the sweep's list": declaration count always asks (it changes cost, not an outcome).
  - `npx vitest run packages/front` → not run: the reviewer's (§9.2). `pnpm check` → deferred to the sentinel (§9.2).
- Gates on the tree rebased onto `main` e6e8e9121, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; 30 test files (the class, merge, overload and panic-sweep files of front, 2 of translate, 3 of `tests/`), 1495 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-142`.
- Deviations:
  - `touches` amended on `main`: `types/classes.ts`, `fixtures/panic-classes/augmented.ts`, `fixtures/panic-classes/tsconfig.json`.
  - A §6.3 slip, undone: the amendment for `packages/front/test/support/lower-panic-sweep.ts` was refused (T-P6-139 holds it), and my script edited the file in this worktree all the same. The edit was reverted uncommitted, and no result above was measured with it. The rule now makes no new read on the fixtures of that list, so the file needs no change.
  - The exhaustive panic run (`PANIC_SAMPLES=100000`), which the sweep's header asks for when a fixture of the sweep changes, was not run: it covers `panic` and `panic-packages`, and this change is to `panic-classes`.
- Hubs: none held. Open: none.

### 2026-12-24T22:55Z · wf148-rev-T-P6-142 · review → in-progress (changes requested)
- Findings:
  - [ ] **F1 (defect, breaks the Goal).** `addedMember` accepts a member declared in *any* class (`inClass`: the parent is a `ClassDeclaration`), not in the class or one it extends. An interface may extend a class, so with `class X { readonly inner: number = 2 }` in `b.ts` and `declare module "./a.ts" { interface C extends X {} }`, `C` is `extracted`, and so are `element` (`c["inner"]`), `widened` and `made` of *Why*. The same with `declare class X` (`element` extracted), with `interface C extends X {}` in another script file (`element` extracted), and with a base merged in its own file (`interface C extends X {}`, `class D extends C {}`: `D` and `c["inner"]` over `D` extracted). Judge the member against the class itself, not against the kind of its parent. A trial that compared the property's name with the keys of the shape (own fields, methods, getters and the base's) refused all four and kept the 20 rows green; if names are compared, check a key whose checker name differs from its `staticPropertyKey` (a leading `__`, a leading U+FEFF) under an augmentation that adds nothing. Comparing the declaring class with the class chain avoids that question.
  - [ ] **F2 (rows).** Add a refusal row for each of the four programs of F1, and two rows that stay extracted: the added interface extends a class that declares only a field `C` has (`class X { readonly n: number = 2 }`), and one that extends the class's own base (`interface D extends C {}` for `class D extends C`). A mutant that puts back "declared in any class" must be killed.
  - [ ] **F3 (non-deterministic text).** For `interface C { [Symbol.iterator](): Iterator<number> }` the message reads `has the member __@iterator@2`. That number is the checker's allocation order and differs between runs; `symbolKeyOf` (`types/naming.ts`) states that a checker name never reaches a message. Name the member by `symbolKeyOf` (e.g. `[Symbol.iterator]`), with a row that pins the text.
- Re-run on 514a6756f: `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, 20 passed; `lower-panic.test.ts` and the two `merged-class-*` files → 184 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-142` → exit 0; tracker diff empty.
- Independent mutants of `types/classes.ts`: 7 applied, 6 killed by `augmented-class.test.ts`; the survivor (`name !== undefined` dropped in `mergesWithOwnFile`) is equivalent, since an interface always has a name.
- Not run: `npx vitest run packages/front` and the check-steps (the pre-merge gate comes after a green review).
- Deviations judged: the `touches` amendments are on `main` and the diff is inside them; `lower-panic-sweep.ts` is unchanged on the branch; the exhaustive panic run is not needed for `panic-classes`.
- Checked, no change asked: a namespace, a construct signature, a compatible overload called on an instance, and an augmented error class are refused at their uses as before.

### 2026-12-24T23:16Z · wf148-impl-T-P6-142 · in-progress → review
- Did:
  - [x] **F1.** `RecordClassShape` holds `chain`: the declaration of the class and those of the classes it extends. `addedMember` accepts a property only when one of its declarations is in a body of `chain`. No names are compared, so a key the checker spells another way is no case of its own; a row with the keys `__n` and U+FEFF `k` under an empty augmentation pins that.
  - [x] **F2.** Four refusal rows, one per program of F1, and the two rows that stay extracted; also a third that stays extracted (`interface D extends X {}` where `X` declares only a field of `D`'s base).
  - [x] **F3.** The message reads ``the member keyed by the symbol `iterator` `` (`symbolKeyOf`, the wording of `symbolKeyRefusal`); a row pins it. Same defect found and fixed for a private name of a class the added interface extends (the checker's `__#<symbol id>@#inner`): the message reads `the member #inner`, with a row. A row pins that a computed key is named by its value.
- Rebased onto `main` db14dcb31. `main` has since moved (T-P6-159 merged, files of `packages/translate` only, and plan commits); not rebased again.
- Acceptance: `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, 31 passed. `npx vitest run packages/front` → not run: the reviewer's (§9.2). `pnpm check` → deferred to the sentinel (§9.2).
- Mutants of the new code, 7 applied, 7 killed by `augmented-class.test.ts`: "declared in any class" put back → the four F1 rows and the private-name row; `chain` without the bases → "the merged base of a base", "an interface that extends the base of the class"; `chain` without the class → "a field"; `inChain` inverted → "a field"; symbol key ignored → "a member keyed by a symbol"; symbol key always → "a field"; private-name text kept as the checker's → "a private name of a class the added interface extends".
- Gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-142`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh.
- Tests of the affected files: the class and merge files of front, two class files of translate and two of `tests/` → exit 0, 591 passed; `lower-panic*.test.ts` and `internal-error-sweep.test.ts` → exit 0, 539 passed. After the second run one redundant lookahead was removed from the regular expression of the private-name text; the first run, the mutants and the gates are on the final code, the panic sweep was not repeated (the checker reads are the same).
- A first version read the member's declaration to name it and failed two tests of `lower-panic.test.ts` (an uncovered and an unwrapped read); the name now comes from the checker's name alone.
- Deviations: none. `touches` unchanged. Hubs: none held. Open: none.

### 2026-12-24T23:46Z · wf148-rev-T-P6-142 · review → done
- Verdict: approved. The diff is inside `touches` on `main`, no tracker is edited, F1, F2 and F3 are fixed, and no deviation is open.
- F1 to F3 re-checked: `npx vitest run packages/front/test/augmented-class.test.ts` → exit 0, 31 passed (32 with the row below).
- Row added by the reviewer (§9.2 rule 2): `chain` without the body of a derived class survived; "an augmented derived class with a field of its own, its base in another module" kills it.
- Independent mutants of `types/classes.ts`: 11 applied, 11 killed by `augmented-class.test.ts` (one only after the row above): any class accepted; `chain` without the bases, without the derived class, cut to one base; `mergedBase` ignored; own-merge skip removed; `some` → `every`; private-name text and symbol key as the checker's; `merged` dropped on a derived class; any statement of the name counted as an own merge.
- 15 throwaway programs. Refused as they should be: a base in another file whose derived class is augmented, an interface that extends a `Pick`, a `Record` or a subclass, a base field declared again with a narrower type, a static of the added name, an import through a re-export, a `__` key. Extracted, rightly: an empty augmentation of a derived class, a merged base that adds nothing, a mapped type with a key of the base, a merged namespace of types.
- Seen, no change asked: a quoted key that itself starts like the checker's private name (`"__#1@a b"`) is refused, with the prefix missing from the text of the message.
- Pre-merge gate (§9.2) on the tree rebased onto 711d9edaa: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10087 passed, 223 files (record 3ca1a41d4126b4d6); the 8 extra files the wave prompt names → exit 0, 312 passed.
- `main` moved (T-P6-109, front): rebased, then the class files, `lower-panic*`, `internal-error-sweep` and the test files T-P6-109 changed → exit 0, 845 passed.
- On that tree too, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff T-P6-142`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh. The ten static steps of §9.2 → exit 3, their pass.
- `main` moved again (T-P6-133, translate only): rebased; what it can affect is re-run before the merge, which stops on a failure (the files it changed, `augmented-class.test.ts`, typecheck, `gen-corpus-lean` and `gen-loop-examples` `--check`).
- R4: no regenerated artifact in `touches`. `pnpm check`: deferred to the sentinel (§9.2). baseline-only: not measured here (no full check).
