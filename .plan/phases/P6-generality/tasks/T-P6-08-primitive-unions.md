---
id: T-P6-08
title: "Unions of primitive types (`string | number`, `string | boolean`) map to a Lean sum discriminated by `typeof`"
phase: P6
lane: front
status: in-progress
owner: wf33-impl-T-P6-08
claimed_at: 2026-12-02T00:38:00Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/**"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/front/test/fixtures/primitive-unions/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/fixtures/primitive-unions/**"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/decls.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/typeof-union.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/typeof-union-arbitrary.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/collection-constructor-refusals/input.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: CCR-EL-276
---

# T-P6-08 — Unions of primitive types (`string | number`, `string | boolean`) map to a Lean sum discriminated by `typeof`

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#8** — `TSL-E103` *union of primitive members*: 17 declarations in 2 libraries (compare-versions 1, zod 16) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A union whose members are distinct primitive types (`string`, `number`, `boolean`, `bigint`, optionally with literal subtypes of one of them) maps to a Lean inductive with one constructor per primitive, and `typeof x === "string"` narrowing lowers to a match on it.

## Why

TSL-E103 asks every union for a string-literal tag property. A union of primitives needs no tag: `typeof` discriminates it at run time. zod's issue `path: (string | number)[]` alone refuses 16 declarations (every issue interface has the field), compare-versions refuses `forceType(a: string | number)`. It is the eighth construct gap.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `compare-versions@497a7e0` `v:src/utils.ts#forceType`: The union is not discriminated: string | number
- `zod@ca42965` `t:src/ZodError.ts#ZodInvalidDateIssue`: interface ZodInvalidDateIssue is refused, field path: The union is not discriminated: string | number

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/types.ts` (union mapping, the TSL-E103 sites)
- the narrowing of `typeof` guards in the front end (`packages/front/src/lower/expr.ts`)
- [ADR-EL-008](../../../../spec/decisions/008-jsnum-checked-safe-integers.md) (the number model the `number` constructor carries)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the union mapping and its narrowing lowering
- translator emission of the sum and of the match
- tests and DRT rows

## Instructions

1. Map a union of pairwise-distinct primitive kinds to a TSIR union form the translator can emit as an inductive (one constructor per kind, named by kind); a union that also contains `null`/`undefined` follows the existing option rules (TSL-E123 stays for both).
2. Lower `typeof x === "<kind>"` (and `!==`, `switch (typeof x)`) on such a value to a match; any other use that needs the kind (e.g. `+` on `string | number`) refuses with the existing code.
3. Conversions at assignment from a member type to the union go through the conversion catalogue (TSL-E512 rules).
4. DRT on the compare-versions `forceType` shape and a zod-like `path: (string | number)[]` field.

## Acceptance criteria

- [ ] tests: the two census shapes extract and translate — `pnpm vitest run packages/front/test/<the primitive-union test>` → exit 0
- [ ] DRT agreement with Node on the two shapes
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Literal unions of one kind (`"a" | "b"`) are already string enums: do not change their mapping.
- `number | bigint` is two numeric kinds: arithmetic on it must stay refused.

## Out of scope

- Unions of object types discriminated by a literal property other than `_tag`/`kind`/`type` (T-P6-14)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/primitive-unions.test.ts`, `packages/front/test/fixtures/primitive-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/primitive-unions.test.ts`, `packages/translate/test/fixtures/primitive-unions/**`

### 2026-12-02T02:10Z · wf33-impl-T-P6-08 · claimed (plan amendment, PROTOCOL §6.3, §8)
- ccr: CCR-EL-276 reserved (next free: register high-water CCR-EL-274, reservations up to CCR-EL-275). The union form is a new TSIR declaration kind `typeofUnion`, so the schema version moves `tsir/0.6` → `tsir/0.7` (EL-COMP-005 §8) and its value encoding is specified in EL-COMP-009.
- touches added: `packages/tsir/src/{schema,version,decls,value,groups}.ts` (the new declaration kind, its decoder checks, version bump, value codec and declaration-graph edges); `packages/tsir/test/{version.test.ts,sample.tsir.json,typeof-union.test.ts}` (the version range, the committed sample re-versioned, the kind's decoder and codec tests); `packages/drt/src/arbitrary.ts` and `packages/drt/test/typeof-union-arbitrary.test.ts` (DRT generates a member per case: Instruction 4); `packages/cli/test/drt-primitive-unions.test.ts` (the end-to-end DRT run against the built oracle); `spec/components/005-tsir-v0.md`, `spec/components/009-drt-encoding.md`, `spec/README.md` (the normative kind, its encoding, the CCR); regenerated artifacts `fixtures/golden/tsir/**`, `lean/TsLeanCorpus/**`, `packages/cli/test/golden/corpus.report.digest.json` and `.reports/tsl/verify/report.json` (the schema version every golden and report carries changes, §8 R1/R3).

### 2026-12-02T02:45Z · wf33-impl-T-P6-08 · claimed (plan amendment, PROTOCOL §6.3)
- touches added: `packages/tsir/test/schema.test.ts` and `packages/tsir/test/form-migration.test.ts` (their expected decoder messages spell the current version, `tsir/0.6 requires \`form\`` → `tsir/0.7`; the inventory test needs the committed sample to carry the new kind), `packages/tsir/test/generate-sample.mjs` (the sample generator gains one `typeofUnion` declaration, the schema/sample/spec change unit of EL-COMP-005 §8), `packages/tsir/test/spread-calls.test.ts` (the DRT generator's two `fc.oneof(...decl.members.map(` calls join the bounded variadic-combinator list: at most four members, one per `typeof` tag).

### 2026-12-02T03:40Z · wf33-impl-T-P6-08 · in-progress (plan amendment, PROTOCOL §6.3)
- touches added: tests and fixtures that used `string | number` as an UNMAPPABLE type, which it no longer is: `packages/front/test/fixtures/collection-constructor-refusals/input.ts` (C03.22's refused key `string | number` → `string | number[]`) and `packages/front/test/fixtures/expr/input.ts` with `packages/front/test/corpus-accounting.test.ts` (the embedded-diagnostic local `Array<string | number>` → `Array<string | number[]>`); `packages/front/test/externals-params.test.ts` (the array fallback of `...a: number[] | string[]` now lists `string | number`, as its comment says it should: it was opaque only because that union had no TSIR type); `packages/front/test/alias-chains.test.ts` (the lens-parity oracle counts a `typeofUnion` as a primitive declaration for R-Identity, as `primitiveDeclaration` now does).

### 2026-12-02T04:20Z · wf33-impl-T-P6-08 · in-progress (plan amendment, PROTOCOL §6.3)
- touches added: `.reports/tsl/census/qadi.json`. check-step 71-census-freshness fails on the branch: the qadi census moves with this change (replay at qadi a3ac039a: 49 → 52 extracted, 248 → 255 type-only, 689 → 679 refused; `TSL-E103` 33 → 18), and the gate's own instruction is to regenerate it in the change that moved it (`node --experimental-strip-types scripts/tsl-census.mjs`).
- **Overlap (PROTOCOL §3 rule 4), flagged for the orchestrator:** T-P3-10 (wf23) and T-P6-38 (wf34), both `claimed`, also list this file. It is a deterministic function of the pinned qadi commit and the front end (no hand edits), so the overlap is resolved the way the gate prescribes: whichever of the three merges later re-runs the generator after its rebase, never a textual merge. check-plan reports it as a warning only.

