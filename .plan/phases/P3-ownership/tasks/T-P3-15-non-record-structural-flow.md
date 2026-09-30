---
id: T-P3-15
title: "Refuse the structural flow of a non-record value (array, string, Map, function) into a declared record type"
phase: P3
lane: front
status: review
owner: claude-impl-p315
claimed_at: 2026-09-30T22:00Z
size: S
priority: normal
depends_on: [T-P3-11]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/translate/test/widening-flows.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-177
---

# T-P3-15 — A non-record value flowing into a record type

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md)

## Goal

TypeScript's structural typing lets a value that is not an object record flow into a declared record type whose fields it has: `const v: Len = xs` with `interface Len { readonly length: number }` and `xs: readonly number[]`; likewise a `string` (`length`), a `ReadonlyMap` (`size`, a prototype accessor) and a function (`name`, `length`). Found by the T-P3-11 review (probes `e01`–`e04`, reviewer scratch `r311-probe4.log`):

- the front-end extracts `const v: Len = xs; return { ...v }` and, since T-P3-11, records an `a:realm.6.<name>.1` reliance for the spread, although JavaScript's spread of an array/string/Map/function has none of the record's fields (`{ ...xs }.length` is `undefined`: `length` is own but NON-enumerable on arrays and strings, `size`/`name` are not copied either);
- the translator's `coerceValue` has no conversion from a non-record TSIR type to a record, so it emits `let v := xs` and `({ v with  } : Record_Len)`, which does not type-check. So today the failure is LOUD (the generated Lean does not build), not a silent wrong meaning; but the front-end reports the declaration as extracted and relying on assumption 6, which is false.

## Deliverables

1. Refuse, at every flow `wideningFlows` visits (and at a `let` / `assign` / argument / return where the source TSIR type is `array`, `str`, a `lib` collection type or `fn` and the target is a record `ref`), the flow of a non-record value into a record type, with a located diagnostic (reuse `TSL-E305` with a message naming the source kind, or a registered `TSL-E1xx` if a type refusal fits better; EL-COMP-008 row either way).
2. `realmSixGap` (spec 007 §6 condition 2) states that the value's RUNTIME kind must be an object record: with deliverable 1 a value of record type is one, so say so in §6.
3. Tests: the four probes above refused; a record-to-record flow unchanged; Node witnesses (`{ ...[1, 2] }.length === undefined`, `{ ..."ab" }.length === undefined`, `{ ...new Map([["a", 1]]) }.size === undefined`).

## Acceptance criteria

- [x] the four probes are refused with a located diagnostic; `fixtures/apps` outcomes unchanged (census recorded)
- [x] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:00Z · omp-reviewer · (new) → todo
- Filed by the T-P3-11 review (probes e01–e04: array, string, Map, function viewed as a record, then spread).

### 2026-09-30T23:55Z · claude-impl-p315 · in-progress → review
- Did: `exact.ts` — `nonRecordFlow(from, to)` (a value whose runtime kind is not an object record — array/tuple, string, number, boolean, bigint, enum member, Map, Set, function, `lib`, `opaque` — at a type naming a declared record or union of records; recursing through record fields (union variants each), array/tuple elements, options (nil into an option is fine), Map/Set components, `lib` type args, function types (params contravariant, result covariant)) checked over `structuralFlows`: every `wideningFlows` position plus whole-local `assign`, all object-literal fields (optional ones, `spreadUpdate` fields, `spreadMerge` props incl. `when`), array items/spread items, `||`/`??` left + every right operand (`&&` left excluded: only a falsy primitive flows), calls of local function values, and library flows (array element callbacks `(elem, index, array)`, `reduce`/`reduceRight` accumulator/seed/result, `map` callback result, `concat` args, `sort` comparator, Map/Set `forEach`). Finding: TSL-E305 `structural flow of <value> into <type>[ at <path>]: the value there is <kind>, not an object record, …` (located at the declaration like every E305). Defensive: an array literal is no longer an exact origin at a non-array type. `realmSixGap` / header docs state condition 2's runtime-kind premise.
- Spec (CCR-EL-177, reserved at claim `964b1dc1`): EL-COMP-007 1.7 (§6 condition 2, new *Non-record values* paragraph, §10 boundary sentence, §11 E305 row), EL-COMP-008 1.23 (E305 row, no new code), spec/README 1.175.
- Tests: fixture `nr*` probes (e01–e04 = `nrArraySpread`/`nrStringSpread`/`nrMapSpread`/`nrFunctionSpread`, plus Set, number, string/array literal, read-only, return, argument, assign, cond, required/optional/spread field, array item, cast, option, lambda return, map callback param, reduce, local fn call, fn value, nested record field, module constant) refused E305 with no reliance; `lenOf` and `nrRecordToRecord` unchanged (extracted, `a:realm.6.nrRecordToRecord.1`); Node witnesses (`{...[1,2]}.length`, `{..."ab"}.length`, Map/Set `size`, function `name`, number `toFixed` undefined; descriptors); synthetic kinds (tuple, lib, opaque, bigint, bool, string literal), option/nil negatives, logic ops, Map/Set forEach, sort, index param. Widening guard extended (touch added: `packages/translate/test/widening-flows.test.ts`): an array probe at every placement where the record probe is converted (typed + bare, constants) must be refused; `assign.value` and `spreadMerge.props` refused too; record probes add no non-record finding.
- Red before / green after: with `exact.ts` from main, 38 failed / 156 passed (the 2 files); with it 194/194.
- Probes (scratch `T-P3-15/p1`, `p3`): before the fix all 32 non-record probes in p1 were extracted and every one emitted ill-typed Lean (lake: type mismatch per declaration, compiled with `lake env lean` — loud, none silent); after, refused. p3 (23 more: `satisfies`, enum, `for…of` over a cast, object field of fn type, same-program HOF, generic HOF, `idg<Len>(xs)` instance, returned lambda, array spread literal, Map value, cond into option, object alias, filter/find/some callbacks, `[xs].map`, `concat`, string into a record with a method field, local closure result, option param) all refused E305 or earlier (E104 `{ ...xs }`, E123 async Promise, E115 tuple).
- Census `fixtures/apps` (main src vs branch src, scratch `census.mts`): 289 outcomes + 2 reliances byte-identical (`a:realm.6.simplify.1`, `a:realm.6.withStoredReceipt.1`), no finding. TSIR goldens 48 and corpus Lean 129 byte-identical, so no verify digest regeneration.
- Commands:
  - `npx vitest run packages/translate/test/widening-flows.test.ts packages/front/test/ownership-exact.test.ts` → 194 passed
  - `pnpm vitest run packages/front` → 43 files / 3272 passed (a first run at load ≈25–100 had 1 timeout in `effects-trust.test.ts`, passing alone 91/91 and in the re-run)
  - `pnpm check` → exit 0 (158 files / 4307 tests; tsir-goldens 48, corpus Lean 129 byte-identical; lean determinism, source maps, lake green); tree clean after
  - `pnpm tsc -p packages/tsconfig.json` → 0; check-registries / check-links / check-ccr (171) / check-dod-table → OK; `node scripts/check-plan.mjs` → 269 valid (overlap warnings only on the append-only spec/README cell)
- Residual (loud, not silent): a non-record flow inside another library/external call (Effect/pkg callbacks, `Array.from`, …) is not visited; the translator never converts non-record → record, so the Lean does not type-check. Filed **T-P0-65** (this branch): a generic instantiated at a declared type gets a callee id with two `#` (`v:input.ts#idg__ref(t:input.ts#Rule)`), which the TSIR schema rejects, so `ts-lean extract --out` crashes (on main too).
