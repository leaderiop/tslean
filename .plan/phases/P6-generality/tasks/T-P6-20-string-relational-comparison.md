---
id: T-P6-20
title: "Relational comparison (`<`, `<=`, `>`, `>=`) on two strings (UTF-16 code-unit order) and on `string | number` operands (the ECMA-262 IsLessThan algorithm)"
phase: P6
lane: front
status: in-progress
owner: wf54-impl-T-P6-20
claimed_at: 2026-12-13T05:17:25Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-08, T-P6-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/translate/src/**"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "packages/front/test/fixtures/string-relational-comparison/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/string-relational-comparison.test.ts"
  - "packages/translate/test/fixtures/string-relational-comparison/**"
  - "packages/smt/src/**"
  - "lean/TsLean/**"
  - "scripts/grids/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/012-jsstring-semantics.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/flows.test.ts"
  - "packages/tsir/test/walk.test.ts"
  - "packages/tsir/test/support/positions.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "spec/README.md"
  - "packages/smt/test/string-relational-comparison.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-004, ADR-EL-008, ADR-EL-009]
evidence: []
ccr: CCR-EL-306
---

# T-P6-20 — Relational comparison on two strings and on `string | number` operands

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-08](T-P6-08-primitive-unions.md) (the `string | number` sum), [T-P6-18](T-P6-18-es-global-functions.md) (StringToNumber, for the mixed case)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from a probe of generality library A: `TSL-E212` *relational comparison on non-numeric operands*. Not in the census: it is masked by `TSL-E230` and `TSL-E103` on the same declaration (the census counts a declaration's first refusal).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`a < b` (and `<=`, `>`, `>=`) where both operands are `string` lowers to a TSIR string comparison whose Lean meaning is the lexicographic order of UTF-16 code units (ECMA-262 §7.2.13 IsLessThan, step 3); where an operand is a `string | number` union (T-P6-08) it lowers to a match on the two kinds that applies IsLessThan: both strings compare by code units, otherwise both go through ToNumeric (StringToNumber for a string, T-P6-18) and compare as numbers (NaN makes every comparison `false`).

## Why

`packages/front/src/lower/expr.ts` admits a relational operator only on two numbers (`TSL-E212` "relational comparison on non-numeric operands"). Sorting and comparing strings is ordinary code, and comparators over mixed numeric/string segments (version strings, identifiers) need the mixed case.

Evidence (scratch copy of compare-versions under `.tmp/`, `ts-lean extract --json`):

- Probe `compareStringsP(a: string, b: string)` with `if (ap > bp) return 1; if (ap < bp) return -1` over two `string` locals → `TSL-E212` relational comparison on non-numeric operands. A one-line `(a: string, b: string) => (a < b ? 1 : 0)` → the same.
- `compare-versions@497a7e0` `v:src/utils.ts#compareStrings` compares `ap > bp` and `ap < bp` where `ap`, `bp` are `string | number` (the result of `forceType`, which makes both the same kind at run time but not in the static type). It is the element comparison of `compareSegments`/`compareVersions`.

## Read first

- `packages/front/src/lower/expr.ts` (the relational branch, `TSL-E212`)
- `lean/TsLean/String.lean` (`JsString` as UTF-16 code units), `lean/TsLean/Num.lean` (`JsNum.lt`/`le`: NaN is unordered)
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md), [ADR-EL-004](../../../../spec/decisions/004-tsir-versioned-contract.md) (a new TSIR operation is a versioned schema change and needs a CCR)
- [T-P6-08](T-P6-08-primitive-unions.md) (the sum and the `typeof` match this task's mixed case reuses)

## Deliverables

- a TSIR string-comparison operation (or a `str` op family) and its Lean definition (`JsString.lt`, `le`, …) with lemmas the proofs need (irreflexivity of `<`, `a < b ↔ b > a`, totality of the code-unit order)
- the `string | number` lowering through IsLessThan
- an SMT encoding or an explicit "unsupported" for the new op (T-PS rows)
- Node grids over non-BMP strings, lone surrogates, prefixes, and mixed `"10" < 9`-style pairs; the regenerated census and TSIR goldens if they move

## Instructions

1. Add the operation to the TSIR schema under ADR-EL-004 (a new spelling, minor version, consumers' accepted range); reserve the CCR at claim.
2. Define the Lean order on code-unit lists (lexicographic; a proper prefix is less) and prove the lemmas above in the library.
3. For `string | number` operands (after T-P6-08), lower to a match: (string, string) → the string order; any other pair → ToNumeric of each (StringToNumber from T-P6-18; a `bigint` member stays refused) and `JsNum.lt`.
4. Any other operand mix (objects, booleans, `undefined`) keeps `TSL-E212` with its detail.

## Acceptance criteria

- [ ] string/string and `string | number` comparisons extract, translate and agree with Node on the grid — `pnpm vitest run packages/front/test/<the new test>` and `pnpm vitest run packages/translate/test/<the new test>` → exit 0
- [ ] the Lean lemmas build — `~/.elan/bin/lake build TsLean` → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0
- [ ] TSIR goldens and digest regenerated per PROTOCOL §8 R1–R3 if they change: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [ ] spec checks for the 005/008 change: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- JavaScript compares strings by UTF-16 code units, not code points and not locale: `"\u{1F600}" < "￿"` is `true`.
- In the mixed case `"abc" < 1` and `1 < "abc"` are both `false` (NaN), and `"10" < 9` is `false` while `"10" < "9"` is `true`.
- `localeCompare` is a different operation (locale-dependent): out of scope.

## Out of scope

- `localeCompare`, `Intl.Collator`
- Relational comparison on `bigint`, `Date` or objects (`valueOf`)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/string-relational-comparison.test.ts`, `packages/front/test/fixtures/string-relational-comparison/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/string-relational-comparison.test.ts`, `packages/translate/test/fixtures/string-relational-comparison/**`

### 2026-12-12T13:02Z · wf53-impl-T-P6-20 · claimed → todo (claim released, PROTOCOL §3.4 / §11.1)
- Released right after claiming: not eligible under §3 rule 4. T-P0-79 (owner wf52-impl-T-P0-79, `claimed` on main since 2026-12-12T11:45Z) lists `packages/front/src/**`, `packages/front/test/**`, `packages/translate/src/**`, `packages/translate/test/**`, `spec/components/008-tsl-diagnostics.md` and `fixtures/golden/tsir/**`, which contain this task's `packages/front/src/lower/expr.ts`, `packages/translate/src/**` and its front/translate test paths (check-plan warned "active touch overlap: T-P0-79 and T-P6-20" at the claim; same situation as the T-P2-25 release in a05cfec6f). The CCR-EL-302 reservation is released with the claim. No work was started; no branch or worktree exists.
- Unblocking condition: T-P0-79 leaves claimed/in-progress/review (done, released, or its touches narrowed by a §6.3 plan amendment so they no longer contain `packages/front/src/lower/expr.ts`, `packages/translate/src/**` and the front/translate test paths above).
