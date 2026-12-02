---
id: T-P6-18
title: "The ES global functions `parseInt`, `parseFloat`, `isNaN`, `isFinite` and the primitive conversion calls `String(x)`, `Number(x)`, `Boolean(x)` get built-in catalogue rows (TSL-E213 \"names an ambient declaration\" today)"
phase: P6
lane: front
status: in-progress
owner: wf36-impl-T-P6-18
claimed_at: 2026-12-02T16:31:46Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/globals.ts"
  - "packages/tsir/src/builtins/es/index.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/es-global-functions.test.ts"
  - "packages/front/test/fixtures/es-global-functions/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/fixtures/es-global-functions/**"
  - "packages/translate/test/facade.test.ts"
  - "lean/TsLean/**"
  - "scripts/grids/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/ref.ts"
  - "packages/front/test/support/lib-members.ts"
  - "packages/front/test/builtins-lib.test.ts"
  - "lean/TsLean.lean"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-005, ADR-EL-008, ADR-EL-009]
evidence: []
ccr: CCR-EL-280
---

# T-P6-18 — The ES global functions and the primitive conversion calls get built-in catalogue rows

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E213` *callee parseInt names an ambient declaration* (census rank 21: 2 declarations, compare-versions 1, zod 1), on the path to `compareSegments`/`compareVersions`.
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A call of the global functions `parseInt(s, radix?)`, `parseFloat(s)`, `isNaN(x)`, `isFinite(x)` (ECMA-262 §19.2) on a `string`/`number` argument, and of `String(x)`, `Number(x)`, `Boolean(x)` (§22.1.1.1, §21.1.1.1, §20.3.1.1) on a primitive argument, resolves to a catalogue row of the ES built-in catalogue and translates to a `TsLean` function with a Node-checked grid, instead of being refused as an ambient declaration.

## Why

The catalogue (`packages/tsir/src/builtins/es/`) lists the members of the built-in owners (`Number.parseInt` is a static row of `number.ts`), but no area lists the **global** function bindings, so the front end resolves `parseInt` to the ambient `.d.ts` declaration and refuses it (`TSL-E213`). These are the standard way JavaScript code converts between strings and numbers.

Evidence (`ts-lean extract --project <lib>/tsconfig.ts-lean.json --json`, spans in the library):

- `compare-versions@497a7e0` `v:src/utils.ts#tryParse` (L26): `TSL-E213` callee parseInt names an ambient declaration (a .d.ts value the host provides); the same function calls `isNaN(n)` next. `tryParse` is called by `compareStrings`, which `compareSegments` and `compareVersions` call.
- `compare-versions@497a7e0` `v:src/utils.ts#forceType` calls `String(a)`: a probe (`(n: number) => String(n)`, scratch copy under `.tmp/`) is refused `TSL-E213` callee String names an ambient declaration.
- `zod@ca42965` `v:src/types.ts#floatSafeRemainder` (L1253): `TSL-E213` callee parseInt; `ZodString#_parse` and the other coercing parsers call `String(input.data)` / `Number(…)`.

## Read first

- `packages/tsir/src/builtins/es/number.ts` (the `Number.parseInt`/`isNaN` static rows, `opaque` today) and `catalogue.ts` (`registerArea`, placements)
- `packages/front/src/lower/expr.ts` (where an ambient callee is refused, the message "names an ambient declaration")
- `lean/TsLean/Num.lean` (`JsNum` carries `nan` and the infinities; `JsNum.isNaN`), `lean/TsLean/String.lean` (the `String()` conversion row of `JsNum`)
- [T-P2-26](../../P2-translator/tasks/T-P2-26-number-predicates-interpreted.md) (interprets `Number.isNaN`/`isFinite`/`isInteger` through the library: the global `isNaN`/`isFinite` differ, they run ToNumber first)
- [ADR-EL-008](../../../../spec/decisions/008-jsnum-checked-safe-integers.md), [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer

## Deliverables

- a new catalogue area `packages/tsir/src/builtins/es/globals.ts` (one import line appended to `es/index.ts`, PROTOCOL §8 append-only) with the seven rows and their facts
- Lean definitions: `parseInt` (StringToNumber prefix grammar, radix 2–36 or absent, `nan` on no digits; a fractional or unsafe result follows ADR-EL-008), `parseFloat` (or a stated refusal if the decimal model cannot carry it), global `isNaN`/`isFinite` (ToNumber then the `JsNum` predicate), `String`/`Number`/`Boolean` on primitives
- a Node grid (`scripts/grids/<area>.mjs`, append-only) over adversarial strings (leading whitespace, signs, `0x`, trailing junk, empty, non-BMP, `"Infinity"`), and tests
- the regenerated census

## Instructions

1. Add the area with `owner: "globalThis"` (or the catalogue's existing spelling for global bindings, if one exists) and the seven names; resolve a call whose callee symbol is the lib's global declaration to its row (by declaration origin, ADR-EL-005, never by the identifier text).
2. Model each on primitive arguments only: `String(o)`/`Number(o)` on an object runs user `toString`/`valueOf` and stays refused, located (T-P0-41 relies on that refusal for throw paths).
3. Write the Lean functions and the grid; the grid's expected values come from Node.
4. Re-measure compare-versions and zod and list in the handoff the next refusal of `tryParse`, `forceType` and `floatSafeRemainder` (expected: `TSL-E103` `string | number`, T-P6-08).

## Acceptance criteria

- [x] the seven calls extract and translate on primitive arguments; an object argument stays refused — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] the Node grid agrees — `node scripts/gen-lean-grids.mjs --check` (or the grid's own command) → exit 0, and `lake build` of the grid module passes
- [x] `v:src/utils.ts#tryParse` (compare-versions) and `v:src/types.ts#floatSafeRemainder` (zod) no longer carry `TSL-E213` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/<lib>/tsconfig.ts-lean.json --json --out .tmp/t18` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Global `isNaN("abc")` is `true` (ToNumber first); `Number.isNaN("abc")` is `false`. Do not route one to the other.
- `parseInt("0x1f")` is 31, `parseInt("1e3")` is 1, `parseInt("")` is NaN, `parseInt("  12abc")` is 12; leading/trailing whitespace is the ECMA-262 WhiteSpace + LineTerminator set, not ASCII only.
- A result outside the safe-integer range is a model failure under ADR-EL-008, never a silent rounding.

## Out of scope

- `Number.parseInt`/`Number.isNaN` as interpreted calls (T-P2-26), `encodeURI*`/`decodeURI*`, `eval`
- `RegExp(…)` called without `new` (TSL-E213, T-P6-07 out of scope)
- `Intl` (TSL-E213 in luxon; host-locale dependent)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/src/**` → `packages/translate/src/facade.ts`; `packages/front/test/**` → `packages/front/test/es-global-functions.test.ts`, `packages/front/test/fixtures/es-global-functions/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/es-global-functions.test.ts`, `packages/translate/test/fixtures/es-global-functions/**`, `packages/translate/test/facade.test.ts`

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).

### 2026-12-02T00:00Z · wf36-impl-T-P6-18 · in-progress (plan amendment, PROTOCOL §6.3 and §8)
- touches widened: `packages/tsir/src/builtins/forms.ts` (the seven calls need `FormId`s: `FORM_IDS` and the forms live there, and `FACADE` is keyed by them), `packages/tsir/src/builtins/ref.ts` (the one speller of the `es/globalThis#<name>` origin, beside `constructorOriginName`), `packages/front/test/support/lib-members.ts` and `packages/front/test/builtins-lib.test.ts` (the lib reader reads interfaces only; a `globalThis` owner must be read from the `declare function` / callable `declare var` bindings of the ES lib, or the "no member the lib does not declare" test fails), `lean/TsLean.lean` (append-only import of the new `TsLean.Global` module), `spec/components/006-jsnum-semantics.md` (§7 lists `Number(string)`, `parseInt`, `parseFloat` as refused; check-step 83 requires every `FormId` to be named in §4) and `spec/README.md` (the CCR register).
- ccr reserved: CCR-EL-280 (the 006 §4/§5/§7 and 008 `TSL-E219` changes are normative). No in-flight task touches any added path (§3.4 checked against every claimed / in-progress / review task).

### 2026-12-02T18:35Z · wf36-impl-T-P6-18 · in-progress → review
- Did: new catalogue area `packages/tsir/src/builtins/es/globals.ts` (owner `globalThis`: the seven rows with forms and facts {result value, retainsArgs false, throws never}; the other ES global bindings classified without forms), appended to `es/index.ts`; `FORM_IDS` + forms + `conversionKind` in `forms.ts`; `GLOBAL_OWNER` / `globalOriginName` in `ref.ts`; front `expr.ts` resolves a bare global callee by symbol (ADR-EL-005, `esGlobalName` shared with the constructor origin) to its row only when the row has forms; `String(o)`/`Number(o)` of a non-primitive, or of a union of primitive members, is `TSL-E219` at the argument; any other global call no form accepts is `TSL-E214`; `FACADE` rows (parseInt/parseFloat onto `TsLean.Global`, isNaN/isFinite onto the `JsNum` predicates, the conversions by argument kind, another kind a TSL-E500 translator refusal); `lean/TsLean/Global.lean` (exact decimal parse, fails rather than rounds: ADR-EL-008); grid `scripts/grids/globals.mjs` → `lean/TsLean/Tests/GridGlobals.lean` (1767 guards); lib reader reads `declare function` / callable `declare var` as `globalThis` statics; spec 006 1.3 (§4, §5, §7), 008 1.64 (E214/E219), README 1.280 (CCR-EL-280); mutation-catalogue golden and generality census regenerated.
- Acceptance: `npx vitest run packages/front/test/es-global-functions.test.ts` exit 0 (4 tests); `node scripts/gen-lean-grids.mjs --check` exit 0, `lake env lean lean/TsLean/Tests/GridGlobals.lean` 0 errors (also built in pnpm check); `ts-lean extract` compare-versions: `tryParse` extracted, `forceType` TSL-E219, `compareStrings` TSL-E230, `compareSegments` TSL-E103, `compareVersions` TSL-E313; zod: `floatSafeRemainder` TSL-E246 (noUncheckedIndexedAccess index read `split(".")[1]`, L1250), no TSL-E213; `node scripts/tsl-census.mjs --corpus generality` then `--check` exit 0; `pnpm check` deferred to §9 step 5.
- Census (declarations, std-semver / tempo / zod): TSL-C3 4.40 % (28/636) → 4.72 % (30/636); tempo extracted 6 → 8; control compare-versions 1 → 2 extracted (`tryParse`). Groups: TSL-E213 "callee Number names an ambient declaration" 2 (2/0/0) → gone; "callee String names an ambient declaration" 2 (0/2/0) → gone; "callee isNaN names an ambient declaration" 1 (1/0/0) → gone; code TSL-E213 47 (4/2/41) → 43 (2/0/41); TSL-E205 10 (6/3/1) → 12 (8/3/1) ("new TypeError" 1 → 2, "new Error" now listed at 1: declarations unmasked by the removed E213); "identifier Boolean names an ambient declaration" 1 → 2 (std-semver, a bare `Boolean` used as a value, e.g. `.filter(Boolean)`: not a call, stays E213). The parseInt group (rank 21 when filed) was already absent from main's committed census.
- Tree: deefa0b304f2baa6b8450622d55a93ae7e56bdae (code tree at eb83a236); base main feecd8a7.
- Baseline-only: no. One full `pnpm check` (exception (a), `scripts/grids/**`), load ≤24 at start: failed on 5 tests: 3 known `evaluate-decision.differential` baseline; `packages/front/test/scale-sweep.test.ts` (20 s budget) passed alone (32/32, load 59/55); `tests/check-builtin-ids.test.ts` rule (b) T-P2-26: mine, the new 006 §4 paragraph re-named `Number.isNaN` in backticks so the probe that unnames it no longer failed; fixed (eb83a236), file re-run 32/32, step 83 ok. No second full check (the fix is one spec sentence; its test file and step pass).
- Probes: 41 mutations, 41 killed (2 survivors on the first pass, killed after adding tests/grid rows). Front/tsir: forms-length guard → es-global-functions "object argument…"; drop esGlobalFunctionOrigin → "extracts every call…"; drop E219 refusal → "object argument…"; union E219 off → `showEither` row (added); E214 off → "object argument…"; Number dropped from the E219 check → "object argument…"; parseInt string check, radix check, parseFloat, isNaN (any kind), isFinite, conversion accept-all, bool kind, stringCarried → "a form accepts exactly…"; PRIMITIVE facts → "each of the seven rows…"; global-name `isEsGlobalAt` → lower-expr T-P0-54 (d). Translate: String ofNum non-monadic, radix dropped, kind refusal off → translate es-global-functions. Lib reader: callable filter → builtins-lib "a catalogue row for every member"; `declare function` read dropped → "no member the lib does not declare". Lean (grid): ofDecimal 2^1076/2^1074/frac/rem=0 (added "12.0", "12.50e1")/overflow/-330/400/unsafe (added "9007199254740993.5"); parseInt radix 16/0 prefix, radix range, bound 2^1025 (added 2·10^308, justified on the JS side: Node Infinity in [2^1024, 2^1025)); nonDecimalAll tail (added "0x1fz", "0b102"); 0O (added "0O17"); exponent with no digit; splitSign `+`; trimStart; toBool (num, str); empty Number.
- Regenerated artifacts: changed: generality census (above); `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` (new rows; byte-stable on re-run); `lean/TsLean/Tests/GridGlobals.lean` (new). TSIR goldens / corpus digest: unchanged (the full check passed them).
- Flakes: `packages/front/test/scale-sweep.test.ts` (10,000-interface 20 s budget) failed in the full check, passed alone, load 59.13/55.29.
- Evidence: commits on tsl/T-P6-18-es-global-functions up to the status commit; `.reports/tsl/census/generality/report.md`.
- Deviations: 1. CCR-EL-280 and touches widened (plan commit feecd8a7): FormIds need spec 006 §4, the lib reader needed global bindings. 2. touches += `packages/front/test/primitive-unions.test.ts`, `packages/translate/test/primitive-unions.test.ts` (§6.3, on the branch): both pinned `forceType` (`String(a)` of `string | number`) at TSL-E213; it is now TSL-E219 like its implicit ToString (T-P6-08's own code for a kind the type does not fix), not E214. 3. A global call no form accepts is TSL-E214 at the call (not an extCall: module externals resolve origins by `resolveOrigin` and threw TSL-E241). 4. Global `isNaN`/`isFinite` emit the `JsNum` predicates (ToNumber is the identity on the lib's `number` parameter); a string argument has no form. 5. `parseFloat` / `Number(s)` fail `unsupported` where RoundMVResult's latitude could land on an integer or zero, and `parseInt` fails `unsafeNumber` in [2^1024, 2^1025): grid overrides justified on the JS side. 6. The FACADE helper is `primitiveConversionRow` (the conversion-point guard reserves `conversion(`). 7. `vitest.config.ts` SPAWNING_TESTS gains the translate test (membership-only).
- Open: `packages/translate/src/model-run.ts` (outside touches) has no cases for the seven forms (like `Number.isNaN` before): constant evaluation falls through to `undefined`, so a module constant built from them is emitted as a computation, never a wrong value. Next refusals: forceType TSL-E219 (union `string | number` conversion, T-P6-08 territory), compareStrings TSL-E230 (destructuring), compareSegments TSL-E103, compareVersions TSL-E313, floatSafeRemainder TSL-E246.
- Next: reviewer: one full `pnpm check` (§9 step 5); the 3 evaluate-decision failures are baseline.


### 2026-12-02T18:48Z · wf36-rev-T-P6-18 · review → in-progress (changes requested)
- Reviewed at 3e96e87e (base main feecd8a7). §9 step 1: tracker diff empty; diff inside touches (plus the SPAWNING_TESTS-only hunk); deviations 1–7 accepted on reproduced evidence (the E219/E214 split, the conservative `unsupported`/`unsafeNumber` bands and their JS-side grid justifications are sound against ECMA-262 RoundMVResult and §19.2.5 step 16). Solo exception: the diff touches `scripts/grids/**` (§7 exception (a)), so the reviewer would run the full gate and merge solo; not reached (bounce at step 3).
- Acceptance re-run (clean worktree): `npx vitest run packages/front/test/es-global-functions.test.ts packages/translate/test/es-global-functions.test.ts` exit 0 (7 tests); `node scripts/gen-lean-grids.mjs --check` exit 0 (GridGlobals 1767 guards up to date); `lake build TsLean.Global TsLean.Tests.GridGlobals` ok; `ts-lean extract` compare-versions: `tryParse` extracted, `forceType` TSL-E219, `compareStrings` TSL-E230, `compareSegments` TSL-E103, `compareVersions` TSL-E313, 0 E213 declarations; zod: `floatSafeRemainder` TSL-E246; `node scripts/tsl-census.mjs --corpus generality` byte-identical, `--check` exit 0.
- Cheap gates: `pnpm typecheck:packages` ok, `node scripts/check-front-hygiene.mjs` ok, `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings only, by design), spec registries/links/ccr ok (276 cited), `node scripts/check-lean-axioms.mjs TsLean` clean.
- Reviewer mutations (independent), all killed: Lean (GridGlobals build) frac margin 2^52→2^54; subnormal bound 2^1074→2^1075; no `0x` strip at radix 16; `Number(s)` trimStart instead of trim; `digitIn` without upper case; `parseFloat` `Infinity` exact instead of prefix; parseInt infinity bound 2^1025→2^1024; `JsNum.toBool nan` true. TS: FACADE isFinite→isNaN (translate real-Lean test); isFinite form accepts any primitive (front "a form accepts exactly…"); `Number(b)` → `JsNum.toBool` (translate); E219 check for `String` only (front "object argument…"). Test mutation: translate test's `num()` frac→nan fails the real-Lean test.
- Interface probe (`.tmp/rev18-probe`, extract + translate + real Lean): `parseInt(s, r + 1)`, `String(x: 1 | 2)`, `Number(s: "a" | "b")`, `isNaN(parseFloat(s))`, `Boolean(n * 2)`, `String(Number(s.trim()))`, `Number(!b) + 1`, `parseInt(s, 16.5)`, `isFinite(Number(s))`: 94 guards agree with Node; `globalThis.parseInt(s)` stays TSL-E213, `String(x: bigint)` TSL-E214.
- Findings (must fix before re-review):
  - [ ] **A module constant built from `parseInt` / `parseFloat` / `Number(s)` is emitted, and the whole module then fails to elaborate.** Probe: `export const K: number = parseInt("42")` → `ts-lean translate` reports "12 declarations translated, 0 refused" and emits `def K := (Option.get (… TsLean.JsNum.parseInt (…"42") none …).run.bind …) _root_.rfl)`; `lake env lean` fails: "exponent 1025 exceeds the threshold 256, exponentiation operation was not evaluated" then "maximum recursion depth has been reached" (same for `Number("42")`: exponent 1024, and `parseFloat("1.5")`: exponent 1024/1076). Every dependent (`p12(): number { return K }`) breaks with it. This is exactly the failure T-OUT-17 removed (model-run.ts doc: a constant Lean's `rfl` cannot finish "made the WHOLE module fail to elaborate, where every other uncoverable constant is a located refusal"). Cause: (1) `checkConstant` (packages/translate/src/model-run.ts `libCall`) has no case for the seven `globalThis.*` forms and its switch has no default, so it returns `undefined` and the verdict is `completes` instead of `undecided`; (2) `lean/TsLean/Global.lean` writes its fixed bounds as `2 ^ 1024`, `2 ^ 1025`, `2 ^ 1074`, `2 ^ 1076`, which Lean's elaborator refuses to reduce (threshold 256), so no `rfl`/`decide` over these functions can ever succeed, also a trap for the T-P6-03a proofs over `tryParse`. The "Open" note's "emitted as a computation, never a wrong value" is not what happens: the output does not elaborate.
    Fix (recommended): (a) write those bounds as `Nat` numerals (`def overflowBound : Nat := 179769…137216`, likewise 2^1025, 2^1074, 2^1076; reviewer probe: with numerals, `def A := Option.get (… parseInt "42" …) rfl`, `Number("42")` and `parseFloat("1.5")` elaborate); (b) amend touches (§6.3) with `packages/translate/src/model-run.ts` and give its `libCall` the seven forms: the pure ones (`isNaN`, `isFinite`, `Boolean`, `Number(b)`/`Number(n)`, `String(b)`/`String(s)`, `String(n)` by the existing ToString row) evaluated, and `parseInt`/`parseFloat`/`Number(s)` either evaluated by the same rows with `fails`/`undecided` wherever Lean would compute a power past the threshold (`10 ^ exp` with `|exp| > 256`), or `undecided` (a located TSL-E502); preferably also a `default:` that throws `Undecided` so a future form cannot fall through to `completes`; (c) a test with real Lean: `const K = parseInt("42")`, `Number("42")`, `parseFloat("1.5")`, `String(7)`, `Boolean(0)` either elaborate to the Node value or are refused TSL-E502 located at the constant, never an unelaborable module (the `constant-initialiser-17.test.ts` pattern).
- Not run (bounce before §9 step 5): the full `pnpm check`, the whole package suites. baseline-only: n/a.

### 2026-12-02T20:40Z · wf36-impl-T-P6-18 · in-progress → review (review findings fixed)
- Did: (a) `lean/TsLean/Global.lean`: the four fixed bounds are `Nat` numerals (`overflowBound` = 2^1024, new `pow2_1025`, `pow2_1074`, `pow2_1076`), each proved equal to its power by `decide +kernel` (`overflowBound_eq` … `pow2_1076_eq`, no axioms). (b) `packages/translate/src/model-run.ts` (touches += , §6.3): `libCall` evaluates the seven `globalThis.*` forms by mirroring `Global.lean` definition by definition (`parseIntM`, `parseFloatM`, `stringToNumberM`, `ofDecimalM`, `ofIntegralM`; `isNaN`/`isFinite`/`Boolean`/`Number`/`String` by kind), plus the three `Number.isInteger`/`isFinite`/`isNaN` rows that also had none, and a `default:` that throws `Undecided` ("the library call `<form>` (no reference row)"). Two Lean limits measured and modelled as `fails` (TSL-E502 at the constant): a power `10^k` with `k > 256` (Lean only warns "exceeds the threshold 256" and unfolds `Nat.pow` structurally, which `2 ^ 1024` exhausts; `10^257` and `10^399` still finish at the top level, so this is a margin); and the per-code-unit scan (measured at the top level: `parseInt` of 80 digits, `Number` of 80, `parseFloat` of 100 and 200 leading blanks reach `maximum recursion depth`; 60 / 60 / 80 / 100 finish), charged `ELEMENT_COST` per code unit of the argument. (c) `packages/translate/test/es-global-functions.test.ts` "module constants from the global functions…" over the new fixture `fixtures/es-global-functions/constants/` (56 constants, a dependent function): every emitted constant elaborates in real Lean with a `#guard` of Node's value and the module elaborates whole; the run's value equals Node's for every emitted constant; the 10 run refusals are exactly `fracRadix, numUnsafe, floatPast256, floatHuge, floatUnsafe, showFrac, midDigits, longDigits, longFloat, longBlank`, all TSL-E502; the control (reference run off) fails in Lean on each of them except the two margins `floatPast256` (10^257) and `midDigits` (40 digits), and on none of the emitted ones; a form with no row is `undecided`. `parseInt("42")`, `Number("42")`, `parseFloat("1.5")`, `String(7)`, `Boolean(0)` all elaborate to the Node value.
- Touches widened (§6.3, on the branch): `packages/translate/src/model-run.ts` (fix (b)); `packages/translate/test/mutation-model-run-library.test.ts` (T-P2-71 pinned the fall-through `lib("Array.unknownForm") → "9 undefined"`, the very `completes` the default removes; now "undecided: … (no reference row)"). No claimed / in-progress / review task touches either path (checked: T-P2-72..77 Stryker globs, T-P2-77, T-FLOW-32).
- Commands / results: `npx vitest run packages/translate/test/es-global-functions.test.ts` exit 0 (4 tests); `npx vitest run packages/translate` 1 failure (the T-P2-71 pin above) then fixed, `npx vitest run packages/translate/test/mutation-model-run-library.test.ts` 160/160; other 118 files 2065 tests passed; `npx vitest run packages/front` 118 files / 7579 passed; `npx vitest run packages/tsir` 31 files / 1918 passed; `pnpm typecheck:packages` ok; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings only); `node scripts/gen-lean-grids.mjs --check` exit 0; `lake build TsLean TsLean.Tests.GridGlobals` ok; `node scripts/check-lean-axioms.mjs TsLean` clean; `node scripts/tsl-census.mjs --corpus generality --check` exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs: each exit 0 (corpus Lean unchanged: no corpus constant changed verdict, so the digest is unchanged). `pnpm check`: deferred to §9 step 5 (no implementer full run: the fix diff touches none of §7 (a)/(b)).
- Mutations (28, all killed; script `mutate-fix.py` in my scratch dir): default → `return undefined` → constants test (unknown form) and mutation-model-run-library; pow threshold off → refused list (floatPast256); depth charge off for parseInt / parseFloat / Number(s) → refused list + control (longDigits / longFloat / longBlank fail in Lean); isNaN reads `int`; isFinite int only (added `fracFinite`); Boolean(n) inverted / true on NaN; Boolean(s) inverted; String(b) / Number(b) swapped; frac radix accepted; radix 37 accepted; `0x` not stripped; nonDecimal tail ignored; frac margin inverted; underflow → frac; overflow → NaN; empty `Number` → 1; `Number` Infinity off; isInteger inverted; safe bound doubled; exponent sign ignored; digitIn without upper case; parseInt sign ignored → each by the constants test (refused list, Lean guard, or run value vs Node); Lean: `overflowBound := 2 ^ 1024` → constants test (module does not elaborate); `pow2_1076` numeral off → `lake build TsLean` (kernel, `pow2_1076_eq`).
- Tree: code at the commit carrying this entry; base main feecd8a7.
- Baseline-only: n/a (no full run by the implementer).
- Open (fixed): the previous entry's Open note on model-run.ts was wrong (the output did not elaborate); superseded by this entry.
- Next: reviewer: §9 (full `pnpm check`, solo: the branch touches `scripts/grids/**`).

### 2026-12-02T20:45Z · wf36-rev-T-P6-18 · review → in-progress (changes requested, second review)
- Reviewed at 0d2b4eda (base main feecd8a7, main unchanged). §9 step 1: tracker diff empty; diff inside touches (+ the SPAWNING_TESTS-only hunk); the two §6.3 widenings (`model-run.ts`, `mutation-model-run-library.test.ts`) overlap no claimed / in-progress / review task (checked T-P2-72/74/75/76/77, T-FLOW-32 touches). Previous findings (a) numeral bounds with kernel `decide` proofs, (b) `libCall` rows + `default: Undecided`, (c) real-Lean constants test: all present. Deviations 1–4 accepted: every `FormId` (50) has a `libCall` case, so the default only guards future forms; the 10^k > 256 and per-unit depth charges are conservative margins; the `2^1025`/`2^1074`/`2^1076` branches of `ofDecimalM` are unreachable in the run (any `d = 10^k` that large already fails `leanPow10`), which is fine.
- Acceptance re-run: `npx vitest run packages/front/test/es-global-functions.test.ts packages/translate/test/es-global-functions.test.ts packages/translate/test/mutation-model-run-library.test.ts` exit 0 (168 tests); `node scripts/gen-lean-grids.mjs --check` exit 0 (GridGlobals 1767 guards); `lake build TsLean TsLean.Tests.GridGlobals` ok; `node scripts/check-lean-axioms.mjs TsLean` clean; `ts-lean extract` compare-versions: `tryParse` extracted, `forceType` E219, `compareStrings` E230, `compareSegments` E103, `compareVersions` E313, no E213; zod: `floatSafeRemainder` E246; `node scripts/tsl-census.mjs --corpus generality` byte-identical, `--check` exit 0.
- Cheap gates: `pnpm typecheck:packages` ok; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings only); spec registries/links/ccr ok. Also `npx vitest run packages/translate` 119 files / 2066 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` ok.
- Interface probe (throwaway fixture, 40 constants, real Lean with a `#guard` of Node's value each, deleted): `Number("Infinityx")`, `Number("1e")`, `"1e+"`, `".5"`, `"5."`, `"."`, `"+"`, `"-0"`, `"0x"`, `" 12 "`, `"1_000"`, `"-0x10"`, `"+Infinity"`, `"infinity"`, `"0b"`, `"00x1"`; `parseFloat("1e")`, `"-.5e-1x"`, `"+Infinityx"`, `"﻿3"`, `"0x10"`; `parseInt("-0")`, `("0x",16)`, `("0x10",8)`, `("12",4294967306)`, `("z",1)`, `("　 7")`, 2^53-1 (emitted), 2^53 (E502 unsafeNumber); `String(parseInt("-12"))`, `Boolean(Number("-0"))`, `Number(String(42)+"1")`: the run's value equals Node on all 39 emitted constants and the module elaborates with every guard. The implementation is correct on these inputs.
- Reviewer mutations of `model-run.ts` (independent; killing test = `packages/translate/test/es-global-functions.test.ts`):
  - killed: `leanPow10` `>` → `>=`; `Boolean(frac)` false; `nonDecimalAll` accepts trailing junk; `String(true/false)` swapped; `ofDecimalM` `rem === 0` path skipped.
  - equivalent: `toInt32` signed wrap dropped (an unsigned radix ≥ 2^31 and its signed value are both outside 2–36: NaN either way); `ofDecimalM` underflow bound 2^1076 → 2^1074 (unreachable, above).
  - **SURVIVED (not equivalent)**: M1 `stringToNumberM` drops the exact-length test on `Infinity` (`Number("Infinityx")` → +∞ instead of NaN); M2 `decimalPrefix` consumes an `e` with no exponent digit (`Number("1e")` → 1 instead of NaN); M6 `parseFloatM` without `trimStart` (`parseFloat(" 1")` → NaN); M7 `parseIntM` strips `0x` only at radix 0 (`parseInt("0x10", 16)` → 0 instead of 16); M12 global `isNaN` → `k !== "int"` (true on a fraction or an infinity). M1, M2, M6 and M7 are killed by my throwaway probe; M12 by nothing.
- Findings (must fix before re-review):
  - [ ] **The model run's copy of `Global.lean` (`parseIntM`, `parseFloatM`, `stringToNumberM`, `decimalPrefix`, `nonDecimalAll`, and the global `isNaN`/`isFinite` rows) is pinned only by the 56 fixture constants: 5 non-equivalent mutations survive (M1, M2, M6, M7, M12 above).** The run's value decides later verdicts (a radix, a `?:` test, an arithmetic result that turns unsafe), so a drift between the mirror and `Global.lean` can bring back a `completes` verdict for a constant whose `rfl` Lean cannot finish, the failure this review round fixed. Fix (recommended): a pure vitest test (no Lean) that evaluates every global form through the model run over the inputs of `scripts/grids/globals.mjs` (the same adversarial strings and radices the Lean grid already checks against Node) and asserts the run's `show` equals Node's value, or a model failure exactly where the grid records one (`unsupported` / `unsafeNumber` / `nonIntegral`). `packages/translate/test/mutation-model-run-library.test.ts`'s `lib(form, receiver, ...args)` helper already drives `libCall` this way. Include at least `isNaN`/`isFinite` of a fraction and of ±∞, `Number("Infinityx")`, `Number("1e")`, `parseFloat(" 1")` and `parseInt("0x10", 16)`; then re-run M1, M2, M6, M7 and M12 and record the killing test.
- Not run (bounce before §9 step 5): the full `pnpm check` (solo at approval: the branch touches `scripts/grids/**`, §7 exception (a)), the front/tsir suites, steps 71–73/75/76. baseline-only: n/a.
