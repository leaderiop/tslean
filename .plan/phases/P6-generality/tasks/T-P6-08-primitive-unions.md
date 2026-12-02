---
id: T-P6-08
title: "Unions of primitive types (`string | number`, `string | boolean`) map to a Lean sum discriminated by `typeof`"
phase: P6
lane: front
status: review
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


### 2026-12-02T03:40Z · wf33-impl-T-P6-08 · in-progress → review
- Did: new TSIR declaration kind `typeofUnion` (`tsir/0.7`, CCR-EL-276; `packages/tsir/src/{schema,version,decls,groups,value}.ts`): at least 2 members, one per `typeof` tag (string, number, bigint, boolean) in that order; refused in a 0.6 document. Front (`types.ts` `mapTypeofUnion`): a union of primitive kinds (literals, string-literal enums included; TS `enum` members excluded) maps to it, synthesized name `StringOrNumber`; null with undefined keeps TSL-E123, string-literal unions stay enums. `lower/expr.ts`: `===` admitted on it (R-Identity), implicit ToString TSL-E219 and unary `-` TSL-E212 refused. Translator (`typeof-unions.ts`, `codec.ts`, `convert.ts`, `expr.ts`, `type-decls.ts`, `shapes.ts`, `lean-names.ts`, `oracle.ts`, `program.ts`): `inductive Sum_X` with a constructor per kind, plus `tsTypeof` and `tsAs_<tag>`. `typeof x ===/!==` and `switch (typeof x)` compare `tsTypeof`. Narrowing to a kind or sub-union is `getDM` of `tsAs_<tag>` or a rebuild match, outside convert.ts. Strict equality matches kinds, then uses `JsNum.strictEq` or `==`. Truthiness is per constructor. Conversions into or between such unions and the cast projection go through the catalogue. Value codec: a member's own encoding; a bigint member has no form. DRT generator: a member per case; enum members ranked; ties per member. Spec: EL-COMP-005 1.24, EL-COMP-009 1.13, README 1.275.
- Acceptance:
  - `pnpm vitest run packages/front/test/primitive-unions.test.ts`: exit 0 (5 tests).
  - DRT agreement: `packages/cli/test/drt-primitive-unions.test.ts` exit 0. It builds the real oracle; 17 functions × 120 cases (seed 0x7e0f0608) give 0 divergences and 0 harness failures, including `orderByKind` (the forceType shape), `issuePathLength` and `joinPath` (the zod `path` shape). `packages/translate/test/primitive-unions.test.ts` exit 0 (Node vs real-Lean `#guard` rows, plus a control).
  - `node scripts/tsl-census.mjs --corpus generality`, then `--check`: exit 0 (check-step 88 exit 0).
  - `pnpm check` exits 0: deferred to §9 step 5. The §7 exception (a) run (schema.ts) is `pnpm check` on tree b82942124247d5f02225e2244b6e2c3512593a6a: exit 0, "all steps passed".
- Census (group TSL-E103 "union of primitive members"):
  - The group goes 49 → 1: std-semver@f834d02 33 → 0, zod@ca42965 16 → 1. The remaining one is `KeySchema` `string | number | symbol`, out of scope.
  - Library totals: std-semver extracted 15 → 17 and type-only 5 → 8; zod type-only 15 → 27; tempo unchanged.
  - Other groups that moved, because declarations now reach their next refusal:
    - TSL-E217 (std-semver +12)
    - TSL-E303 (+5; SemVer record `===`)
    - TSL-E212 (+4; `a < b` on string|number)
    - TSL-E235 (+3)
    - TSL-E230 (+3)
    - TSL-E100 (+4: std-semver 2, zod 2)
    - TSL-E244 (+2)
    - TSL-E305 (+1)
    - TSL-E103 "no common tag" (zod +1)
    - TSL-E116 (−2)
    - TSL-E216 (−1)
    - TSL-E103 "Range depends on Comparator" (−1)
  - The qadi census also moved: 49 → 52 extracted, 248 → 255 type-only, 689 → 679 refused, TSL-E103 33 → 18.
- Tree: b82942124247d5f02225e2244b6e2c3512593a6a; base 2e511e64.
- Baseline-only: no (exception (a): the full check ran once and was green).
- Pre-review gate:
  - Whole vitest suites: tsir 1903/1903, front 7358/7358, translate 1429/1429, drt 375/375; plus `tests/vitest-projects.test.ts` and `packages/cli/test/verify.test.ts`.
  - Check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76 and 88: all exit 0.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` exit 0 (only the expected stale-tracker warnings on the branch); spec `check-registries`, `check-links` and `check-ccr` OK.
- Probes (mutation → killing test):
  - schema order check dropped → tsir typeof-union.test (2 failed)
  - version gate dropped → tsir typeof-union.test
  - value.ts bool→string tag → tsir typeof-union.test
  - arbitrary `decl.members.forEach(visit)` removed → drt typeof-union-arbitrary (2 failed)
  - front enum guard in `primitiveKind` removed → front primitive-unions (also lower-panic survivors)
  - unary-minus refusal disabled → front primitive-unions
  - `primitiveDeclaration` typeofUnion dropped → front primitive-unions
  - equality `strictEq` → `==` → translate primitive-unions (NaN rows)
  - cross-kind equality → true → translate primitive-unions
  - `tsTypeof` constant tag → translate primitive-unions
  - redundant wildcard arm → translate primitive-unions (Lean error)
  - codec decoder drops `negZero` → cli drt-primitive-unions (25 harness)
  - Result: 12 run, 12 killed, 0 survivors.
- Regenerated artifacts:
  - `fixtures/golden/tsir/manifest.json`: schemaVersion only.
  - `lean/TsLeanCorpus/**`: unchanged.
  - Digest: sha changed.
  - Claims part vs main: step detail "TSIR tsir/0.6" → "tsir/0.7", and kernel replay 1685 → 1706. The replay count drifted on main and comes from no input of this task: the Lean corpus is unchanged.
  - Also changed: `.reports/tsl/verify/report.json`, the generality census, `.reports/tsl/census/qadi.json`.
- Flakes: none.
- Deviations:
  1. `forceType` itself stays refused TSL-E213: it calls the ES global `String`, which is T-P6-18. Its union now maps; the DRT covers the same `typeof a !== typeof b` shape as `orderByKind`, and the front test pins that forceType's only code is E213.
  2. A union with a `bigint` member maps and translates, but it has no oracle (bigint has no tsl-value/0 encoding). Its DRT is "not run" with the codec's reason, and a test pins that.
  3. A TS `enum` member never joins a typeofUnion: `Dir | number` stays TSL-E103. This keeps the contained-panic sweep sound (lower-panic).
  4. `===` between two OPTIONAL values where one holds such a union is refused TSL-E500 (no emission). A present-vs-optional comparison is emitted.
  5. Touches amended four times on main (§6.3), each with its reason above.
  6. `.reports/tsl/census/qadi.json` overlaps claimed T-P3-10 and T-P6-38 (§3 rule 4); this is flagged in the amendment. Whoever merges later re-runs the generator.
- Open: none filed. KeySchema (`string | number | symbol`) needs a symbol model.
- Next:
  - Reviewer: the diff touches schema.ts (exception (a)), so the solo full gate applies.
  - On rebase, re-run gen-tsir-goldens → gen-corpus-lean → digest, then both censuses.
