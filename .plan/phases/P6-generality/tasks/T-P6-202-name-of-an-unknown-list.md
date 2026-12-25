---
id: T-P6-202
title: "The length of a list named from an `unknown` element after a nil test (`const x = xs[0]; if (Array.isArray(x)) return x.length`) is refused TSL-E500"
phase: P6
lane: front
status: review
owner: wf170-impl-T-P6-202
claimed_at: 2026-12-25T10:41Z
size: S
priority: normal
depends_on: [T-P6-198]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/fixtures/named-unknown-list/**"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-202 — A name of an `unknown` element that is a list

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf169-impl-T-P6-198`: the type is recorded by the front end.

## Goal
A `const` bound to an `unknown` element after a nil test, narrowed by `Array.isArray`, is read at the list of `unknown` values, as the element in place and a local declared `unknown` are.

## Why
Measured on the branch of T-P6-198:

```ts
export function named(xs: unknown[]): number { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; if (Array.isArray(x)) return x.length } return -1 } // refused TSL-E500
export function inPlace(xs: unknown[]): number { return xs[0] !== null && xs[0] !== undefined && Array.isArray(xs[0]) ? xs[0].length : -1 }                  // emitted
export function param(v: unknown): number { return v !== null && v !== undefined && Array.isArray(v) ? v.length : -1 }                                         // emitted
```

The TSIR of `named` reads `x` in `x.length` at its declared `{}` (the empty record), and that of `inPlace` reads `xs[0]` at `unknown[]`. The refusal is loud.

## Read first
- The branch of a local in the lowering of an identifier, and `unknownReadType`, in `packages/front/src/lower/expr.ts`; `namesCarrier` in `packages/translate/src/expr.ts` (T-P6-198)

## Instructions
1. Record `named` red.
2. A read of such a name that the checker types as a list of `any` or `unknown` is recorded at `unknown[]`; the translator already extracts it. Every other read is as before.
3. Move the function `listed` of `unknown-element-after-nil-test/refused.ts` to a row.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0, Node against the real Lean compiler
- [x] the `--check` of the goldens, corpus and loop generators → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A list whose elements the checker types otherwise (`v is string[]`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T11:06Z · wf170-impl-T-P6-202 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: a read of a `const` whose initialiser reads an element (or a tuple member) declared `unknown`, where the checker types the name `any[]`, is recorded at `unknown[]` (`narrowedUnknownName`, the last fallback of `lowerIdentifier` before the declared type). `narrowedUnknownElement` (T-P6-173) is split into `narrowedToAnyList` and `readsUnknownElement`, which both rules use. No translator change. New test and fixture `named-unknown-list`.
- Red first: before the source change `named`, `member`, `readonlyList`, `negated`, `parenthesised`, `rebuilt` and `closure` were refused `TSL-E500`.
- Moved: `listed` of `unknown-element-after-nil-test/refused.ts` is the row `named` of the new fixture (the same function).
- Acceptance:
  - `npx vitest run packages/translate/test/named-unknown-list.test.ts packages/translate/test/unknown-element-after-nil-test.test.ts` → exit 0 (run with `tests/vitest-projects.test.ts`: 3 files passed; again in the affected run below, on the final source); 39 constants `#guard`ed in real Lean against Node
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each, nothing changed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests, `--maxWorkers=4`: 31 files (`*unknown*`, `*is-array*`, `*predicate*`, `lower-expr*`, `untagged-presence*` of front; `*unknown*`, `typeof-*`, `constant-init*`, `claimed*`, `tested-claimed*`, `type-predicate*`, `present-index*`, `array-of-nils*` of translate; `tests/vitest-projects`) → exit 0, 519 passed. Source guards → exit 0, 259 passed.
- Gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-202` → 0; `tsl-census --corpus generality --check` → 0; `run-check --step 12-fixture-types 13-idiom-freeze 71-census-freshness 71-tsir-determinism 72-tsir-goldens 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers` → 0.
- Tree: `c023518f5a57ded27ab059e8d0201357e738b839` before this entry; base `29e19b2f5`. The runs above were on base `bc8b62ea3`; the rebase brought T-P6-201 (`packages/front/src/lower/receiver-mutation.ts` and a test of `packages/translate`) and plan commits. After it: `pnpm typecheck:packages`, the three generators' `--check`, the two test files of the acceptance (7 passed), `tests/vitest-projects` and `map-size-write-back` → exit 0; the other runs were not repeated.
- Baseline-only: not measured (no full check, §9.2)
- Mutations (hand-applied, 13): 13 killed.
  - "has an emission everywhere" or the Lean test of `named-unknown-list` kills: the rule never; the initialiser's parentheses kept; the shorthand's property symbol; no tuple member; the access kind unchecked; the element in place without its list check.
  - "every other name is read at the type it was, and refused" kills: the name's list check dropped; any `const`; any element access; the element's `unknown` fact dropped; a list of any item; a `let` too.
  - `unknown-element-is-array` (front) kills: the element in place without its declaration check.
  - Two (the name's list check, a list of any item) survived the first run and got the row `symbols`.
- Probes (throwaway, 27 functions): every emitted one type-checks in real Lean; a `const x: {}` over an element already narrowed to a string or a number is refused `TSL-E512`. With `noUncheckedIndexedAccess` off, each name of an element is refused (`TSL-E246` for most), as an element name is there.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts`: clean (`git merge-tree` against `tsl/T-P6-183-never-nil-comparison`), shared 2/2
- Flakes: none. A first affected run with a pattern of 277 files was stopped by its 590 s limit at load 70, with no result; the 31 files above replace it.
- Evidence: the commits of this branch
- Deviations: 1. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 2. The package suites were not run (§9.2, the reviewer's).
- Open: an element of such a list bound or iterated (`x[0]`, `for (const e of x)`, `x.some(…)`) is still refused `TSL-E100`, loud; `x[0]` is refused so for a parameter declared `unknown` too. A second name (`const y = x`) and a name of a property (`v["k"]`) stay refused.
- Next: the reviewer runs the `packages/front` and `packages/translate` suites and the static steps of §9.2 rule 3.
