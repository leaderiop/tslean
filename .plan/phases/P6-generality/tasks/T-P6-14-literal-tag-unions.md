---
id: T-P6-14
title: "A union of object types discriminated by any common literal-typed property (not only `_tag`/`kind`/`type`; string or boolean literals) maps to a tagged sum"
phase: P6
lane: front
status: in-progress
owner: wf33-impl-T-P6-14
claimed_at: 2026-12-02T04:58:31Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/**"
  - "packages/front/test/literal-tag-unions.test.ts"
  - "packages/front/test/fixtures/literal-tag-unions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/fixtures/literal-tag-unions/**"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/typeof-union.test.ts"
  - "packages/tsir/test/literal-tag-unions.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/typeof-union-arbitrary.test.ts"
  - "packages/drt/test/literal-tag-union-arbitrary.test.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/drt/src/compare.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-277
---

# T-P6-14 — A union of object types discriminated by any common literal-typed property maps to a tagged sum

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#5** — `TSL-E103` *no common string-literal tag property*: 28 declarations in 1 library (zod 28) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

The union mapping in `packages/front/src/types.ts` looks for a discriminant only among three fixed property names (`for (const tagField of ["_tag", "kind", "type"])`) and only for string literals. TypeScript's own narrowing discriminates on **any** property that every member declares with a unit literal type, distinct per member. The mapping chooses that property by the same rule (deterministically, when several qualify), and admits boolean literal tags (`success: true | false`), so the union maps to the existing tagged-sum TSIR form and `x.<tag> === <literal>` narrowing lowers to a match.

## Why

The fifth construct gap, 28 declarations, and a checker type shape (ADR-EL-001 §Decision). The census shows it only in zod, the corpus's one checked TypeScript library with types of its own. Its unions are discriminated, just not by a fixed name: `ZodIssueOptionalMessage` by `code` (string literals; every `errorMap` field and every `ZodXxxDef extends ZodTypeDef` refuses through it), `ParseReturnType`/`SyncParseReturnType` by `status` (`"valid" | "dirty" | "aborted"`), `SafeParseReturnType` by `success` (`true | false`). The fixed name list is a convention of the qadi corpus, not of TypeScript.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `zod@ca42965` `t:src/ZodError.ts#ZodErrorMap`: The union is not discriminated: no common string-literal tag property (tried _tag, kind, type)

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/types.ts` (the tag scan of the union mapping, its two passes, the T-P1-15 self-reference pre-registration)
- [T-P1-15](../../P1-lean-core/tasks/T-P1-15-discriminated-union-capability.md) (the tagged-sum TSIR form and its Lean emission)
- the discriminant narrowing in `packages/front/src/lower/expr.ts`
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies; never add `code`/`status`/`success` to a name list)

## Deliverables

- the discriminant rule (any common property whose type is a unit literal in every member, pairwise distinct) and its deterministic choice among several candidates
- boolean literal tags in the TSIR form and the translator, if the form holds string tags only
- narrowing on the chosen property
- tests and DRT rows

## Instructions

1. Replace the fixed list by the rule: candidates are the properties present in every member with a unit literal type (string, boolean; number literals only if the TSIR form already carries them), pairwise distinct across members. Choose the first candidate in a stable order (the existing `_tag`, `kind`, `type` first, so no current output changes; then by name).
2. An optional tag property, a tag of a non-unit type in some member, or duplicate tag values keeps TSL-E103 with a detail naming the failing property.
3. Lower `x.<tag> === lit`, `!==`, and `switch (x.<tag>)` to a match on the chosen discriminant; a test on a non-chosen candidate refuses with the existing code.
4. Byte-identity: unions already discriminated by `_tag`/`kind`/`type` keep their TSIR (the TSIR goldens and the corpus digest must not change; prove it with their `--check`).

## Acceptance criteria

- [ ] tests: unions tagged by `code`, `status` and `success` map and narrow; a union with two candidate tags picks the documented one; duplicate tag values and an optional tag refuse — `pnpm vitest run packages/front/test/<the tag-rule test>` → exit 0
- [ ] DRT agreement with Node on a `status`-tagged and a `success`-tagged union
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and the corpus digest check unchanged (no existing union changes its form)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Several of zod's tagged unions are generic (`ParseReturnType<T>`): they also need T-P6-13 before they extract; measure what this task alone moves, and say so in the handoff.
- A boolean tag has exactly two members; a union of more members cannot be discriminated by it.

## Out of scope

- Unions of primitives (T-P6-08) and of intersections (the census's lower-ranked `union of intersection members` group)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/literal-tag-unions.test.ts`, `packages/front/test/fixtures/literal-tag-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/literal-tag-unions.test.ts`, `packages/translate/test/fixtures/literal-tag-unions/**`
