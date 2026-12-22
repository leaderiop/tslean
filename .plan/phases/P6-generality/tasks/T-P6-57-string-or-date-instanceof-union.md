---
id: T-P6-57
title: "`string | Date` union discriminated by `instanceof Date` / `typeof`, relying on realm.7 (`TSL-E103`, about 24 tempo declarations)"
phase: P6
lane: front
status: done
owner: wf128-impl-T-P6-57
claimed_at: 2026-12-22T16:52Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/fixtures/string-or-date-union/**"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/fixtures/string-or-date-union/**"
  - "packages/tsir/test/string-or-date-union.test.ts"
  - "packages/tsir/test/string-or-array-unions.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/cli/test/string-or-date-union.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-360
---

# T-P6-57 — `string | Date` union discriminated by `instanceof Date` / `typeof`

> **Status:** `todo` · **Size:** M · **Lane:** front (+ tsir, translate) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell and realm.7)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

tempo's `DateInput = Date | string` lowers to a two-constructor union; `x instanceof Date` and `typeof x === "string"` narrow it. `instanceof Date` on such a value is decided by realm.7 (a value typed `Date` has %Date.prototype% on its chain), and each such test names its located `a:realm.7.<name>.<n>`.

## Why

D-17: `TSL-E103` refuses about 24 tempo declarations over `string | Date`, including `date()` on every core path, and no task covers it.

## Read first

- D-17; spec 007 §10 realm.7 (T-P6-52's text)
- T-P6-08 (`typeofUnion`: unions of primitive kinds), T-P6-14 (literal tag unions)
- `fixtures/generality/tempo@e80e7f2/src/date.ts`, `types.ts`

## Acceptance criteria

- [x] Node-vs-Lean rows over a string, a valid Date and an invalid Date for `instanceof Date`, `typeof`, and narrowing in both branches — `pnpm vitest run packages/translate/test/string-or-date-union.test.ts` → exit 0
- [x] `instanceof` on a type that is not `Date` by origin, or on a union holding a record, stays refused with its code
- [x] the located `a:realm.7.<name>.<n>` appears for each `instanceof Date` test in `report.json`
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A cross-realm Date (`vm.runInNewContext('new Date(0)')`) makes `instanceof Date` false in Node: it is an input realm.7 excludes; it must be listed in T-P6-54's canaries, not modelled.

## Out of scope

- `null` in the union (T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T18:16Z · wf128-impl-T-P6-57 · in-progress → review
- Did:
  - TSIR `tsir/0.17` (CCR-EL-360), `packages/tsir/src/{schema,version,value}.ts`: the member of tag `object` of a `typeofUnion` may be the ES-lib `Date` (`isDateMember`, by origin); `typeTest` has the operation `instanceof`, `value` `"Date"`. The decoder refuses both under `tsir/0.16` or older, and another constructor in every version. A union with a `Date` member has no tsl-value/0 form.
  - Front: `types/map-type.ts` maps `string | Date` (also `number | Date`, `string | number | Date`) to `StringOrDate`; the mapping of the candidate is rolled back when it is no ES-lib `Date`. `lower/expr.ts` (hub, local edits only): `lowerInstanceofDate` (constructor by origin, operand typed `Date` or such a union, absent or not), identity of such a union refused, and the `TSL-E305` cast guard extended to a cast into such a union. `ownership/realm.ts`: a located `a:realm.7.<name>.<n>` per test, numbered with the member calls; `extract.ts`: comments only.
  - Translate: `typeof-unions.ts` (`.object` carries `TsLean.JsDate.Cell`; a narrowing never takes an array for a `Date`: one tag, two carriers), `expr.ts` (hub, local edits only: `instanceofDateTerm`, `Array.isArray` of such a union is `false`, a `Date` is truthy, `===` of two such members refused), `model-run.ts` (no value of a load-time run is a `Date`). The binder of the sub-union narrowing is `o` instead of `u`, a closed binder of `name-capture.test.ts`.
  - Spec: 005 rev 1.36, 008 rev 1.97, 009 rev 1.29, README rev 1.364.
- Acceptance:
  - `npx vitest run string-or-date-union` → exit 0 (front, translate, tsir and cli files, 22 tests). The translate file runs every function of its fixture in Node and in Lean, over strings, valid dates and the invalid date, and `undefined`/`null`; a control guard is rejected.
  - Refusals: `packages/front/test/string-or-date-union.test.ts` (another constructor, a shadowed or imported `Date`, a record beside the `Date`, an array beside it, a module's own or an augmented `Date`).
  - Report: `packages/cli/test/string-or-date-union.test.ts` (each test is a `realm-reliance` entry at its line; the extraction and translation are real, the Lean introspection a stand-in).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Full check (§7 exception (a), `schema.ts`; `TSL_CHECK_PROFILE=ci pnpm check`, once, started at load 16): exit 0, `run-check: all steps passed`; Test Files 1 failed | 620 passed, Tests 3 failed | 17483 passed. The 3 are the KNOWN-FAILURE `evaluate-decision.differential` tests.
- Pre-review gate: `npx vitest run packages/tsir packages/front packages/translate packages/cli` → 15529 passed, 3 failed: `alias-chains` (its oracle called every `typeofUnion` primitive; corrected, touch amended), `lower-panic` (a new adapter query; the lowering now uses `esGlobalName`) and `name-capture` (the binder `u`). Fixed, re-run green, then green again in the full check. The check-steps ran inside the full check.
- Cheap gates on the rebased tree: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-57` (39 paths), `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh`, `check-registries`, `check-links`, `check-ccr`: each exit 0.
- Tree: full check on 9b657b5bac37fd73665f307ecaa0f24836bc432d (base 60cc8350c). Since then only a rebase onto 6e79c8634 (a plan commit) and this entry.
- Baseline-only: yes.
- Probes: 42 hand-applied mutants, 41 killed, 1 equivalent. No Stryker (D-21).
  - tsir (T1 to T8, killed by `packages/tsir/test/string-or-date-union.test.ts`): origin name dropped, no tag, member version gate, test version gate, constructor check, program validator, module validator, union form.
  - front (F1 to F20, killed by `packages/front/test/string-or-date-union.test.ts`): no candidate, a second object part, mapping unchecked, no rollback, name, identity, origin check, name check, operand check, plain `Date` operand, union operand, any union taken for a `Date` one, option kept, the three arms of the cast guard, the enum/union reference of a primitive source, the cast into `Date`, no reliance, a reliance on every type test.
  - translate (R1 to R13, killed by `packages/translate/test/string-or-date-union.test.ts`): both narrowing guards, `isArray`, test not emitted, wrong member tested, both no-`Date` guards, both nils, `Date` falsy, any opaque truthy, identity by value, load-time answer `true`, plain `Date` answers `false`.
  - F4, R10 and R12 survived first; `own-generic.ts`, the truthiness test and `LOADED_LENGTH` kill them.
  - F21 (the array arm of a shared `x.length` / `x[i]` read found by tag instead of by kind) is equivalent: the checker types neither read on a union with a `Date`. Kept so no such read is ever built over a `Date`.
- Regenerated artifacts: `fixtures/golden/tsir/manifest.json` (`schemaVersion` only); Lean corpus unchanged; digest: `report.sha256` only, claims part identical to main's; `.reports/tsl/verify/report.json` is T-P6-79's, so restored and not committed; census below.
- Census: tempo's `TSL-E103` goes 52 → 5 and 2 type declarations are no longer refused. No value declaration becomes extracted, and TSL-C3 stays 13.52 %: the declarations now stop at their next refusal, mostly `TSL-E217` (they use `date()`, whose `new Date()` is T-P6-60's).
- Hubs: hub `packages/front/src/lower/expr.ts`: clean; hub `packages/translate/src/expr.ts`: clean (no co-holder: T-P6-60 is still `todo`).
- Flakes: none.
- Evidence: `.reports/tsl/census/generality/`; this branch.
- Deviations:
  1. Claimed fresh (5419fc8a8): the task was `todo`, no worktree existed, and there were no reviewer findings.
  2. Spec 007 and 016 are not edited: T-P6-60 lists both, so they were left out of the claim. EL-COMP-005 §6 states the located reliance; spec 007 §10 still names member calls only. Follow-up T-P6-81.
  3. `x instanceof Date` is also admitted over a plain `Date` (absent or not): realm.7 decides it the same way.
  4. `packages/drt/src/arbitrary.ts` was dropped from the touches: a union with a `Date` has no value form, so the DRT draws none.
  5. Three amendments: the cli test, `alias-chains.test.ts`, `mutation-convert.test.ts`.
  6. The cross-realm `Date` is already a canary of T-P6-54 (`packages/drt/test/date-zones.test.ts`).
- Open: T-P6-81 (filed, 6e79c8634).
- Next: §7 exception (a) (`schema.ts`), so the review is solo with the full gate. T-P6-79 and T-TRK-45 also list `spec/README.md`: its revision may need a new number on rebase.

### 2026-12-22T18:56Z · wf128-rev-T-P6-57 · review → done
- Verdict: approved, solo (§7 exception (a): `packages/tsir/src/schema.ts`).
- Did: reviewed the diff against the task; both TRACKER files untouched; added one killing test for a survivor (below); rebased onto 64a818d13 (T-TRK-45) and resolved the append-only conflict of `spec/README.md` (both entries kept, this one is now revision 1.365).
- Acceptance:
  - `npx vitest run string-or-date-union` → exit 0, 4 files, 22 passed (Node-vs-Lean rows, refusals, located reliances, report entries)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` (once, started at load 10) → exit 0, `run-check: all steps passed`; Test Files 1 failed | 620 passed, Tests 3 failed | 17483 passed, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests
- Tree: full check on 009f1e2a831b9d6f9c13058034c9c6f91151f841 (base 6e79c8634). `main` then moved by T-TRK-45 (`scripts/drt-mutation.mjs`, check-step 86, its tests, process docs; no package). Re-run after the rebase, all exit 0: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, `drt-mutation.mjs --check-fresh`, check-step 86, the three spec checks, `check-front-hygiene.mjs`, `check-plan.mjs --touches-diff T-P6-57` (39 paths), `pnpm typecheck:packages`, and vitest over `packages/tsir`, `string-or-date-union`, `alias-chains`, `mutation-convert`, `check-plan`, `drt-mutation-fresh`, `vitest-projects` (2511 passed).
- Baseline-only: yes.
- Probes:
  - 21 hand-applied mutants of the reviewer, 19 killed by the `string-or-date-union` files as handed over. Survivor 1: `parts.length !== 1` removed from `mapDateMember`. It is NOT equivalent (`DateInput | RegExpMatchArray` then maps to `StringOrDate` and drops the array); `withArray` never reached it, since the checker lists `string[]` first. Fixed by the reviewer: `dateBeforeArray` in the front fixture kills it. Survivor 2: the array arm of `lowerSharedMemberRead` found by tag, equivalent as the implementer states (F21).
  - A throwaway module of 71 functions beside the committed fixture: identity, `Object.is`, `indexOf`, JSON, string conversion, 10 setter/alias/closure/fresh-result shapes, casts and subclasses are refused; the admitted ones that take a `string | Date` or an array of it (narrowing, `||`, type predicate, generic, `switch`, `Map`, loops, `filter`/`some`/`find`) agree with Node through the real Lean compiler, over 3 strings and 4 dates. `join` and `sort` of such an array stay opaque externals. A constant initialised by `new Date(…)` is refused TSL-E502, which supports the `false` of `model-run.ts`.
- Regenerated artifacts: R4: TSIR goldens and Lean corpus byte-identical; digest: `report.sha256` only, claims part unchanged.
- Flakes: none.
- Deviations: 1 to 6 accepted. 2: T-P6-81 is filed, depends on this task and T-P6-60, and names both missing statements. 3: decided by realm.7 exactly as the union's test, with its own located reliance.
- Open: T-P6-81.
- Next: the tempo declarations now stop at TSL-E217 (T-P6-60).
