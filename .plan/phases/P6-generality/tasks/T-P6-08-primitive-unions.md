---
id: T-P6-08
title: "Unions of primitive types (`string | number`, `string | boolean`) map to a Lean sum discriminated by `typeof`"
phase: P6
lane: front
status: claimed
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
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: null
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
