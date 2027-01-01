---
id: T-P6-450
title: "A tuple type that many paths lead through is a product in Lean, whose compiler writes it out: a chain of 18 levels takes seconds and one of 30 does not end"
phase: P6
lane: translate
status: review
owner: obj-O1
claimed_at: 2027-01-01T08:38Z
size: L
priority: normal
ccr: CCR-EL-833
depends_on: [T-P6-382, T-P6-412, T-P6-413, T-P6-426, T-P6-448]
human_gate: null
touches:
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/test/shared-types.test.ts"
  - "packages/translate/src/tuple-forms.ts"
  - "packages/translate/src/term-once.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
  - "fixtures/provenance/packages_translate_test_fixtures_tuple-structures_tsconfig.json_input.ts_values.ts_externals.ts.md"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-833.md"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/test/tuple-structures.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/fixtures/tuple-structures/**"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/src/lean-parts.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/support/throw-free-results.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/support/small-structures.ts"
  - "scripts/lean-of-recordings.mjs"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-450 — A tuple type that Lean's compiler does not write out

> **Filed 2026-12-28T01:00Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-448.

## Goal
A program with a type that many paths lead through is accepted and builds in Lean in a time that grows with its text. The refusal of T-P6-448 is gone for tuples.

## Why
Hand-written files with a chain of pairs, `lean` 4.34.0 alone, one measurement each on a busy machine (T-P6-448). Times in seconds at 10 / 14 / 18 levels; a start of Lean takes 0.3.

| Form of a level | Used by | Time |
| --- | --- | --- |
| `abbrev` of a product, as we emit it | no function | 0.3 / 0.3 / 0.3 |
| the same | a `noncomputable` function, or a theorem | 0.3 / 0.3 / 0.3 |
| the same | a function that is compiled, `fun x => x` | 0.3 / 0.5 / 3.5 |
| the same | a structure with a field of it | 0.3 / 0.6 / 4.2 |
| `def`, `@[irreducible] def`, `Except`, a pair of our own with type parameters, a structure with one field | the same function | 0.2 to 0.3 / 0.4 to 0.6 / 3.3 to 5.0 |
| a structure without type parameters and with two fields | the same function | 0.3 / 0.3 / 0.4 |
| `abbrev` of a function type | the same function | 0.3 / 1.2 / error, heartbeats in `whnf` |

- The cause is the compiler of Lean (LCNF), not the elaborator. It writes the arguments of a type constructor out, through `abbrev`, `def` and a structure of one field, and stops only at the name of a type without parameters. So the text of T-P6-382 cannot work and another one can.
- A structure at each 8th level with products between is enough: 14 / 30 / 60 levels take 0.3 / 0.3 / 0.35.
- With structures, 10 / 14 / 30 levels: deriving `Repr` 0.4 / 0.5 / 0.6, `BEq` 0.3 / 0.4 / 0.5, `Inhabited` 0.3 / 0.3 / 0.4, a codec as a named function 0.3 / 0.4 / 0.5, build, swap, `Array.map`, `Option` and a proof by `rfl` 0.3 / 0.3 / 0.35. A codec as an instance of a class does not end: the compiler puts instances in line. We emit named functions.
- A function type behind a structure with two fields takes 0.2 / 0.2 / 0.3, but with one field 1.8 at 18 levels.

**No program we know needs it today**, so the priority is normal. The count that shows it is still open: the largest tree of a type in qadi and in the foreign projects. It is instruction 1.

## Instructions
1. Count the largest tree of a type, as the limit of T-P6-448 counts it, in the recordings of qadi and of the foreign projects, and write it here.
2. **A design note before any code.** Its question: one form for all tuples, or two forms with a limit? With two forms one type can be a product in a generic function (`[A, A]`) and a structure at its call, so each such place needs a conversion, which is not free inside a list or a callback. One form changes every output once. Compare both on:
   - the cost of the change and what it leaves in the code;
   - the proofs of users, which read `.1` and `.2.1`;
   - the speed of Lean, on the corpus and on the chains.
3. A structure whose second field is the product of the remaining members would keep `.2.1`. This is expected, not tried.
4. Function types have the same fault. A structure with two fields works for them too, and changes each call of such a value: the note says whether they are in.

## Acceptance criteria
- [ ] The count of 1 and the design note of 2, accepted before code
- [ ] A chain of 30 levels builds in real Lean, answers as Node does and has a proof that reads a member
- [ ] Generic functions, lists, callbacks, codecs, externals and spreads over such a type, in real Lean against Node
- [ ] `compare-outputs`: the changes are those that the note names
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:15Z · obj-O7 · a first count, from what is in the repository
Largest type of each module, in parts as TSIR has them, a record as one: 52 modules of `fixtures/golden/tsir`: 9, then 8, 7, 7. 693 modules in the recordings of `packages/translate/test/recorded`: `shared-types` (written for this) up to 6 · 10^9; the next one 12, then 11, 9, 9. No recording of another project is in the repository, so nothing is said of those.

### 2027-01-01T18:40Z · obj-O1 · a red in place 2, repaired (19023f860 on 558ccd42a, branch `tsl/T-P6-450-names`)
- name-capture.test.ts read `set_option maxHeartbeats 1000000 in` in front of a codec as names of the program. `support/core-heads.ts` takes out exactly that line now, in front of a codec or a `mutual` block. Tests only.
- The translator is right where a source declares `maxHeartbeats` and `set_option`: a row of tuple-structures.test.ts shows it with Lean.
- Green on 19023f860: name-capture, cross-module-ref, core-name-guard, tuple-structures, declaration-too-large (87 tests), the types of the tests. Read by a7fb9eca0ca867727: yes.
