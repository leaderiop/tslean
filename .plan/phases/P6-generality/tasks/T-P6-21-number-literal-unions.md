---
id: T-P6-21
title: "A union of number literal types (`0 | 1 | -1`, the inferred return type of a comparator) maps to the number model instead of TSL-E103 \"non-string literal union has no enum form\""
phase: P6
lane: front
status: in-progress
owner: wf36-impl-T-P6-21
claimed_at: 2026-12-02T13:28:25Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/adapter-async/input.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/number-literal-unions.test.ts"
  - "packages/translate/test/fixtures/number-literal-unions/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: null
---

# T-P6-21 — A union of number literal types maps to the number model

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from a probe of generality library A: `TSL-E103` *non-string literal union has no enum form in v0*. Not in the census: masked by the first refusal of each comparator of compare-versions (the census counts a declaration's first refusal).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A union whose members are all number literal types (`0 | 1 | -1`, `1 | 2 | 3`), possibly with `number` itself, maps to the `number` model (`JsNum`) wherever it occurs (parameter, return, local, field, element), so a function whose inferred return type is such a union extracts; equality and narrowing on it keep their number meaning.

## Why

`packages/front/src/types.ts` gives a literal union a form only when it is `true | false` or all strings (an enum); every other literal union is `TSL-E103` "non-string literal union has no enum form in v0". The checker infers `0 | 1 | -1` for any function that returns `1`, `-1` or `0` from its branches, which is the shape of every comparator (`Array#sort` callbacks).

Evidence (scratch copy of compare-versions under `.tmp/`, `ts-lean extract --json`):

- Probe `cmpN(a: string, b: string)` returning `1`, `-1` or `0` with no annotation → `TSL-E103` "The union is not discriminated: non-string literal union has no enum form in v0" at the declaration; with `: number` added the same body extracts, and so do its callers `segP` (a `compareSegments` over `string[]`) and `verP`.
- `compare-versions@497a7e0`: `compareStrings`, `compareSegments` and `compareVersions` all return `0 | 1 | -1` (inferred); the library cannot be annotated (fixtures are pinned, T-P6-01).
- The same probe showed that `compareVersions`'s `TSL-E303` (identity comparison on an operand of type `undefined`) is a consequence: `r !== 0` on the result of a refused callee; it disappears once the callee extracts.

## Read first

- `packages/front/src/types.ts` (the literal-union branch, `literalParts`, the `TSL-E103` site)
- [ADR-EL-008](../../../../spec/decisions/008-jsnum-checked-safe-integers.md) (number literals are `JsNum` values; `-1` is a prefix minus on a literal)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md)

## Deliverables

- the mapping of an all-number-literal union (with or without `number`) to the number type, with tests at each position
- the narrowed `TSL-E103` detail; the regenerated census (and TSIR goldens if any golden had such a union refused)

## Instructions

1. Map the union to the same TSIR type as `number`: the literal refinement is dropped, which is sound (every member is a number value) and loses only information the proofs can re-derive from the function body.
2. Keep refused, with the existing detail: a union mixing number literals with string or boolean literals (that is T-P6-08's primitive union, or an enum question), bigint literals, and a union with `NaN`-like non-literal members the checker cannot spell.
3. Check that `switch (x) { case 0: … }` and `x === -1` on such a value lower as on a `number`.

## Acceptance criteria

- [ ] an unannotated comparator returning `1`/`-1`/`0` extracts and translates; a mixed number/string literal union stays `TSL-E103` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (regenerate per PROTOCOL §8 R1–R3 if a golden changes)
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `-0` is a number literal type the checker can spell; `0 | -0` must keep `Object.is` distinctions out of reach (they already are for `number`).
- Do not turn number literal unions into an enum: arithmetic on a comparator result (`-cmp(a, b)`) must keep working.

## Out of scope

- Unions mixing number literals and other kinds (T-P6-08 for primitives)
- bigint literal unions

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/number-literal-unions.test.ts`, `packages/front/test/fixtures/number-literal-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/number-literal-unions.test.ts`, `packages/translate/test/fixtures/number-literal-unions/**`
