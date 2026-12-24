---
id: T-P6-109
title: "A union of string literals, `string & {}` and one record (tempo's `Format`) maps to a sum, not `TSL-E117`"
phase: P6
lane: front
status: done
owner: wf147-impl-T-P6-109
claimed_at: 2026-12-24T22:48Z
size: S
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/brand.ts"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/front/test/fixtures/literal-or-record-union/**"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/input.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/mixed.ts"
  - "packages/front/test/branded-string-intersection.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection/refused.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/literal-or-record-union.test.ts"
  - "packages/translate/test/fixtures/literal-or-record-union/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-381
---

# T-P6-109 — string literals beside a record

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98`, which met it behind `TSL-E103` while measuring review finding F2.

## Goal
`type Format = FormatStyle | FormatStyleObj | (string & {})` maps to the sum T-P6-108 gives `string | FormatStyleObj`.

## Why
`TSL-E117`, "union mixes literal and object members", at seven tempo declarations: `Format`, `ParseOptions`, `FormatOptions`, `getOffsetFormat`, `formatStr`, `parts` and `styleParts`. `format` takes a `Format` and a `FormatOptions`, so it stays refused without this. `FormatStyleObj` is itself `TSL-E103` (its two members have no common tag), so `Format` may need that settled too; measure it first.

## Read first
- the `TSL-E117` site and the literal unions of `packages/front/src/types/map-type.ts`, T-P6-21, T-P6-108

## Instructions
1. Read the literals, and `string & {}`, at the model of their primitive, as a union of literals alone is read where no exhaustive match needs them, and hand the result to T-P6-108's rule.
2. If `FormatStyleObj` blocks it, record the measurement and file that union separately.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/literal-or-record-union.test.ts` → exit 0: literals of one kind, of two kinds, with and without `string & {}`, and a union that stays refused
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Two object members with no tag.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:11Z · wf147-impl-T-P6-109 · in-progress → review
- Did:
  - `packages/front/src/types/map-type.ts`: string and number literals beside exactly one record, with or without a `Date`, reach T-P6-108's `mapRecordMember` (`recordBeside` turns away a bigint literal only). The member of a kind is what a union of its literals alone maps to: an enum, `num`, or the one literal. String literals beside `string & {}` are `str`.
  - `packages/front/src/types/brand.ts`: `string & {}` is `str` (`isOpenString`); a member with no property, signature or index says nothing of a string.
  - Tests: `literal-or-record-union.test.ts` in front (the TSIR of each shape, the refusals) and in translate (each fixture function in Node against the real Lean compiler, with a control). Rows of three older tests moved: the literal beside a record (T-P6-108, T-P6-21) and `string & {}` (T-P6-71) are no longer refused. `lower-panic-sweep.ts` lists the new checker query.
  - Spec: EL-COMP-018 rev 1.8, EL-COMP-008 rev 1.112, EL-COMP-016 rev 1.28, README rev 1.387 (CCR-EL-381). No format change.
- **The goal is met for one record, not for tempo's `Format`** (instruction 2). `FormatStyleObj` is three records with no tag and blocks it. Measured on a copy of tempo with `FormatStyleObj` written as one interface: `Format`, `FormatStyleObj`, `ParseOptions` and `FormatOptions` map; `getOffsetFormat` and `styleParts` move to `TSL-E201`, `format`, `formatStr` and `parse` to `TSL-E215`, `parts` to `TSL-E205`. Filed as **T-P6-160**.
- Acceptance:
  - `npx vitest run packages/front/test/literal-or-record-union.test.ts` → exit 0 (inside the run of 16 files below).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. The regenerated census is byte-identical: no corpus declaration moves (tempo's is blocked as above, zod's `StringValidation` is three untagged records too).
  - Mutants: below.
  - `npx vitest run packages/front` → NOT run: the reviewer's (§9.2 rule 1). Unticked.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2). Unticked.
- Affected tests: 16 files, `npx vitest run` → exit 0, 692 passed: front `literal-or-record-union`, `primitive-or-record-union`, `number-literal-unions`, `branded-string-intersection`, `types`, `alias-chains`, `lower-panic`, `panic-survivors`, `internal-error-sweep`; translate `literal-or-record-union`, `primitive-or-record-union`, `primitive-unions`, `number-literal-unions`, `elaboration-depth-spec`; `tests/vitest-projects`, `tests/check-plan`.
- Cheap gates and check-steps, each → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-109`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `check-registries`, `check-links`, `check-ccr`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`.
- Tree: 921ed2d7bb8749719ae66f9ecb104f4d1142b4de (base 9d7284e0d); since then only this entry.
- Baseline-only: n/a (no full check, §9.2).
- Probes: 19 hand-applied mutants against the four front files `literal-or-record-union`, `primitive-or-record-union`, `number-literal-unions`, `branded-string-intersection`; 18 killed. B4, B8 and B9 survived first and got the rows `callsGeneric`, `emptyRecords`, `besideBrand`.
  - `brand.ts`: B1 call signature guard dropped → `callableBrand`; B2 construct → `constructibleBrand`; B3 index → `indexedBrand`; B4 `object` guard dropped → `callsGeneric`; B5 `{}` refused again → `open`, `openAlone`; B6 `?? false` → `true` → `callableBrand`; B8 the "one `string` member" test dropped → `emptyRecords`; B9 the "only `{}` beside it" test dropped → `besideBrand`.
  - `map-type.ts`, the `string & {}` rule: M1 removed → `open`, `openTexts`; M2 `some` dropped → `texts`, `twoKinds`; M3 the kind test dropped → `enumOrOpen`; M4 the literal test dropped → `templateOrOpen`; M5 `every` → `some` → `twoRecords`, `enumOrOpen`; M6 `primitiveKind` without it → `open`, `openAndNumber`.
  - `map-type.ts`, the gates: M7 number literals refused beside a record too → `numbers`, `twoKinds`; M8 never refused → `noRecord`, and `number-literal-unions` (T-P6-21); M9 a bigint literal let through → `besideBigintLiteral`; M10 any bigint turned away → `flag` (both T-P6-108).
  - Survivor B7, the `intersection` test of `isOpenString` dropped: equivalent. The adapter answers `[type]` for a type that is no intersection, and `brandedStringBase` needs two members. Kept because it saves a checker call per union member.
  - 32 throwaway functions (narrowing by a literal and then by `typeof`, `switch` on the sum, arrays, defaults, conversions between two such unions): refused, or elaborated by Lean but for one external not linked in the probe; the emitted code of nine was read.
- Regenerated artifacts: unchanged.
- Hubs: none.
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment named reviewer findings and an existing worktree; the task was `todo` with neither, so it was a new claim (43959c9a2).
  2. Instruction 1 says to read the literals at the model of their primitive. String literals without `string & {}` are their enum, as in `"a" | "b" | number` (T-P6-08): the checker types what `typeof` leaves as the literal union, which is that enum, and a `switch` over it stays exhaustive.
  3. `string & {}` is `str` alone too, which reverses the refused row `emptyObject` of T-P6-71: narrowing the literals away leaves that type.
  4. `"a" | 1 | 2` with no record keeps `TSL-E103`, and `===` between the sum and a literal keeps `TSL-E303`, as for T-P6-08 and T-P6-108.
  5. Touches: narrowed at the claim to 19 paths, then one amendment (`lower-panic-sweep.ts`, 0c2eb9c1c).
- Open: T-P6-160.
- Next: review under §9.2: the whole suites of `packages/front` and `packages/translate`.

### 2026-12-24T23:32Z · wf147-rev-T-P6-109 · review → done
- Verdict: approved; merge under §9.2.
- Diff: inside touches (`check-plan --touches-diff T-P6-109` → exit 0, 22 paths); no tracker edit; out of scope respected.
- Deviations judged: (1) no effect. (2) accepted: `named` and the `switch` of `rank` need the enum, and both agree with Node. (3) accepted: `{}` excludes no string, and no property of the value can differ. (4) unchanged codes, pinned by rows. (5) in order. The goal is met for one record only; T-P6-160 holds the rest, as instruction 2 allows.
- Reviewer change: one stale doc comment (`mapTypeofUnion`: a union of number literals no longer always refuses). No test row was missing.
- Acceptance, re-run by the reviewer:
  - the front `literal-or-record-union` file with the translate one, `primitive-or-record-union`, `number-literal-unions`, `branded-string-intersection` → exit 0, 34 passed.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, before and after the first rebase.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10065 passed (record 1a2f2dff1c925c32).
- Mutants (independent, by hand, against the four front files): 10 of 10 killed. The `some` of the open-string rule → `every`; `=== 0` properties → `<= 1`; the one-record count dropped; the `Date`-only test of the other objects dropped; the assignability check dropped; `string & {}` counted a number; any plain property a brand; the literal gate restored for strings; the enum guard dropped; the number member read from its first literal only.
- Probes (throwaway, removed):
  - 18 functions over other shapes (`""` and `0` among the literals under truthiness and `!`, a record of optional fields only, the union in a field and an optional field, widening `"a" | Style` into a wider union, an exhaustive `switch` over `1 | 2`): each agrees with Node in the real Lean compiler. A string or a number that reaches a record of optional fields through `{}` is refused `TSL-E305`; `string & Class` and `string & Object` stay `TSL-E108`.
  - The DRT with the real oracle over the 22 functions of the translate fixture: verdict pass, 2521 cases, 2493 agree, 28 out of the number model, 0 divergences.
- Rebase: onto 1ec4dffe3 with one conflict, the append-only change history of `spec/README.md` (CCR-EL-382 took revision 1.387): both rows kept, this one is revision 1.388.
- Pre-merge gate on that tree, each → exit 0: the suites `packages/front` (above) and `packages/translate` (3792 passed, record cb48a57d968196f3); `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation --check-fresh`, the `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples`; steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`; the static steps of §9.2 rule 3 (exit 3, its pass); the eight files the wave names and `tests/check-plan` (567 passed).
- Main then moved by T-P6-145 (`packages/translate/src/expr.ts`) and two plan commits: rebased without conflict onto 40f11780d and re-ran what they can affect, each → exit 0: `check-plan`, `typecheck:packages`, `check-front-hygiene`, the three generators' `--check`, and ten test files (translate `literal-or-record-union`, `primitive-or-record-union`, `primitive-unions`, `number-literal-unions`, `tag-of-a-claimed-variant`, `predicate-intersection-narrowing`, `expr`, `mutation-expr-s03`; `tests/vitest-projects`, `tests/check-plan`): 350 passed.
- Regenerated artifacts: unchanged.
- Baseline-only: n/a (no full check, §9.2).
- Flakes: none.
