---
id: T-P6-168
title: "The elements of a `Set<undefined>` or `Set<null>` are read as strings, so the set is silently empty"
phase: P6
lane: front
status: done
owner: wf157-impl-T-P6-168
claimed_at: 2026-12-25T01:45Z
size: S
priority: critical-path
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/set-of-nils.test.ts"
  - "packages/front/test/fixtures/set-of-nils/**"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/collection-constructor-refusals.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-385                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-168 — a set whose elements are nils

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf155-impl-T-P6-163`.

## Goal
A `Set<undefined>`, a `Set<null>` or a set of an option is a located refusal, as such a `Map` key already is (`TSL-E113`), or is modelled exactly. No emission treats its elements as strings.

## Why
`TsLean.JsKey` has the constructors `num`, `str` and `bool` only. `setKey` (`packages/translate/src/facade.ts`) answers `JsKey.str` for every other element type, so the elements are read by a `filterMap` that keeps the string keys. The Lean compiler accepts these three, and each computes on a set that cannot hold `undefined`; in Node a set holding `undefined` gives `[undefined]`, `1` and `1`:

```ts
export function direct(s: Set<undefined>): (number | undefined)[] { return [...s] }
export function loc2(s: Set<undefined>): number { const xs = [...s]; return xs.length }
export function iter(s: Set<undefined>): number { let n = 0; for (const x of s) n++; return n }
```

`const xs: (number | undefined)[] = [...s]` was rejected by Lean until T-P6-163 gave the local its type; it is accepted since then and has the same wrong meaning. Building such a set (`s.add(undefined)`) and `(s: Set<number | undefined>) => [...s]` are rejected by Lean, which is loud.

## Read first
- The `Map` and `Set` cases of `packages/front/src/types/structural.ts` (`isMapKey`), `setKey` in `packages/translate/src/facade.ts`, `setValues` in `packages/translate/src/expr.ts`, T-P6-146

## Instructions
1. Record the failures red against Node.
2. Refuse the element types that no `JsKey` constructor holds. Find what the corpora have of them first (records, arrays, enums, literal unions), so that nothing now translated correctly is refused.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/set-of-nils.test.ts` → exit 0
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A new constructor of `JsKey`, unless the refusal costs coverage.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:11Z · wf157-impl-T-P6-168 · in-progress → review
- Did: `mapSetOf` (`packages/front/src/types/naming.ts`) is now the one place that maps a `Set` or `ReadonlySet`, called by the checker path (`structural.ts`) and the alias-syntax path (`naming.ts`). It refuses `TSL-E113` an element type that is `undefined`, `null`, an option or `bigint`: the primitives no `JsKey` constructor holds. Title and hint of the code (`codes.ts`), its row in spec 008 (1.113), `spec/README.md` 1.390, CCR-EL-385; one entry in the site list of the panic sweep.
- Red first (instruction 1), base 9983c69cc, emitted Lean `#eval`ed on a set or map of one element, where Node answers 1: `loc2(Set<undefined>)`, `optn(ReadonlySet<number | undefined>)`, `lit1(ReadonlySet<1>)`, `litT(ReadonlySet<true>)`, `mlit(ReadonlyMap<1, number>)` → 0 each. The text of `Set<bigint>` and `Set<null>` has the same `JsKey.str` filter.
- What was not refused before and why it stays: string, number, boolean, string literal, literal union, template literal, enum are held by a key. Objects, tuples, functions, `Date`, `void` and `number | string` were already `TSL-E304`, `unknown` E101, `symbol` E102; they are left alone because the visited set of an explicit-stack walk needs a set of records to map.
- Cost: any function that only names such a set (`s.size`) or a record with such a field is refused too, as for a map key. No corpus or census outcome changed.
- Acceptance:
  - `npx vitest run packages/front/test/set-of-nils.test.ts` → exit 0, 15 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-168`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `check-registries`, `check-links`, `check-ccr`, `tsl-census.mjs --corpus generality --check`, and `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `71-census-freshness` and the ten static steps of §9.2 rule 3.
- Affected test files, 18 in one run before the rebase → exit 0, 1668 passed (front: types, explicit-stack-walk, call-flows, ownership-integration, ownership-exact, the four lower-panic files, record-class-wider-value, panic-survivors, generic-recursive-interfaces, collection-constructor-refusals, set-of-nils; translate: set-has, collection-constructors-annotated; drt: arbitrary; tests/vitest-projects). After the rebase: set-of-nils, collection-constructor-refusals, types, lower-panic-fixtures, nil-container-local → exit 0. Package suites: not run, the reviewer's (§9.2).
- Tree: c059ebb87827b522cd09afd8eb62b9461abd8f30 (before this entry); base commit 733466dd0
- Baseline-only: not judged, no full check (§9.2)
- Probes: implementer mutations, 9 of 9 killed by `set-of-nils.test.ts`:
  - `undef` removed → `spreadUndefined`, `spreadLocal`, `throughAlias`, `throughField`; `null` removed → `loopNull`; `option` removed → `loopOption`, `spreadNullable`, `spreadBothNils`; `bigint` removed → `spreadBigint`
  - guard removed, guard inverted → `spreadUndefined` and others
  - alias path back to the old code → `the alias and the record that name such a set ...`; checker path back → `spreadUndefined` and others
  - refusal of the element itself not returned → survived at first; killed after the row `an element type that is refused itself keeps its own code`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits of this branch
- Deviations: 1. **the claim broke the §14 load guard**: the script read 3.6 % idle and claimed in the same command without testing it. Work (worktree, install, tests) started only once the guard read 58.1 %, 7 minutes later. 2. `touches` widened in the claim commit, before any edit: `naming.ts` (the second place that maps a `Set`), `codes.ts`, `lower-panic-sweep.ts`, `collection-constructor-refusals.test.ts`, spec 008, `spec/README.md`. 3. `bigint` is refused too, which the Goal does not name; instruction 2 does (a type no constructor holds). 4. `setOptionalFromNums` (`new Set<number | undefined>(nums)`) is still `TSL-E205`, with another reason: the constructed set has no type now; its test row says so.
- Open: T-P6-171 filed: `Set<1>`, `Set<true>` and `Map<1, V>` have the same silent wrong value through `setKey`; a constructor holds those, so they are to be modelled.
- Next: the reviewer runs `packages/front`. T-P6-155 also adds a `spec/README.md` revision: renumber on rebase.

### 2026-12-25T02:15Z · wf157-rev-T-P6-168 · review → in-progress
- Verdict: **changes requested**. The refusal of nils, options of primitives and `bigint` is right on every path probed (parameter, alias, generic alias, field, array element, map value, result, local, function type, private generic instance). The option case is too wide.
- Findings:
  - [x] **1. A set of an option of an object is refused `TSL-E113` at the type, so code now translated correctly is refused** (instruction 2; `isKeylessPrimitive`, `packages/front/src/types/naming.ts`: `t.k === "option"` does not look at `t.some`). R-Identity already refuses `Set<P | undefined>` `TSL-E304` wherever such a set is used (`isPrimitiveIdentityType` looks through the option), so there was no silent wrong value to close. Reproduced, primary checkout against branch:
    - The visited set of an explicit-stack walk. In `packages/front/test/fixtures/explicit-stack-walk/input.ts` with `new Set<Node | undefined>()` and `new Set<Role | undefined>()` for `seen`, `names`, `keys` and `twoResults` have on main the same TSIR (spans apart) as with `Set<Node>`: the set is dropped. On the branch all three are refused. The comment of `isKeylessPrimitive` gives this walk as the reason objects are left alone.
    - A record field. `interface B { readonly n: number; readonly s: ReadonlySet<P | undefined> }` and `(b: B) => b.n` are extracted on main and refused on the branch; with `ReadonlySet<P>` they are extracted on both.
    - The code also disagrees with its own texts: `spec/README.md` 1.390 says "an option of a primitive" and "a set of objects stays `TSL-E304`".
    - Fix: judge an option by what it holds, and leave an option of an object to R-Identity. Careful: `isMapKey(t.some)` alone is not enough. An option of `bigint` and an option of an enum (`some` is a `ref` to the enum's declaration) are extracted on main with the silent wrong meaning and must stay refused; an option of a record, array, tuple, `Date` or union of kinds is an object to R-Identity and must not be.
  - [x] **2. Rows for 1**, each shown to kill its mutant: the walk with `Set<Node | undefined>` extracted; a function over a record with a `ReadonlySet<P | undefined>` field it does not read extracted; `[...s]` over `Set<P | undefined>` refused `TSL-E304`; `Set<Level | undefined>`, `Set<"a" | "b" | undefined>` and `Set<bigint | undefined>` refused `TSL-E113`.
  - [x] **3. Texts:** spec 008 (the 1.113 row and the `TSL-E113` row) says "an option"; say "an option of a primitive", and that a set of an option of an object is `TSL-E304`.
- Commands → exit 0 each: `npx vitest run packages/front/test/set-of-nils.test.ts` (15 passed), `gen-tsir-goldens --check` (53 identical), `gen-corpus-lean --check`, `gen-loop-examples --check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-168`, `check-registries`, `check-links`, `check-ccr`, and `explicit-stack-walk`, `collection-constructor-refusals`, `set-of-nils` in one run. Tracker diff empty. Package suite, R4 and rebase: not run (no approval).
- Mutations: 13 of 14 killed by `set-of-nils.test.ts` (each kind removed, the guard off, `!isMapKey` in its place, `bool` and `lit` added, code, message, diagnostic not returned, each of the two paths unguarded). Survivor: `depth + 1` → `depth` in `mapSetOf`, the depth count both old copies had; not a finding.
- Deviations: 1 (load guard) recorded, no effect on the result. 2, 3 and 4 accepted. T-P6-171 covers the literal-keyed sets.
- Baseline-only: not judged, no full check (§9.2)
- Next: the implementer fixes 1 to 3; main has moved (T-P6-164), rebase before the next handoff.

### 2026-12-25T02:27Z · wf157-impl-T-P6-168 · in-progress → review
- Did: the three findings of the review, on the branch rebased onto b493dfb67 (one append-only conflict in `fixtures/README.md`, both rows kept).
  - **1.** `isKeylessPrimitive` (`packages/front/src/types/naming.ts`) refuses an option only when R-Identity's own predicate (`isPrimitiveIdentityType`, with the mapper's declarations as its enum resolver) calls what it holds primitive. An option of anything else keeps main's outcome: its type is mapped and a use of the set is `TSL-E304`.
  - **2.** Rows in `set-of-nils.test.ts`: `walk` with `Set<Node | undefined>` extracted and its set dropped; `unreadField` over `Holder` extracted; `optionalObjects` `TSL-E304`; `spreadEnumOption`, `spreadLiteralsOption`, `spreadBigintOption` `TSL-E113`, each run in Node.
  - **3.** Spec 008 (1.113 row and the `TSL-E113` row) says "an option of a primitive" and that a set of an option of an object is `TSL-E304`; `spec/README.md` 1.390 and the provenance row say the same.
- Probe, main against branch, 28 declarations: the only changes are `TSL-E113` for sets of an option of an enum (also imported, through a field, an alias and a generic alias), literal, literal union (also imported), template literal or boolean, all extracted on main. Options of a record, array, tuple, `Date`, function, tagged union and `number | string` are `TSL-E304` on both. `names`, `keys` and `twoResults` of `explicit-stack-walk` with `Set<Node | undefined>` and `Set<Role | undefined>` are extracted on both.
- Acceptance:
  - `npx vitest run packages/front/test/set-of-nils.test.ts` → exit 0, 20 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-168`, `gen-corpus-lean --check` (158 byte-identical), `gen-loop-examples --check`, `check-registries`, `check-links`, `check-ccr`, `tsl-census.mjs --corpus generality --check`, and `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with `71-census-freshness` and the ten static steps of §9.2 rule 3.
- Affected test files, 18 in one run (the list of the first handoff, with nil-container-local for drt arbitrary) → exit 0, 1623 passed. Package suite: not run, the reviewer's (§9.2).
- Tree: 325535a2e0e147d596cf8f83201de620d5d0481f (before this entry); base commit b493dfb67
- Baseline-only: not judged, no full check (§9.2)
- Probes: implementer mutations of the new rule, 10 of 10 killed by `set-of-nils.test.ts`:
  - every option refused (the old code) → `a set of an option of an object is left to R-Identity ...`, `the visited set of a walk is dropped ...`
  - every `ref` taken for an enum → the same two
  - `isMapKey(t.some)` in its place → `spreadEnumOption`, `spreadLiteralsOption`, `spreadBigintOption`; no enum resolver → the first two
  - no option refused → `loopOption` and others; option test inverted, enum test inverted → rows of both kinds
  - `undef` removed → `spreadUndefined` and others; `null` removed → `loopNull`; `bigint` removed → `spreadBigint`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits of this branch
- Deviations: none new
- Open: none new (T-P6-171 stays for the literal-keyed sets)
- Next: the reviewer runs `packages/front` and the pre-merge gate; main has moved past the base by plan commits and 62bd1a1b7 (census worker timeout).

### 2026-12-25T02:54Z · wf157-rev-T-P6-168 · review → done
- Verdict: **approved**, merged under §9.2. Findings 1 to 3 of the last review are closed. The predicate is the one R-Identity uses at a set (`ownership/integrate.ts`), so a set of an option is refused `TSL-E113` exactly where R-Identity would let it through.
- Added by the reviewer (§9.2 rule 2): the row `spreadLiteralOption` (`Set<"a" | undefined>`). The mutant "an option of one literal is not refused" survived without it and is killed with it.
- Acceptance, each → exit 0: `npx vitest run packages/front/test/set-of-nils.test.ts` (21 passed), `gen-tsir-goldens --check`; `pnpm check` deferred to the sentinel (§9.2).
- Mutations: 11 run, 11 killed after the added row (options of an enum, of a literal, of `bigint`, of `null` and of both nils kept; every option of a non-`ref` refused; enum test inverted; element type lost; alias path and checker path unguarded; code changed).
- Probe, main's `naming.ts` and `structural.ts` against the branch's, 22 functions over sets of nils and options, through generic records and functions, `Array.from`, a map value, a nested set, a function type, `new Set<number | undefined>()`: every set of a nil or of an option of a primitive goes to `TSL-E113`; `Set<string>`, `Set<L.A>` and an unread `Set<P | undefined>` stay extracted; options of an array, a tagged union and `number | string`, and `Set<void>`, stay `TSL-E304`. `Set<Set<undefined>>` moves from `TSL-E304` to `TSL-E113`, refused on both.
- Pre-merge gate on the branch rebased onto 365c78e22, each → exit 0: `heavy.mjs --kind suite -- npx vitest run packages/front` (RECORDED, 226 files, 10149 passed, record c8b1c248cc4a61fa), `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `check-registries`, `check-links`, `check-ccr`, check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, the ten static steps (exit 3, their pass), and the eight test files the wave names (312 passed).
- Main moved twice (T-P6-155, then T-P6-149). Rebased: `fixtures/README.md` rows kept, `spec/README.md` renumbered 1.390 → 1.391. After T-P6-155: 17 test files of the types, sets, panic sweep and `void` elements (1022 passed), the static steps, typecheck, the three generators and the spec checks → exit 0. After T-P6-149: its test, the set tests of both packages, typecheck, goldens, corpus, the static steps → exit 0.
- R4: no regenerated artifact changes.
- Deviations: the implementer's four accepted, as before.
- Baseline-only: not judged, no full check (§9.2)
- Flakes: none
