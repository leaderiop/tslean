---
id: T-P6-22
title: "A union of `string` and string arrays (`string | string[] | RegExpMatchArray`) maps to a sum, and the members its kinds share (`length`, `[i]`) lower to a match over it"
phase: P6
lane: front
status: in-progress
owner: wf116-impl-T-P6-22
claimed_at: 2026-12-19T01:37Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-07, T-P6-08, T-P6-56]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/fixtures/string-or-array-unions/**"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/fixtures/string-or-array-unions/**"
  - "packages/tsir/test/string-or-array-unions.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/null-and-undefined-option.test.ts"
  - "packages/drt/test/string-or-array-unions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009]
evidence: []
ccr: CCR-EL-347
---

# T-P6-22 — A union of `string` and string arrays maps to a sum, and the members its kinds share lower to a match over it

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-07](T-P6-07-regex-literal.md) (the `RegExpMatchArray` value), [T-P6-08](T-P6-08-primitive-unions.md) (the primitive sum and its `typeof` match)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E103` *union of array, object, primitive members* (census rank 31: 1 declaration, compare-versions 1), not covered by T-P6-08 (primitive members only).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A union whose members are `string` and array types of `string` (including `RegExpMatchArray`, an array of strings with extra fields, once T-P6-07 models it) maps to a sum discriminated at run time by `typeof`/`Array.isArray`, and a read the members share — `.length` and an index read `x[i]` — lowers to a match over the sum that applies each member's own read (`JsString` code-unit index, array element), with the result type the checker gives.

## Why

T-P6-08 covers unions of distinct primitive kinds. A parameter that accepts "a string or its already-split segments" is common, and the code reads it through the members both kinds have without narrowing first.

Evidence (`ts-lean extract --project … --json`; probes in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/utils.ts#compareSegments` (L42): `TSL-E103` The union is not discriminated: `string | string[] | RegExpMatchArray`. Its body reads `a.length` and `a[i] || '0'` on the union. `compareVersions` calls it with the `RegExpMatchArray` of `validateAndParse` and with `p1.split('.')`; `satisfies` with `string[]` slices.
- Probe `segUnion(a: string | string[]) => a.length` → `TSL-E103` The union is not discriminated: `string | string[]`.
- Probe `segP(a: string[], b: string[])`, the same loop over `string[]` only, extracts once its callee does (T-P6-21): the loop, `Math.max`, `a[i] || '0'` and the early `return` inside the `for` are already admitted.

## Read first

- `packages/front/src/types.ts` (union mapping, `TSL-E103` sites), [T-P6-08](T-P6-08-primitive-unions.md) (its sum form, which this task extends with array members)
- `packages/front/src/lower/expr.ts` (property and element reads; `length` of a string and of an array)
- `lean/TsLean/String.lean`, `lean/TsLean/Array.lean`
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md) (a string index read is a code unit)

## Deliverables

- the union mapping for `string` + string-array members, the shared-member lowering, and the narrowing by `typeof x === "string"` / `Array.isArray(x)`
- tests (extraction, Node agreement), the narrowed `TSL-E103` detail, the regenerated census

## Instructions

1. Extend T-P6-08's sum with an array constructor per distinct array member type; `RegExpMatchArray` maps to the array it is (its extra `index`/`input`/`groups` fields are read only through narrowing to it, refused otherwise) — decide with T-P6-07's model whether it is a separate constructor or the same `string[]` constructor, and record it.
2. A member read on the union is admitted when every member has it with a compatible type (`length: number`; `[i]: string`, an `undefined` past the end handled as for each member today); lower it to a match. Any other read keeps `TSL-E103`/its existing code.
3. Conversions at a call site from a member type to the union go through the conversion catalogue (TSL-E512 rules), as in T-P6-08.

## Acceptance criteria

- [ ] `compareSegments`-shaped fixtures (written in the test) extract and agree with Node for string, array and mixed arguments — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] `v:src/utils.ts#compareSegments` (compare-versions) no longer carries `TSL-E103` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t22` (codes listed in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `"ab"[5]` is `undefined` and `["a"][5]` is `undefined`: the existing rule for each member's out-of-range read decides the shared read; do not invent a third.
- A string's `length` counts UTF-16 code units (ADR-EL-009).

## Out of scope

- Unions of object types (T-P6-14) and of other array element types unless free
- Members not shared by every member type

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/string-or-array-unions.test.ts`, `packages/front/test/fixtures/string-or-array-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/string-or-array-unions.test.ts`, `packages/translate/test/fixtures/string-or-array-unions/**`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P6-56 (§8.1 rule 3: same-function overlap, ordered, not shared); now touches `packages/tsir/src/schema.ts`: a TSIR form change, §7 exception (a), solo review. Reason (judge): The current list is incomplete. `typeofTagOfMember` is in tsir `schema.ts` and is consumed by `typeof-unions.ts`, `drt/arbitrary.ts` and `tsir/value.ts`. An array member is therefore a TSIR form change, which brings in `schema.ts` and `version.ts`, a spec 005 bump, and §7 exception (a) solo review. T-P6-08's precedent also changed `codec.ts`, `oracle.ts` and `type-decls.ts`. The globs `translate/src/**` and `lean/TsLean/**` are dropped, and so are the shared `types.test.ts`, `lower-expr.test.ts` and `union-capability.test.ts`. Add `depends_on` T-P6-56: both change the typeof and option sum and bump the TSIR minor, and D-17's tempo path goes first.

### 2026-12-19T01:37Z · wf116-impl-T-P6-22 · todo → claimed
- Claimed (PROTOCOL §5); touches narrowed (§5.1, D-19): `packages/front/src/types.ts` (a 13-line re-export entry since T-TRK-43) → `packages/front/src/types/map-type.ts` (`mapTypeofUnion`); added the TSIR-version fan-out of the T-P6-56 precedent (`packages/tsir/test/version.test.ts`, `packages/tsir/test/sample.tsir.json`, `packages/cli/test/golden/corpus.report.digest.json`), `spec/components/009-drt-encoding.md` (the value encoding of the array member), and task-prefixed tsir/drt tests. hub packages/front/src/lower/expr.ts shared 1/2; hub packages/translate/src/expr.ts shared 1/2. CCR-EL-347 reserved.

### 2026-12-19T02:15Z · wf116-impl-T-P6-22 · in-progress (plan amendment, PROTOCOL §6.3)
- touches += `packages/tsir/test/null-and-undefined-option.test.ts`: its test "a tsir/0.15 document carries it" asserts `SCHEMA_VERSION` is `tsir/0.15`, which the `tsir/0.16` bump of this task falsifies; the assertion becomes `versionAtLeast(SCHEMA_VERSION, TSIR_0_15)` (the option of both nils is still carried). Free: no active task lists it.
