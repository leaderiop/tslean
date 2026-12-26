---
id: T-P6-243
title: "A text cast to the tag of a variant (`{ _tag: t as \"A\", v: 1 }`) builds the variant whatever the text is: a silent wrong value"
phase: P6
lane: translate
status: done
owner: wf189-impl-T-P6-243
claimed_at: 2026-12-26T13:17Z
size: M
priority: critical-path
depends_on: [T-P6-232, T-P6-228]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-243 — a text cast to a tag

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf182-impl-T-P6-232, from its probes. **Silent: Lean's value is not Node's.**

## Goal
A text or a boolean that a cast or a type predicate takes to a literal type is checked wherever a reader answers with the literal, as the tag of a record is since T-P6-223: a false claim is a model failure in a function and a located refusal in a module constant.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }          // a variant of a union told apart by `ok`
const tagOf = (a: A): string => a._tag
const isTagA = (t: string): t is "A" => t.length === 1
function inPlace(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
function claimed(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, v: 1 }; return tagOf(a) } return "no" }
function named(t: string): string { const k = t as "A"; const a: A = { _tag: k, v: 1 }; return tagOf(a) }
function param(t: "A"): string { return tagOf({ _tag: t, v: 1 }) }                 // param("Q" as string as "A")
function spread(a: A, t: string): string { const b: A = { ...a, _tag: t as "A" }; return b._tag }
function bool(b: boolean): boolean { const r: Ok = { ok: b as true, v: 1 }; return r.ok }
```

With `t = "Q"` and `b = false` Node gives `"Q"` and `false`, and the emitted Lean `"A"` and `true` (measured on `main` at 109c58265, real Lean). The Lean record of a variant has no field for its tag (`unions.ts`), so the literal drops the value of `_tag`, and nothing compares it with the tag its type says. `return t as "A"` alone is Node's value: the text is kept. `claimsTag` (`expr.ts`) compares the tags of records only.

**Added 2026-12-26 (orchestrator):** a cast is not the only way in. A false text reaches the tag through `asserts t is "A"`, a type predicate, and method bivariance (no cast or predicate at all): 12 functions differ from Node (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W2, samples in `~/.local/state/tslean-drafts/probes/unsound/`). The rule is therefore one of the constructor of the variant, whatever gave the text its type. W2 also saw a result change when other functions were added to the module: find out why.


## Read first
- `packages/translate/src/expr.ts`: `landingClaims`, `checkedClaims`, `claimsTag`, `recordTags`, `tagCheck`, the `object`, `spreadUpdate` and `spreadMerge` branches (the tag a literal gives a variant is dropped there)
- `packages/translate/src/model-run.ts`: `Run.judged`, `Run.holds` (the `lit` case compares the kind only), `Run.spreadTags`
- The handoff log of T-P6-223

## Instructions
1. Red first: the six functions above in Node and in real Lean, with a text that is the tag and one that is not; a module constant over each; an `enum` member, a union of literals (`t as "A" | "B"`) landing at a union; a value of a literal type read from a field, a list or a parameter.
2. Decide where the check goes by one rule for every form, not by a case for each literal: either where a text is taken to a literal type that its own type does not say (the claim, as `claimsTag` does for a record), or where the value of a tag field is dropped. Say in the handoff which places read the literal and not the value, and show that the rule covers each.
3. The reference run judges by the same answer (`checkedClaims`).
4. A true claim stays emitted, and a literal written in place (`_tag: "A"`) gets no check: the text of the corpus does not change without a reason in the handoff.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, red before the change, each function run in Node and in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A record claimed to be a variant (T-P6-223), and what a constant answers of it (T-P6-232).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T14:18Z · wf189-impl-T-P6-243 · in-progress → review
- Did: one rule, that of the constructor. **A record is made with the tag its type says, or the model fails**, whatever gave the value its type. `recordTags` says which fields a reader answers from the type. The value given for one is compared with the tag where the record is made. Based on the draft 7b90502e7; this session added the forms of the note of 2026-12-26, the fix of a crash and the spread of one record (below).
- Places that read the literal and not the value, and what covers each:
  - `object` (a literal, a class constructor, a value in an Effect, a callback, a generic instance): `givenTags`.
  - `spreadUpdate`: `givenTags` for the fields written, `checkedTags` for the tag kept from the spread record. It now goes by the record the value is stored as (`storedRecord`), as the merge does. Before, it looked only where a predicate claimed the record.
  - `spreadMerge`: `mergedTag`, once every source has given its own; an optional field counts only where present.
  - An assignment to a tag: `assignedTag` (`stmt.ts`). For the tag of a variant, `flows.ts` threw `assignment to the discriminant` on `main`; it now lands nowhere, like the tag an `object` gives.
  - The reference run judges by the same `recordTags` (`model-run.ts#made`, `tagOfPlace`).
- No check where the tag is written (`writesTag`: a literal, a constant, a `const`, a conditional of these), so the corpus text is byte-identical.
- Why the result changed with other functions of the module (W2): a record is a variant only if some union **of the program** has it. In no union, its Lean record holds the tag and Lean gives Node's `"Q"`; once `A | B` is used, the tag is dropped and Lean gave `"A"`. `no-union.ts` pins both sides: Node's value alone, five checks beside a module with the union.
- Found in the draft and fixed: two modules whose constants initialise each other (`const a: "A" = b`, `const b: "A" = a`) overflowed the stack of the translator; each name also walked the whole body again.
- Acceptance (tree rebased on `main` 3d001d7c3):
  - `npx vitest run packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, 11 tests (68 functions, 38 constants, each run in Node and in real Lean). Red before, measured with the 10 tests of that moment: with the four source files of `main`, 10 of 10 fail, all on the crash of `flows.ts`; with only `flows.ts` fixed, 8 of 10 fail, and Lean rejects over 100 guards.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, byte-identical
  - Mutants: 38 of 38 killed (list below)
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Cheap gates → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-243`; `gen-tsir-goldens.mjs --check`; `gen-loop-examples.mjs --check`; `node scripts/drt-mutation.mjs --check-fresh`. The static steps of §9.2 rule 3 in one `run-check.mjs --step` → exit 3 (its pass).
- Affected tests → exit 0: 29 files, 1617 tests (`mutation-expr-s01..s10`, `model-run`, the tag, spread, union and class files, `packages/tsir/test/flows*.test.ts`, `tests/vitest-projects.test.ts`, `packages/cli/test/scale-bound.test.ts` and `pipeline.test.ts`).
- Run before the last source edit (`storedRecord`) and not repeated: steps `71-census-freshness` and `88-census-generality-fresh`, the corpus report digest test, the `*guard*` tests of `tests/` and `packages/*/test/`; each exit 0.
- Mutations (`packages/translate/test/text-cast-to-a-tag.test.ts` kills all but M38, which `field-added-by-predicate.test.ts` kills). 35 of them ran before the `storedRecord` edit; M16, M37 and M38 after it:
  - no check of an object, an update, a merge, an assignment, an assignment to a variant (M01-M05); a variant's tag assigned as a field (M06) → "is Node's value in Lean…"
  - `writesTag`: no literal counts, any literal counts, a mutable local counts, one branch is enough, names or constants not followed (M07-M12); a cycle walked, a name met again, the `const` of a function or of a constant not found (M32-M34, M36) → "is not compared where the tag is written", "a constant whose initialiser leads back", "control: without the reference run"
  - `mergedTag`: replaced sources read, an optional field always gives, absent is the tag, the claimed record asked, the tag of a variant not known, terms not lifted, a monadic term taken as a value, two steps dropped, a written tag compared, the kind of a boolean (M13-M21, M30, M31) → the first test or "is not compared…"
  - the run: an object, an update, a merge or an assignment not judged, its message (M22-M24, M28, M35) → the first test or "in a module constant is refused…"
  - places: an option, a field of a field (M25, M26) → "is checked by an assignment to any place"; `flows.ts` throws (M27); a written tag assigned is compared (M29)
  - the spread of one record asks only a claimed base (M37) → "is never the tag of a variant made by the spread…"; it asks the claimed record (M38)
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-293's branch).
- Deviations: `touches` got `stmt.ts` and `packages/tsir/src/flows.ts` in the claim commit (the assignment to a tag). `vitest.config.ts`: a `SPAWNING_TESTS` entry only.
- Filed: **T-P6-337** (critical, silent, front): `claimantOf` takes a record whose tag is *optional* for the variant. A spread of one is now a model failure, but a parameter of such a type is still read as the variant. **T-P6-338**: a union of literals as the tag of a union is refused TSL-E512.
- Evidence: none outside the tests.
- Open: T-P6-337 and T-P6-338. / Next: the reviewer runs the pre-merge gate, suites of `packages/translate` and `packages/tsir` included.

### 2026-12-26T15:05Z · wf189-rev-T-P6-243 · review → done
- Verdict: **approved**. The rule is the one the task asks for: the check is at the constructor, and one owner (`recordTags`) serves the emission and the reference run.
- Diff read against the task: 18 paths, `--touches-diff` exit 0, no tracker edit. Deviations accepted: `stmt.ts` and `flows.ts` were claimed on `main`; without them an assignment to a tag threw.
- Probes (written by the reviewer, each run in Node and in real Lean, with the tag and two other values): about 60 functions, among them a class, a record with two tags, nested, optional and generic records, `reduce`, a `while` condition, `try`, a shadowed `const`, whole casts. For every record a literal, a spread or an assignment makes, Lean gives Node's value or fails; the same probes give a wrong value on `main` in 17 functions of the second set alone.
- Filed from the probes, both the same on `main`: **T-P6-340** (critical, silent: `JSON.parse(s) as A` decodes the record without looking at its tag) and **T-P6-341** (`{ ...a, w: 1 }` of a variant into a wider record is Lean that does not compile, and with a second spread the translator throws).
- Mutations (reviewer's own, 14): 8 of 12 killed on the first pass. 3 of the 4 survivors of that pass were missing rows, added and shown to kill: `isVariantTag` true of any field (`assignedField`), the bindings of a value assigned to a variant's tag dropped (`assignedCalled`), the check of a spread before the value is bound (`spreadCalled`). The fourth, `recordTags(held).has(name)` for `.get(name) === tag` in `mergedTag`, stays: it needs a record stored with another literal tag and claimed to be this variant, which I did not find the checker to allow; the code as written is the stricter one. 2 more, on the generic rows, killed.
- Defect found by the package suite and closed in the tests: `name-capture.test.ts` failed on the fixture, because its reader blanks the text inside the Lean name `«cellOf__lit("A")»` (the emission is right). T-P6-309 holds that file and mends the reader, so the generic rows, now four, are in `generic.ts` with `tsconfig.generic.json`. They can go back to `input.ts` after T-P6-309.
- Correction on `main`: 365a5d57b added `name-capture.test.ts` to the `touches` of this task although T-P6-309 had taken it in 6a0e92d20 (my script did not repeat the check of §6 step 3); eafb8cd3e takes it back. The file is not in the diff.
- Pre-merge gate, on the tree rebased onto `main`:
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4518 passed, RECORDED 514731b9e847938a (the run before the correction: 1 failed, the one above); `packages/tsir` → exit 0, 2201 passed, RECORDED fa765368b3f1b6de
  - R4: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0, no change; the digest test of `verify.test.ts` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `drt-mutation --check-fresh` → exit 0; the static steps of §9.2 rule 3 → exit 3 (its pass)
  - every `*guard*` test: 14 files, 267 tests; the eight named files: 312 tests; `scale-bound` and `pipeline` of the cli: 70 tests; steps `71-census-freshness` and `88-census-generality-fresh` → exit 0
  - run before the last commit, which changes tests, a fixture and `fixtures/README.md` only: the guards, the named files, the cli tests, the digest and the two census steps
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-293's branch).
- `pnpm check`: deferred to the sentinel (§9.2). baseline-only: not measured, no full check was run.
