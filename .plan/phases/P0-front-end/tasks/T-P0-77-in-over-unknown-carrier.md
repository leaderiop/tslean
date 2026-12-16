---
id: T-P0-77
title: "`k in v` over the `unknown` carrier is an inspection (`TsLean.Unknown.hasProperty`), not TSL-E201"
phase: P0
lane: front
status: review
owner: wf88-impl-T-P0-77
claimed_at: 2026-12-16T02:37Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79, T-P0-46, T-P0-76]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/**"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005, ADR-EL-001]
evidence: []
ccr: CCR-EL-319
---

# T-P0-77 — `in` over the `unknown` carrier

> **Status:** `review` · **Size:** M · **Lane:** front (+ translate) · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 deviation (2), filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

T-P0-45 built the model of `k in v` over the carrier (`TsLean.Unknown.hasProperty`, own keys plus the `Object.prototype` keys, `none` where the carrier erased the answer: an array, an `other` object) and checked it against Node (`packages/drt/test/unknown-carrier.test.ts`), but the front end still refuses `in` with TSL-E201 (`refused.ts#hasA`). The H-14 plan amendment lists `in` among the narrowings T-P0-45 owns. Lower `"k" in v` where `v` is an `unknown` value narrowed to a non-null object (the checker's narrowing, as for `Object.hasOwn`) to `hasProperty`, with a model failure on `none`, and narrow `v` in the true branch the way the checker does (`v` keeps the carrier type). Every other `in` stays TSL-E201.

## Read first

- T-P0-45's handoff (deviation 2), `lean/TsLean/Value.lean` (`hasProperty`, `objectPrototypeKeys`), `packages/front/src/lower/unknown-uses.ts`, `packages/front/test/fixtures/unknown-inspection/refused.ts#hasA`.

## Acceptance criteria

- [x] `refused.ts#hasA` moves to the accepted rows; an `in` whose right operand is not a narrowed `unknown` object stays TSL-E201 (negative test)
- [x] a translate test runs the function in Node and checks the emitted Lean by `#guard` over every carrier constructor, a `Date` and a class instance included (model failure allowed only where `hasProperty` is `none`)
- [x] spec rows (008, 016) and one CCR-EL row
- [x] regenerated TSIR goldens → Lean corpus → digest (R3), censuses and DRT pin when a corpus declaration moves
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P0-46, T-P0-76 (shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46, and the translate `unknown-inspection.test.ts` with T-P0-76). Reason (judge): Follows T-P0-45's `Object.hasOwn:unknown` pattern. The `in` refusal is in `front/lower/expr.ts`, admission is in `unknown-uses.ts`, the form goes in `forms.ts` with its row in `es/object.ts`, and a facade row calls `TsLean.Unknown.hasProperty`. The globs `front/src/lower/**`, `translate/src/**` and `tsir/src/**` are dropped. Add `depends_on` T-P0-46 and T-P0-76: it shares `unknown-uses.ts` and the front `unknown-inspection` tests with T-P0-46 (hidden on main until the migration), and the translate `unknown-inspection.test.ts` with T-P0-76.

### 2026-12-16T05:20Z · wf88-impl-T-P0-77 · todo → claimed → in-progress → review
- Claim: plan commit `2e22f1041` (CCR-EL-319 reserved; touches already file-granular, no narrowing; hub_exclusive none; `hub packages/front/src/lower/expr.ts shared 2/2`, `hub packages/tsir/src/builtins/forms.ts shared 2/2`, `hub packages/translate/src/facade.ts shared 2/2` as the orchestrator counted them; on `main` at claim time only the blocked T-P2-143 listed `expr.ts`). Amendment: plan commit `56ca7efc3` (§6.3 (b)): touches += `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` (the `Reflect.has` row gains a form, so T-P2-63's reviewed catalogue golden changes); T-BLT-EXIT `depends_on` += T-P0-77 (D-01 V10, as T-P6-07/T-P6-03a/T-P6-32 did).
- Did:
  - `packages/tsir/src/builtins/forms.ts`: new form `Reflect.has:unknown` (2 args: an `unknown` object, a string key). `packages/tsir/src/builtins/es/object.ts`: `Reflect.has` leaves the classified names and becomes a row with that form (`throws: never`, `retainsArgs: false`, ECMA-262 §28.1.9 / §13.10.1). Its realm fact stays `refused`, so a SOURCE `Reflect.has(v, k)` is still TSL-E310 before any form is tried; only the `in` operator reaches the form (as `**` reaches `Math.pow` and unary `+` `Number`).
  - `packages/front/src/lower/expr.ts` (hub, local edit: two new functions, one changed line in `lowerBinary`): `k in v` where `v` is a local read (parentheses skipped) whose lowered type is the carrier, and the key a string, lowers to `libCall { model: lib:es/Reflect#has, form: Reflect.has:unknown, args: [v, k] }` (synthesized site, nothing lands at a record). The object is lowered first and the key only once the object is the carrier, so every other `in` keeps TSL-E201 alone. `packages/front/src/lower/unknown-uses.ts`: the form is an inspection.
  - `packages/translate/src/facade.ts` (hub, new row): `Option.getDM (TsLean.Unknown.hasProperty v k) (TsLean.failModel TsLean.ModelError.unsupported)`: a model failure exactly where `hasProperty` is `none` (an array, an `other` object). The failure term is spelled inline: `conversion-point-guard.test.ts` forbids `facade.ts` importing `convert.ts#NARROW_FAIL`.
  - Tests: front `unknown-inspection.test.ts` (+ fixtures): accepted `hasA` (moved from `refused.ts`), `hasKeyIn`, `keysIfA` (the branch the `in` narrows reads `v` as the carrier, `Object.keys:unknown`), `hasAParen`, `localHasA` (`const v: unknown`), `unionIn` (a predicate-narrowed union of object kinds); a TSIR-shape test (model, form, null receiver, object first, key second, `bool`); negative rows `recordHasA` (a record, TSL-E201, keeps line 34), `zeroIn` (number key), `lengthIn` (narrowed to an array), `reflectHasA` (source `Reflect.has`, TSL-E310), `boxedHasA` (a holder record's field: not a local read, TSL-E201), `objectKeyIn` (key not lowered over a non-carrier: TSL-E201 alone), `refusedKeyIn` (a carrier `in` whose key refuses: TSL-E219), `globalIn` (TSL-E201). Translate `unknown-inspection.test.ts`: every carrier value (`Date`, `Map`, class instance, function, symbol, bigint, arrays, plain objects incl. `{ toString: 1 }`) × 12 keys (own, index, `Object.prototype` members incl. `__proto__` and `__defineGetter__`, `length`, absent, empty) through `hasKeyIn`, and `hasA`/`hasAParen`/`localHasA`/`unionIn`/`keysIfA` over every value, run in Node and checked by `#guard` in real Lean; `orModelFailure` only where `hasProperty` is `none` (`inErased`: an array or an `other` object); the emitted text is pinned.
  - Spec: EL-COMP-008 1.82 (`TSL-E201` and `TSL-E101` rows narrowed), EL-COMP-016 1.15 (`BinaryExpression`, `UnknownKeyword` rows), `spec/README.md` 1.320: CCR-EL-319.
- Acceptance:
  - `refused.ts#hasA` moves to the accepted rows; negative rows: `npx vitest run packages/front/test/unknown-inspection.test.ts` → exit 0, 98 passed
  - Node + `#guard` over every carrier constructor: `npx vitest run packages/translate/test/unknown-inspection.test.ts` → exit 0, 3 passed
  - spec rows + CCR: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 each
  - regenerated artifacts: no corpus or generality declaration moves; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` → exit 0 for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` (one command each; every artifact byte-identical, so the digest's claims part is unchanged and no DRT pin moves; R1: listed touches left untouched)
  - `pnpm check` exits 0: deferred to §9 step 5 (§7; no exception (a)/(b) path in the diff)
- Pre-review gate: `npx vitest run packages/tsir` → exit 0, 32 files / 2068 tests; `npx vitest run packages/front` → exit 0, 155 files / 8609 tests (final tree); `npx vitest run packages/translate` → exit 0, 185 files / 3227 tests (re-ran `unknown-inspection.test.ts` after the last fixture commit: 3 passed); `packages/front/test/lower-panic.test.ts` → 328 passed.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 732 tasks valid (26 warnings, none T-P0-77's); `node scripts/check-plan.mjs --touches-diff T-P0-77` → 13 paths, all inside touches on main.
- Hubs: `hub packages/front/src/lower/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD`: `expr.ts` auto-merges; the conflicts are only the append-only spec cells and the regenerated generality census, T-P2-143 being stale against main); `hub packages/tsir/src/builtins/forms.ts: clean`, `hub packages/translate/src/facade.ts: clean` (no active co-holder on main).
- Tree: `b27ae5f5c12afb484c2cbd5144c339e2bdf4f0f8` (before this entry); base `56ca7efc3`.
- Baseline-only: not run (full check deferred to §9 step 5).
- Probes (implementer mutations, each reverted):
  - `lowerBinary` always TSL-E201 → `unknown-inspection.test.ts` "hasA is extracted" (8 failed)
  - `isLocalRead` paren branch removed → "hasAParen is extracted" + the TSIR-shape test
  - `isLocalRead` without `localOf` → `refused.ts#globalIn` row; gate removed entirely → `boxedHasA`, `globalIn` rows
  - carrier check removed → `objectKeyIn` row (E219 would appear)
  - `selected.k !== "form"` inverted → "hasA is extracted" (8 failed)
  - `Reflect.has:unknown` dropped from `INSPECTING_FORMS` → 7 failed (`hasA` … refused E101)
  - form key check → `return undefined` → `zeroIn` row
  - row facts: `throws: never` dropped / `retainsArgs: false` dropped → `packages/tsir/test/mutation-catalogue.test.ts` golden
  - facade: fallback `pure false` / `pure true` instead of the model failure, operands reversed → translate "every row agrees with Node" and the emitted-text pin (2 failed each)
  - Survivors, equivalent on every reachable input: (1) `if (isDiagnostic(object)) return object` → `return undefined` and (2) `if (isDiagnostic(key)) return key` → `return undefined`: the operand's refusal is already recorded and a declaration reports its first refusal (probed: `refusedKeyIn` still `[TSL-E219]` with one diagnostic on its line), so the added E201 is never observable; (3) the form's "object is not `unknown`" check: the front end checks the lowered type first and a source `Reflect.has` is TSL-E310 before form selection, so no call reaches it with another object.
- Regenerated artifacts: unchanged (goldens, Lean corpus, censuses byte-identical per steps 71/72/74/88).
- Flakes: none.
- Evidence: commits on `tsl/T-P0-77-in-over-unknown-carrier`.
- Deviations:
  1. The form lives on the `Reflect.has` row (§28.1.9 is HasProperty of an object target, the `in` operator's own operation) rather than a new `Object` row: `in` is no library member, and this follows the `**` → `Math.pow` / unary `+` → `Number` pattern. Source `Reflect.has` stays TSL-E310 (row realm fact).
  2. The `in` object must be a LOCAL read whose lowered type is the carrier. A holder record's carrier field (`"a" in frame.value`, T-P0-79) stays TSL-E201: lowering a field read speculatively would record its own refusals for non-carrier `in`s, and a declaration-based gate (`typeOfSymbol`/`primaryDeclaration`) would move the `lower-panic.test.ts` SWEEP pairs, a file T-P6-15 holds. Not needed by the acceptance; a follow-up can widen it.
  3. Touches amended (+ catalogue golden) and T-BLT-EXIT given a V10 edge, see Claim.
- Open: none filed. Optional follow-up: `in` over a holder record's carrier field.
- Next: reviewer runs §9 (train or solo); the Lean-backed translate test takes ~30 s.
