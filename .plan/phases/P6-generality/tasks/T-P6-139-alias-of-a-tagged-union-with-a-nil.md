---
id: T-P6-139
title: "An alias of a tagged union with a nil (`type M = U | undefined`) loses the nil: `m === undefined` is emitted as `false`"
phase: P6
lane: front
status: in-progress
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
- [ ] `npx vitest run packages/front packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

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
  - [ ] **F1 (code, in scope: Instruction 2, "keep the option … for a self-recursive alias").** An OPTIONAL field of a self-recursive alias that spells its members beside `undefined` is refused `TSL-E118`, and with it the alias and every function that names it:
    `export type R2 = { readonly k: "x"; readonly n?: R2 } | { readonly k: "y" } | undefined`, `export const r2 = (x: R2): boolean => x === undefined`.
    `main` extracted it (with the lost nil), so the refusal is new, and the handoff does not list it. The shape can be mapped: the required field `n: R2` is. Cause: `!isNilableUnion(ctx, propType)` in `mapDiscriminatedUnion` (`map-type.ts`) sends the field to `mapPropertyField`, whose `nonNullable(propType)` drops the alias, so the bare members re-enter the union in flight. The comment there ("`mapType` maps it") holds for a required field only.
    A fix I tried and reverted: inside the `typeText(propType) === nameHint` branch, read `none` with `splitNils`, and push `none === undefined ? ref : { k: "option", some: ref, none }` with the field's `optional` flag, except for an optional field whose `none` is `null` or `both`, which goes on to `mapPropertyField` for its `TSL-E123`. With it `r2` is `Opt<R2, undef>`, `R2X.n` is `Opt<R2, undef>`, `n?: R7` of an alias with `null` keeps `TSL-E123`, Lean accepts the module, and both test files of the task pass.
  - [ ] **F2 (tests).** Rows for F1: the TSIR type in the front test (field and parameter), the `TSL-E123` of the `| null` form, and Node-vs-Lean rows for the absent key, a present value and the alias's own `undefined`. The mutants "optional field sent to `mapPropertyField`" and "optional `null` accepted" must be killed.
- Accepted, no change needed: the three deviations (`naming.ts` for `collect.ts`, the `SPAWNING_TESTS` entry, a new claim). Tracker diff empty. T-P6-152 is filed and loud.
- Acceptance and cheap gates re-run on this tree (not rebased):
  - both test files → exit 0, 10 passed; `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `--touches-diff T-P6-139` → exit 0
  - not run, because the outcome is not approve: rebase, R4, the package suites and the rest of the pre-merge gate
- Independent probes (throwaway, removed): 23 functions over `OptU`, `NullU`, `BothU` (maps, arrays, locals, defaults, `??`, `||`, `typeof`, callbacks, tuples, records) against the same functions with the union written in place → the emitted Lean is byte-identical (the same 2 refused in both, `TSL-E123` and `TSL-E200`). Imported aliases, `Maybe<U>`, `NonNullable`, `Exclude`, literal, boolean and number unions, generic instances and mutual recursion → the right nil everywhere.
- Mutants, mine, against the front test: 11 run, 7 killed (constant nil in `mapNamedUnion`, registered declaration ignored, `ids` only, `isNilableUnion` false, name hint dropped, second alias not followed, members not flattened). 4 survive, judged equivalent by reading the code, not proven: `namedAliases` only (a non-generic union alias is always in it), `unionAliasOf` also without a nil (it gives the name back), and `isNilableUnion` always true for a union or without its `union` test (`mapType` returns the same `ref`). After F1, re-check the last two: that function loses a caller.
- Not a finding: a union reached through a generic `Maybe<U>` or `NonNullable<OptU>` is a second declaration, and Lean rejects passing it as `U`. The same on `main`, and loud.
- Baseline-only: not applicable (no full check, §9.2). Flakes: none.
