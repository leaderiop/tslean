---
id: T-P6-152
title: "A conditional whose arms are a variant of a tagged union, `null` and `undefined` is refused at `U | null | undefined` (TSL-E512)"
phase: P6
lane: translate
status: done
owner: wf152-impl-T-P6-152
claimed_at: 2026-12-25T00:38Z
size: S
priority: normal
depends_on: [T-P6-139, T-P6-140]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/fixtures/nilable-union-conditional/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-152 — a conditional of one variant and both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-139`, which met it in a fixture. It is loud, never a wrong value.

## Goal
A conditional that gives a variant of a tagged union, `null` or `undefined` at `U | null | undefined` is emitted and agrees with Node.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const t = (n: number): U | null | undefined => (n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined)
```

`TSL-E512`, "self at body[0].value.else: U | null | undefined → UA | null | undefined": the inner conditional is asked for at the option of the variant record, not of the union. The same function written with `if` and `return` is emitted, and so is the same conditional over `number | null | undefined`.

## Read first
- the conditional case of `packages/translate/src/expr.ts`; T-P6-56 (the option of both nils), T-P6-140 (an option of a union narrowed to one variant)

## Instructions
1. Record the failure red through the real compiler, for the example, the nils in the outer arm and an alias of the type (T-P6-139).
2. Ask for the arms at the declared option of the union. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-union-conditional.test.ts` → exit 0, red before the fix: Node-vs-Lean rows for the variant and each nil
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a union narrowed to one variant (T-P6-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T00:52Z · wf152-impl-T-P6-152 · in-progress → review
- Did: the defect is in the front end, not in the translator. The checker types `n === 0 ? null : undefined` as `null | undefined`, which does not map, so `lowerConditional` gave that arm its context's type `U | null | undefined`, while the enclosing conditional kept the checker's `UA | null | undefined`: a `U` flowed into a `UA`. In `packages/front/src/lower/expr.ts`, an arm that is a conditional of nils only (at any depth) now takes the type of the enclosing conditional (`nilsAt`, `holdsOnlyNils`). New test and fixture, a provenance row, a `SPAWNING_TESTS` entry.
- Not done as instruction 2 says ("ask for the arms at the declared option of the union"): I tried widening the enclosing conditional first, and a record field still failed (the object literal has the checker's record, with the slot at `UA`). Narrowing the arm fixes a return, an argument, a field and an element with one rule.
- Acceptance: `npx vitest run packages/translate/test/nilable-union-conditional.test.ts` exit 0, 3 tests, 23 functions in Node and in the real Lean compiler; red before the fix, 13 of the 21 functions the fixture then had refused `TSL-E512` (`threeNilsFirst` and `unknownArgument` were added after). `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 158 files byte-identical. `pnpm check`: deferred to the sentinel (§9.2).
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `gen-tsir-goldens --check` 0 (53 byte-identical); `gen-loop-examples --check` 0; `node scripts/check-plan.mjs --touches-diff T-P6-152` 0; check-steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `85-extract-callers`, `88-census-generality-fresh` ok.
- Affected tests: 13 files of front and translate (`lower-expr`, `conditional-types`, `null-and-undefined-option`, `null-undef`, `lower-panic`, `panic-survivors`, `internal-error-sweep`, `literal-alias-text`, `tuple-types`, `lowering-catalogue-mutants`, `nilable-union-alias`, `nilable-union-conditional`, `narrowed-nilable-variant`), 489 passed; the guards that read the hub (`construct-coverage`, `front-hygiene`, `builtin-facts-guard`, `declaration-lens-guard`, `id-grammar-guard`, `vitest-projects`, `mutation-scope`, `mutation-guard-census`) with the task's own file, 9 files, 731 passed. Whole package suites not run (the reviewer's, §9.2). `mutation-expr-s*` not run: no file of `packages/translate/src` changed.
- Baseline-only: no full check run (§9.2)
- Probes: 8 mutants of the new rule, 8 killed, all by `nilable-union-conditional.test.ts`: then arm not retyped, else arm not retyped, no recursion into the then arm (survived at first; `threeNilsFirst` added, now killed), no recursion into the else arm, every conditional arm retyped, `&&` to `||`, `null` dropped, `undefined` dropped. The fifth and sixth are killed by the TSIR type test only: the value stays right.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts`: clean, no co-holder
- Flakes: none
- Deviations: 1. The claim replaced `packages/translate/src/expr.ts` (hub, held 2/2 by T-P6-134 and T-P6-161) with `packages/front/src/lower/expr.ts` (hub, 1/2), where the defect is.
- Open: T-P6-166 filed: one variant in a tuple literal at `[U, number]` is refused `TSL-E512`, with or without a conditional. Unchanged from `main` and loud: a conditional between both nils in an `async` arrow or with no declared type is refused `TSL-E103`, and a record at `unknown` is refused `TSL-E512`. Also newly emitted: a number or both nils at `unknown` (row `unknownArgument`).
- Next: review.

### 2026-12-25T01:34Z · wf152-rev-T-P6-152 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after).
- Did: read the diff; tracker diff empty. Added two fixture functions with rows (`variantLast`, `nilableArm`) for two mutants of mine that survived the implementer's tests.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-union-conditional.test.ts` → exit 0, 3 passed (25 functions, all with rows in Node and Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tree: 54f2cef08ed300a1804c2400546f1a2093111314 before this entry; base 3ff1565f4
- Pre-merge gate, on the rebased tree at base 97686ac9f: `heavy.mjs --kind suite -- npx vitest run packages/front` 0 (10128 passed, record 63f4bf252df9a5c8), `packages/translate` 0 (3807 passed, record 082bb1bfbcc87319); steps `71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 74-corpus-lean 88-census-generality-fresh` ok; the static steps of §9.2 rule 3 ok (exit 3); `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-152`, `gen-tsir-goldens --check`, `gen-loop-examples --check` 0; the 8 guard files of the wave prompt 312 passed.
- Main moved during the suites: only `packages/front/src/types/collect.ts` outside the plan (T-P6-162). Rebased again; re-ran the 4 test files that name that pass, the task's file and 3 related ones (8 files, 273 passed), the typecheck, front hygiene, the three generators and the static steps: all 0. The whole suites were not repeated.
- Main moved a second time (T-P6-134 in `packages/translate`, T-P6-167 in the heavy-run queue). Rebased onto b2c6867e6; re-ran the 7 test files those commits changed, the task's file and 5 related ones (13 files, 298 passed), the typecheck, front hygiene, the three generators, the static steps and `--touches-diff`: all 0.
- Baseline-only: no full check run (§9.2); no failure in any run
- Probes: 9 mutants of `nilsAt` / `holdsOnlyNils`, 9 killed after the two rows. Survivors at first: "an option counts as a nil" → `nilableArm` in the type test; "only the then arm of a nested conditional is examined" → `variantLast` in the type test. Both leave the value right. The other 7 (nested then or else at the arm's own type, the arm's type kept, a reference counts as a nil, the guard inverted, only the else arm examined, arms swapped) die on the implementer's tests.
- Throwaway probe: 27 exported functions (6 refused, as on `main`), 98 rows in Node and Lean, exit 0. Against `main`'s `expr.ts`: `array`, `assigned`, `calls`, `mapped`, `narrowed`, `parens`, `sat`, `coalesce` and a number or string at `unknown` are newly emitted; nothing emitted on `main` is lost.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts`: clean, no active co-holder
- Flakes: none
- Deviations: 1. the hub in `touches`: accepted, the wrong type is set in `lowerConditional` and the amendment is on `main`. 2. the nils-only arm is narrowed instead of the arms widened: accepted, the arm holds no variant, so the enclosing type loses nothing.
- Open: still refused, loudly and as on `main`: both nils under a cast `(c ? null : undefined) as null | undefined` or with no declared type (`TSL-E103`), `void 0` (`TSL-E203`). T-P6-166 is on `main`.
- Next: none.
