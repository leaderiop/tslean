---
id: T-P6-168
title: "The elements of a `Set<undefined>` or `Set<null>` are read as strings, so the set is silently empty"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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
