---
id: T-P6-382
title: "A tuple type that mentions another twice is written out at every place: the TSIR type of a chain of tuple aliases has a size exponential in its depth"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T11:17Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/shared-types.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/canonical.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/shared-types.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/nested-tuples-written-out.test.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/shared-types.test.ts"
  - "packages/translate/test/fixtures/shared-types/**"
  - "packages/translate/test/recorded/**"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "vitest.config.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/expr/cond.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/visited-set.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/write.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/claimed-tags-once.test.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/unknown.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "packages/tsir/src/builtins/throws.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/front/test/fixtures/no-prototype-deep/**"
  - "spec/changes/CCR-EL-438.md"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/front/test/empty-list-below-an-operator.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-438                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-382 — a chain of tuples, not written out

> **Filed 2026-12-26 by wf196-impl-T-P6-348**, found while measuring the other walks of `packages/front/src` for T-P6-348 (not its cause: that one was a yes/no search that forgot what it had read).

## Goal
The time and the size of an extraction do not double with each level of a chain of tuple aliases.

## Why
`type A0 = readonly [A1, A1]`, `type A1 = readonly [A2, A2]`, … over a record, and `function f(x: A0): A0`: 8 levels 0.6 s, 12 levels 3.0 s, 13 levels 4.1 s, 15 levels 32 s, all extracted. A tuple has no declaration in TSIR, so `mapTuple` writes the whole tree of 2^n nodes at each use, and each later pass walks it. The depth bound of the mapper (32, TSL-E118) stops no such type in time.

## Read first
- `packages/front/src/types/structural.ts`: `mapTuple`
- `packages/front/src/types/map-type.ts`: the depth bound, and how an alias of a tuple is answered (no reference to the alias)

## Instructions
1. Red first: the chain above, with a bound on the number of nodes of the TSIR type or of the calls of `mapTuple`, not on the time.
2. Measure first which of the two can go: the mapping of one tuple type again (an answer per type), and the tree in the TSIR text (a reference to the alias). The second changes the form of the output: read who compares tuple types by their text before you choose it.
3. Look at the other types without a declaration: a list, an option, a map and a function type with two mentions of an alias of the same kind.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nested-tuples-written-out.test.ts` → exit 0, the new case red before the fix
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Records, unions and what a tuple means in Lean.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T11:17Z · obj-O7 · claimed, with the decision on the output
Measured on small programs and on the 661 recordings and the goldens, with each tuple and each function type of a program put under a name by force.
- **What gets a name.** Only a type of two or more parts can double: a tuple and a function type. A list, an option, a map and a set hold one, and pass on what is inside.
- **Where the name comes from.** The content: `Tuple-<12 hex digits>`, `Function-<…>`, the digest of `canonicalJson` through `structuralName`, the functions `recordKey` uses, so "the same type" keeps one meaning when O5 and T-P6-277 change what a record's key holds. `-` is in no TypeScript identifier, so no name of the user is met. The user's own alias is not used: two aliases of one type would be two types in every comparison, and renaming one would change proofs elsewhere.
- **When.** By the type alone, never by how often this module meets it: a type that is named because a second function mentions it would change the text of the first one. The rule: it is written with 16 nodes or more, and something in it that has parts of its own stands there twice. A type inside it that has a name counts as one node. The largest such type in every recording and golden has 9 nodes, so no program changes; without a repeat a long tuple keeps its text, since it does not grow.
- **What is not shared with the `let` of T-P6-400.** The idea is the same (count what is written, share what is met again), but that rule may ask how often *this claim* meets a pair, because a `let` is local. A type's name is read by other declarations and by proofs, so it may not. The units differ too (steps, nodes).
- **Where the names live.** TSIR has `alias` declarations and the format does not change. The front end works on shared objects and writes the names last; the translator turns them back into shared objects first. Working on the references instead was tried: of the 207 recordings with such a type, 57 of the 94 that hold a tuple changed, among them an oracle for a value typed `unknown`, which has none, and new refusals (a check of `.k` that does not look through an alias).
- **What a proof needs.** An `abbrev`, as records and unions have: reducible, so `simp`, `rfl`, `DecidableEq`, `BEq`, `Repr` and `Inhabited` see the pair. In `Shapes.lean` the name is of the canonical type, one for all modules.
- Shared: `shapes.ts`, `types.ts`, `codec.ts`, `translation.ts` with T-P6-262 (the Lean type of a void; here a type of two or more parts) and `shapes.ts` with T-P6-349; `naming.ts`, `structural.ts`, `map-type.ts`, `context.ts` with T-P6-277, T-P6-279, T-P6-305 and T-P6-371 (here only walks that visit one shared type more than once); `translation.ts` with T-P6-358.
