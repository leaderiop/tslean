---
id: T-P6-139
title: "An alias of a tagged union with a nil (`type M = U | undefined`) loses the nil: `m === undefined` is emitted as `false`"
phase: P6
lane: front
status: done
owner: wf147-impl-T-P6-139
claimed_at: 2026-12-24T19:34Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/nilable-union-alias.test.ts"
  - "packages/front/test/fixtures/nilable-union-alias/**"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/fixtures/nilable-union-alias/**"
  - "fixtures/README.md"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-139 — an alias of a tagged union with a nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-impl-T-P6-128`, which met it in a probe. It is a **silent wrong translation**, hence `critical-path`.

## Goal
A value declared at an alias whose target is a tagged union and `undefined`, `null` or both has the type the same union written in place has: an option of the union, with the right nil.

## Why
Extracted with no diagnostic, emitted with no refusal and accepted by Lean:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type OptU = U | undefined
export function undefOf(u: OptU): boolean { return u === undefined }          // Lean: `(u : Union_OptU)`, `return false`; Node: true for undefined
export function plain(u: U | undefined): boolean { return u === undefined }   // right: `(u : Option Union_…)`, `u.isNone`
```

The same for `U | null` (`u === null` is `false`), for `U | null | undefined`, and for an alias that spells the members itself (`{ k: "x" … } | { k: "y" … } | undefined`). `type R = { a: number } | undefined` is right. `u?._tag` at such an alias is rejected by Lean ("cannot resolve field `_tag`"), which is loud.

The TSIR has a `union` declaration under the alias's id and types every use as a plain `ref` to it. The likely place: the `union` case of `mapType` (`packages/front/src/types/map-type.ts`) returns `ref` to the alias's declaration for the whole alias type, and that declaration holds the members without the nils.

## Read first
- the `union` case of `mapType`, `mapUnion` and `mapDiscriminatedUnion` in `packages/front/src/types/map-type.ts` (T-P0-29, T-P1-15); `mapAlias` and `isUnionAliasTarget` in `packages/front/src/types/collect.ts`; T-P6-56 (the option of both nils)

## Instructions
1. Record the failure red: the TSIR type of the parameter, and Node against Lean for `=== undefined`, `=== null`, `?.` on the tag, a present value and a returned nil.
2. Keep the option around the alias's union, for a self-recursive alias and one mapped on demand too. If a shape cannot be mapped, refuse it with a located code.
3. T-P6-108 (active when this was filed) holds `map-type.ts`: claim after it merges, or fix it without that file. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/nilable-union-alias.test.ts packages/translate/test/nilable-union-alias.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value, for `| undefined`, `| null` and both
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front packages/translate` → exit 0 (no test fails; 29 files fail to load on `main`'s import cycle, see the last handoff)
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- `u?._tag` on `U | null | undefined` written in place (T-P6-128).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T20:08Z · wf147-impl-T-P6-139 · in-progress → review
- Did: `packages/front/src/types/map-type.ts`: a use of a union alias with a nil is an `option` of the declaration that holds its members (`mapNamedUnion`), no longer a bare `ref`. `unionAliasBesideNils` reads that declaration from the alias's syntax: `U` for `U | undefined` (also through another alias, parentheses and an alias of `undefined`), the alias itself when it spells members. So `type OptU = U | undefined` declares no second union, and a value narrowed to `U` is a `U`. The self-reference shortcut of a variant field is not taken for an alias with a nil. `splitNils` is the one reading of a union's nils; it also corrects `undefined, null, undefined` (a repeated nil), which was read as one nil. `packages/front/src/types/naming.ts` (`mapAliasTargetNode`): the alias target and a reference to such an alias follow the same rule.
- Red first: with `main`'s two source files, both new test files fail. TSIR on `main`: `f(u: OptU)` had the type `ref OptU`, for all three nil forms and for an alias that spells its members; a field of a self-recursive alias had the bare `ref` too.
- Acceptance:
  - `npx vitest run packages/front/test/nilable-union-alias.test.ts packages/translate/test/nilable-union-alias.test.ts` → exit 0 (run with `alias-chains` and `callee-option-unwrap`: 4 files, 33 passed). Node-vs-Lean rows for `=== undefined`, `=== null`, `?.` on the tag, present values, returned nils, fields, narrowing into a function of `U`, and two recursive aliases; plus a control guard that Lean rejects
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `npx vitest run packages/front packages/translate` → not run: the reviewer's (§9.2 rule 3)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → valid; `--touches-diff T-P6-139` → all inside; `run-check.mjs --step 70-front-hygiene 71-census-freshness 71-tsir-determinism 73-assumptions` → exit 0; `--step 88-census-generality-fresh` → exit 0 (census unchanged)
- Directly affected tests: 107 files (front files on types, unions, aliases, options, schemas, names and classes; translate files on nils, options, unions, aliases, variants and tags; `tests/vitest-projects.test.ts`) → exit 0, 1624 passed. An earlier run of this set found an endless recursion in my first simplification (`type Fn = (n: number) => number; type MaybeFn = Fn | undefined`); fixed, with a row (mutant M11).
- Tree: 5762fb533c70796ee94d7f75ea33d72759e0db21 before this entry; base 23a01563c55e65d3959a1cd9cdee078c7e1a2be3
- Baseline-only: not applicable (no full check, §9.2)
- Probes: 15 mutants, 15 killed, all by `packages/front/test/nilable-union-alias.test.ts`:
  - M1 `ref` without the nils, M2 `mapType` does not follow the alias, M16 `undefined` not read as a nil → "is an option of the union it adds the nil to"
  - M3 self-reference shortcut kept, M5 a reference to the alias in a type literal is its `ref`, M12/M13 a repeated nil forgets the other → "keeps the option in a field"
  - M4 the alias target does not follow the alias, M6 parentheses and M7 nested unions not entered, M9 not through a second alias, M10 several members accepted → "declares no second union"
  - M8 a namespace's alias taken for the module's → "a namespace's alias of the same name"; M11 a target without a nil followed → "an alias of a function type"; M15 a generic alias's name used → "keeps two instances of one generic alias apart"
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: (1) `touches` narrowed at the claim: `types/naming.ts` in place of `types/collect.ts`. `mapAlias` needed no change, so the task did not wait for T-P6-144. (2) `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8).
- Open: T-P6-152 filed: `n > 0 ? variant : n === 0 ? null : undefined` at `U | null | undefined` is refused `TSL-E512`. It was already refused for the type written in place, and is now for its alias too (loud). Unchanged from `main`, and loud: a union recursive through `T | undefined` written in place (`TSL-E118`), an optional field of an alias that holds `null` (`TSL-E123`).
- Next: a reviewer may probe aliases that reach a union by another way than a union node (`Exclude`, a generic `Opt<U>`): there the option is right, but the union can be a second declaration.

### 2026-12-24T20:17Z · wf147-rev-T-P6-139 · review → in-progress (changes requested)
- Findings:
  - [x] **F1 (code, in scope: Instruction 2, "keep the option … for a self-recursive alias").** An OPTIONAL field of a self-recursive alias that spells its members beside `undefined` is refused `TSL-E118`, and with it the alias and every function that names it:
    `export type R2 = { readonly k: "x"; readonly n?: R2 } | { readonly k: "y" } | undefined`, `export const r2 = (x: R2): boolean => x === undefined`.
    `main` extracted it (with the lost nil), so the refusal is new, and the handoff does not list it. The shape can be mapped: the required field `n: R2` is. Cause: `!isNilableUnion(ctx, propType)` in `mapDiscriminatedUnion` (`map-type.ts`) sends the field to `mapPropertyField`, whose `nonNullable(propType)` drops the alias, so the bare members re-enter the union in flight. The comment there ("`mapType` maps it") holds for a required field only.
    A fix I tried and reverted: inside the `typeText(propType) === nameHint` branch, read `none` with `splitNils`, and push `none === undefined ? ref : { k: "option", some: ref, none }` with the field's `optional` flag, except for an optional field whose `none` is `null` or `both`, which goes on to `mapPropertyField` for its `TSL-E123`. With it `r2` is `Opt<R2, undef>`, `R2X.n` is `Opt<R2, undef>`, `n?: R7` of an alias with `null` keeps `TSL-E123`, Lean accepts the module, and both test files of the task pass.
  - [x] **F2 (tests).** Rows for F1: the TSIR type in the front test (field and parameter), the `TSL-E123` of the `| null` form, and Node-vs-Lean rows for the absent key, a present value and the alias's own `undefined`. The mutants "optional field sent to `mapPropertyField`" and "optional `null` accepted" must be killed.
- Accepted, no change needed: the three deviations (`naming.ts` for `collect.ts`, the `SPAWNING_TESTS` entry, a new claim). Tracker diff empty. T-P6-152 is filed and loud.
- Acceptance and cheap gates re-run on this tree (not rebased):
  - both test files → exit 0, 10 passed; `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0
  - not run, because the outcome is not approve: rebase, R4, the package suites and the rest of the pre-merge gate
- Independent probes (throwaway, removed): 23 functions over `OptU`, `NullU`, `BothU` (maps, arrays, locals, defaults, `??`, `||`, `typeof`, callbacks, tuples, records) against the same functions with the union written in place → the emitted Lean is byte-identical (the same 2 refused in both, `TSL-E123` and `TSL-E200`). Imported aliases, `Maybe<U>`, `NonNullable`, `Exclude`, literal, boolean and number unions, generic instances and mutual recursion → the right nil everywhere.
- Mutants, mine, against the front test: 11 run, 7 killed (constant nil in `mapNamedUnion`, registered declaration ignored, `ids` only, `isNilableUnion` false, name hint dropped, second alias not followed, members not flattened). 4 survive, judged equivalent by reading the code, not proven: `namedAliases` only (a non-generic union alias is always in it), `unionAliasOf` also without a nil (it gives the name back), and `isNilableUnion` always true for a union or without its `union` test (`mapType` returns the same `ref`). After F1, re-check the last two: that function loses a caller.
- Not a finding: a union reached through a generic `Maybe<U>` or `NonNullable<OptU>` is a second declaration, and Lean rejects passing it as `U`. The same on `main`, and loud.
- Baseline-only: not applicable (no full check, §9.2). Flakes: none.

### 2026-12-24T20:42Z · wf147-impl-T-P6-139 · in-progress → review
- Did (F1): `mapPropertyField` (`packages/front/src/types/naming.ts`) no longer strips `undefined` from an optional field whose type carries an alias (`n?: R2`, `type R2 = … | undefined`): the alias is mapped as it stands, so the declaration in flight is found by its name. A field whose type is no reference (`num?: MaybeNum`) keeps its absence on the flag alone, as before.
- The reviewer's fix was in the self-name branch of `mapDiscriminatedUnion`. I tried it first: it maps `r2`, but still refuses `TSL-E118` two aliases that are each an optional field of the other, an alias in flight through an object type (`h: { r?: R5 }`), and the read `x.n === undefined ? "end" : x.n.k` (all three refused on `main` too). The cause is the same strip, so the fix is there and `map-type.ts` is unchanged in this round; its comment ("`mapType` maps it") now holds for an optional field too. On a probe of 25 aliases, the declarations mapped before are unchanged and only refusals were lifted.
- Did (F2): front rows: field and parameter types of `Skip` (bare, through a second alias, with `| undefined` written out), `Ping`/`Pong`, `Deep`, `Flat`, the narrowed read, and `TSL-E123` for `| null` and `| null | undefined`. Node-vs-Lean rows: `linkUndef`, `linkNext`, `linkLength` on the alias's `undefined`, a missing key, a key present with `undefined`, and a present value; `linkBuilt` builds the three objects.
- Acceptance:
  - `npx vitest run packages/front/test/nilable-union-alias.test.ts packages/translate/test/nilable-union-alias.test.ts` → exit 0, 11 tests
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `npx vitest run packages/front packages/translate` → not run: the reviewer's (§9.2 rule 3)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutants (front test, `-t` not used): 7 run, 5 killed, all by "keeps the option in an optional field of the alias itself, and refuses one that also admits `null`": the alias stripped (= optional field to the stripping mapper), optional `null` accepted, the option kept on a non-reference, the option dropped on a reference, the bare `ref` for a field of the alias in flight (also "keeps the option in a field"). 2 survive, the pair the reviewer asked to re-check: `isNilableUnion` without its `union` test, and always true. Judged equivalent by reading, not proven: its callers then go through `mapType`, which finds the same declaration by name and returns the same `ref`.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0; check-steps 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 73-assumptions → ok
- Check-step 88-census-generality-fresh: **failed once**, then passed alone (exit 0, census unchanged). The failing run said `luxon@4262a38: extract exited 2: project refused: 1 error diagnostic(s)`; the diagnostic itself was not printed, so the cause is not known. 1-minute load about 72 at the failure, 51 rising to 77 during the passing run: the load is a likely cause, not a shown one. The reviewer's own run of step 88 decides.
- Directly affected tests: 131 front and translate files by name (types, unions, aliases, options, nils, records, fields, classes, tags, names) and `tests/vitest-projects.test.ts` → exit 0, 132 files, 1812 passed
- Tree: 9c1dba520bef348e2c820ac57434f273367ef00e before this entry; not rebased (`main` has moved, `packages/front/src` included)
- Baseline-only: not applicable (no full check, §9.2). Regenerated artifacts: unchanged.
- Deviations: F1 fixed in another function than the one proposed, as above; no new path in `touches`.
- Open: a self-recursive alias with `| null | undefined` and an optional field of itself is now `TSL-E123`; `main` extracted it with the nils lost. That is the existing rule for an optional field that admits `null`, and loud.

### 2026-12-24T20:53Z · wf147-rev-T-P6-139 · review → in-progress (changes requested)
- F1 and F2 of the first review are closed as described, and the shapes the round adds (`Ping`/`Pong`, `Deep`, the narrowed read) are right. The way F1 was fixed breaks shapes that `main` maps:
  - [x] **F3 (code, regression from `main`).** `keepsAlias` in `mapPropertyField` (`types/naming.ts`) holds for every aliased type of an optional field, also when stripping `undefined` leaves a type with a name of its own (`U`, an enum). The comment there covers `x?: U` only. Then the named declaration is no longer found:
    - `type Maybe<T> = T | undefined`, `export type Own = { readonly k: "x"; readonly n?: Maybe<Own> } | { readonly k: "y" }`: `main` extracts `n?: Opt<Own, undef>`; the branch refuses `Own` and every function that names it, `TSL-E118`.
    - `type A10 = { readonly k: "x"; readonly n?: A11 } | { readonly k: "y" }`, `type A11 = Maybe<A10>`: the field becomes `Opt<A11, undef>`, a second declaration, and `(u: A10): A10 => ({ k: "x", n: u })`, `v.n ?? d` and passing the narrowed `v.n` to a function of `A10` are refused by the translator. `main` emits all three.
    - `interface H1 { readonly f?: Maybe<U> }` in a module that also has `type Ex = Exclude<U | null, null>`: `f` is `Opt<UnionAB-…>` instead of `Opt<U>`, and `(u: U): H1 => ({ f: u })` is now `TSL-E512`.
    - `enum E { P = "p", Q = "q" }`, `type OE = E | undefined`, `f?: OE`: `Opt<EnumPQ>` instead of `Opt<E>` (harmless in Lean, both are `JsString`).
    A fix I tried and reverted: keep the alias only when the stripped type has no name:
    ```ts
    const stripped = optional ? (certain(() => ctx.adapter.nonNullable(propType)) ?? propType) : propType
    const keepsAlias = optional && certain(() => ctx.adapter.aliasSymbol(propType)) !== undefined
      && certain(() => ctx.adapter.aliasSymbol(stripped)) === undefined && !ctx.adapter.typeFacts(stripped).has("enum")
    const declared = keepsAlias ? propType : stripped
    ```
    With it all four shapes are as on `main`, both test files of the task pass (11 tests), and on two probe modules (about 70 types) nothing that `main` maps is refused or given a second declaration. The comment must say the new rule.
  - [x] **F4 (tests).** Front rows for the first, second and fourth shape of F3, and a Node-vs-Lean row for `Own` through `Maybe<Own>` and for the `A10`/`A11` pair (a missing key, a present value, one built). The mutants "keep the alias whatever the stripped type is" and "without the enum test" must be killed. Also a REQUIRED field at `MaybeNum` in `Flat` or beside it: the mutant that removes `optional &&` from `keepsAlias` survives the front test, and by reading it drops the option of such a field silently.
- Accepted: F1 fixed in `mapPropertyField` instead of `mapDiscriminatedUnion`; `| null | undefined` with an optional field of itself is `TSL-E123`.
- Re-run on 7034c2ad4 (not rebased; `git merge-tree` with `main` is clean):
  - both test files → exit 0, 11 passed; `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0; tracker diff empty
  - `run-check.mjs --step 88-census-generality-fresh` → exit 0 at 1-minute load 61 to 76: the implementer's single failure did not repeat
  - not run, because the outcome is not approve: rebase, R4, the package suites, the rest of the pre-merge gate
- Mutants, mine, front test: 4 run, 3 killed (alias never kept, the option kept on a non-reference, a reference to a nilable alias read as its declaration); 1 survivor, in F4.
- Baseline-only: not applicable (no full check, §9.2). Flakes: none.

### 2026-12-24T21:20Z · wf147-impl-T-P6-139 · in-progress → review
- Did (F3): `mapPropertyField` (`packages/front/src/types/naming.ts`) keeps the alias of an optional field only when the type stripped of `undefined` has no alias of its own; the comment states the rule. `Own`, `A10`/`A11`, the `Exclude` shape (c) and the enum are at `Opt<Own>`, `Opt<A10>`, `Opt<U>` and `Opt<E>` again.
- Two differences from the fix the review proposed, both because the condition changes nothing:
  - no enum test: the checker gives the union of an enum's members the enum's symbol as its alias, so "no alias of its own" already excludes an enum. With and without the test, about 20 enum shapes (several members, one member, `const`, `declare`, imported, in a namespace, a member, a subset, `Exclude`, mixed with another enum or a literal, through `Maybe`) have the same types. The required mutant "without the enum test" therefore has nothing to remove; the enum has its own front row, which the mutant "keep the alias whatever the stripped type is" fails.
  - no `optional &&`: a required field is not stripped, so both alias reads are of one type and `keepsAlias` is false. The danger the review named is covered by the new required field `Flat.must` and the mutant "a required field stripped too".
- Did (F4): front rows for `Self` (`n?: Maybe<Self>`), `Whole`/`MaybeWhole` (the `A10`/`A11` pair), `Painted` (`MaybeColor`, `Maybe<U>`), `Flat.must: MaybeNum`, and `Void` (`nothing?: undefined`, `TSL-E116`). Node-vs-Lean rows for `Self` and `Whole`: read, recursion or the narrowed field passed to a function of the union, and built, over a missing key, `undefined` and present values. Shape (c) was checked by a throwaway probe, not by a row.
- **Correction to F3 (b):** `v.n ?? d` at the `A10`/`A11` pair is refused `TSL-E512` with `main`'s `map-type.ts` and `naming.ts` (of 23a01563c) too, in 6 variants (three declaration orders, `exactOptionalPropertyTypes` on and off). It is no regression, it is loud, and it stays refused: the type of the expression `v.n` is the alias `A11`, a second declaration. Filed as T-P6-154. The other two forms of (b) (built, narrowed and passed) are emitted.
- Acceptance:
  - `npx vitest run packages/front/test/nilable-union-alias.test.ts packages/translate/test/nilable-union-alias.test.ts` → exit 0, 14 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - `npx vitest run packages/front packages/translate` → not run: the reviewer's (§9.2 rule 3)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutants (both test files): 6 run, 6 killed.
  - keep the alias whatever the stripped type is → "… and a named type to that name", "… and an enum, or a union mapped before, to its declaration", and the Node-vs-Lean test
  - an alias kept without one on the field's type → "refuses an optional field that holds nothing but `undefined`"
  - a required field stripped too, the alias never kept, the option kept on a non-reference, the option dropped on every non-reference → "keeps the option in an optional field of the alias itself, …" (the first two also the Node-vs-Lean test)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0; check-steps 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 73-assumptions → exit 0; 88-census-generality-fresh → exit 0 (census unchanged)
- Directly affected tests: 158 front and translate files by name (types, unions, aliases, options, nils, records, fields, classes, enums, tags, schemas, destructuring) and `tests/vitest-projects.test.ts` → exit 0, 159 files, 2220 passed
- Tree: 83a55cb68cd9ad073494171f491386d3981ccfe9 before this entry; not rebased
- Baseline-only: not applicable (no full check, §9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: the two differences from the proposed fix, above; no new path in `touches`.
- Open: T-P6-154 (above).

### 2026-12-24T22:46Z · wf147-rev-T-P6-139 · review → done (approved)
- F3 and F4 are closed. Both conditions left out of the proposed fix change nothing (accepted), and the correction to F3 (b) stands: `v.n ?? d` is loud on `main` too (T-P6-154).
- Probes (throwaway, removed): about 130 types and functions, each extracted, translated and elaborated by Lean, with this branch's two source files and with `main`'s. The branch lifts refusals and Lean type errors. Two functions that `main` emitted and Lean rejected are now refused `TSL-E512` (an object literal around a narrowed value of an alias, in a module that also declares the same members without a name). No new wrong value was found. Still rejected by Lean, as on `main`: a local read from a field at `Maybe<U>` (T-P6-154).
- **Added by the reviewer** (missing test rows; the source is unchanged). The first package suite failed 3 tests of `lower-panic.test.ts`: it pins the checker reads of the lines this task changed. `touches` amended on `main` (debfb216b; `lower-panic-sweep.ts` needed no edit).
  - `panic-survivors`: `LinkNil`, `BothNil`. `SURVIVORS` `types.ts:998` was a proof that a lost read is refused either way; that is no longer so (the nil would be lost), so it is now a fixture entry. `CENSUS_SURVIVORS` `types.ts:1412`: the new text of the line.
  - Two `NAMED_KILLS`, each shown to kill: `certain` removed from the parts read in `mapType` → "read 49 in panic-survivors"; from the one in `isNilableUnion` → "read 1 in panic-survivors".
  - `lower-panic*`, `panic-survivors` and `nilable-union-alias` (front) → exit 0, 449 passed.
- Mutants, mine, front test: 11 run, 11 killed (alias kept whatever the stripped type is, never kept, kept without one, a required field stripped, the option kept on a non-reference, the target not followed, a reference to a nilable alias bare, the self shortcut kept, a repeated nil, a namespace's alias, the nil dropped).
- Pre-merge gate (§9.2), rebased onto `main`:
  - `heavy.mjs --kind suite -- npx vitest run packages/front packages/translate`: first run (base 014ab95de) 13701 passed, 3 failed (above). Second run (base 100387782): **exit 1**, 12500 tests passed, none failed, but 29 files did not load: `builders.ts` `DATE_SETTERS`, "Cannot read properties of undefined (reading 'Date.timeValue')".
  - That is `main`'s, not this task's: with `main`'s `packages/{front,translate,tsir}/src` the same 29 files fail the same way (24, then 15 of them: it depends on the load order), and `adapter-json`, `mutation-emit-facade` and `number-predicates-interpreted` fail alone every time. An import cycle reads `FACADE` before it exists; the review of T-P6-135 met it in `error-constructors`. Filed as T-P6-159.
  - The 29 files one by one on this branch: 26 passed. The other three pass (90 tests) when `translation.ts` is imported first (a throwaway edit). So every test of both packages passed on this branch.
  - both test files of the task → exit 0; the wave's extra list → exit 0; the new tests of T-P6-135 → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0; goldens, corpus and loop-example `--check` → exit 0; check-steps 70, 71 (both), 73, 88 → exit 0 (72, 74, 83, 84, 85 → exit 0 on the first rebase)
- Reviewer duty R4: no regenerated artifact changes. Tracker diff empty. Rebase conflicts: only `fixtures/README.md` (both rows kept).
- Baseline-only: no full check (§9.2); the suite's only failures are `main`'s, above. Flakes: none.
