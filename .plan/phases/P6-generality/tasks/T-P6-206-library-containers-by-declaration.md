---
id: T-P6-206
title: "An interface of the program named `Set` or `Map` is taken for the library's: a parameter of `interface Set<T> { size: number }` is extracted as a JavaScript `Set`"
phase: P6
lane: front
status: done
owner: wf180-impl-T-P6-206
claimed_at: 2026-12-25T17:29Z
size: M
priority: critical-path
depends_on: [T-P6-205]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/fixtures/library-container-names/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/fixtures/string-or-array-unions/edge.ts"
  - "packages/front/test/fixtures/string-or-date-union/own-type.ts"
  - "packages/front/test/fixtures/string-or-date-union/own-generic.ts"
  - "packages/front/test/fixtures/branded-string-intersection/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-206 — the library's containers are known by their declaration

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf173-impl-T-P6-205`: found while looking for other decisions by name (T-P6-205, instruction 3). Older than T-P6-205.

## Goal
A type is the library's `Map`, `Set`, `Record`, `Array`, `Date` or `Promise` only when the library declares it. A declaration of the program that shares the name is what the program declares.

## Why
Measured on 7c48dce65, in a module, type-valid:

```ts
export {}
interface Set<T> { readonly size: number; readonly v: T }
interface Map<K, V> { readonly size: number; readonly k: K; readonly v: V }
export function setSize(x: Set<string>): boolean { return x.size >= 0 }       // extracted, x is `{ k: "set", elem: str }`
export function mapSize(x: Map<string, number>): boolean { return x.size >= 0 } // refused TSL-E214
```

`setSize({ size: -1, v: "" })` is `false` in JavaScript, and no value of the model's `set` has that size, so a claim over the extracted function does not hold for the program. `mapSize` refuses a record the subset admits. An `interface Array<T>` and an `interface Date` of the module map to their records already.

`referenceName` gives the name of the type's symbol, and its readers compare that name alone. The type mapper asks it for the containers (`structural.ts`, `map-type.ts`), and so do the call-flow relation (`call-flows.ts`) and the lowering (`expr.ts`, `ITERABLE_REFERENCES` and `Promise`). T-P6-205 corrected one reader, the target of a type alias (`mapAliasTargetNode`), with `isEsDeclaration`.

## Read first
- Every use of `referenceName` in `packages/front/src` (`rg -n referenceName packages/front/src`), its definition in `tsapi.ts`, and `isEsDeclaration` in `origin.ts`

## Instructions
1. Record `setSize` and `mapSize` red, with a field, an element, an alias and an instantiation of each such interface, and the same for a class and for a declaration of another module.
2. Answer the question once, for every reader: a query that gives the name of a library type only when the library declares it. Do not add a check at each reader.
3. Keep `Record<K, V>`, a mapped type with no target: its own symbol is the library's.
4. An interface a script merges with the library's (`interface Set<T> { extra: number }` in a script) has declarations of both. Decide it, and test it.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/library-container-names.test.ts packages/front/test/types.test.ts packages/front/test/lower-panic.test.ts` → exit 0, the first one red before the fix
- [x] No reader compares the name of a type with a library name without its declaration (`rg`, the list in the handoff)
- [x] The goldens and corpus checks exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- New library types.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T19:35Z · wf180-impl-T-P6-206 · in-progress → review
- Did:
  - The adapter query `referenceName` (any type's name) is gone. `libraryTypeName(type)` answers only for a type the library declares, and `isLibraryType(symbol)` is the same question of a symbol. Both call one function of `tsapi.ts`, `declaredByLibrary`. `isEsLibraryPath` moved there from `origin.ts`, which re-exports it.
  - A script's **interface** that merges with the library's leaves the type the library's (instruction 4). A **class** that merges with an interface-only type (`declare class ReadonlyMap<K, V>`) makes values of its own, so the type is the program's: it was extracted as the ES map, and is refused now.
  - A member the program adds to a library type is refused TSL-E214 where it is read (`refuseAddedMember`, `expr.ts`). Before, `x.isEmpty` after `interface Array<T> { isEmpty: boolean }` was emitted as Lean's own `List.isEmpty`, a wrong meaning accepted. It covers every receiver: a primitive, a list, a tuple, a `Set`, and a record or a plain object through `interface Object`.
  - The `Record` branch of `mapObject` is deleted. The checker names the symbol of `Record<K, V>` `__type`, so only a program's `interface Record<K, V>` ever reached it (instruction 3: the library's `Record` maps as before, tested).
- Readers of a type's name (`rg -n "libraryTypeName|isLibraryType|symbolName" packages/front/src`):
  - `structural.ts` `mapObject`; `map-type.ts` the array branch, `stringArrayCandidate`, `dateCandidate`; `call-flows.ts` `elementArgument`, `elementSource`, `keyedSides`, `isMapReference`; `expr.ts` `elementwiseTarget`, `signatureParts`; `async.ts` `isEsPromise`, `isEsPromiseLike`: `libraryTypeName`.
  - `naming.ts` `mapAliasTargetNode`: `isLibraryType`. `libTypeFor` takes the symbol's name as the label of an opaque id and compares nothing.
  - By declaration already, not changed: `brand.ts` (Effect's `Brand`), `promiseAllCall`, `builtinAllocator`, `esGlobalName`, `classes.ts` (`isEsGlobalAt`).
  - `RegExp`, `Date` and the match arrays also need that no program augments them (`isEsLibRegExp`, EL-COMP-007 realm.7), as before.
- Acceptance:
  - `npx vitest run packages/front/test/library-container-names.test.ts` → red before the fix: 34 of its first 60 rows; exit 0 now, 80 passed
  - `types.test.ts`, `lower-panic.test.ts` and every other front file: in the suite below
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 238 files, 10432 passed (record 258ba72607098880)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check` → exit 0 each, nothing changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates (rebased tree, after T-P6-214): `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → exit 0. The static steps of §9.2 rule 3 with `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `88-census-generality-fresh` → exit 0. `71-census-freshness` → exit 0. `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 259 passed. 12 translate and cli files (container-reads, unions, dates, regex, async) → exit 0, 49 passed. The digest of the corpus report was not run.
- Mutations → killing test (`library-container-names` unless said):
  - the name alone → `setSize takes a record`; `some` → `every` → `in a script and by declare global`; class rule off → `setSize is refused TSL-E118`; class rule for any class, or for any value → `a class of the library itself, and a value of the program …`
  - array branch without the program's `ReadonlyArray` → `arrayLength is refused TSL-E104`; `readonly` lost → `the library's own stay the library's`
  - alias reader by `isEsDeclaration`, or off → `SetAlias is refused TSL-E118`; `isEsPromise` for any library type → `only the library's Promise …`; each half of `isEsPromiseLike` → `the empty list an async function returns …`
  - `refuseAddedMember` off → `script.ts setExtra`; library kinds only, or the own-property test for all kinds → `script.ts setExtra`; option not unwrapped → `arrayOptionExtra`; undeclared member → `tupleLength`; library member → `the library's own stay …`; own-property test off → `taggedField`; `certain` off `symbolAt`, `typeAt`, `nonNullable` → `a panic at every …`
  - `dateCandidate` off → `the library's own stay …`; `RegExp`, match arrays without `isEsLibRegExp` → `a regular expression and a match array …`; the same for `Date` → `string-or-date-union`; `elementwiseTarget` off → `libraryIterable`; `signatureParts` off → `libraryPromise`; the label → `a member-less type is labelled …`
  - Survivors, equivalent: the record-field test of `refuseAddedMember` (it only saves queries: the own-property test gives the same answer); `certain` off `properties` (a miss refuses; `lower-panic`'s scan requires the wrap); the rollback of `mapDateMember` (not changed here: a library `Date` maps or fails before it declares a record).
- Tree: `HEAD^{tree}` daeff7c664fc34c6f5339bae588ea495130141bb before this entry; base ff030e89c; `main` has only plan commits since.
- Baseline-only: no failure left.
- Regenerated artifacts: unchanged.
- hub packages/front/src/lower/expr.ts: clean with T-P6-215 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only).
- Flakes: `71-census-freshness` failed once at a 1-minute load of 42 to 67: a worker of the replay gave no result, for `CustomPredicate.ts` in the first replay and `Resource.ts` in the second, no other module moved. Alone at load 24: exit 0, fresh.
- Deviations:
  1. Two tests pinned the refusal by name: `string | Date` and `string | RegExpMatchArray` with a type of the module were TSL-E103. They have a record member now, as `string | X` has for any other record (T-P6-108). Rows changed in `string-or-date-union.test.ts` and `string-or-array-unions.test.ts`.
  2. The front suite was run although the wave prompt leaves suites to the reviewer: §7 exception (c) applies (a deleted branch, readers moved to a new query), and §9.2 rule 1 keeps it.
  3. `touches` amended three times on `main`: more than 3 `src` files in all (`origin.ts`, `naming.ts`, `async.ts`) with their tests: estimate miss.
- Open: T-P6-235 filed: `xs["length"]`, `set["size"]` and an added member read by a string key are extracted as index reads that Lean refuses (no wrong meaning).
- Next: T-P6-233 reads the containers of an alias through `isLibraryType`.

### 2026-12-25T19:44Z · wf180-rev-T-P6-206 · review → in-progress (changes requested)
- Reviewed 012d5ce70. The rule of the task (a library type is known by its declaration) holds in every probe: 13 further names of a module (`Generator`, `Error`, `Uint8Array`, `WeakMap`, `PromiseLike`, `Partial`, `Pick`, `Function`, `String`, `Object`, `Symbol`, …) map to what the module declares. The three deviations that change behaviour or scope are accepted. The gap is in `refuseAddedMember`, which the handoff says covers every receiver.
- Findings:
  - [ ] **F1 (defect, a wrong meaning is accepted).** A member the program adds to `String` is admitted when the receiver is a union of string literals or a string enum. The TSIR type is a `ref` to an enum declaration, which is not in `LIBRARY_VALUES`, and the fallback asks `adapter.properties(own)`, which lists the apparent members of `String` for such a type, so the added member passes as the value's own. The emitted type is an `abbrev` of `TsLean.JsString`, so the read is Lean's own function, the defect this task closes for `str`:
    ```ts
    declare global { interface String { readonly toBool: boolean } }
    enum E { A = "a", B = "b" }
    export function lit(x: "a" | "b"): boolean { return x.toBool }              // extracted: `return x.toBool`, TsLean.JsString.toBool
    export function en(x: E): boolean { return x.toBool }                       // extracted, the same
    ```
    Both elaborate in Lean without an error (`#print axioms`: none) and mean `x.length !== 0`. Also extracted: the same read of `x?.toBool`, of a field `x.l.toBool`, of an element in a callback, of a tag `x.k.toBool`, and of a `keyof` value. `x: E.A`, `"a" | 1` narrowed, a template type and `str` are refused already. Decide by what the value is (a primitive has no member of its own, whatever TSIR type holds it), not by a list of TSIR kinds that needs a case for each; keep `x.length` of these receivers extracted (it is). Test each of these forms.
  - [ ] **F2 (same cause, another position).** A destructuring reads the member without the check: `const { own } = x`, `const { own: q } = x`, `function f({ own }: Rec)`, `xs.map(({ own }) => own)`, `const { r: { own } } = x`, with `x: Rec` and `interface Object { readonly own: number }`, are extracted, while `x.own` is refused TSL-E214. Lean rejects the emitted projection (`Invalid field`), so no wrong meaning was found, but no declaration is refused at its line. For a tagged union the translator refuses (TSL-E500). Apply the one check to the read of a pattern too (`stmt.ts`; amend `touches`, PROTOCOL §6.3). Array, string, `Set` and `Map` receivers of an object pattern are refused TSL-E230 already.
  - [ ] **F3 (tests).** In `call-flows.ts`, `isMapReference` alone and `keyedSides` alone, each put back to the name of the symbol (`symbolName(typeSymbol(type))`), survive `library-container-names.test.ts`; the two together are killed. Add a row that kills each, or record why it is equivalent. The handoff lists no mutant for these two readers.
  - [ ] **F4 (comment).** `map-type.ts`, `stringArrayCandidate`: "or a ES match array" → "an ES".
- Commands: the acceptance line with `string-or-date-union`, `string-or-array-unions` and `tsapi` → exit 0, 354 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each; `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-206`, `pnpm typecheck:packages` → exit 0; no tracker in the diff. The package suite and the pre-merge gate were not run (a bounce, §9 step 2).
- Mutations (reviewer, `library-container-names`): class rule off, `some` → `every`, the name alone, the array branch without `mapObject`, the alias reader off, `refuseAddedMember` off, `tuple` out of `LIBRARY_VALUES`, `elementArgument` by name, `elementSource` by name → killed. Survivors: F3.
- Probed and clean: an added overload of a library method (`join(i: number)`, `at(i: "q")`) is an opaque extern; a write to an added member is refused TSL-E314, a method read TSL-E214, `in` TSL-E201.
- Next: fix F1 to F4, then review.

### 2026-12-25T20:45Z · wf180-impl-T-P6-206 · in-progress → review
- Did (findings of the review of 012d5ce70):
  - [x] **F1.** `refuseAddedMember` no longer reads a list of TSIR kinds. `ownsMember` asks the checker's type of the value: a part that is not an object (a primitive, whatever TSIR type holds it), a tuple or a type of the library has no member of its own; an object of the program has those its type declares; a union has those each of its members has; a type parameter (`this` in a class) those of its constraint. Refused TSL-E214 now, each with a row: a union of literals (alone, `?.` with `undefined` and `null`, `!`), an enum (alone, `?.`, one member, an enum of one member), a field, an element in a callback and in a loop, a tag, a `keyof`, a cast, a conditional, a template type, a member `String` gets from another interface (`interface String extends Based`), a member of `Object`. `.length` of these receivers stays extracted (7 rows).
  - The same rule closes a neighbour: `x.own` on `{ k: "a"; own: number } | { k: "b"; n: number }` with `interface Object { own: number }` was extracted (the checker lists `own` for the union) and is refused.
  - [x] **F2.** `lowerPatternPropertyRead` refuses a property that is no field of the record (each variant of a union, whose tag is a field), TSL-E214 at the name. It covers every object pattern: `{ own }`, `{ own: q }`, `{ "own": q }`, `let`, a parameter, a callback, a nested pattern, one inside an array pattern, a union, and a member of the library's `Object` (`{ toString }`, extracted before). With a default the read was TSL-E230 already. The function is in `expr.ts`, so `stmt.ts` is not edited and `touches` is not amended (T-P6-215, active, holds `stmt.ts`).
  - [x] **F3.** Two calls in `relation.ts` (`values`, `property`): each reader put back alone to the name of the symbol is killed.
  - [x] **F4.** "an ES match array".
- Acceptance (tree below):
  - `npx vitest run` of `library-container-names`, `types`, `lower-panic`, `string-or-date-union`, `string-or-array-unions`, `tsapi` → exit 0, 407 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 238 files, 10492 passed (record 041cc24a95bb9f2a; a comment was rewrapped after it)
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates: `lake build`, `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → exit 0. The static steps of §9.2 rule 3 with `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `88-census-generality-fresh` → exit 0; `71-census-freshness` → exit 0. The guards → exit 0, 259 passed. 16 translate and cli files (patterns, classes, unions, tuples, regex) → exit 0, 66 passed. The digest of the corpus report (`verify.test.ts -t "exits 0, writes a schema-valid report"`) → exit 0.
- Mutations → killing test (`library-container-names`):
  - `keyedSides` by name; `isMapReference` by name → `the values of a program's `Map` are those of its index signature …`
  - object test off → `unionExtra` and 24 more; tuple test off → `tupleExtra`; library test off → `setExtra`; own properties never → `accessor`, `packageTag`; always → `recordExtra`; `every` → `some` over a union → `halfExtra`; union not split → `packageTag`; type parameter branch off → ``this` in a class …`
  - `refuseAddedMember` off → `unionExtra` and 38 more; `nonNullable` off → `a member of the program's own class keeps the refusal …`; the record test before the queries off → `libraryRecord`; its option not unwrapped → `libraryRecordOption`
  - `declaresField`: tag left out → `tagPattern`, `narrowedPattern`; `every` → `some` → `patternHalfExtra`, `halfExtra`; no record admitted → `unionExtra`; the pattern check off → `patternExtra` and 10 more
  - `certain` off the tuple fact, `libraryTypeName` → `a panic at every …`
  - Survivors, equivalent: `certain` off `unionParts`, `baseConstraint`, `properties` (a miss answers "no own member": refused); a type parameter that owns every member, or whose constraint is unanswered (the one that reaches the query is `this` of a class, whose constraint always answers, and a member outside the class is refused TSL-E214 by `refuseDataClassMember` next; a constrained type parameter of a function is refused TSL-E122).
- Regression found and fixed on the way: `this.key` of an accessor (`this` is a type parameter to the checker) was refused by a first form of `ownsMember`; `class-member-kinds` and `refused-class-record-row` caught it, and `Pt.quadrupled` tests it here.
- Tree: `HEAD^{tree}` afc85553aeb0384e379ea9c3a74e460dccbde36d before this entry (2f09db59c); base fd28af378.
- Baseline-only: no failure left.
- Regenerated artifacts: unchanged.
- hub packages/front/src/lower/expr.ts: clean with T-P6-215 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only).
- Flakes: none.
- Deviations: 1. The front suite was run (§7 exception (c), as in the first handoff). 2. F2 is fixed in `expr.ts`, not in `stmt.ts` as the finding proposed.
- Open: none new; a member read by a string key stays with T-P6-235.
- Next: review.

### 2026-12-25T21:19Z · wf180-rev-T-P6-206 · review → in-progress (changes requested)
- Reviewed b4554ed0d, rebased onto b8642438e (a22745bb1; the one conflict was the append-only `fixtures/README.md`, both rows kept). F1 to F4 are fixed. One defect is left; it shows only since T-P6-223 is on `main`.
- Findings:
  - [ ] **F5 (defect, a program type's own member is taken for a library's; breaks a green test of `main`).** `ownsMember` answers no for an intersection. A member that a constituent of the intersection declares is refused with "a member the program adds to a type of the library", which is not true of it:
    ```ts
    const q = (x: string): x is string & { readonly z: number } => true
    export function ofText(s: string): number { return q(s) ? s.z : 0 }   // main: extracted, refused by the translator with T-P6-223's reason
    ```
    The same for `readonly number[] & { z }`, and for a union of records `Open & { z }`, where no library type is involved at all. `packages/translate/test/field-added-by-predicate.test.ts` fails 2 of 4 on the rebased branch (`ofText`, `ofList`, `ofOpen`, `ofOpenBranch` are refused TSL-E214); it passes 4 of 4 on `main`. The premise of the comment ("the model holds one as a record alone") does not hold for these.
    An intersection has the members any of its constituents has. In `ownsMember`, before the object test: `if (facts.has("intersection")) return certain(() => adapter.intersectionParts(part)).some((one) => ownsMember(ctx, one, name))` (guard it by the fact: `intersectionParts` of another type is `[type]`). Tried here, then reverted: `field-added-by-predicate`, `library-container-names` and 6 more translate files pass; `s.toBool`, `s.own` and `o.own` of these intersections stay refused TSL-E214. `lower-panic.test.ts` then asks for a fixture declaration that reaches the new contained read (or an UNREACHED reason).
    Correct the comment, and add rows: a declared member of `string & {…}`, of a list and of a union of records (extracted), an added member of `String`, `Array` and `Object` on each (TSL-E214), `intersectionParts` in the panic rows, and the mutants branch off and `some` → `every`.
- Passed, on the rebased tree unless said:
  - `library-container-names`, `types`, `lower-panic`, `string-or-date-union`, `string-or-array-unions`, `tsapi` → exit 0, 407 passed (before the rebase)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-206` → exit 0; no tracker in the diff
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each
  - the static steps of §9.2 rule 3 with 71-tsir-determinism, 72, 73, 88 → exit 0; `71-census-freshness` → exit 0; the guards → exit 0, 259 passed; the digest of the corpus report → exit 0
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 238 files, 10492 passed (record 92dc6c4de2f2011d)
  - the wave's extra files with `field-added-by-predicate` and `unknown-field-by-key` → exit 1: F5 alone
- Mutations (reviewer, `library-container-names`, before the rebase), all killed: `keyedSides` by name, `isMapReference` by name, the object, tuple and library tests of `ownsMember` off, `every` → `some`, the type parameter branch off, the option not unwrapped, the tag out of `declaresField`, its `every` → `some`, the pattern check off, the undeclared-member test off, the library-member test off, the class rule off.
- Probes: 63 declarations with added members of `Array`, `String`, `Number`, `Object`, `Function`, `Set` (numeric unions, parentheses, `satisfies`, literals, templates, call results, narrowed `unknown`, `switch`, map values, `Pick`, `Omit`, generics) and 32 with none added: no added member is extracted, and no declaration that adds none changes outcome against `main`.
- Deviations: accepted (F2 fixed in `expr.ts`, where every pattern read is built; the front suite run under §7 (c)).
- hub packages/front/src/lower/expr.ts: clean with T-P6-215 (`git merge-tree`; `fixtures/README.md` conflicts, append-only).
- Baseline-only: no (F5).
- Next: fix F5, run `packages/translate/test/field-added-by-predicate.test.ts` with the task's files, then review.

### 2026-12-25T21:40Z · wf180-impl-T-P6-206 · in-progress → review
- Did (finding of the review of b4554ed0d):
  - [x] **F5.** `ownsMember` answers for an intersection: it has the members any of its constituents has. The comment says so. A declared member of `string & Z`, a union of literals `& Z`, a list, a tuple, a `Set`, a record and a union of records is extracted (11 rows; three declare it under the name of an added member, `own`); `.length` stays extracted (2 rows); an added member of `String`, `Array`, `ReadonlySet` and `Object` on each is refused TSL-E214 (9 rows). `intersectionParts` is in the panic rows, which cover these refusals too.
  - The new contained read is reached in the panic sweep by `scoreOf` in `branded-string-intersection/input.ts`. That target runs after `class-member-kinds`; the same declaration in `panic-survivors` took the other reads of `ownsMember` out of that later target's sweep. `touches` amended on `main`.
- Acceptance:
  - `npx vitest run packages/front/test/lower-panic packages/front/test/branded-string packages/front/test/library-container packages/translate/test/field-added-by-predicate.test.ts` → exit 0, 7 files, 579 passed
  - `types`, `string-or-date-union`, `string-or-array-unions`, `tsapi`, `class-member-kinds`, `refused-class-record-row`, `unknown-field-by-key`, `panic-survivors` (front) → exit 0, 232 passed
  - the `*narrow*` files of `packages/translate/test` → 16 files, 55 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → exit 0. The static steps of §9.2 rule 3 with `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `88-census-generality-fresh` → exit 0; `71-census-freshness` → exit 0. The guards → exit 0, 259 passed. The digest of the corpus report → exit 0.
- Mutations → killing test (`library-container-names` unless said): the intersection branch off → `textDeclared` and 9 more, and the panic row of `intersectionParts`; `some` → `every` → `textDeclared` and 9 more; an intersection owns every member → `textBothExtra` and 8 more; `certain` off `intersectionParts` → `lower-panic`, "every contained read of the swept files is certain" (it survives `library-container-names`).
- Probes: 36 further functions with no added member (patterns, a `Map`, a plain object, a number, a `Date`, a function, an option, a cast, an intersection parameter, a class with an accessor, a filter's callback, a generic): each outcome is that of `main`.
- Tree: `HEAD^{tree}` b1b27691b0d851b69b1d662544a279221f725201 before this entry; base b5a2cf518.
- Baseline-only: no failure left.
- Regenerated artifacts: unchanged.
- hub packages/front/src/lower/expr.ts: clean with T-P6-215 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only).
- Flakes: none.
- Deviations: 1. The front suite was not run again: this round adds one branch and deletes nothing (§9.2 rule 1); it is the reviewer's.
- Open: T-P6-244 filed (critical path, the translator, the same on `main`): a member claimed of a union of literals is emitted as the model's own projection (`x.toBool` is `TsLean.JsString.toBool`), because the refusal of T-P6-223 lists TSIR kinds. `litDeclared` and `setDeclared` here are extracted and reach it.
- Next: review.

### 2026-12-25T21:49Z · wf180-rev-T-P6-206 · review → in-progress (changes requested)
- Reviewed 5ec561e40 (base b5a2cf518, the head of `main`). F5 is fixed as asked. One defect of the same function is left.
- Findings:
  - [ ] **F6 (defect, a wrong meaning is accepted).** An added member is admitted when the claimed type is an interface of the program that **extends** the library's type. `ownsMember` reads `adapter.properties(part)`, which lists the inherited members too, so what the program adds to `String` passes as declared by the interface:
    ```ts
    declare global { interface String { readonly toBool: boolean } }
    interface MyStrZ extends String { readonly z: number }
    const isLitS = (x: "a" | "b"): x is ("a" | "b") & MyStrZ => x === "a"
    export function a3(x: "a" | "b"): boolean { return isLitS(x) ? x.toBool : false }  // extracted, and emitted: `if isLitS_2 then x.toBool else false`
    ```
    The value is `TsLean.JsString`, so this is `TsLean.JsString.toBool`: the defect this task closes. Extracted too: `x.toBool` on `string & MyStrZ` (also with `?.`), `x.based` there (`String extends Based`), `x.isEmpty` on `readonly number[] & MyArrZ`, on `MyArrZ` alone (`x is MyArrZ`), on a generic `G<number>` with `G<T> extends ReadonlyArray<T>`, and on `GG<T> extends G<T>`, and `x.own` on `Lit & RO` with `RO extends Object`. The translator refuses the `str` and `array` ones (T-P6-223), not the unions of literals. `main` extracts the same; T-P6-244 would refuse the emission, but the question "does the program's type declare it?" is this task's.
    The general rule: an object has the members its own declaration has, and those a type it extends has by the same rule; from a library type it extends it inherits no added member. A redeclared member (`interface MyStrR extends String { readonly toBool: true }`) is its own, also through a second interface.
    Tried here, then reverted: a query `baseTypes` in the adapter (`getBaseTypes()` of the target of a reference, or of the type itself: a reference such as `G<number>` answers nothing on its own), and in `ownsMember`, with `property` the one named `name` in `properties(part)`: no property → no; no base type, or the parent symbol of `property` is the symbol of `part` → yes; else `bases.some((base) => ownsMember(ctx, base, name))`. Every form above is then refused TSL-E214; `x.z`, `x.length`, `x.toBool` of `MyStrR` and of an interface that extends it stay extracted; `library-container-names`, `class-member-kinds`, `refused-class-record-row` and `field-added-by-predicate` pass (221). The parent symbol alone is not enough: `based` has the parent `Based`, which is no type of the library.
    Add rows for each form (refused and extracted), the new contained reads in the panic rows and in the sweep, and the mutants: base walk off, redeclaration test off, target of a reference not taken.
- Commands: `library-container-names`, `types`, `lower-panic`, `string-or-array-unions`, `string-or-date-union`, `tsapi`, `field-added-by-predicate` → exit 0, 434 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-206` → exit 0; no tracker in the diff; `rg referenceName packages/front/src` → a local variable of `map-type.ts` alone. The suite and the pre-merge gate were not run (a bounce, §9 step 2).
- Mutations (reviewer, `library-container-names`), all killed: the intersection branch off (11 rows), `some` → `every` (10), an intersection owns every member (14), the library test of `ownsMember` off (8), the intersection fact not tested (61).
- Probes: 47 functions, with the outcome on `main` beside each. Besides F6: `string & {}`, `string & Object`, `string & (String & Z)`, `string & (Z | W)` with an added member are refused; `interface … extends` of `Error`, `Date`, `RegExp`, `Set`, `Object` and `Array` as a parameter, and classes that extend them, are refused by their own codes, as on `main`.
- Deviations: both accepted (the suite left to the reviewer, §9.2 rule 1; the panic declaration in `branded-string-intersection`, amended on `main`).
- Baseline-only: no failure seen.
- Next: fix F6, then review.

### 2026-12-25T23:43Z · wf184-impl-T-P6-206 · in-progress → review
- Takes the task over from wf180-impl-T-P6-206 (its rounds are used up; the owner field is unchanged on `main`).
- Did (finding of the review of 5ec561e40):
  - [x] **F6.** `ownsMember` is replaced by `memberSources`: which declarations give the value the member, those of its own types and those the program adds to a type it does not declare. The read is admitted when one of its own is not also an added one.
    - A type of the program has what it declares, and what the types it extends have by the same rule (adapter queries `baseTypes`, `propertyNamed`, `memberDeclarations`). A redeclared member is another declaration, so it needs no test of its own, and the order of two bases does not matter (`extends String, OwnBool`).
    - It differs from the prototype of the review (the parent symbol of the property): a mapped type copies a member without its parent, so `Pick<String, "toBool">` as a constituent or as a base would have passed. The declaration is compared instead, with the type it is written in.
    - `string & Based & Z`, where `String extends Based`, is refused at `based`: the string has it by the program's addition alone.
  - Two more forms of the same rule, both extracted before: 1. a member the program adds to a type of a **package** (`declare module "effect/Option" { interface Some<A> { isSome: boolean } }`, then `x.isSome`, which is a name Lean's `Option` has), also through a base and through an interface that extends `Option.Some`; `x._tag` and `x.value`, which the package declares, stay. 2. A claim by a mapped type of the library's alias (`Lit & Pick<Z, "z">`, `Lit & Record<"z", number>`) was refused since F5, because the alias is written in the library; extracted again, as on `main`.
  - The library's own member is skipped only when every declaration of it is the library's (one member of a union may have the added one).
- Looked for the next hole: 317 generated reads (4 primitive kinds, a list, a tuple, a set, a record, against 40 claimed types: chains, generics, two bases, merged interface and namespace, alias, class heritage, `Pick`, `Omit`, `Readonly`, a key remap, conditional types, unions, an index signature, `Object` and `Function` as bases, a type parameter with a constraint) and 55 by position (closures, `asserts`, `switch (true)`, filters, casts, patterns, writes, `in`, packages). No added member is extracted. Not refused, and right: `Rec & Pick<String, "toBool">` claims a field of a record, which the claimed record has (as `Rec & Z`, T-P6-223).
- Acceptance (rebased on 7763e8ef2):
  - `npx vitest run --maxWorkers=4` of `library-container-names`, the 4 `lower-panic*`, `types`, `tsapi`, `string-or*`, `class-member-kinds`, `refused-class-record-row`, `unknown-field-by-key`, `panic-survivors`, `branded-string*` and translate's `field-added-by-predicate` → 15 files, 868 passed, none failed
  - `packages/translate/test/*narrow*` and `mutation-expr-s*` → 26 files, 336 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates: `lake build`, `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → no error. The static steps of §9.2 rule 3 with 71-tsir-determinism, 71-census-freshness, 72, 73, 88 → every step ok (exit 3, the pass of a partial run). The guards → 267 passed. The digest of the corpus report → passed.
- Mutations → killing test (`library-container-names`):
  - base walk off → `heirTextThenBool`, `optionHeirBased`; target of a reference not taken → `heirListBased`; added not subtracted → `heirLitBased`, `heirBasedExtra` and 5 more (the redeclaration test of the review has no counterpart: `heirOwn` and `heirOwnDeep` are the rows)
  - intersection branch off → 25; mapped taken by its alias → `heirPicked`, `heirKeyed`; undeclared not own → `heirKeyed`; type of a copy not read → `heirPickedOtherExtra`; always foreign → `accessor` and 28 more; an added member of a foreign type own → `inheritedExtra` and 12 more; path test off → `packageTag`, `optionDeclared`; `propertyNamed` off → `packageTag` and 8 more
  - no foreign type → `optionBasedExtra`; the library alone → `setExtra` and 17 more; packages alone → 13; the exclusion of library paths off → `a member the class declares is its own`; packages off → `optionExtra` and 6 more
  - union split off → 15; `every` → `some` → `halfExtra`, `heirEitherExtra`; type parameter off → ``this` in a class …`; object test off → `inheritedEnumExtra`; early return off, `every` → `some` → `tupleLength`; first source alone (own, added) → 24, `optionHeirBased`
  - Survivors, equivalent: `isEsLibraryPath` out of `isForeignPath` (the installed library lies under `node_modules`; the test is for the `bundled://` form); a missing constraint taken for an own member (as in the second handoff).
  - Run again after the last source edit: target of a reference, library paths (2), object test, union split, `every` → `some` (2), added not subtracted. The others ran before it; that edit removed the tuple test (a tuple has no symbol) and the added set of a union that does not own the member (nothing read it: its mutant survived).
- Tree: `HEAD^{tree}` a2c2e19dd939dc5865dc33633f15afb762a8489c before this entry.
- Baseline-only: no failure left. Flakes: none.
- Regenerated artifacts: unchanged.
- hub packages/front/src/lower/expr.ts: clean with T-P6-224 (`git merge-tree`).
- Deviations: the front suite was not run (§9.2 rule 1); it is the reviewer's.
- Open: none new. A read by a string key stays with T-P6-235. The emission of a member the program does claim of a union of literals is T-P6-244's (done).
- Next: review.

### 2026-12-25T23:52Z · wf184-rev-T-P6-206 · review → in-progress (changes requested)
- Reviewed 6df95df3f (base 42bab4228, the head of `main`). F6 is fixed as asked, and comparing declarations is better than the parent symbol the last review proposed. One defect of the new function is left; the round before (5ec561e40) did not have it.
- Findings:
  - [ ] **F7 (defect, a regression against 5ec561e40).** A member that an installed **package** adds to a type of the library is taken for the library's own. `isAdded` in `memberSources` asks whether the declaration is the program's (`!isForeignPath(ctx, path)`), and every package path passes. With a package `tsl-aug` that writes
    ```ts
    declare global {
      interface PkgBased { readonly pbased: boolean }
      interface String extends PkgBased { readonly toBool: boolean }
      interface ReadonlyArray<T> { readonly isEmpty: boolean }
      interface ReadonlySet<T> { readonly extra: number }
      interface Object { readonly own: number }
    }
    export interface PText extends String { readonly z: number }
    ```
    these are extracted, and 5ec561e40 refused the first six TSL-E214: `x.toBool` on `string` and on `"a" | "b"`, `x.pbased` on `string`, `x.isEmpty` on `readonly number[]`, `x.extra` on `ReadonlySet<string>`, `x.own` on a record of the program. Extracted too: `x.toBool` on `Lit & Mine` (`Mine extends String`), on `Lit & Pick<String, "toBool">` and on `Lit & PText`; `x.pbased` on `Lit & PText`. The same between two packages: `x.isSome` on `Option.Option<number>`, where a second package writes `declare module "effect/Option" { interface Some<out A> { isSome: boolean } … }`.
    The value is the library's whoever writes the declaration, and the model has no such member. The translator refuses these since T-P6-244 (TSL-E500), so no wrong Lean was seen; the extractor counts them as extracted and gives no TSL-E214 at the read.
    The general rule: a type has one home (the ES library, or the package that declares it; the program has none), and a member written in a type by a declaration from elsewhere is an added one, whoever wrote it. Tried here, then reverted:
    - `providerOf(path)`: `"es"`, or `declarationPackage(…)?.directory`, or `undefined`. `homeOf(symbol)`: `"es"` for `isLibraryType`; for another foreign type the provider of its first declaration that has one (I took it that the checker puts an augmentation after the declaration it augments; confirm that); `undefined` for the program's.
    - `isAdded`: for a value of an ES type (a primitive and a tuple included), any provider but `"es"`; else, as now, a program declaration on a type of a package; else, a provider that is not the home of the `owner`.
    - `baseTypes` is walked for a package's type too, not for the program's alone (`x.pbased` on `PText`).
    Every form above is then refused TSL-E214; `x._tag` of the option, `x.z` of `PText` and `Mine`, and `x.length` stay extracted; `library-container-names`, `class-member-kinds`, `refused-class-record-row` and `field-added-by-predicate` pass (273).
    Add rows for each form (the test of `package/` builds an installed package in a temporary directory and can hold them), with the mutants: any foreign path taken for the type's own; the home of a package's type not asked; the base walk for the program's types alone. Correct the comments of `memberSources` and `refuseAddedMember` and the message, which name the program alone as the one that adds.
- Commands: `library-container-names`, `types`, `lower-panic`, `string-or-date-union`, `string-or-array-unions`, `tsapi`, `field-added-by-predicate` → exit 0, 487 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-206` → exit 0; no tracker in the diff; `rg referenceName packages/front/src` → a local variable of `map-type.ts` alone. The suite and the pre-merge gate were not run (a bounce, §9 step 2).
- Mutations (reviewer, `library-container-names` without its panic rows), all 10 killed: base walk off (3 rows), added not subtracted (5), mapped type taken by its alias (2), the owner of a copy ignored (1), undeclared not own (1), package types not foreign (5), package paths not foreign (5), target of a reference not taken (1), the key without its index (7), `every` → `some` over a union (2).
- Deviations: all accepted (the suite left to the reviewer, §9.2 rule 1; declarations compared in place of the parent symbol; types of packages in scope, as the same rule in the same function; the takeover, recorded in the handoff).
- Baseline-only: no failure seen.
- Next: fix F7, then review.

### 2026-12-26T00:25Z · wf184-impl-T-P6-206 · in-progress → review
- Did (finding of the review of 6df95df3f):
  - [x] **F7.** A type has one home: the ES library, or the installed package that declares it (`homeOf`, `providerOf`); a type of the program has none. A member written in a type from outside its home is an added one, whoever writes it. Every form of the finding is refused TSL-E214 at the read; `_tag`, `z` and `length` stay extracted. The checker does put an augmentation after the declaration it augments: `tsl-aug` is imported first in the fixture, and the mutant that takes the last package fails 19 rows.
  - It differs from the rule the review proposed in two points, which that rule left open:
    1. A package can add a member by the `extends` it writes in a type of another (`declare module "effect/Option" { interface Some<A> extends AugBased {} }`). The member is then written in `AugBased`, whose home is the adding package, so the home of the owner admits it. The adapter's `baseTypes` now says which files write each base, and what comes by a base that the home does not write is added, unless the type also has it by its home. The mutant "every base is the home's" below is the proposed rule.
    2. A member that nothing declares (`interface String extends Record<"keyed", boolean>`) was admitted on every type, also when the program writes it: it was taken for the `length` of a tuple. Only that `length` is now the library's own; the others are added.
  - The comments of `memberSources` and `refuseAddedMember` and the message of TSL-E214 say who adds: anyone but the home.
  - Rows: 37 refused and 17 extracted in a program with two installed packages and `effect` (`added/{input.ts,box.d.ts,aug.d.ts}`); the test that built one package takes any.
- Acceptance (rebased on 2666ca134):
  - `npx vitest run --maxWorkers=4` of `library-container-names`, `lower-panic*`, `types*`, `tsapi`, `string-or*`, `class-member-kinds`, `refused-class-record-row`, `unknown-field-by-key`, `panic-survivors`, `branded-string*` and translate's `field-added-by-predicate` → exit 0, 16 files, 936 passed
  - `packages/translate/test/{narrow,mutation-expr-s}*`, `packages/front/test/{unknown,effect}*` → exit 0, 27 files, 1002 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates: `lake build`, `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → exit 0 each. The static steps of §9.2 rule 3 with 71-tsir-determinism, 71-census-freshness, 72, 73, 88 → every step ok (exit 3, the pass of a partial run). The guards → exit 0, 267 passed. The digest of the corpus report → exit 0.
- Mutations, `library-container-names` without its panic rows, on the final source; the previous round's source fails 36 rows. Mutant → failing rows (all killed):
  - home: any foreign path is the library's own → 11 (`textExtra`, …); any foreign path is the owner's own → 8 (`optionExtra`, `boxExtra`, …); the owner never asked → 12; an owner without a home (a type literal) not excepted → `looseOwn`; `isLibraryType` off → 15; the library's paths not left out → `a member the class declares is its own`; the last package → 19; a mapped type judged by its alias → `heirPicked`, `heirKeyed`, `copiedBoxOwn`; the listed members asked of a library type → 8
  - bases: walked for program types only → 9; every base is the home's → 8 (`optionBased`, `boxBased`, `lidWide`, …); none is → 5; `some` → `every` file → `lidSize`; inherited by the home not kept → `lidSize`; what the others' bases have (own → 8; added → `crateBased`) dropped
  - undeclared: never added → 6; always added → `tupleLength`, `pairLength`; a listed one added → `heirKeyed`; the tuple test without the name → `pairKeyed`, without the symbol → `setLength`, without the object fact → `flagLength`; the early return on no path → 6
  - adapter: target of a reference not taken → 4; `implements` read as `extends` → `caseHint`; every file writes every base → 7; clause compared by its type, not its declared type → `trunkOwn` (also `class-member-kinds`, `Tripler.sum`)
- Tree: `HEAD^{tree}` 3773453042896db8b79d7c7c6ab536066cb60181 before this entry; base 2666ca134.
- Baseline-only: no failure left. Flakes: none.
- Regenerated artifacts: unchanged.
- hub packages/front/src/lower/expr.ts: clean with T-P6-253 (`git merge-tree`)
- Deviations: 1. The front suite was not run (§9.2 rule 1); it is the reviewer's.
- Open: none new. Where two packages both declare a global interface and neither is the original, the home is the one the checker lists first, so a member of the other is refused.
- Next: review.

### 2026-12-26T01:03Z · wf184-rev-T-P6-206 · review → done (approved)
- Reviewed 479a18dd1. F7 is fixed by the general rule (a type has one home), with the two forms my proposal left open. Rebased onto d77f4f403 (after T-P6-253, T-P6-242); the one conflict was the append-only `fixtures/README.md`, both rows kept. `main` had one plan commit after the gate (T-P6-266, below).
- Changed by the reviewer: the comment of `refuseAddedMember` is wrapped at the line width. Nothing else.
- Acceptance:
  - the acceptance line with `string-or*`, `tsapi`, `class-member-kinds`, `refused-class-record-row`, `unknown-field-by-key`, `panic-survivors`, `branded-string*` and `field-added-by-predicate` → exit 0, 15 files, 922 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check` → exit 0 each, nothing changed (R4: nothing to regenerate)
  - `rg referenceName packages/front/src` → a local variable of `map-type.ts` alone
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Pre-merge gate (§9.2 rule 3), on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 240 files, 10668 passed
  - `lake build`, `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-206` → exit 0 each; no tracker in the diff
  - the static steps with 71-tsir-determinism, 72, 73, 88 → every step ok, exit 0; `71-census-freshness` → ok, exit 0
  - the guards → exit 0, 267 passed; the wave's extra files → exit 0, 312 passed; the digest of the corpus report → exit 0; `field-added-by-predicate`, `present-by-claimed-intersection`, `narrow*` of translate → exit 0, 33 passed
- Mutations (reviewer, `library-container-names`), all 20 killed (failing rows): one home for all packages (13); the home taken from a library path (1); the last package (19); a primitive without a home (12); a mapped type judged by its alias (3); listed members asked of a library type (12); an owner without a home adds (1); the owner replaced by the home (5); tuple `length` without the symbol (1), without the name (1); no declaration taken for the library's (6); every base the home's (10); `some` → `every` file (1); inherited dropped (7), not kept (1); what the others' bases have: own (10), added (1) dropped; `implements` read as `extends` (1); every clause writes every base (9); instances of a base compared (1).
- Probes, each with the outcome on `main` beside it:
  - 58 declarations with no addition (interfaces over an alias of an intersection, `Pick`, `Omit`, `Readonly`, generics, merged interfaces, a namespace, `Error` and `Schema` classes, class heritage): the same outcome as `main`, every one.
  - 58 with additions by a package and by the program (chains of three, an alias of an intersection and a generic as added bases, numbers, booleans, arrays, maps, `Result` of `effect`, a namespace, positions) and 15 over the places T-P6-253 types: every added member is refused but one form, and every own member is extracted.
  - That form: `x.w` on `T & Readonly<G<number>>`, where `G` has `w` by an `extends` written outside its home. It is extracted, as on `main`, and the translator refuses it (TSL-E500, checked), so no wrong meaning. The adapter has no query for the type a mapped type copies: a different cause, filed as **T-P6-266**.
- Deviations: both accepted (the suite left to the reviewer, §9.2 rule 1; the two additions to the proposed rule are the same cause).
- Known limit, accepted: where two packages declare a global interface and neither is the original, a member of the second is refused (loud).
- Tree of the gate after the plan commit: `HEAD^{tree}` 2a290f84af277a57fefef55cb4747c523bd03ca0 before this entry.
- hub packages/front/src/lower/expr.ts: clean with T-P6-217 (`git merge-tree`; only `fixtures/README.md` conflicts, append-only)
- Baseline-only: no failure seen. Flakes: none.
- Next: T-P6-212 waits on this task; T-P6-266 is open.
