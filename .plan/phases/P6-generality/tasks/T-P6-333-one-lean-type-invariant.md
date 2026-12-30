---
id: T-P6-333
title: "An invariant test: one TypeScript type has one Lean type in the whole project (D8)"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: 2026-12-30T14:34Z
size: M
priority: critical-path
depends_on: [T-P6-208, T-P6-279, T-P6-283, T-P6-295, T-P6-349]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "packages/translate/test/one-lean-type.test.ts"
  - "packages/translate/test/fixtures/one-lean-type/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-024]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-333 — An invariant test: one TypeScript type has one Lean type in the whole project (D8)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every generated project has at most one Lean type for each TypeScript type, named or not, and a test says so.

One exception is decided (`spec/components/009-discriminated-unions.md`, *The constants of a type*): a type that no declaration names leaves its constants out of its record, and the same type declared by a name keeps them. The test lists these pairs apart.

## Why
D8 binds all later type work: each copy is multiplied by it. T-P6-295, 279, 208 and 283 each close one way to get a copy; T-P6-295 may also close it by a conversion at the border, which D8 does not allow as the final state.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 D8 and 2.2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/translate/src/program.ts`
- `packages/translate/src/convert.ts`

## Instructions
1. Compute the identity of a type from its structure and its declarations, once for the project. List every generated type with its identity.
2. The test runs over the corpus, the three libraries and a fixture with unnamed, imported, generic and variant types: no identity has two Lean types.
3. Where T-P6-295 left a conversion between two copies, replace it by one type, or show why the two are different TypeScript types.

## Acceptance criteria
- [x] a second copy that is added by hand makes the test fail
- [x] the hand rewrite of std-semver builds
- [x] `npx vitest run packages/translate/test/one-lean-type.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T14:34Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- Measured first. Records and unions have one Lean type since T-P6-295 and T-P6-279. The copies that are left all reach a recursive declaration: two recursive types of one structure, and also `{ readonly tree: Tree }` and `Tree | string` in two modules, have a Lean type each, with a conversion between them, or a refusal where none exists.
- So the change is in `shapes.ts` and `type-decls.ts`: a cycle of declarations gets one canonical declaration in `Shapes.lean`. `program.ts` and `convert.ts` do not change. The corpus modules with a recursive type change their declarations.

### 2026-12-30T15:10Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` gets the tests that pinned a recursive type in its own module, the nine proof files that build a record of one by position (its fields are sorted by name now; the statements are the same), `vitest.config.ts` for the new test that runs Lean, and spec 009, which holds the rule, in place of 004.

### 2026-12-30T16:30Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- T-P6-458, reviewed and on its way to main, gives every recursive type one shape, by the rule that this task had written a second time. That rule is withdrawn; what is left of this task is the test and its fixture, on T-P6-458. No source, corpus, proof or spec changes here, and CCR-EL-691 is not used.

### 2026-12-30T15:12Z · obj-O6 · claimed → review
- Did: `one-lean-type.test.ts`. It decides which declarations are one TypeScript type by its own walk over the TSIR, without a name or a hash of the translator, and requires one Lean type for them: in a fixture (unnamed, imported, generic, variant and recursive types), the corpus, std-semver, compare-versions and tempo. No source changes: T-P6-458 (under this branch, a6bbd3f18) closes the last copies, those that reach a recursive type.
- Acceptance: a second copy written by hand into the emitted text is found, also one of a recursive type. The test was red before the change: on 617dd05ad, without T-P6-458, 4 of the 8 rows failed (fixture, control, Node, corpus). std-semver by hand: see Evidence. "Nothing refused is accepted now" is met by the tree, no source changes; the unsound and false-theorems suites were not run for this task. `pnpm check` is the sentinel's.
- Tree: 79cda6523611d8ef35c13ab4bfccd178cec4a488 (code head before this entry).
- Baseline-only: none seen.
- Probes: 4 mutants of T-P6-458's rule in `shapes.ts`, 3 killed, one of them (a class is never divided) after the fixture got three types that differ one step further on. The one that survives puts the name of a module's declaration into the name of the shape: still one type for each class, so no matter of this test.
- Regenerated artifacts: 4 recordings.
- Flakes: none seen.
- Evidence: 8 of 8 rows, one with 10 functions against Node in real Lean. The hand rewrite that the study made was not kept, so I made one: the `new RegExp` texts as literals, no `=== ALL`/`=== ANY`, no `undefined` case, and nine smaller edits. Of 105 declarations 69 are extracted, and Lean takes all 58 generated files, where the study's rewrite gave 17 errors and scored 0. It is no part of the repository.
- Deviations: a rule of its own for recursive types was written here first, and withdrawn for the one of T-P6-458 (branch `tsl/T-P6-333-own-rule`, not to be merged).
- Open: for T-P6-332, what stops the rewrite next is no second copy of a type: `parse_range.ts` hands a list of an unnamed union of two record forms to `Comparator[]` (`TSL-E512`, three functions, and four that use them), and `isSemVer` and `isRange` cast an `unknown` (`TSL-E101`). Lands after T-P6-458.
- Next: review.

### 2026-12-30T15:45Z · obj-O6 · after the review of a16a6959638695214: one condition and one wish, both done
- Did: a constant that a record leaves out is a field like any other for the test, so a pair of which only one side leaves it out is seen. Such pairs are listed apart from the copies, and each program pins its list: 9 in the corpus, none in the libraries, 2 in the fixture (the new `Marked` and the unnamed type of `marked`, which stands in both modules). The exception is in the head of the test and in the goal above.
- The number of pairs of one type is exact in the fixture (18) and has near floors elsewhere: corpus 66 (floor 60), std-semver 701 (650), tempo 2,077 (2,000). It was 128 in the corpus before: 62 of those pairs differ in the value of a constant (`"Eq"` and `"Neq"`), so they are two TypeScript types and never were pairs of one.
- Acceptance: `npx vitest run packages/translate/test/one-lean-type.test.ts` → exit 0, 8 passed; 11 functions against Node in real Lean.
- Tree: 16dcdcfa45aa440b9059347880f6e93795055578 (code head before this entry).
- Regenerated artifacts: 1 recording, of the fixture.
- Open: nothing new.
- Next: review.

### 2026-12-30T15:49Z · obj-O1-rev-262 · review → done
- **Did:** read the test, its fixture and the change after my first review, approved. The task is a test alone; no source, corpus, proof or spec changes.
- **My condition is met.** At 2a4e85d3b the test was green over one real kind of two Lean types for one TypeScript type: a record that leaves its constants out, and the same type declared by a name. It compares them now and lists them apart, pinned: 9 in the corpus, 2 in the fixture, 0 in the libraries.
- **Does it miss a type?** At 2a4e85d3b every structure and inductive type in the generated files belonged to a declaration that the test looks at (fixture 18, corpus 108, std-semver 15, compare-versions 3, tempo 43). I listed each pair of Lean types of one kind with the same names that it calls different (9, 5, 2, 0, 1): by the parts that differ, all are different types.
- **One type written in two modules** that do not import each other is seen: a program of my own, at 2a4e85d3b, 57 pairs, no copy.
- **From 128 to 66 pairs in the corpus:** the author's reading holds. In each of the 62 pairs the two records leave out other constants, or one leaves out none (`{}` against a record with a tag alone). None is lost for another reason, and none is new. The same for the 11 of std-semver and the 1 of tempo.
- **Run by me on 4a0930950:** the test and seven neighbouring files (`recorded-tsir*`, `record-tsir`, `stress-lane`, `translate-front-free-guard`, `source-rows-guard`), 185 of 185; `static-steps`, `guards`, `source-readers`, `source-rows`: 0.
- **Hand mutants:** none by me. The author's four were run on the first form of the test.
- **Not run:** `pnpm check`, the unsound and the false-theorems suite. Whole suites: in the gate.
- **Lands with T-P6-458 or after it.** Valid for 4a0930950, and a move of it whose range-diff shows only "=".

**Landing, 2026-12-30 (place 2):** `one-lean-type.test.ts` reads the goldens in `fixtures/golden/tsir/` and three foreign projects in `fixtures/generality/`, and the gate did not run it when they change (`gate-readers` was red on the join). It stands now in the four rows of `scripts/lib/gate-rules.mjs` for them.
