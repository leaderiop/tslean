---
id: T-P6-08
title: "Unions of primitive types (`string | number`, `string | boolean`) map to a Lean sum discriminated by `typeof`"
phase: P6
lane: front
status: done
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

- [x] tests: the two census shapes extract and translate — `pnpm vitest run packages/front/test/<the primitive-union test>` → exit 0
- [x] DRT agreement with Node on the two shapes
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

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

### 2026-12-02T02:55Z · wf33-rev-T-P6-08 · review → in-progress (changes requested)
- Did: §9 steps 1–4 on branch head 1106e329 (base 2e511e64), from the task worktree. Diff read against Deliverables, Pitfalls, Out of scope and §7; tracker diff vs main empty; every changed path is in `touches` (vitest.config.ts: `SPAWNING_TESTS` entries only, §8). The solo full gate (§7 exception (a), schema.ts) was not run: the outcome is not approve.
- Acceptance re-run (reviewer, clean tree):
  - `npx vitest run packages/front/test/primitive-unions.test.ts packages/translate/test/primitive-unions.test.ts packages/drt/test/typeof-union-arbitrary.test.ts packages/tsir/test/typeof-union.test.ts` → exit 0, 29 passed.
  - `npx vitest run packages/cli/test/drt-primitive-unions.test.ts` → exit 0, 2 passed (real oracle).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 28/636).
- Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` exit 0 (5 warnings: stale trackers on the branch, and active overlaps, see F4); spec `check-registries`, `check-links`, `check-ccr` exit 0.
- Throwaway probes at the public interface (extract → translate → real Lean `#guard`, not committed): cross-union `===` (`string|number` vs `string|boolean`), sub-union narrowing (`typeof x !== "boolean"` passed to a `string|number` parameter), widening into a 3-kind union, `x === 1` on `x?: string|number`, literal unions `"a" | 1`, enum members on both sides, `switch (typeof x)` with fallthrough and default, `typeof x === "object"`, `!x` on `number|boolean` (0, NaN, false), `!==` with NaN, a `for…of` over `(string|number)[]` — 24 guards, all agree with Node. Refused soundly: `y++` on `number|bigint` TSL-E215, `~x` TSL-E214, `Map<string|number,_>` TSL-E113, `Set` TSL-E313, `includes`/`indexOf` TSL-E304, `o[k]` TSL-E106, `==` TSL-E200.
- Reviewer mutations (independent of the implementer's list), against the four new test files, widened where noted:
  - R1 `typeofTerm` none tags swapped → killed (translate primitive-unions)
  - R2 truthiness arms constant `true` → killed (translate)
  - R3 front `groups.size < 2` → `< 1` → killed (front, 8 failed)
  - R5 `value.ts` `valueTag` drops number → killed (tsir, drt)
  - R8 `finiteRanks` typeofUnion → `undefined` → killed (drt)
  - R15 field narrowing ignores the optional field → killed (translate)
  - R17 sub-union rebuild uses the first kept constructor → killed (translate)
  - R24 schema `members.length < 2` check dropped → killed (tsir)
  - **R16 SURVIVED** (also against the whole translate suite, 1437 tests, plus front primitive-unions and cli drt-primitive-unions): `expr.ts` `typeofUnionEquality` `| none => pure false` → `| none => pure true`.
  - **R18 SURVIVED**: `expr.ts` `if (lt.k === "option" && rt.k === "option") return refuse("TSL-E500", …)` removed. Probe: `bothOpt(x?: string|number, y?: string|number) { return x === y }` then emits and `bothOpt none none` returns `false` where Node returns `true` — a silent wrong value no test catches.
  - **R22 SURVIVED**: `expr.ts` `narrow` `optionMember` branch disabled. Probe: `function f(x?: string|number) { if (typeof x === "number") return x; return -1 }` then fails to compile (`x_some : Sum_StringOrNumber` expected `JsNum`); no test reaches the branch.
  - Equivalent / unreachable (accepted): R21 `intoTypeofUnion` `absent.length > 0` guard (members are primitives: no absent paths), R23 `typeofTerm` `none === "both"` (front refuses null+undefined TSL-E123), R26 `value.ts` encode bigint-form check (the bigint member's own encode refuses with the same reason).
  - Survivor, quality only: R28 `arbitrary.ts` `slotsOf` typeofUnion visit removed (shrink positions; not soundness).
  - Result: 15 run, 8 killed, 3 equivalent, 4 survivors (3 blocking).
- Deviations judged: 1 accepted (forceType's E213 is T-P6-18; its shape is covered by `orderByKind`, reproduced); 2 accepted (bigint has no tsl-value/0 form, pinned); 3 accepted (conservative, reproduced via enums.ts); 4 accepted as behaviour but untested (F1, F2); 5 accepted; 6 and the unflagged overlap: F4; 7 accepted provisionally (claims part: only the report sha and step details; R4 regenerates after rebase).
- Baseline-only: n/a (full gate not run).
- Findings (changes requested):
  - [ ] **F1 (soundness test gap, R18).** Pin the TSL-E500 refusal of `===` / `!==` between two optional values of which one holds a union of primitive members: add e.g. `bothOptional(x?: string | number, y?: string | number) { return x === y }` to the fixture and to `REFUSED` (or an outcome assertion) in `packages/translate/test/primitive-unions.test.ts`, so removing the guard fails a test.
  - [ ] **F2 (soundness test gap, R16).** The present-vs-optional comparison (deviation 4, "emitted") has no row: add e.g. `optionalIsOne(x?: string | number) { return x === 1 }` (and a `!==` variant) with rows `undefined`, `1`, `"1"`, `NaN` to the Node-vs-Lean rows, and to `UNDER_TEST` of `packages/cli/test/drt-primitive-unions.test.ts`; flipping `| none => pure false` must fail.
  - [ ] **F3 (test gap, R22).** A row for `typeof` narrowing of an optional LOCAL/parameter (`x?: string | number`, `if (typeof x === "number") return x`), through `narrow`'s `optionMember` branch; disabling it must fail (it currently only breaks Lean compilation of code no test emits).
  - [ ] **F4 (PROTOCOL §3 rule 4 / §6.3, record only).** The 03:40Z amendment added `packages/front/test/externals-params.test.ts`, which is also in the touches of claimed T-P3-10 (check-plan V9 warning); it is an ordinary test file (neither append-only nor a regenerated artifact) and the amendment does not flag it. Record it next to the qadi.json flag so the orchestrator orders the two merges (the later one rebases and re-applies its hunk). The `qadi.json` overlap (T-P3-10, T-P6-38) is likewise outside the closed D-11 regenerated class; it stays an orchestrator decision.
- Next: after F1–F3 (and the F4 note), the re-review runs the finding tests and R16/R18/R22 again, then §9 step 5 solo (schema.ts, §7 exception (a)): rebase, R4 (TSIR goldens → Lean corpus → digest, both censuses), full gate once, merge.

### 2026-12-02T03:40Z · wf33-impl-T-P6-08 · in-progress → review (review findings F1–F4)
- Did:
  - **F1 (R18), fixed by emission instead of the refusal.** `===`/`!==` between two optional values where one holds a union of primitive members is now emitted rather than refused TSL-E500 (`packages/translate/src/expr.ts` `typeofUnionEquality`, the `compare` both-option case). Two present values compare as before. Two absent values are equal only when both are the same nil (`undefined === undefined` is true, `null === undefined` is false). One absent and one present are unequal. An option whose none is `both` stays an internal error (TSL-E123 in the front end). This replaces deviation 4's refusal: it was the only reason a program with this shape did not translate, and the emitted match is the same IsStrictlyEqual table the existing different-nil option path uses. New fixture functions `bothOptional(x?, y?)` (`===`) and `nullOrOptional(x: string|number|null, y?)` (`!==`), with Node-vs-Lean rows on the 5×5 and 4×5 grids of {undefined/null, 1, "1", NaN, 0}.
  - **F2 (R16).** New `optionalIsOne(x?: string|number)` (`x === 1`) and `optionalIsNotOne` (`x !== 1`), with rows undefined, 1, "1", NaN, 0.
  - **F3 (R22).** New `optionalNumber(x?: string|number)` (`if (typeof x === "number") return x; return -1`), which goes through `narrow`'s `optionMember` branch, with the same rows.
  - All five functions are in the front extraction list (`packages/front/test/primitive-unions.test.ts`) and in `SIGNATURES`/`ROWS` (`packages/translate/test/primitive-unions.test.ts`, new term kind `nullSN`). Four of them are in `UNDER_TEST` of `packages/cli/test/drt-primitive-unions.test.ts`. `nullOrOptional` is not: an option whose none is `null` has no tsl-value/0 encoding ("no oracle: an option whose none is null has no tsl-value/0 encoding"), so its Node-vs-Lean rows are its evidence.
  - **F4 (record, for the orchestrator).** The 03:40Z amendment's `packages/front/test/externals-params.test.ts` is also in the touches of claimed T-P3-10. It is an ordinary test file, neither append-only nor a D-11 regenerated artifact. The `.reports/tsl/census/qadi.json` overlap (T-P3-10, T-P6-38) is also outside the closed D-11 class. The orchestrator orders the merges. For externals-params, whichever lands later rebases and re-applies its hunk: this task changes only the expected array-fallback listing of `...a: number[] | string[]`. For qadi.json, the later task re-runs `node --experimental-strip-types scripts/tsl-census.mjs`; it is never merged textually.
- Tests (cwd worktree, TMPDIR=.tmp):
  - `npx vitest run packages/translate/test/primitive-unions.test.ts packages/front/test/primitive-unions.test.ts`: exit 0, 8 passed.
  - `npx vitest run packages/cli/test/drt-primitive-unions.test.ts`: exit 0, 2 passed (real oracle, 21 functions × 120 cases, 0 divergences, 0 harness).
- Mutations (mutation → killing test; scratch script, the source restored after each):
  - M1 both-option `none, none => pure <same nil>` → `pure false` → translate primitive-unions (`bothOptional(undefined, undefined)`); also cli drt-primitive-unions
  - M2 same → `pure true` → translate primitive-unions (`nullOrOptional(null, undefined)`)
  - M3 both-option mixed arm `_, _ => pure false` → `pure true` → translate primitive-unions
  - M4 both-option branch removed → translate primitive-unions
  - R16 one-sided `| none => pure false` → `pure true` → translate primitive-unions (`optionalIsOne(undefined)`); also cli drt-primitive-unions
  - R22 `narrow` `optionMember` disabled → translate primitive-unions (`optionalNumber`, Lean type mismatch)
  - R18-inverse: the old TSL-E500 refusal restored → translate primitive-unions
  - Equivalent: the `none === "both"` internal-error throw (the front end refuses null with undefined, TSL-E123, pinned by `nullable`).
  - Result: 7 run, 7 killed, 0 survivors.
- Pre-review gate:
  - `npx vitest run packages/translate`: exit 0, 1429/1429.
  - `npx vitest run packages/front`: exit 0, 7366/7366.
  - `npx vitest run packages/cli`: exit 0, 853/853, on the third run. The first two runs, with this diff, had 5 failures, all in `packages/cli/test/extract-internal-error.test.ts` (T-P6-34, exit 0 where 1 was expected: the `vi.mock`ed extractor was not the module `runExtract` used). That file passes alone (7/7). A run with this diff stashed passed 853/853, and the third run with the diff also passed 853/853. So the failure depends on file order (`vi.mock` under `isolate: false`, with vitest's results-cache ordering), not on this diff, which touches no extract code. Load was 14.6–17.1 (1-min). This is recorded for the orchestrator as a possible pre-existing order flake on main.
  - tsir and drt are unchanged by this fix; their earlier suites stand.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one module at a time, for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus and 88-census-generality-fresh: each "all steps passed". The tree stayed clean.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0. It gave 5 warnings: the stale trackers on the branch, plus the active overlaps of F4 and spec/README.md with T-P2-70/T-P3-10.
- `pnpm check` exits 0: deferred to §9 step 5 (solo; §7 exception (a), schema.ts, ran on the earlier tree).
- Deviations: deviation 4 is superseded (see F1). The rest are unchanged.
- Next (reviewer): re-run R16, R18 and R22. Then §9 step 5 solo: rebase, regenerate TSIR goldens → Lean corpus → digest and both censuses, run the full gate once, merge, with the F4 ordering.

### 2026-12-02T04:45Z · wf33-rev-T-P6-08 · review → in-progress (changes requested, re-review of F1–F4)
- Did: §9 steps 1–4 on branch head 3059b36e (base 2e511e64), from the task worktree. Fix diff read (`typeofUnionEquality` both-option case, five fixture functions, rows, UNDER_TEST); tracker diff vs main empty; every changed path in `touches` (vitest.config.ts: `SPAWNING_TESTS` entries only). Step 5 (rebase, R4, solo full gate) not run: the outcome is not approve.
- Acceptance re-run (reviewer, clean tree, load 11–16):
  - `npx vitest run packages/front/test/primitive-unions.test.ts packages/translate/test/primitive-unions.test.ts packages/drt/test/typeof-union-arbitrary.test.ts packages/tsir/test/typeof-union.test.ts` → exit 0, 29 passed.
  - `npx vitest run packages/cli/test/drt-primitive-unions.test.ts` → exit 0, 2 passed (real oracle).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (TSL-C3 28/636).
- Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` exit 0 (5 warnings: stale trackers on the branch, active overlaps already recorded in F4).
- Deviation judged: F1 by emission instead of the refusal: accepted (cleaner; same IsStrictlyEqual table; throwaway probes below agree with Node). `nullOrOptional` outside UNDER_TEST: accepted (a `null` option has no tsl-value/0 form).
- Throwaway probes (extract → translate → real Lean `#guard`, not committed): `x: string|number|null === y: string|number|null` on {null,1,"1",NaN}²; `x?: number === y?: string|number` on {undefined,1,NaN,0}×{undefined,1,"1",NaN,0}; `x: string|undefined !== y: string|number` — all agree with Node.
- Reviewer mutations (independent; source restored after each):
  - N2 both-option `some, some => <inner>` → `pure true` → killed (translate primitive-unions)
  - N3 `expr.negate` ignored → killed (translate primitive-unions)
  - N4 both-option mixed arm `_, _ => pure false` → `pure true` → killed (cli drt-primitive-unions)
  - **N1 SURVIVED** (translate primitive-unions and cli drt-primitive-unions both green): `none, none => pure ${at.none === bt.none}` → `pure ${at.none === "undef" && bt.none === "undef"}`. It makes `null === null` between two `string | number | null` values `false` (Node: `true`); no committed row compares two null-options. The probe `pNullBoth(x: string|number|null, y: string|number|null) { return x === y }` with rows {null,1,"1",NaN}² kills it (`pNullBoth none none`).
  - Equivalent (accepted): the `none === "both"` internal-error throw (TSL-E123 in the front end).
  - Result: 4 run, 3 killed, 1 survivor (blocking, F5).
- Baseline-only: n/a (full gate not run).
- Findings (changes requested):
  - [ ] **F5 (soundness test gap, N1).** Add a fixture function comparing two `null`-options, e.g. `nullBoth(x: string | number | null, y: string | number | null): boolean { return x === y }` in `packages/front/test/fixtures/primitive-unions/input.ts`, to the front extraction list in `packages/front/test/primitive-unions.test.ts`, and to `SIGNATURES` (`params: ["nullSN", "nullSN"]`) and `ROWS` (grid {null, 1, "1", NaN}²) of `packages/translate/test/primitive-unions.test.ts` (not to the DRT UNDER_TEST: no tsl-value/0 form). Show N1 killed by it.
- Next: re-review runs F5's rows and N1, then §9 step 5 solo (schema.ts, §7 exception (a)): rebase onto main (moved 2e511e64 → f9c7ed59), R4 (TSIR goldens → Lean corpus → digest, both censuses), full gate once, merge.

### 2026-12-02T04:50Z · wf33-impl-T-P6-08 · in-progress → review (review finding F5)
- Did:
  - **F5 (N1).** New fixture function `nullBoth(x: string | number | null, y: string | number | null): boolean { return x === y }` in `packages/front/test/fixtures/primitive-unions/input.ts`, added to the front extraction list (`packages/front/test/primitive-unions.test.ts`) and to `SIGNATURES` (`params: ["nullSN", "nullSN"], result: "bool"`) and `ROWS` (grid {null, 1, "1", NaN}², 16 rows) of `packages/translate/test/primitive-unions.test.ts`. Not in DRT `UNDER_TEST`: a `null` option has no tsl-value/0 form. No source change.
- Tests (cwd worktree, TMPDIR=.tmp):
  - `npx vitest run packages/translate/test/primitive-unions.test.ts packages/front/test/primitive-unions.test.ts`: exit 0, 8 passed (unmutated code agrees with Node on all `nullBoth` rows).
- Mutations (source restored after; `git diff packages/translate/src/expr.ts` empty):
  - N1 `expr.ts:1649` `none, none => pure ${at.none === bt.none}` → `pure ${at.none === "undef" && bt.none === "undef"}` → killed by translate primitive-unions ("every row agrees with Node", `nullBoth none none`).
- Pre-review gate (load 1-min 21.9 at start):
  - `npx vitest run packages/translate`: exit 0, 1429/1429.
  - `npx vitest run packages/front`: exit 0, 7366/7366.
  - cli, tsir, drt untouched by this fix; their earlier suites stand.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time for 71-census-freshness, 72-tsir-goldens, 88-census-generality-fresh: each "all steps passed"; tree stayed clean.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0.
- `pnpm check` exits 0: deferred to §9 step 5.
- Deviations: none new.
- Next (reviewer): re-run N1 and F5's rows, then §9 step 5 solo (rebase, R4, full gate once, merge with the F4 ordering).

### 2026-12-02T05:40Z · wf33-rev-T-P6-08 · review → done (approved, solo)
- Did: re-review of F5 (branch head a2f27706, base 2e511e64), §9 steps 1–5 from the task worktree. Fix diff read: fixture `nullBoth`, front extraction list, `SIGNATURES`/`ROWS` (16 rows); no source change; tracker diff vs main empty; every changed path in `touches` (vitest.config.ts: `SPAWNING_TESTS` entries only, §8). Solo per §9 step 5: the diff touches `packages/tsir/src/schema.ts` (§7 exception (a)).
- Acceptance re-run (reviewer, clean tree, before rebase):
  - `npx vitest run packages/front/test/primitive-unions.test.ts packages/translate/test/primitive-unions.test.ts packages/drt/test/typeof-union-arbitrary.test.ts packages/tsir/test/typeof-union.test.ts packages/cli/test/drt-primitive-unions.test.ts` → exit 0, 31 passed (real oracle).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Reviewer mutations (source restored, `git diff` empty after):
  - N1 `expr.ts:1649` `none, none => pure ${at.none === bt.none}` → `pure ${at.none === "undef" && bt.none === "undef"}` → killed (translate primitive-unions, `nullBoth none none`). With N2–N4 and M1–M4/R16/R18/R22 of the earlier rounds, the both-option table has no surviving mutant.
- Cheap gates (before rebase): `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` exit 0 (5 warnings: stale trackers on the branch, the overlaps recorded in F4); spec `check-registries`, `check-links`, `check-ccr` exit 0.
- Rebase onto main f9c7ed59: one conflict, the `spec/README.md` Change History cell (T-P2-70's CCR-EL-275 took revision 1.275); resolved per §8: both entries kept, this task's CCR-EL-276 entry renumbered to revision 1.276 and the Revision bumped to 1.276. Rebased head eb480dc1.
- R4 on the rebased tree: `gen-tsir-goldens` (51 goldens), `gen-corpus-lean` (138 files), digest (`pnpm ts-lean verify --gate --report … --digest …`: verdict pass, 583/583 PROVEN), `tsl-census --corpus generality`, qadi `tsl-census`: no file changed (no regeneration commit). Digest claims part (`jq '{verdict, steps, summary, register, theorems}'`) identical to main.
- Full gate (`pnpm check`, once, detached, load 15.3 at start): exit 1. All 92 check-steps other than `vitest` ok (including 71, 72, 73, 74, 75, 76, 77, 88, 90). `vitest`: 13017 tests, 8 failed: the 3 known `evaluate-decision.differential` KNOWN-FAILUREs, and 5 of `packages/cli/test/extract-internal-error.test.ts` (T-P6-34; the order-dependent `vi.mock` under `isolate: false` the implementer recorded on 03:40Z).
  - §11.10: that file passes alone (7/7, load 19.6).
  - Explained and not this task's: reproduced on a clean detached worktree of main f9c7ed59 (`npx vitest run --project unit --maxWorkers=1 --no-file-parallelism packages/cli/test/project-outside-root.test.ts packages/cli/test/extract-internal-error.test.ts`: 5 failed whenever project-outside-root runs first in the worker, 20 passed in the other order; identical on this branch). The diff changes no `packages/cli/src` file and neither test file. Owned by T-P6-39 (claimed, wf33-impl-T-P6-39).
- Baseline-only: no — 3 baseline + 5 pre-existing `extract-internal-error` failures (T-P6-39), reproduced on main, passing alone; no other failure.
- Acceptance lines ticked from the reviewer's runs above; "`pnpm check` exits 0" ticked on the strength of that run with the one failure set explained per §11.10.
- Verdict: approved (solo: §7 exception (a)). Merge with the F4 ordering note: the later of T-P3-10 / T-P6-38 re-runs the qadi census generator and re-applies its `externals-params.test.ts` hunk after rebasing.
