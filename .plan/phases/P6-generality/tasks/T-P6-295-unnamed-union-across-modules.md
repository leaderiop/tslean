---
id: T-P6-295
title: "A record with a field of an unnamed union (`(string | number)[]`) does not cross modules: each module has its own copy, Lean rejects the program and the whole project fails"
phase: P6
lane: translate
status: done
owner: wf191-impl-T-P6-295
claimed_at: 2026-12-26T11:43Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/fixtures/unnamed-union-across-modules/**"
  - "fixtures/README.md"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/type-decls.ts"
  - "spec/README.md"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/lean-names.ts"
  - ".reports/tsl/drt/mutation.json"
  - "packages/front/test/fixtures/variant-shape-collision/input.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
  - "packages/translate/test/mutation-type-decls.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - ".reports/tsl/verify/report.json"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "packages/front/src/types/structural.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-413                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-295 — unnamed union across modules

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
One unnamed union has one Lean type in a program, or a value crosses by a conversion at every position.

## Why
```ts
// types.ts   export interface V { readonly x: number; readonly pre?: readonly (string | number)[] }
// shared.ts  export function parsePre(s: string): (string | number)[] { return [s, 1] }
//            export function isBig(v: V): boolean { return v.x > 10 }
export function inferred(s: string): V { const pre = parsePre(s); return { x: 1, pre } }   // Lean rejects
export function passed(vs: readonly V[]): boolean { return vs.some(isBig) }                // Lean rejects
```

Extract and translate pass; Lean says "has type `List Shared.Sum_StringOrNumber` but is expected to have type `List Sum_StringOrNumber`". One module that fails sets a whole library to 0 in the census. std-semver meets it once its first refusals are lifted (0 of 90 end to end in a rewritten copy).

## Read first
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/6-real-code-and-trust.md`, Finding D

## Instructions
1. Red first: the two functions above, and the controls that work today (`vs.some((v) => isBig(v))`). Every position: a result, an argument, a function passed as a value, a field, a constant, an element of a tuple.
2. Prefer one declaration of the union for the whole program, as `Shapes` does for records (T-P2-09), over one more conversion at each position. Say in the handoff why if you choose otherwise.
3. T-P6-279 concerns a member no alias declares, in one module: read it first and do not solve it twice.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unnamed-union-across-modules.test.ts` → exit 0, red before the fix, and the fixture builds in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Unions the program names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T15:59Z · wf191-impl-T-P6-295 · in-progress → review
- Did: a union that does not reach itself has one Lean declaration in a program, in `Shapes.lean`, as a record has. No conversion between two copies: there is one (ADR-EL-024).
  - `packages/translate/src/shapes.ts`: `canonicalShape` shapes a record, a tagged union or a union told apart by `typeof`. The identity of a tagged union is its tag field, its tags and the shapes of its records; of the other, its kinds and their canonical types; never a name or an order. `programShapes` answers once per declaration (see *Cost*).
  - `unions.ts`, `typeof-unions.ts`, `types.ts` (`UnionPlace`): one writer for a union in `Shapes.lean` and a recursive one in its module; the names under a union no longer depend on the order of its variants.
  - `type-decls.ts`: the module has `abbrev Union_X := …` and `namespace Union_X / export … (<constructors and helpers>)`, so `Union_X.a`, `Union_X.tsTag` stay valid in terms, patterns and `simp`: no function body of the corpus changes.
  - `convert.ts`: `leanKey` of a union is its canonical name; `restMarks` covers the members of a `typeof` union and the tags of a union, because two unions that are now one Lean type are one value only when the calling conventions of what they hold agree.
  - `lean-names.ts`: the rule of T-P6-245 for `instReprRecord_X` is deleted. A module has no `deriving` clause any more, and `derived-instance-names.test.ts` reads from Lean's environment that nothing is added to its namespace.
- Same cause, so also fixed: the unions the program names (*Out of scope*). `HoldsNamed` and `HoldsPrim` failed in the same way. One unnamed-only rule would have been a second rule for one thing.
- Acceptance:
  - `npx vitest run packages/translate/test/unnamed-union-across-modules.test.ts` → exit 0, 3 passed. On the old `packages/translate/src`: 3 failed, 2 declarations refused, 21 occurrences of `error` in Lean's output. 22 functions at 4 arguments, Node against `#guard` in real Lean; a wrong answer is rejected.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (158 files). Changed files: `Shapes.lean` (header, the unions) and the six modules that declare a union that is not recursive (LedgerService, MatcherUnion, PaymentService, SchemaUnionWidening, TaggedDataUnion, WorkflowEffectRows): the declarations of types only, and their source maps.
  - 148 test files (all that pin the text of a union or a shape, `mutation-expr-s*`, `scale-bound`, `pipeline`, `verify`, `lower-panic`, guards) → exit 0, 2580 passed; the 23 test files that `main` added or changed since the claim → exit 0, 623 passed.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-295` (67 paths), `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check` → exit 0.
  - Check-steps 53, 71 (census), 73, 74, 75, 76, 77, 78, 79, 82, 84, 85, 86, 88, 89, 90 → 0. Step 89: the semver and tempo proof libraries pass, every theorem PROVEN.
  - `pnpm check`: not run, deferred to the sentinel (§9.2).
- Base commit: `67e38642d`
- Baseline-only: no
- Probes: 33 hand mutants of the changed rules. 28 killed at once. 4 survived and have a row now (names by source order, a `typeof` union nothing mentions, a record of a union of another module, the order of the marks). 1 was equivalent (the guard on recording an open declaration): the guard is deleted.
- DRT mutation (D-22): `node scripts/drt-mutation.mjs --jobs 5` → exit 0: "600 mutants: killed 416 (4 by the nightly profile), survived 0, equivalent 6, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %". Each mutant has the status and the counts of the report on `main`. The run was made before the last two rebases; the corpus hash is the same (c43c67e6e099731d) and `--check-fresh` → exit 0.
- Cost: the first version was exponential in the depth of types that mention another twice (4 unions deep: 4.3 s; 6 deep: over 100 s; the old code 0.1 s). A declaration is now shaped once, and so is `derivable`. A test bounds the reads for a chain of 40. At 14 deep, 12 s remain, 11 s before this task: that is `restMarks`, filed as T-P6-335.
- Regenerated artifacts: `corpus.report.digest.json` and `.reports/tsl/verify/report.json`. One claim changes: `declarationsWithProvenTheorems` 255 → 253. The two are the types `Decision` and `MatcherEq`: Lean unfolds the abbreviation in a statement, so a theorem on `isAllow (Union_Decision.Allow r)` names the constructor of `Shapes.lean` and is no longer counted as one about the type. It still counts for the function. All 956 theorems are PROVEN, 182 about no declaration, as before. Records are counted in the same way since T-P2-09. `EmittedLoops.lean`: the header it quotes.
- Flakes: none
- Evidence: `.reports/tsl/drt/mutation.json`, `.reports/tsl/verify/report.json`
- Deviations:
  1. Named unions are fixed too (above).
  2. Estimate miss: 6 `src` files and about 30 test files more than the claim. The tests pinned the text of the declaration in the module, or derived `BEq` on it; `derivingInstance` and `canonicalText` in `support/lean-probe.ts` go through the abbreviation.
  3. `wrapSecondToFirst` (`variant-shape-collision`) was refused (`TSL-E500`) because a variant with a union field was another type in each union. It is one type now, so the function is emitted, and has rows against Node.
- Open:
  - T-P6-305 (filed): two unions with different tag fields and equal variants end the extraction (`record slot k not found`); found with the fixture, not caused by this change.
  - T-P6-335 (filed): see *Cost*.
  - Field notation `u.tsTag` for a `u : Union_X` is rejected by Lean; the emission never writes it. EL-COMP-018 revision 1.15 says so.
  - A recursive union stays in its module. The front end refuses an imported recursive type (`TSL-E118`), so two copies do not meet.
- Next: T-P6-333 (the invariant of ADR-EL-024) can start from `canonicalShape`: unions and records are done; it has the classes and the generics.

### 2026-12-26T17:12Z · wf191-rev-T-P6-295 · review → done (approved)
- Diff: inside `touches` (`--touches-diff` → 0), no tracker. Deviation 1 (named unions) accepted: one rule for one cause, and ADR-EL-024 asks for it. Deviations 2 to 5 accepted.
- Found and closed in review (tests only, touches amended on `main`):
  1. `narrowed-to-some-variants.test.ts` and `variant-in-tuple.test.ts` failed in the package suite: their probes derive `BEq` on the module's name of a union, which is an abbreviation now. The implementer had not run them. They go through `derivingInstance`, like the other probes; no expectation changed.
  2. Mutant *an alias stays open after it is read* (`opened` without the `delete`) survived. New row in `mutation-emit-shapes.test.ts`: "an alias is its target at each field it is written at, also the second time" kills it.
- Mutations (own list): 30 of the identity key, the order, the table of a program, `derivable`, the exports, the marks and `leanKey`: 29 killed, 1 survived and killed by the row above (two of the kills are a time limit: without either table the walk is exponential).
- Probes in real Lean against Node, new and old tree: tags `user.created`, `rec`, the empty text, `a b`, `some`, `none`, `v`, `match`, `tsAs_rec`, `TsLean`, `TsLeanCorpus`, `List`, `Option`; a boolean tag; `string | Date`, a string enum beside a number, three kinds, an instance of a generic record, a variant with an optional field; a recursive union in a record of one module. 48 of 56 guards hold; the other 8 are the two functions of T-P6-349 below. The old tree fails in Lean at the crossings. The refusals are the same on both trees.
- Different cause, filed as T-P6-349: an unnamed union whose variants are some of a named union's takes the named one in its own module (`namedUnionOf`) and is its own type in another. Loud, and the same before this task. T-P6-333 waits on it.
- DRT mutation: reviewer sampled 131 (policy 2026-12-01; 81 of the changed modules, 50 by hash): killed 86, equivalent 2, uncompared 42, unreachable 1, survived 0, errors 0; each status is that of the committed report. `--check-fresh` → 0.
- Pre-merge gate (§9.2) on the tree rebased onto `0adae37e6`: suites translate 4580, cli and front passed; static steps → exit 3 (their pass); guards → 0; steps 53, 71 (both), 72, 73, 75, 76, 78, 80-lake-oracle, 81, 88, 89 (both), 90 → 0; the suites of drt and smt 936 passed; the files the wave names: 1 failure, `tests/vitest-projects.test.ts` (d) on `tests/unsound-programs-open-tasks.test.ts`, which was `main`'s and is fixed there by ecaad0951. R4: goldens, corpus, loop examples and the digest are byte-identical when generated again.
- After `main` moved (T-P6-259, T-P6-310): rebased, then the whole translate suite (4595 passed, 329 files), the static steps (exit 3), the source guards, `vitest-projects`, `unsound-programs-open-tasks`, `mutation-scope`, `scale-bound`, `pipeline`, the digest test and the three spec checks again → all green. The commits of `main` after that touch `.plan/` only.
- Conflicts resolved: `fixtures/README.md`, `spec/README.md` (append-only; revision 1.420).
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: no failure left.
