---
id: T-P6-191
title: "A present value a false predicate claims is a nil is tested as that nil, not by its value"
phase: P6
lane: translate
status: review
owner: wf165-impl-T-P6-191
claimed_at: 2026-12-25T06:00Z
size: S
priority: critical-path
depends_on: [T-P6-179, T-P6-180]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/tested-claimed-nil/**"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/fixtures/claimed-nil-constant/**"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-191 — a test of a value claimed a nil reads the value

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf164-impl-T-P6-180`.

## Goal
A test of a value a written type predicate claims is a nil gives Node's answer, or fails the model. It never gives the answer of the claimed nil.

## Why
A silent wrong value in a function, measured on T-P6-180's branch in the real compiler (the `wrong…` constants of `claimed-nil-constant`, elaborated without the reference run):

```ts
const isNull = (x: string | null): x is null => x !== ""
function heldTest(x: string | null): number { if (isNull(x)) { return x ? 1 : 2 } return 0 }                   // f("q"): Node 1, Lean 2
function heldIs(x: string | null): boolean { return isNull(x) ? x === null : false }                           // f("q"): Node false, Lean true
function heldTypeof(x: string | null): boolean { return isNull(x) ? typeof x === "string" : false }            // f("q"): Node true, Lean false
function kindOf(x: string | null): string { return isNull(x) ? typeof x : "none" }                             // f("q"): Node "string"
function sameOption(x: string | null, y: string | null): boolean { return isNull(x) ? x === y : false }        // f("q", "q"): Node true, Lean false
```

The emission reads such an operand where it is held (`{ held: true }`), so `narrowedNil` does not check it, and answers from the type claimed. T-P6-180 refuses a constant that meets one (`TSL-E502`); a function still gives the wrong value.

## Read first
- `narrowedNil`, `nilOperandKind`, `conditionOf` and the `eq`, `not` and `typeTest` forms in `packages/translate/src/expr.ts`; `Run.claimsNil` in `packages/translate/src/model-run.ts`; T-P6-133, T-P6-179, T-P6-180

## Instructions
1. Record the failure red: `x ? …`, `!x`, `x === null`, `x === y`, `typeof x` and an operand of a tested `||`, of a local, a field and a tuple member.
   Include the cases of T-P6-189, dropped as a duplicate of this task: a union (`type Text = string | number | boolean`) claimed `null` where it is `Text | null` or `Text | null | undefined`, `!==` with either nil, `&&`, and an array element. The `typeof` cases above are closed by T-P6-179: keep them as rows. The text test of `packages/translate/test/narrowed-to-nil.test.ts` (function `tested`) pins that such a comparison is not checked.
2. Test the value the place holds, or check the claim as `narrowedNil` does. Make `Run.claimsNil` follow the choice: where the emission gives Node's answer, the constant is emitted again.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tested-claimed-nil.test.ts packages/translate/test/claimed-nil-constant.test.ts` → exit 0, every row run in Node and in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `typeof` of an option claimed one kind (T-P6-179).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:26Z · wf165-impl-T-P6-191 · in-progress → review
- Did:
  - `expr.ts#narrowedPayload` checks a read narrowed to a nil whatever reads it: `held` now only keeps the payload of an option from being narrowed. One rule for truthiness, `===` / `!==`, `typeof`, an operand of a tested `&&` / `||`, a loop test and a `switch`, for a local, a field, a tuple member, an array element and a unit of a string. A false claim is a model failure where it is read; the exception of T-P6-179 in `typeTest` is gone. The `eq` form no longer reads a local claimed a nil as the raw option.
  - Chosen: check the claim, not test the stored value. `x === y` with a claimed `x` has no emission at the declared type for a record or a `T | null | undefined`, so testing the value would have needed the check there anyway.
  - Same defect, second cause: `truthiness` folded a string or number literal type to a constant, so `isEmpty(x) ? (x ? 1 : 2) : 0` with `(x: string): x is ""` gave 2 for `"q"` (Node 1); the same for `x is 0`, an option, a local and a `filter` at the literal, `x || y` and `x as ""`. A literal is now tested by its value, as its kind is.
  - `Run.claimsNil` needed no change of behaviour (comment only): a constant with a false claim stays `TSL-E502`, and Lean now rejects each of them. The 7 `wrong…` constants are renamed `lied…`.
- Red first: before the change a probe over every function of the fixture gave 134 wrong values in 532 calls; after it, none.
- Sweep for other places: reads through `unknown`, casts, `? :`, `??`, closures, claims of one nil out of two, of a kind and of a literal were probed. Left as they were, because they are loud: `x || y` and `x && y` as a VALUE with a claimed nil on the left (`TSL-E500`) and `x as null` (`TSL-E512`), pinned by a test.
- Acceptance, on the branch rebased onto `7ff15c6c4`:
  - `npx vitest run packages/translate/test/tested-claimed-nil.test.ts packages/translate/test/claimed-nil-constant.test.ts` → exit 0, 6 passed (run with the affected files below)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below, 9 of 9 killed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates, rebased tree: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `gen-loop-examples.mjs --check`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-191` → each exit 0. The ten static steps of §9.2 rule 3 → exit 3 (its pass).
- Affected tests: 127 files (all `mutation-expr-s*`, `mutation-stmt*`, `mutation-model-run*`, every `*guard*`, the narrowing, nil, literal, union, loop and similar files, `tests/vitest-projects`) → exit 0, 1967 passed. The package suite was not run (§9.2 rule 1).
- Mutants (T = `tested-claimed-nil`, S = `mutation-expr-s06`):
  - no nil checked when held → T; `null` not checked when held → T; `undefined` not checked when held → T
  - the payload of a held option narrowed → `truthiness-of-narrowed-unions`, `value-of-narrowed-unions`, `typeof-of-narrowed-option`
  - `eq` reads a claimed local raw → T
  - string literal folded → T, S; number literal folded → T, S
  - `typeTest` operand not held → `value-of-narrowed-unions`, `typeof-of-narrowed-option`
  - `claimsNil`: a held read judged by its landing → `claimed-nil-constant`
- Regenerated artifacts: unchanged. Baseline-only: yes (no failure). Flakes: none.
- Deviations:
  1. `touches` + `mutation-expr-s06.test.ts`, `mutation-expr-s07.test.ts` (plan commit `7ff15c6c4`): three tests pinned the folded literal. The arm that binds `_` is now covered by a union with an array member.
  2. The literal case is beyond the title; it is the same silent wrong value and one line, so it was not filed apart.
  3. The rebase stopped on `fixtures/README.md` (append-only; all rows kept).
- hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with `tsl/T-P6-184-nilable-operand`). That branch has uncommitted work in `landedTest` / `valueLogic`, which this one does not touch.
- Open: none. / Next: T-P6-184's `kindTruthiness` tests a literal as its kind for one form; `truthiness` now does so everywhere, so it may become unnecessary.
