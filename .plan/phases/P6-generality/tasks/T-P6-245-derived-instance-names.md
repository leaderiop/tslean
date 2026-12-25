---
id: T-P6-245
title: "A function named like an instance Lean derives (`instReprRecord_Holder`) is declared twice: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf183-impl-T-P6-245
claimed_at: 2026-12-25T21:51Z
size: S
priority: normal
depends_on: [T-P6-211]
human_gate: null
touches:
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/type-decls.ts"
  - "fixtures/README.md"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/fixtures/derived-instance-names/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-245 — a declaration that has the name of a derived instance

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-211, from a probe of T-P6-211. Older than that task. Loud: Lean rejects the module.

## Goal
A function or a constant may have any name a JavaScript module can give it, beside any type of the module.

## Why
```ts
export interface Holder { readonly held: string | number }
export function instReprRecord_Holder(x: Holder): number { return typeof x.held === "string" ? 1 : x.held }
```

`structure Record_Holder … deriving Repr, BEq` makes Lean declare `instReprRecord_Holder` in the namespace of the module, so the `def` of the function is "already been declared" (measured in the emitted module). `instBEqSum_S` beside a derived `Sum_S` is rejected in the same way (measured in hand-written Lean).

The cause is not T-P6-211's: there a declaration of an enclosing module captures a name the emission reads. Here two declarations of one namespace have one name.

## Read first
- `packages/translate/src/lean-names.ts`: `EMITTER_VOCABULARY`, `TYPE_NAME`, `declLeanName`
- `packages/translate/src/unions.ts`: `LEAN_DERIVED`, the same question for the constructors of a union
- `packages/translate/src/type-decls.ts` and `packages/translate/src/typeof-unions.ts`: the two `deriving` clauses in a module

## Instructions
1. Red first: a function and a constant with the name of each instance, for a structure and for a union, in Lean and in Node. List every name Lean adds to the namespace of the module for a `deriving` clause (read it from the environment), and keep the list tested against Lean.
2. One rule in `lean-names.ts`, by the shape of the name, as `TYPE_NAME` has it. A name of another shape keeps its text.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/derived-instance-names.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A name captured by a declaration of an enclosing module (T-P6-211) or by a field (T-P6-242).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T22:04Z · wf183-impl-T-P6-245 · in-progress → review
- Did:
  - `lean-names.ts`: `declLeanName` gives a function or a constant spelled `inst<Class><Type>` (`INSTANCE_NAME`) the trailing `'` it gives vocabulary. By shape, whether the module has the type or not. A local or a parameter of that spelling declares nothing in the namespace and keeps its text.
  - The derived classes have one owner, `DERIVED_CLASSES`: the three `deriving` clauses (`type-decls.ts`, `typeof-unions.ts`, `shapes.ts`, through `DERIVING_CLAUSE`), the vocabulary and `INSTANCE_NAME` are made from it. No corpus text changes.
  - `derived-instance-names.test.ts` reads what Lean adds from its environment: every name of the module's namespace with one component, less the ones the translation declares. That is compared with the instances expected, for every kind of type declaration and for the fixture, and each must be named apart by `declLeanName`. 23 rows run in Node and in Lean.
  - The spelling is pinned in `mutation-names-lean-names.test.ts`; provenance row; `SPAWNING_TESTS` entry.
- Acceptance:
  - `npx vitest run packages/translate/test/derived-instance-names.test.ts` → exit 0, 3 passed. Before the source change: 3 failed, Lean answers "has already been declared" for the 6 functions and the 4 constants.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
  - `npx vitest run --maxWorkers=4` on 36 files (the tests of names, type declarations and unions, `cross-module-ref`, the `*guard*` files, `vitest-projects`) → exit 0, 589 passed; the 10 `mutation-expr-s*` files → exit 0, 281 passed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-245` (14 paths, all inside), `gen-loop-examples --check`, `gen-tsir-goldens --check`, `drt-mutation --check-fresh` (corpus 6d6f888669230b27) → exit 0 each
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 → exit 3 (its pass), all ok
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0 (the digest is unchanged)
- Tree: 80511a9799ab77f2ff64cfdc2a070083cb2d3c43, on `main` 2cf69a4d5; then this entry.
- Baseline-only: not measured (no full check, §9.2)
- Mutants: 16 run, 16 killed.
  - the rule off; `Repr` only; `BEq` only; records only → all three tests and the pin
  - no `^`; no type after the class; locals renamed too → "a name of another shape keeps its text" and the pin
  - a class added to the list, or dropped → the Lean tests and the pin of the vocabulary
  - a clause that derives `Ord` or `Nonempty` more, or nothing, for a sum; `Nonempty` more, or nothing, for a record → both Lean tests
  - `DecidableEq` more for a sum, which Lean accepts → "what Lean adds …" alone: `instDecidableEqSum_Prim` is not expected
  - `shapes.ts` deriving `Repr` only → `gen-corpus-lean --check` (stale `Shapes.lean`)
- Probes (not committed):
  - the environment of the built corpus, 3566 constants: the only names Lean adds beside a declaration are the 126 instances of `Shapes`
  - functions `Codec`, `enc_Record_Holder`, `dec_Record_Holder`, `Sum_StringOrNumber`, `rec`, `match_1`, `_sizeOf_1`, `instSizeOfRecord_Holder`, `instDecidableEqRecord_Holder`, `instInhabitedRecord_Holder` beside a record and a sum: all emitted, Lean accepts the module
- Hub: none held.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations:
  1. Touches amended on `main` before the edits (d3394d80e): the three files with a `deriving` clause, the pin and `fixtures/README.md`. With the classes written in four places, a class added to a clause would have left the rule behind.
  2. The name in Lean of `string | number` is `Sum_StringOrNumber` whatever its alias, so the fixture uses that and not `Sum_S`.
- Open: none.
- Next: review.

### 2026-12-25T22:20Z · wf183-rev-T-P6-245 · review → done
- Verdict: approved. Merge first, check after (§9.2, D-29).
- Diff: 14 paths, all inside the touches on `main`; no tracker on the branch. Both instructions are met. Deviations 1 and 2 accepted: one owner of the derived classes is the general form of the rule, and the emitted module does name the sum `Sum_StringOrNumber`.
- Acceptance, re-run:
  - `npx vitest run packages/translate/test/derived-instance-names.test.ts packages/translate/test/mutation-names-lean-names.test.ts` → exit 0, 41 passed; red with the rule off (first mutant)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutants of my own: 12 run, 12 killed.
  - in `lean-names.ts`: the rule off; no `^`; no type after the class; `Sum` dropped from `TYPE_NAME`; case ignored (killed by the pin alone); the instance names made vocabulary, so locals are renamed too
  - the record clause `Repr` only, and `Nonempty` more; the sum clause `BEq` only → both Lean tests
  - the shape clause `BEq` only → `gen-corpus-lean --check`
  - in the test: the environment read under a wrong prefix; a wrong expected answer
- Probe (not committed): Lean accepts one module with classes named `instReprRecord_Holder` and `instBEqRecord_Holder` that have methods `repr` and `beq` (Lean itself makes `instReprRecord_Holder.repr`; the method is one quoted name), names with a `$`, instances of a generic function and of a generic record, an arrow constant, a function named after a tagged union, and a loop function.
- Pre-merge gate, on the tree rebased onto 1d1c188b4 (tree e87f31b9e153aa87f242d30b2963df3786bc67dc):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4220 passed, 300 files (record f29e78771d9fa70a)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-245`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0 each
  - the 17 static steps of §9.2 rule 3 → exit 3 (its pass), all ok
  - the `*guard*` files → exit 0, 267 passed; the 8 named files (`vitest-projects` … `adapter-effect`) → exit 0, 312 passed
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - check-step 75 not run: the corpus text is byte-identical
  - `main` moved after the gate by plan commits only; no code to run again.
- R4: none listed; the generators' `--check` are clean.
- Baseline-only: not measured (no full check, §9.2)
- Flakes: none
