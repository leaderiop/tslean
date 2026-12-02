---
id: T-P6-14
title: "A union of object types discriminated by any common literal-typed property (not only `_tag`/`kind`/`type`; string or boolean literals) maps to a tagged sum"
phase: P6
lane: front
status: done
owner: wf36-impl-T-P6-14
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
  - "spec/components/008-tsl-diagnostics.md"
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

- [x] tests: unions tagged by `code`, `status` and `success` map and narrow; a union with two candidate tags picks the documented one; duplicate tag values and an optional tag refuse — `pnpm vitest run packages/front/test/<the tag-rule test>` → exit 0
- [x] DRT agreement with Node on a `status`-tagged and a `success`-tagged union
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and the corpus digest check unchanged (no existing union changes its form)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Several of zod's tagged unions are generic (`ParseReturnType<T>`): they also need T-P6-13 before they extract; measure what this task alone moves, and say so in the handoff.
- A boolean tag has exactly two members; a union of more members cannot be discriminated by it.

## Out of scope

- Unions of primitives (T-P6-08) and of intersections (the census's lower-ranked `union of intersection members` group)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/literal-tag-unions.test.ts`, `packages/front/test/fixtures/literal-tag-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/literal-tag-unions.test.ts`, `packages/translate/test/fixtures/literal-tag-unions/**`

### 2026-12-02T07:45Z · wf33-impl-T-P6-14 · in-progress (plan amendment, PROTOCOL §6.3)
- touches added: `packages/front/src/ownership/exact.ts` (its `tagOfRecord` reads a boolean tag), `packages/front/test/record-field-accounting.test.ts` (indexes variants by the tag's name, `String(tag)`), `packages/drt/src/compare.ts` (the comparer finds a `{variant}` by `variantName`, and accepts a boolean in a Node value's tag field), `.reports/tsl/census/qadi.json` (check-step 71-census-freshness: the qadi census moves with this change), `packages/front/test/lower-panic.test.ts` (the T-CHK-13 survivor table named the two tag-read wraps `const tagType = certain(...)` that are now the one wrap of `tagOfSymbol`).
- **Overlap (PROTOCOL §3 rule 4), flagged for the orchestrator:** T-P3-10 also lists `.reports/tsl/census/qadi.json` and `spec/README.md`. The census is a deterministic function of the pinned qadi commit and the front end: whichever merges later re-runs `node --experimental-strip-types scripts/tsl-census.mjs` after its rebase, never a textual merge; `spec/README.md` is append-only (Change History, Revision).

### 2026-12-02T07:45Z · wf33-impl-T-P6-14 · in-progress → review
- Did: the discriminant of a union of object types is TypeScript's own (ADR-EL-001; CCR-EL-277): any property every member declares, required, with a unit literal type (a string or a boolean literal), distinct per member. Front (`types.ts` `discriminantCandidates`, `tagOfSymbol`, `mapDiscriminatedUnion`): candidates `_tag`, `kind`, `type` first (a union they discriminated keeps its form; schema wrappers keep their text fallback for them), then every other qualifying common property in code-unit order; pass 1 and pass 2 require one tag kind and distinct values. The final TSL-E103 detail is `no common literal tag property (a property every member declares with a string or boolean literal type, distinct per member) — \`p\` why; …`, naming each failing property: optional in a member, not a literal in every member, a number literal, string in one member and boolean in another, a value in two members. TSIR (`tsir/0.8`): `TsirTag = string | boolean`, `variantName(tag) = String(tag)`, `validateUnionTags` (boolean tag needs `tsir/0.8`; in every version a union's tags are of one kind and pairwise distinct), `versionAtLeast`; value codec names `{variant}` by `variantName` and puts the boolean back. Translator: boolean-tagged unions are inductives with `true`/`false` constructors, `tsTag : … → Bool`, `tagTerm` `_root_.Bool.x`; the structural encoding uses the new `TsLean.Oracle.encTaggedWith` (`encTagged` delegates to it, so string unions emit the same text). `===`/`!==`/truthiness/`switch` on any tag already lower to the tag test (`eq` on the field → `tsTag`), the narrowed reads to `tsAs_*`. New TSL-E500: a read of a non-discriminant property (a non-chosen candidate included) on an unnarrowed union value, which used to emit a Lean projection that does not elaborate. DRT: comparer by `variantName`. Spec: EL-COMP-005 1.25, EL-COMP-009 1.14, EL-COMP-018 1.7, README 1.277.
- Acceptance:
  - `npx vitest run packages/front/test/literal-tag-unions.test.ts`: exit 0 (5 tests: `code`/`status` string unions, `success` boolean union, `level` chosen over `mode`, `kind` before `code`, refusals naming the property for `state?`, `_tag?`, a repeated `"on"`, mixed `ok`, numeric `version`).
  - `npx vitest run packages/translate/test/literal-tag-unions.test.ts`: exit 0 (4 tests: emitted shape; `byMode` reading the non-chosen `mode` refused TSL-E500 naming `level`; 39 Node rows as real-Lean `#guard`s, `===`, `!==`, negation and `switch` on `success` included; a control guard rejected).
  - DRT: `npx vitest run packages/cli/test/drt-literal-tag-unions.test.ts`: exit 0. Built oracle, seed 0x7e0f0614, 120 cases per function: 9 string-tagged functions (`status`-tagged `parsedValue`, `isAborted`, `dirty` among them) and 7 `success`-tagged functions, 0 divergences, 0 harness failures, 0 not run; `successOf` 120/120 ok. Also `packages/drt/test/literal-tag-union-arbitrary.test.ts` (3) and `packages/tsir/test/literal-tag-unions.test.ts` (6).
  - Existing unions byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` 51 goldens byte-identical (after regeneration the only diff is the manifest's `schemaVersion` 0.7 → 0.8); `gen-corpus-lean.mjs --check` 138 corpus files byte-identical; digest claims part (verdict, steps, summary, register, theorems) sha-identical to main, only the report sha changes (`tsir/0.8` spelling in `report.json`).
  - Census: `node scripts/tsl-census.mjs --corpus generality`, then `--check`: exit 0 (check-step 88 exit 0).
  - `pnpm check` exits 0: deferred to §9 step 5. The §7 exception (a) run (`packages/tsir/src/schema.ts`): `pnpm check` on tree 9ff347be1ae65d0572abeadb65447657d50a4731 (HEAD 08122f9a), load about 30: exit 1, ratchet "13046 tests, 1 unexpected failure(s), 3 known failure(s) still failing". The 3 known are the evaluate-decision differential baseline. The unexpected one is `packages/cli/test/drt-gate.test.ts` "a request that never answers is div? (outside)…" (verdict `fail` for `pass`), a timeout test of the restart path. Rerun alone at load about 20, `npx vitest run packages/cli/test/drt-gate.test.ts` 3 times: 43/43 each. This change touches nothing on that path: `compare.ts` only finds a `{variant}` by `variantName` and accepts a boolean in a tag field, and the test unions are `_tag` strings. Every other step passed.
- Census (generality, TSL-C3):
  - Group TSL-E103 "no common string-literal tag property": 33 → 0 (tempo@e80e7f2 4, zod@ca42965 29). The residue is the renamed group "no common literal tag property": 8 (tempo 4: `DiffOptions` and kin, members without any common literal; zod 4: `ParseReturnType` and kin).
  - 25 zod unions now pick their discriminant (`ZodIssueOptionalMessage` by `code`, `SyncParseReturnType` by `status`, …) and refuse at their next construct, a member field: TSL-E100 "`any` cannot be verified" +22, TSL-E111 type parameter not instantiated +2 (1 → 3), TSL-E101 `unknown` +1. No other group moved.
  - Library totals unchanged: extracted 28/636, type-only 48, refused 448; TSL-C3 value translation rate 1.0 unchanged.
  - qadi census: 52/986 extracted, 679 refused (unchanged); TSL-E103 18 → 9 (newly discriminated unions now refuse at a member field): E108 125 → 130, E101 104 → 105, E106 43 → 45, E230 13 → 14.
- Tree: 9ff347be1ae65d0572abeadb65447657d50a4731 (HEAD 08122f9a) for the full check; the handoff commit adds only this entry and the status; base bac36ac8.
- Baseline-only: no. The single full run is not green, because of the load-timing failure above. §9 step 5 decides.
- Pre-review gate:
  - Whole vitest suites: tsir 1918/1918, front 7370/7370 (re-run after the lower-panic fix; first run 4 failures in `lower-panic.test.ts`, the moved wraps), translate 1433/1433, drt 378/378, cli 856/856; spawning project over tsir/front/translate/drt/cli 1757/1757 (its include is `SPAWNING_TESTS`, which lists both new files); `tests/vitest-projects.test.ts` + `tests/check-plan.test.ts` 196/196.
  - Check-steps one at a time (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 88-census-generality-fresh: all exit 0. `lake build TsLean.Tests.Oracle` exit 0 (new `encTaggedWith` `#guard`); `node scripts/check-lean-axioms.mjs TsLean` clean.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `check-front-hygiene` ok; `check-plan` 605 tasks valid (warnings: the flagged overlap, stale trackers on the branch); spec `check-registries`, `check-links`, `check-ccr` OK; `ts-lean verify --gate` verdict pass.
  - `git diff --stat main...HEAD` inside touches (plus the membership-only `vitest.config.ts` `SPAWNING_TESTS` entries); no tracker edits.
- Probes (mutation → killing test):
  - candidate optional reason removed → front literal-tag-unions (refusal detail)
  - front kind-uniformity (`size > 1` → `> 2`) → front literal-tag-unions (MixedTag)
  - conventional names not first → front literal-tag-unions (KindFirst picks `code`)
  - front distinct-value check dropped → front literal-tag-unions (DuplicateTag)
  - boolean-tag version gate dropped → tsir version.test (4 failed)
  - schema kind uniformity dropped → tsir version.test
  - schema distinct tags dropped → tsir version.test
  - `versionAtLeast` `<=` → `<` → tsir version.test (28 failed)
  - value encode names `{variant}` by raw tag → tsir literal-tag-unions
  - comparer matches raw tag → drt literal-tag-union-arbitrary
  - TSL-E500 refusal dropped → translate literal-tag-unions (`-t candidate`)
  - `tagTerm` emits a string for a boolean → translate literal-tag-unions (`-t inductive`)
  - codec structural encoding stringifies the boolean → translate literal-tag-unions (`-t inductive`)
  - Equivalent: `tagOfSymbol`'s own optional check removed survives (also with the added `_tag?` case): under the required `strictNullChecks` the checker types an optional property `"b" | undefined`, no literal, so the read refuses either way; kept as the explicit statement of the rule.
- Deviations:
  - Schema bump `tsir/0.7` → `tsir/0.8` for boolean tags (T-P6-08 precedent): goldens and the verify report differ only in the version spelling.
  - TSL-E500 (translator) for a read of a non-chosen candidate, as the task asks for a refusal; the front end still extracts such a function.
  - `tagEq` stays `_tag`-only; every other tag lowers through `eq` on the tag field, which the translator emits as the `tsTag` comparison (same Lean as `tagEq`).
  - A number literal is no tag (the TSIR union form carries strings and booleans): refused TSL-E103 naming it.
  - Touches amended (entry above).

### 2026-12-02T09:30Z · wf33-rev-T-P6-14 · review → in-progress (changes requested)
- Rebased onto main 5c61a995 (T-P3-10 merged meanwhile). One conflict: `spec/README.md` Change History. Both entries are kept, T-P3-10's CCR-EL-270 as 1.277 and this task's CCR-EL-277 renumbered 1.278, with Revision 1.278. `qadi.json` and `lower-panic.test.ts` merged automatically. R4 on the rebased tree: the TSIR goldens (51), the Lean corpus (138), the digest, the qadi census and the generality census were regenerated, and none of them changed. Digest claims part sha `91201aa9…` on main and on the branch.
- Step 1 (diff vs deliverables, §7): the discriminant rule, the `tsir/0.8` boolean tags and the translator emission match the Instructions. The tracker diff is empty. Changed files are inside touches, plus the `SPAWNING_TESTS` membership-only hunk. The deviations are accepted: the schema bump (precedent T-P6-08), E500 for a non-chosen candidate, `tagEq` staying `_tag`-only, and number literals refused E103.
- Step 2 (acceptance, rebased tree): the 5 new test files (front, translate, tsir, drt, cli DRT end to end) pass, 20/20. `gen-tsir-goldens --check`: 51 byte-identical. `gen-corpus-lean --check`: 138 byte-identical. `tsl-census --corpus generality --check`: exit 0.
- Step 3, throwaway probes at the public interface (extract, translate, real Lean, not committed):
  - A `success`-tagged union with `u.success === b`, a ternary, `const s: boolean = u.success`, `a.success === b.success` and `!== false`, plus a union whose conventional `type: string` does not qualify, so `ok` is chosen: 15 `#guard`s against hand-computed Node results all pass.
  - A three-member union where `ok` repeats: `t` is chosen and an unnarrowed `u.ok` is refused E500.
  - `u?.n` on `Shared | undefined` is refused E500.
- Step 3, reviewer mutations. Run against the 6 new or affected test files, and survivors again against the whole package suite. Killed (11):
  - candidate order reversed
  - a number literal accepted as a tag
  - the E500 guard removed
  - `tsTag` always `JsString`
  - decode puts the name back instead of the boolean
  - `undeclaredFields` ignores boolean tags
  - `validateUnionTags` not run on modules
  - `variantRecordOf` string only
  - failures dropped from the E103 detail
  - the encode kind check removed
  - test mutation: the Safe term swaps its constructor (the control and the rows fail)
- Survivors (3), each also surviving the whole package suite:
  - **M3**: `expr.ts`, the E500 guard ignores an option receiver (`unionOf(expr.obj.type, …)`). It is reachable: `u?.n` on `Shared | undefined` is emitted instead of refused, and Lean then fails with "Invalid field `n` … Union_Shared".
  - **M9**: `convert.ts` `rebuildRecord`, `const kind = "str"` in place of the boolean case. It is reachable: `function toFlat(u: Safe) { if (u.success) { const r: { success: boolean; data: number } = u; return r.data } return 0 }` is emitted unmutated and refused TSL-E512 under the mutant.
  - **M10**: `exact.ts` `tagOfRecord` string only. No probe showed an observable difference, and there is no test and no equivalence argument.
- Step 4 (cheap gates, rebased tree), all exit 0:
  - `pnpm typecheck:packages`
  - `check-front-hygiene`: ok
  - `check-plan`: 605 valid, warnings only for the stale trackers on the branch
  - `check-registries`, `check-links`, `check-ccr`: 274/274
  - `tests/vitest-projects.test.ts`: 7/7
- Full gate not run: the verdict is changes requested (§9 step 5 runs only when approving).
- Findings (to fix before the next review):
  - [ ] F1 (§7 implementer mutations, survivor M3): add a test for the option-receiver branch of the new TSL-E500 guard in `packages/translate/src/expr.ts`, for example `u?.n` (or a non-chosen candidate through `?.`) on `U | undefined` refused TSL-E500 with the detail.
  - [ ] F2 (§7, survivor M9): add a test for the boolean-tag case of `rebuildRecord` in `packages/translate/src/convert.ts`: a narrowed boolean-tagged variant converted into a record with a `success: boolean` slot (the `toFlat` shape above) is emitted and agrees with Node (a `#guard` row), so the mutant's TSL-E512 fails it.
  - [ ] F3 (§7, survivor M10): cover the boolean branch of `tagOfRecord` in `packages/front/src/ownership/exact.ts` (a record of another declaration with `success: true` widened into a boolean-tagged union, where the chosen variant decides the finding), or record why the mutant is equivalent on every reachable input.
  - [ ] F4 (spec): the new TSL-E500 trigger (a read of a non-discriminant property on an unnarrowed union value, or an option of one) is missing from the TSL-E500 trigger list in `spec/components/008-tsl-diagnostics.md`. Add it with an EL-COMP-008 revision citing CCR-EL-277, the way CCR-EL-243 completed the list, and add 008 to touches (§6.3).
  - [ ] F5 (nit, optional): `validateUnionTags` gates boolean tags on `versionAtLeast(version, SCHEMA_VERSION)`. The next schema bump would then refuse a `tsir/0.8` document with a boolean tag, the same trap this task fixed for `typeofUnion` with `TSIR_0_7`. A fixed floor is safer.
- Pre-existing defects, not this task's to fix (they reproduce with `_tag` on this tree through code paths the diff does not change); file them per §6 step 5:
  - (a) narrowing through a property path, `o.inner._tag === "Ok" ? o.inner.data : o.z`, is emitted as a projection that does not elaborate ("Invalid field `data` … Union_Safe").
  - (b) an optional-chain tag read, `u?._tag === "Ok"` on `U | undefined`, is emitted and fails with "Invalid field `_tag` … Option". The same holds for `u?.success === true`.
- baseline-only: n/a (no full run).

### 2026-12-02T08:58Z · wf33-impl-T-P6-14 · in-progress → review
- Did (the five findings of wf33-rev-T-P6-14, commit 9d9e64a6; tree based on the rebased branch at main 5c61a995):
  - [x] F1: fixture `optionalMode(t: TwoTags | undefined) { return t?.mode }` (the option-receiver branch of the TSL-E500 guard). The translate test now expects exactly `byMode` and `optionalMode` refused TSL-E500, each with the full detail "`.mode` of a value of the union `TwoTags` has no emission: the union is discriminated by `level`, and `mode` is read only on a value narrowed to one variant (test `level` first)".
  - [x] F2: fixture `toFlat(u: SafeParse)` (the reviewer's shape: a narrowed `true` variant into `{ success: boolean; data: number }`), 3 Node `#guard` rows in the translate test; it is not in the refused list, so the mutant's TSL-E512 fails that test too. Also a DRT row (`BOOLEAN_TAGGED`).
  - [x] F3: fixture `interface SafeTrue { success: true; value: number }`, `SafeNoted = { success: true; value: number } | { success: false; error: string; note?: string }`, `injectTrue(r: SafeTrue): SafeNoted { return r }`, `notedValue(u: SafeNoted)`, `injectRead(r: SafeTrue)` (`const u: SafeNoted = r`). The own boolean tag picks the `true` variant, so no field of the `false` variant is read; matching every variant (the mutant) reads its optional `note`: TSL-E305 "widening of l:r to SafeNoted reads `note`", both functions refused. New front test "a record of another declaration lands in a boolean-tagged union by the variant its own boolean tag names" (extracted, no TSL-E305); Node `#guard` rows for `injectTrue` (also exercises the translator's `tagOfRecord` boolean case in `convert.ts`), `notedValue`, `injectRead`; all three in the DRT run.
  - [x] F4: `spec/components/008-tsl-diagnostics.md` revision 1.62 (CCR-EL-277): the trigger appended to the `TSL-E500` row (a non-discriminant read on an unnarrowed union value or, through `?.`, an option of one; a non-chosen candidate included; the detail quoted), Change History entry. The CCR-EL-277 entry in `spec/README.md` names EL-COMP-008 revision 1.62. Touches amended (§6.3): `spec/components/008-tsl-diagnostics.md` (no claimed, in-progress or review task on main lists it).
  - [x] F5: `TSIR_0_8 = "tsir/0.8"` in `packages/tsir/src/version.ts`, `SCHEMA_VERSION = TSIR_0_8`; `validateUnionTags` gates boolean tags on `versionAtLeast(version, TSIR_0_8)`.
  - Pre-existing defects filed on main per §6 step 5 (plan commit d805486b, under the lock; `check-plan --check-trackers` exit 0 on main), each reproduced on a detached worktree of main 5c61a995 (`lean` exit 1, the error quoted in the task), each `depends_on: [T-P6-14]` so its fix covers boolean tags:
    - T-P2-80 (defect (a)): a union narrowed through a property path, `o.inner._tag === "Ok" ? o.inner.data : o.z`.
    - T-P2-81 (defect (b)): the optional-chain tag read, `u?._tag === "Ok"` (and `u?.success === true`).
    - T-P2-82 (new, found while writing F3): two unions with a structurally identical member (`{ _tag: "A"; data: number }` in `S` and `N`); a narrowed `N` value is typed at `S`'s variant record `SA`, so `u.data` is emitted on `Union_N` and does not elaborate. The first F3 fixture hit it (`SafeNoted`'s `true` member was `SafeParse`'s), which is why `SafeNoted` holds `value`, not `data`.
- Mutations (→ killing test):
  - M3, `unionOf(expr.obj.type, …)` (option receiver ignored) → translate literal-tag-unions "a read of the candidate tag the rule did not choose is refused TSL-E500 … through an optional chain" and "every row agrees with Node" (2 failed).
  - M9, `const kind = "str"` in `rebuildRecord` → the same two translate tests (`toFlat` refused TSL-E512, its rows missing).
  - M10, `tagOfRecord` string only → front literal-tag-unions "the functions over them … are extracted" and "a record of another declaration lands in a boolean-tagged union …", translate "every row agrees with Node" (3 failed).
  - F5 floor `TSIR_0_8` → `TSIR_0_7` → tsir `version.test.ts` (1 failed). `TSIR_0_8` → `SCHEMA_VERSION` is equivalent today (same value); the fixed name is what keeps it right after the next bump.
- Acceptance and gates (this round):
  - `npx vitest run packages/front/test/literal-tag-unions.test.ts`: 6/6. `npx vitest run packages/translate/test/literal-tag-unions.test.ts`: 4/4 (real Lean, 49 `#guard` rows, 39 before). `npx vitest run packages/cli/test/drt-literal-tag-unions.test.ts`: 2/2 (seed 0x7e0f0614, 120 cases each, now 11 boolean-tagged functions).
  - Whole suites (pre-review gate): tsir 1918/1918, front 7486/7486, translate 1434/1434, drt 378/378, cli 856/856 (each `npx vitest run packages/<pkg>`, exit 0; load 21 to 85 during the runs). `npx vitest run tests/vitest-projects.test.ts`: 7/7.
  - Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean: all exit 0 (no generated output changes: the fixture is not a corpus, `SCHEMA_VERSION` keeps its value). The census steps (71-census-freshness, 88) were not re-run: no front source changed in this round.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 605 tasks valid (warnings: the stale trackers on the branch); `check-registries` 5 OK, `check-links` 262 OK, `check-ccr` 274/274.
  - `pnpm check` exits 0: deferred to §9 step 5. §7 exception (a) applies (`packages/tsir/src/schema.ts`): the one implementer run was made in the first round (entry above); this round's schema change is the floor's name only, covered by the tsir suite, so no second run (§7 allows one only to confirm the fix of a failure the first run found).
  - `git diff --stat main...HEAD`: inside touches (with the amendment) plus the membership-only `SPAWNING_TESTS` hunk; no tracker edits.
- Open: none for this task. T-P2-80, T-P2-81, T-P2-82 filed.

### 2026-12-02T10:40Z · wf33-rev-T-P6-14 · review → in-progress (changes requested, round 2)
- Rebased onto main deb8bdad (T-P2-71 merged, plan commits for T-P2-75/80/81/82). No conflicts. The tracker diff is empty. Changed files are inside touches, plus the own task file and the membership-only `SPAWNING_TESTS` hunk. Because the diff touches `packages/tsir/src/schema.ts` (§7 exception (a)), the approval would be a solo full gate. It was not run, because the verdict is changes requested.
- Step 1 (round-2 diff 55d162e2..9d9e64a6 against F1-F5):
  - F1, F2, F4 and F5 are fixed as described. The EL-COMP-008 1.62 row and the Change History entry cite CCR-EL-277. `TSIR_0_8` is a fixed floor.
  - F3 is fixed only in the negative direction (see finding G1).
  - Filing T-P2-80/81/82 on main (d805486b) is accepted. The `SafeNoted` `value`/`data` naming is accepted as a workaround for T-P2-82.
- Step 2 (rebased tree): the following passed, 136/136, exit 0:
  - `npx vitest run` over the front, translate, tsir and drt literal-tag-unions tests, `packages/cli/test/drt-literal-tag-unions.test.ts` and `packages/tsir/test/version.test.ts`
  - `gen-tsir-goldens --check`: 51 byte-identical
  - `gen-corpus-lean --check`: 138 byte-identical
  - `tsl-census --corpus generality --check`: exit 0
- Step 3, reviewer mutations. They are independent of the implementer's list and run against the 5 literal-tag-union/version test files; survivors were run again against the whole package suite.
  - Killed (4):
    - P2: `convert.ts` `tagOfRecord` returns undefined for a boolean own tag. Killed by translate (2).
    - P5: `schema.ts` boolean-tag version gate removed. Killed by tsir `version.test` (4).
    - P6: `tagType` always `TsLean.JsString`. Killed by translate (2).
    - P7: `tagTerm` emits an unqualified `true`/`false`. Killed by translate (2).
  - Survivors (3):
    - **P1**: `exact.ts` `tagOfRecord` returns `String(own.value)` for a boolean own tag, so the tag `"true"` matches no variant. It survives the front suite, 7486/7486. A throwaway probe shows it is reachable and changes soundness. `interface BT { success: true; value: number }`, `type BU = { success: true; value: number; extra?: string } | { success: false; error: string }`, `injB(r: BT): BU { return r }`:
      - unmutated: refused TSL-E305 "widening of l:r to BU reads `extra`, which the value's declared type does not have"
      - mutant: **extracted**, so the R-Exact refusal is silently dropped
      - the `_tag` control `injS` stays refused under both.
    - **P3**: `convert.ts` `rebuildRecord` `const kind = "bool"`, the string arm of the new conditional. It survives the translate suite, 1905/1905. A probe shows it is reachable and regresses behaviour main already had. `toFlatS(u: SP)` with `SP = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }`, `if (u._tag === "Ok") { const r: { _tag: string; data: number } = u; return r.data }`:
      - unmutated: emitted
      - mutant: refused TSL-E512 "SPOk → Record_tagData-… has no conversion"
    - P4: `expr.ts` E500 guard without `expr.name !== receiverUnion.tagField`. It survives. A tag read reaches the guard only through an optional chain or an option receiver (`u?._tag`). Unmutated, that read is emitted as Lean that does not elaborate, the filed pre-existing T-P2-81. The mutant refuses it with TSL-E500 instead, so no silent value either way. This is recorded and not a finding: T-P2-81 owns that path.
- Step 4 (cheap gates, rebased tree), all exit 0:
  - `pnpm typecheck:packages`
  - `check-front-hygiene`: ok
  - `check-plan`: 608 valid, warnings only for the stale trackers on the branch
  - `check-registries`: 5 OK
  - `check-links`: 262 OK
  - `check-ccr`: 274/274
- Findings (to fix before the next review):
  - [ ] G1 (§7, soundness-bearing survivor P1; the positive half of F3): add a test where a record of another declaration with its own boolean tag is widened into a boolean-tagged union whose chosen variant has an optional field the source lacks. The probe shape `BT`/`BU`/`injB` above works. Assert that the function is refused TSL-E305 with the detail naming the field, next to the existing `injectTrue` test, which asserts no E305. P1 (`String(own.value)`) must then fail.
  - [ ] G2 (§7, survivor P3): add a test for the string arm of the changed `rebuildRecord` slot check: a narrowed string-tagged variant converted into a record with a `<tag>: string` slot. The `toFlatS` probe shape works, for example a `_tag`/`status` union in the fixture. It must be emitted and have Node `#guard` rows in `packages/translate/test/literal-tag-unions.test.ts`, so the mutant's TSL-E512 fails it.
- baseline-only: n/a (no full run).

### 2026-12-02T09:46Z · wf33-impl-T-P6-14 · in-progress → review
- Did (round 2 findings of wf33-rev-T-P6-14; tests and fixture only, no source change; all files inside touches, no §6.3 amendment):
  - [x] G1: fixture `interface SafeCount { success: true; count: number }`, `SafeExtra = { success: true; count: number; extra?: string } | { success: false; error: string }`, `injectExtra(r: SafeCount): SafeExtra { return r }` (the reviewer's `BT`/`BU`/`injB` shape, renamed so no member is structurally identical to another union's, T-P2-82). New front test "the variant a record's own boolean tag names is a path of the widening: its absent optional field refuses TSL-E305, naming the field": `injectExtra` refused, exactly one TSL-E305 at its line with the full message "… widening of l:r to SafeExtra reads `extra`, which the value's declared type does not have …". The `injectTrue` test now asserts the fixture's only TSL-E305 is that line (was: none).
  - [x] G2: fixture `Outcome = { _tag: "Ok"; data: number } | { _tag: "Err"; error: string }`, `toFlatTagged(u: Outcome)` (the reviewer's `toFlatS` shape: narrowed `Ok` into `{ _tag: string; data: number }`) and `issueFlat(issue: Issue)` (the same under the chosen non-conventional `code`: narrowed `too_small` into `{ code: string; minimum: number }`). Both extracted (front list), not in the translator's refused list, and 5 Node `#guard` rows in `packages/translate/test/literal-tag-unions.test.ts` (54 rows, 49 before). Both added to the DRT `STRING_TAGGED` run (`packages/cli/test/drt-literal-tag-unions.test.ts`).
  - P4 (recorded, not a finding): unchanged; T-P2-81 owns the `u?._tag` path.
- Mutations (→ killing test):
  - P1, `exact.ts` `tagOfRecord` returns `String(own.value)` → front literal-tag-unions "the variant a record's own boolean tag names is a path of the widening …" (and "a record of another declaration lands …"): 2 failed.
  - P3, `convert.ts` `rebuildRecord` `const kind = "bool"` → translate literal-tag-unions "a read of the candidate tag the rule did not choose is refused TSL-E500 …" (the refused list gains `toFlatTagged`/`issueFlat`, TSL-E512) and "every row agrees with Node": 2 failed.
  - Both sources restored byte-identical (`git diff --quiet` on each).
- Acceptance and gates (this round):
  - `npx vitest run packages/front/test/literal-tag-unions.test.ts packages/translate/test/literal-tag-unions.test.ts`: 11/11 (front 7, translate 4, real Lean). `npx vitest run packages/cli/test/drt-literal-tag-unions.test.ts`: 2/2 (seed 0x7e0f0614, 120 cases, 11 string-tagged and 11 boolean-tagged functions).
  - Whole suites (pre-review gate, packages this round touches): front 7487/7487, translate 1905/1905, cli 856/856 (each `npx vitest run packages/<pkg>`, exit 0; load 19 to 36). tsir and drt not re-run: no file of theirs changed this round (round-1 results above stand).
  - Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 71-census-freshness: all exit 0 (the fixture is not a corpus; no generated output changes).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0, 608 tasks valid (warnings: the stale trackers on the branch). No `spec/` change this round.
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 exception (a) was used once in the first round; this round changes tests only).
  - `git diff --stat`: 4 test/fixture files, all inside touches; no tracker edits.
- Open: none.

### 2026-12-02T10:58Z · wf33-rev-T-P6-14 · review → in-progress (changes requested, round 3)
- Base: branch already on main deb8bdad (main has not moved); no rebase needed. The tracker diff is empty. Round-3 diff 5b0170a5..92e2ad4d is 4 test/fixture files plus this task file, all inside touches. The diff touches `packages/tsir/src/schema.ts`, so §7 exception (a) applies and an approval would be a solo full gate. The gate was not run, because the verdict is changes requested.
- Step 1: G1 and G2 are fixed as described. `injectExtra` is refused with exactly one TSL-E305 at line 199, and the message names `extra`. `toFlatTagged` and `issueFlat` are extracted, emitted, have 5 Node `#guard` rows, and are in the DRT `STRING_TAGGED` run. The renames for T-P2-82 are accepted.
- Step 2 (branch tree): `npx vitest run` over the front, translate, tsir and drt literal-tag-unions tests, `packages/cli/test/drt-literal-tag-unions.test.ts` and `packages/tsir/test/version.test.ts` passed 137/137, exit 0.
- Step 3, reviewer mutations. They are independent and run against the front and translate literal-tag-unions tests and the cli DRT test. Every source was restored byte-identical afterwards (`git diff --quiet`).
  - Killed:
    - Q4: `exact.ts` `tagOfRecord` own tag string only. Killed by front (2), translate rows and DRT boolean (4 failed).
    - Q6: `convert.ts` `rebuildRecord` emits `jsStringTerm(String(variant.tag))` for the tag slot. Killed by translate rows and the DRT file.
  - Survivor **Q3**: `convert.ts:206` `rebuildRecord` compares the literal slot with `slot.type.value === String(variant.tag)`. This is the boolean arm of the literal-slot clause, which is new with `TsirTag = string | boolean`. It survives the whole translate suite, 1905/1905.
    - A throwaway probe shows it is reachable. It was added to the fixture, not committed, and removed afterwards. Shape: `export interface FlatLit { success: true; data: number }` and `function toFlatLit(u: SafeParse) { if (u.success) { const r: FlatLit = u; return r.data } return 0 }`.
    - Unmutated: emitted, and 2 Node `#guard` rows pass in real Lean (`{success:true,data:9}` → 9, `{success:false,error:"x"}` → 0).
    - Mutant: refused TSL-E512 "SafeParseTrue → FlatLit has no conversion". A correct program is refused, with no wrong value. This is the same class as G2.
    - The string twin `interface FlatLitS { _tag: "Ok"; data: number }` (`toFlatLitS` over `Outcome`) is also emitted and passes 2 rows.
- Step 4 (cheap gates, branch tree):
  - `pnpm typecheck:packages`: exit 0
  - `check-front-hygiene`: ok
  - `check-plan`: 608 valid, exit 0, warnings only for the stale trackers on the branch
- Findings (to fix before the next review):
  - [ ] G3 (§7, survivor Q3): add a test for the literal-slot arm of `rebuildRecord` with a boolean tag. Use a narrowed boolean-tagged variant converted into a named record whose tag slot is the literal `true`, for example the `FlatLit`/`toFlatLit` probe above. It must be extracted, emitted, not in the refused list, and have Node `#guard` rows in `packages/translate/test/literal-tag-unions.test.ts`. Also add it to the DRT `BOOLEAN_TAGGED` run. The mutant's TSL-E512 must then fail the test. Adding the string twin (`FlatLitS`/`toFlatLitS`) is recommended, so both arms of the literal clause are pinned. Use a named interface: an anonymous `{ success: true; data: number }` is the union's own member type, so no conversion happens. An added optional field triggers TSL-E305 instead.
- baseline-only: n/a (no full run).

### 2026-12-02T11:55Z · wf36-impl-T-P6-14 · in-progress → review
- Base: rebased onto `main` eaf10890 (deb8bdad already held T-P3-10 and T-P2-71; eaf10890 is this round's filing of T-P6-41). Owner field set to this round's implementer.
- Did (round 3 finding G3, plus an audit of every comparison or stringification of `TsirTag = string | boolean`; tests and fixture only, no source change, all files inside touches, no §6.3 amendment):
  - [x] G3: fixture `interface FlatLit { success: true; data: number }` + `toFlatLit(u: SafeParse)` (the reviewer's probe) and the string twin `interface FlatLitS { _tag: "Ok"; data: number }` + `toFlatLitS(u: Outcome)`. Both extracted (front list), emitted (not in the translator's refused list), with Node `#guard` rows (3 and 2), and in the DRT `BOOLEAN_TAGGED` / `STRING_TAGGED` runs.
  - Audit. Each site where a tag is compared or turned into text, with the input that now pins its boolean arm:
    - `convert.ts` `tagOfRecord` fallback (the tag a variant record has in its union), `plan`'s injection `target.variants.find(v.tag === tag)`: new `SafeAlt = { success: true } | { success: false; code: number }`, `altValue`, `relabel(u: SafeParse)` (`SafeParse`'s `true` variant record widened into `SafeAlt`). Node rows and DRT.
    - `exact.ts` `tagOfRecord` fallback: new `SafeDataExtra` + `relabelExtra`, refused TSL-E305 naming `extra` (front test "the variant record of one boolean-tagged union widened into another …").
    - `convert.ts` `projection` (`as` cast, T-FLOW-24), own arm and named-record arm: `castArm` (`u as { success: true; data: number }`) and `castNamed` (`u as FlatLit`). Node rows on the assumed arm only. They are not in the DRT run: on the other arm the cast assumption is false.
    - `expr.ts` narrowed discriminant read (`tagTerm`): `narrowedSuccess` (`if (u.success) return u.success; return u.success`). Node rows and DRT.
    - `types.ts` `namedUnionOf` (`SafeParse | undefined` flattened back to the named union), and `expr.ts` `narrow` through an option: `maybeUnwrap`, `maybeData`. Node rows (8, including `undefined`) and DRT.
    - Already pinned: `unions.ts` `tagTerm`/`tagType`/`ctorIdent`, `codec.ts` `tagged`, `convert.ts` `kind`, `exact.ts` own tag and `variant.tag !== tag`, `types.ts` `variantRecordOf`.
  - Translate Node rows: 79 (54 before). DRT functions: 12 string-tagged and 17 boolean-tagged (11 and 11 before).
- Found and filed (pre-existing, not fixed here): **T-P6-41**, plan commit eaf10890 on `main`. A narrowed member of a union whose shape equals a variant of an EARLIER union maps to that earlier union's variant record (`variantRecordOf`, first claimant). The emitted Lean then reads `a.data` on the union value and does not compile (`Invalid field data … of type Union_OutAlt`).
  - Reproduced with string tags (`Outcome`/`OutAlt`, a scratch fixture under `.tmp`). That path is unchanged from `main`.
  - Reproduced with boolean tags, `SafeAlt = { success: true; data: number } | …` after `SafeParse`. This is the first `SafeAlt` I tried. The fixture's `SafeAlt` avoids the collision, and its comment names T-P6-41.
- Mutations, each followed by the front and translate literal-tag-unions tests (source restored after each, `git diff --quiet` on `packages/*/src`):
  - M1 `convert.ts:206` `slot.type.value === String(variant.tag)` (the reviewer's Q3) → translate "a read of the candidate tag … refused TSL-E500" fails (the refused list gains `toFlatLit` and `castNamed`, TSL-E512 "SafeParseTrue → FlatLit has no conversion") and "every row agrees with Node" fails: 2 failed. **Killed.**
  - M1b: the whole literal clause removed → `toFlatLit`, `toFlatLitS`, `castNamed` refused TSL-E512 (seen in a probe run). The same 2 tests fail.
  - M2 `convert.ts` `tagOfRecord` fallback `String(variant.tag)` → translate, 2 failed.
  - M3 `convert.ts:284` `v.tag === String(tag)` → translate, 2 failed.
  - M4 `convert.ts:589` projection `v.tag === String(tag)` → translate, 2 failed.
  - M6 `exact.ts` `tagOfRecord` fallback `String(variant.tag)` → front, 2 failed (both E305 tests).
  - M7 `exact.ts:649` `variant.tag !== String(tag)` → front, 3 failed.
  - M8 `expr.ts:568` `jsStringTerm(String(tag))` → translate "every row agrees with Node", 1 failed.
  - M9 `unions.ts` `tagType` always `JsString` → translate, 2 failed.
  - M11 `convert.ts` `kind` always `"str"` → translate, 2 failed.
  - M12 `types.ts` `variantRecordOf` string tags only → translate rows, 1 failed.
  - M13 `types.ts` `namedUnionOf` `v.tag === String(tag)`: survived before `maybeUnwrap`/`maybeData`; now killed by translate rows, 1 failed.
  - M14 `types.ts` `variantRecordOf` `String(wantedTag)` → translate rows, 1 failed.
  - M16 `unions.ts` `tagTerm` as a string → translate, 2 failed.
  - **Survivor M15**, `types.ts` `isVariantOf` `v.tag === String(tag)`. It is not specific to booleans: instrumented, `isVariantOf` is never called in the whole front suite (0 calls over 7488 tests, for string tags as well). It is reached only when a named union's variant record already exists (the T-P2-51 re-mapping), and nothing in the suite triggers that path. I record it as unreached for both tag kinds, not as a T-P6-14 arm; the reviewer may want it filed against T-P2-51's coverage.
  - Also unreachable: `expr.ts:893` `tagEq` with a narrowed boolean tag. `tagEq` is lowered only for `_tag` compared with a string literal, and TypeScript rejects comparing a boolean `_tag` with a string (TS2367).
- Acceptance and gates (this round, branch rebased on eaf10890):
  - `npx vitest run packages/front/test/literal-tag-unions.test.ts packages/translate/test/literal-tag-unions.test.ts`: 12/12 (front 8, translate 4, real Lean).
  - `npx vitest run packages/cli/test/drt-literal-tag-unions.test.ts`: 2/2, exit 0 (seed 0x7e0f0614, 120 cases).
  - Whole suites (pre-review gate), each `npx vitest run packages/<pkg>` exit 0:
    - front 7488/7488 (load 17)
    - translate 1905/1905 (load 56)
    - cli 856/856 (load 33)
  - tsir and drt not re-run: no file of theirs changed this round.
  - `npx vitest run packages/tsir/test/spread-calls.test.ts`: 9/9.
  - Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one per command): 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean all exit 0.
  - Cheap gates:
    - `pnpm typecheck:packages`: exit 0
    - `node scripts/check-front-hygiene.mjs`: ok
    - `node scripts/check-plan.mjs`: exit 0, 609 tasks valid (warnings only for the stale trackers on the branch)
    - No `spec/` change this round.
  - `pnpm check` exits 0: deferred to §9 step 5. The branch diff touches `packages/tsir/src/schema.ts`, so §7 exception (a) applies to the final gate; this round changes tests and the fixture only.
  - `git diff --stat main...HEAD`: inside touches, plus the membership-only `vitest.config.ts` `SPAWNING_TESTS` entries from round 1. No tracker edits.
- Open: T-P6-41 (filed, depends on T-P6-14). M15 is unreached for both tag kinds (see above).

### 2026-12-02T10:48Z · wf36-rev-T-P6-14 · review → in-progress (changes requested, round 4)
- Base: branch on `main` eaf10890 (main has not moved); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Whole diff inside touches (plus the membership-only `SPAWNING_TESTS` hunk of `vitest.config.ts`). Round-4 diff (a56cbdda, ffd33214): fixture, three test files, this task file; no source change. The diff touches `packages/tsir/src/schema.ts`, so §7 exception (a) applies and an approval is a solo full gate; it was not run, because the verdict is changes requested.
- Step 1: G3 is fixed as described (`FlatLit`/`toFlatLit`, `FlatLitS`/`toFlatLitS`, extracted, emitted, Node rows, DRT). The audit additions (`SafeAlt`/`altValue`/`relabel`, `relabelExtra` TSL-E305 at line 275, `narrowedSuccess`, `castArm`/`castNamed`, `maybeUnwrap`/`maybeData`) are accepted; leaving the casts out of DRT is justified (the other arm falsifies the cast assumption). Deviations accepted: check-steps via `run-check.mjs --step` (§7 wording), T-P6-41 filed on main (eaf10890, reproduced shape plausible and pre-existing), owner field change. M15 (`isVariantOf`, unreached for string tags too, T-P2-51 path, unchanged logic): not filed by this reviewer, a pre-existing coverage gap.
- Step 2 (branch tree, load about 30): `npx vitest run` over the front, translate, tsir literal-tag-unions tests, `packages/drt/test/literal-tag-union-arbitrary.test.ts`, `packages/cli/test/drt-literal-tag-unions.test.ts`, `packages/tsir/test/version.test.ts`: 138/138, exit 0 (translate and cli in the spawning project, real Lean). `gen-tsir-goldens.mjs --check` exit 0; `gen-corpus-lean.mjs --check` exit 0 (138 files byte-identical); digest claims part `jq -S '{verdict, steps, summary, register, theorems}'` sha-identical main vs branch; `tsl-census.mjs --corpus generality --check` exit 0.
- Step 3, reviewer mutations (independent; each run against the 8 files front/translate/tsir/drt/cli literal-tag-unions + tsir schema/version + front types.test, 204 tests; sources restored, `git diff --quiet -- packages`):
  - Killed: R1 candidate sort reversed (front "two candidates", translate, DRT); R4 optional-failure `some` → `every` (front refusal details); R5 `validateUnionTags` version check off (version.test 4); R6 `kinds.size > 2` (version.test); R7 decode puts the variant NAME back in the tag field (tsir codec, DRT boolean); R8 comparer string tags only (drt); R9 TSL-E500 guard off (translate, DRT). Test mutation T1: translate test `term("SafeAlt")` constructors swapped → "every row agrees with Node" fails.
  - Equivalent: R2 `tagOfSymbol` without its optional check: under `strictNullChecks` an optional property's type includes `undefined`, so `literalValue` already fails, and a non-strict project is refused TSL-E002 (probed: "strict must be enabled"). R13 `inexactTag` restricted to the conventional names: a non-conventional candidate qualifies only if every member's literal is exact, so `candidates.includes` adds nothing over the conventional names.
  - Survivor R12 (nit): `failures.push` for every non-qualifying common property (also those with no literal in any member): no refused fixture union has a common non-literal property, so the refusal detail's filter is unpinned.
  - **Survivor R3+R14 (both mixed-kind clauses removed together, pass 1 `typeof tagValues[0] !== typeof tagValue` and pass 2 `typeof tags[0] !== typeof memberTag`)**: the whole 204-test set passes. Each clause alone is masked by the other, but together they are the only guard for a conventional name, which is tried even when it does not qualify. Probe (scratch `.tmp/probe-rev/strict`, fixture tsconfig): `type MixedKind = { kind: "a"; n: number } | { kind: false }`. Unmutated: refused TSL-E103. Mutant: `MixedKind` maps to a union with tags `"a"` and `false` (`typeOnly`), and `mixedKind` is `extracted`; that TSIR violates `validateUnionTags` ("all strings or all booleans"). The fixture's `MixedTag` uses the non-conventional `ok`, which the candidate rule filters before either pass.
- Step 4 (cheap gates, branch tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0, 609 valid (stale-tracker warnings only, by design on a branch).
- Findings (to fix before the next review):
  - [ ] G4 (§7, survivor R3+R14): add a fixture union discriminated by mixed literal kinds on a CONVENTIONAL name, e.g. `export type MixedConventional = { kind: "a"; n: number } | { kind: false }` with a function over it, and assert in `packages/front/test/literal-tag-unions.test.ts` that both are refused TSL-E103 with the detail naming `kind` ("is a string literal in one member and a boolean literal in another"). With both clauses removed the test must fail.
  - [ ] G5 (nit, optional, R12): give one refused fixture union a common non-literal property (e.g. `n: number` in every member) so the exact-detail assertion pins that only properties with a literal in some member are listed.
- baseline-only: n/a (no full run).

### 2026-12-02T12:10Z · wf36-impl-T-P6-14 · in-progress → review
- Base: `main` eaf10890 (unchanged since round 4; no rebase). Round-5 diff: the fixture and the front test only, no source change, both inside touches, no §6.3 amendment.
- Did:
  - [x] G4 (survivor R3+R14): fixture `export type MixedConventional = { kind: "a"; n: number } | { kind: false; n: number }` (line 313, appended so no earlier line number moves) and `mixedConventional(m)`. `packages/front/test/literal-tag-unions.test.ts` asserts both are `refused` and that the TSL-E103 detail at line 313 is exactly ``…— `kind` is a string literal in one member and a boolean literal in another``.
  - [x] G5 (nit, R12): the same union's `n: number` is common to both members and a literal in neither; the exact-detail assertion pins that `n` is not listed.
- Mutations (`packages/front/src/types.ts`, each followed by `npx vitest run packages/front/test/literal-tag-unions.test.ts`, source restored from a copy, `git diff --quiet -- packages/*/src` after):
  - R3+R14 (both mixed-kind clauses removed, pass 1 `typeof tagValues[0] !== typeof tagValue` and pass 2 `typeof tags[0] !== typeof memberTag`) → "an optional tag, a repeated tag value, mixed string and boolean tags …" fails (`MixedConventional: expected 'typeOnly' to be 'refused'`). **Killed.**
  - R12 (`else if (literals.some(…)) failures.push` → `else failures.push`) → the same test fails (the detail gains `; \`n\` is not a literal type in every member`). **Killed.**
  - R3 alone and R14 alone still pass: each clause is the other's backstop (the reviewer's own reading); the pair is now pinned.
- Gates (load 24-32):
  - `npx vitest run packages/front/test/literal-tag-unions.test.ts`: 8/8.
  - `npx vitest run packages/translate/test/literal-tag-unions.test.ts packages/cli/test/drt-literal-tag-unions.test.ts` (both read the fixture; the new functions are front-refused so neither list changes): 6/6, exit 0.
  - `npx vitest run packages/front` (whole suite, pre-review gate): 114 files, 7488/7488, exit 0. Other packages: no file of theirs changed this round.
  - Check-steps: none rerun; no input of 71-77 changed (the fixture is read only by the three tests above; `grep -rl front/test/fixtures scripts` names only the `types` fixture).
  - `pnpm typecheck:packages`: exit 0. `node scripts/check-front-hygiene.mjs`: ok. `node scripts/check-plan.mjs`: exit 0, 609 tasks valid (2 stale-tracker warnings, by design on a branch). No `spec/` change.
  - `pnpm check` exits 0: deferred to §9 step 5 (the branch diff touches `packages/tsir/src/schema.ts`: §7 exception (a), a solo full gate at approval).
- Open: T-P6-41 (filed), M15 (unreached, see round 3).

### 2026-12-02T13:55Z · wf36-rev-T-P6-14 · review → done (approved, round 5; train: solo)
- Base: rebased onto `main` c5104ea2 (main moved twice during the review: 7277e96c T-P2-73 merge, test files in `packages/translate/test/**`; c5104ea2 a plan-only claim of T-P2-76). No conflicts. Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Round-5 diff: fixture `packages/front/test/fixtures/literal-tag-unions/input.ts` and `packages/front/test/literal-tag-unions.test.ts` only, inside touches. The branch diff touches `packages/tsir/src/schema.ts`: §7 exception (a), so this is a **solo** full gate and merge (train: solo), not the train.
- Step 1: G4 and G5 fixed as described: `MixedConventional` (line 313, conventional `kind`, `"a"` vs `false`, common non-literal `n`), both names asserted `refused`, exact TSL-E103 detail at line 313. No deviation.
- Step 2 (branch tree): `npx vitest run` over front/translate/tsir literal-tag-unions tests, `packages/drt/test/literal-tag-union-arbitrary.test.ts`, `packages/cli/test/drt-literal-tag-unions.test.ts` (DRT agreement with Node, `status`- and `success`-tagged unions), `packages/tsir/test/version.test.ts`: 138/138 exit 0. `gen-tsir-goldens.mjs --check`: 51 byte-identical. `gen-corpus-lean.mjs --check`: 138 byte-identical. `tsl-census.mjs --corpus generality --check`: exit 0.
- Step 3, reviewer mutations (`packages/front/src/types.ts`, run against `packages/front/test/literal-tag-unions.test.ts`, source restored, `git diff --quiet -- packages` after):
  - R3+R14 (both mixed-kind clauses, lines 1829 and 1875, removed) → killed (`MixedConventional: expected 'typeOnly' to be 'refused'`).
  - R12 (`else if (literals.some(…)) failures.push` → `else failures.push`) → killed (exact-detail assertion at 313).
  - R3 alone (pass-1 clause → `false`) → survives, as expected: masked by pass 2; the pair is pinned (accepted, same reading as round 4).
- Step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0, 609 valid (stale-tracker warnings only, by design on a branch).
- Step 5, R4: goldens and corpus `--check` byte-identical; digest regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (verdict pass, 583 PROVEN): no file change; claims part `jq -S '{verdict, steps, summary, register, theorems}'` identical to `main`.
- Full gate run 1 (HEAD 895969cd on eaf10890, load 22 at start, up to 118 during): exit 1, ratchet "13636 tests, 1 unexpected failure(s), 3 known": the unexpected one `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" (27.4 s), a timing test. §11.10: rerun alone at load 36-118: fails on the branch; rerun on a clean detached `main` worktree at load 116: fails too (20.1 s, and the 20,000-interface test 20.6 s); then branch at load 100 and 77 passes, main at load 81 passes: a load flake, not this change. Every other one of the 92 steps passed.
- Full gate run 2 (rebased HEAD bc3dfdaf on 7277e96c; main had moved with tests in `packages/translate`, a package this task touches, so the full gate was re-run per §9 step 3; `npx vitest run packages/translate` first: 115 files, 2053/2053): `pnpm check` **exit 0**, "run-check: all steps passed", ratchet "13784 tests, 0 unexpected failure(s), 3 known failure(s) still failing: OK" (the 3 evaluate-decision differential baseline). Ticks "`pnpm check` exits 0". Main then moved only by the plan claim c5104ea2 (no code): nothing to re-run.
- baseline-only: yes.
- Verdict: approved; status done; merged solo with `git merge --ff-only`.
