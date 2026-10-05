---
id: T-BLT-07
title: "The translator and SMT emit by form: FACADE replaces the library tables"
phase: BLT
lane: translate
status: in-progress
owner: implementer-T-BLT-07
claimed_at: 2026-10-05T18:42Z
size: M
priority: normal
depends_on: [T-BLT-06, T-FLOW-06, T-CHK-06, T-FLOW-09, T-FLOW-14, T-P2-55, T-PS-17, T-CHK-21]
human_gate: null
touches:
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/libcall-rows.test.ts"
  - "packages/translate/test/libconst-rows.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "spec/components/014-jsarray-semantics.md"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/front/test/string-literal-receiver.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
  - "packages/tsir/src/builtins/es/constants.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/fixtures/string-literal-receiver/**"
  - "vitest.config.ts"
kpis: []
adrs: [ADR-EL-004]
evidence: []
ccr: CCR-EL-209
decision: [D-03, D-10]
findings: [C03.1, C03.2, C03.6]
fulfils: []
relates: [T-P2-53]
---

# T-BLT-07 — The translator and SMT emit by form: FACADE replaces the library tables

## Goal
`packages/translate/src/facade.ts` defines `FACADE: { readonly [F in FormId]: FacadeRow }`, complete by type. The translator's `libCall` case becomes a lookup, `FACADE[form].emit(call)`, where `form` is the form TSIR recorded.

These are deleted:
- the translator tables `LIB_CALL_TABLE`, `SET_HAS_MODELS`, `INDEX_CALLBACK_ROWS`, `LIB_CALL_MODELS`, `LIB_CALL_FACADE_NAMES`, `DEFAULT_SORT_ROWS` and `LIB_CONST_VALUES`;
- `libRow`, and the six per-model reshaping branches;
- the front's derived `LIB_CONSTS`.

Constants come from the catalogue, and SMT's `ROUNDING` is keyed by `FormId`. `libcall-rows.test.ts` is deleted, because registry/row agreement is structural now.

The Lean corpus is byte-identical, and the Node-vs-Lean e2e suites (`array-index-callbacks`, `array-sort`, `set-has`, …) pass unchanged.

The form is read through `libCallForm(expr, types)` (T-BLT-06), which returns the recorded `form`. T-BLT-08 makes the TSIR field required and deletes the accessor's fallback.

## Why
- **C03.6.** The translator re-derives the front's call-shape decision (`libRow`, `translate/src/expr.ts:195-212`) and special-cases six models' argument layouts inside `emitExpr` (`:711-751`). Argument order is checked only end to end.
- **C03.1.** Tables 20–26 sit in two packages.
- **C03.2.** Literal id compares are idiom 10.

With `form` recorded in TSIR (T-BLT-06), the translator's only library knowledge becomes "which Lean term does this form emit". It sits in one table keyed by a closed union, so a missing row is a **compile error**, not a vitest failure.

## Findings addressed
- **C03.1 (part):** tables 20–26 (translator and SMT) are deleted. Together with T-BLT-02, T-BLT-03 and T-BLT-05, this leaves only table 19, which T-FLOW-11 deletes.
- **C03.2 (part):** idiom 10 (literal-id compares in `translate/src/expr.ts:718-744`) and SMT's literal ids are gone. Only `builtins/ref.ts` knows the id grammar; T-BLT-09 gates it.
- **C03.6 (translator half):** the translator and SMT read the recorded decision instead of re-deriving it in `libRow`. `libCallForm(expr)` returns `expr.form`, which every produced or decoded node carries since T-BLT-06. The type-level tightening (the field becomes required and the fallback is deleted) is T-BLT-08's.

## Decision
- **D-03 §8:**
  - "`packages/translate/src/facade.ts` defines `FACADE: { readonly [F in FormId]: FacadeRow }`. The type system checks it is complete. Each row holds the Lean names it may emit and an `emit(call)` returning fn, monadic flag and argument layout. The facade choice by element key kind (number-keyed `hasM`/`ofValuesM`/`ofEntriesM`, `sortDefaultStr` vs `sortDefault`) is Lean representation and stays here."
  - "Tables 20–25 and `libRow` are deleted, along with the six emission branches … the constants come from the catalogue."
  - "`smt/src/encode.ts` keys `ROUNDING` by `FormId`."
- **D-03 "Consequences", BLT-06 → this task (D-10 §12):**
  - the Lean probe of `FACADE` names moves to `translate/test/facade.test.ts`, with per-form emission unit tests (no Lean);
  - `libcall-rows.test.ts` is deleted;
  - the corpus is byte-identical.
- **D-10 §6 orders:**
  - the translator column is … CHK-06 → **BLT-07** → FLOW-06 → BLT-08 → OUT-03;
  - `smt/src/encode.ts` is T-PS-17 → VAL-04 → FLOW-09 → **BLT-07** → RUN-05.
- **T-BLT-06's typing note.** The TS field stays optional in this task, because `packages/front/test/ownership-exact.test.ts` builds `libCall` nodes by hand and is also touched by T-FLOW-06, which is not ordered before this task (D-01 V8). The tightening moves to T-BLT-08, which is ordered after both.

## Read first
- `packages/translate/src/expr.ts` on the merged base. T-OUT-01 turned `EmitContext` into `DeclarationScope`, and FLOW-05, VAL-05 and CHK-06 edited `emitExpr`. On 87316129:
  - the tables `:60-212`;
  - `setKey`;
  - the `libConst` case `:479-485`;
  - the `libCall` case `:711-751`;
  - the `undefined#value` special cases `:479` and `:1187`;
  - `LIB_CONST_VALUES` `:304-315`;
  - `numLit`.
- `packages/translate/test/libcall-rows.test.ts` (the Lean `#check` probe and its control, `:46-58`), `libconst-rows.test.ts`, and `recursive.test.ts:196-230` (the `known` set built from `LIB_CALL_MODELS`).
- `packages/smt/src/encode.ts:67-75` and `:1099-1110`.
- `lean/TsLean/Array.lean`, `Set.lean`, `Map.lean`, `Math.lean` and `String.lean`: the facade names every row emits.
- `packages/tsir/src/builtins/forms.ts` (`FormId`, `FORM_IDS`, `libCallForm`) and `schema.ts`'s `libCall` member (T-BLT-06).
- `spec/components/014-jsarray-semantics.md` §6.3, first paragraph ("a test checks the whole registry in both directions").

## Deliverables
- **`packages/translate/src/facade.ts`:**
  - `FacadeRow`, `FacadeCall`, `FACADE` (one entry per `FormId`) and `facadeNames()`.
  - Every argument-layout rule of the old branches, moved into its row's `emit`:
    - `split` (`none`/`some`);
    - `Math.max`/`min` (list);
    - `Set.new:array` (`List.map key`, and `ofValuesM` for number keys);
    - `Set.has` (key wrap, and `hasM` for numbers);
    - `slice` (explicit bounds, where an absent end is `TsLean.Array.length recv`);
    - `includes`/`indexOf` (leading `sameValueZeroNumM`/`strictNumM`);
    - `sort:default` (`sortDefaultStr`/`sortDefault` by element kind);
    - the receiver position.
  - The three constructor forms T-BLT-08 models (`Map.new:copy`, `Map.new:entries`, `Set.new:copy`) get a row whose `emit` refuses with `TSL-E500` "form not modelled yet (T-BLT-08)". The row is unreachable, because the TSIR validator admits no such form, but the table stays complete by type.
- **`packages/translate/src/expr.ts`:**
  - `libCall` case: `form = libCallForm(expr, resolver)`. `null` (a `pkg:` adapter model) is refused with `TSL-E500` as today; otherwise `FACADE[form].emit(...)` plus the existing binding logic.
  - `libConst` case: `builtinConstant(expr.model)`. `value === "undefined"` gives `undefinedDoc`, a number gives `numLit`, and unknown gives `TSL-E500`. The `:1187` `undefined#value` test reads `builtinConstant` as well.
  - Every deleted table goes. `setKey` moves into `facade.ts` if only rows use it.
- **`packages/smt/src/encode.ts`:** `ROUNDING: ReadonlyMap<FormId, RoundKind>` (`Math.floor`, `ceil`, `trunc`, `round`). The `libCall` case keys on `libCallForm(expr, …)`.
- **`packages/front/src/lower/expr.ts`:** delete the derived `LIB_CONSTS` export.
- **Tests:**
  - new: `packages/translate/test/facade.test.ts`;
  - deleted: `libcall-rows.test.ts`;
  - rewritten: `libconst-rows.test.ts` (iterates `builtinConstants()`) and `recursive.test.ts:228` ("every `libCall` of the corpus carries a form"; the `known` set is gone).
  - **T-BLT-06 review survivors (filed 2026-10-05 under PROTOCOL §6.5, four mutations that survived tsir, translate, smt, drt and front tests).** Add the tests and record each mutation as killed:
    - *Too few arguments.* An ES `libCall` with fewer arguments than its form's minimum is refused by `decodeTsirProgram` on a `tsir/0.3` document, and a `tsir/0.2` document whose call no form accepts fails naming the call (`form-migration.test.ts`); mutation: `< min - 1` for `< min`.
    - *`decodeTsirModule` `{ types }` context.* A module whose types alias into ANOTHER module's declarations derives the same form as the program-level decode only when the third argument is passed; a case that needs it (it fails without, passes with); mutation: drop `...extraTypes`.
    - *`declResolver` alias-following.* A `sort(cmp)` (or any form chosen by element type) whose receiver type is an alias that resolves to a declared record, in a probe plus, if one exists, a corpus call; mutation: `declResolver.resolve` stops following aliases must fail a test (it currently survives all five packages' suites). The probe lives in `builtins-forms.test.ts`/`form-migration.test.ts`; do not add a corpus module for it (that is T-BLT-18's pkg fixture only).
    - *`libCallThrows` on a form-less ES call.* With the TS field optional until T-BLT-08, a hand-built ES `libCall` with no `form` whose derivation fails returns `"unknown"` (not `null`); mutation: return `null`. T-BLT-08 makes the field required and deletes the accessor's fallback, so it converts this case to the type-level guarantee (delete the test there and say so); the other three tests stay, because migration still needs `deriveLibCallForm` and `declResolver`.
- **`spec/components/014-jsarray-semantics.md` §6.3 (CCR):** the first paragraph says the translator's facade table is keyed by the recorded form and complete by type. That replaces "a test checks the whole registry in both directions".

## Interface
```ts
// packages/translate/src/facade.ts
export interface FacadeCall {
  readonly form: FormId
  readonly receiver: string | null                  // rendered receiver argument (already bound)
  readonly args: readonly string[]                  // rendered arguments (already bound)
  readonly receiverType: TsirType | null
  readonly argTypes: readonly TsirType[]
  readonly resultType: TsirType
}
export interface FacadeRow {
  readonly names: readonly string[]                 // every TsLean name emit() may produce (probed in real Lean)
  readonly emit: (call: FacadeCall) => { readonly fn: string; readonly monadic: boolean; readonly args: readonly string[] } | TranslatorRefusal
}
export const FACADE: { readonly [F in FormId]: FacadeRow }
export function facadeNames(): readonly string[]     // sorted union of every row's names
```

## Instructions
1. **Claim.** Confirm T-BLT-06, T-CHK-06, T-FLOW-09, T-P2-55 and T-PS-17 are done. Re-read the merged `emitExpr`: T-OUT-01 changed the context type, and T-FLOW-05 added the conversion point.
   - Get a green baseline with `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.
   - If `.plan` T-P2-53 (`toSorted`) merged new rows, they must already be catalogue forms (T-BLT-01/T-BLT-03's rule), and they get `FACADE` rows here.
2. **`facade.ts`.** Port each `LIB_CALL_TABLE` row and each branch into `FACADE` entries, one form at a time, keeping the rendered text byte-identical.
   - Before deleting the old code, `print` a synthetic call and compare it with today's output in `facade.test.ts`.
   - Land this as two commits: one adds `facade.ts` and its unit tests, the second switches `emitExpr` and deletes the tables.
3. **Constants.**
   - Switch `libConst` to `builtinConstant`.
   - Rewrite `libconst-rows.test.ts` over `builtinConstants()`.
   - Delete `LIB_CONST_VALUES` and the front's derived `LIB_CONSTS`.
4. **SMT.** Key `ROUNDING` by form, then run `pnpm vitest run packages/smt`.
5. **Reading the form.** `emitExpr` and `encode.ts` call `libCallForm(expr, resolver)` (T-BLT-06), which returns the recorded `form`. Its derivation fallback exists only for hand-built test nodes, until T-BLT-08 deletes it. Never add a second derivation here.
6. **Delete `libcall-rows.test.ts`.** Its Lean probe and control move into `facade.test.ts`. Rewrite `recursive.test.ts`'s `known` check.
7. **Spec 014 §6.3.** Reserve a CCR at claim. Then run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
8. **Verify:**
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (byte-identical);
   - `pnpm vitest run packages/translate/test/array-index-callbacks.test.ts packages/translate/test/array-sort.test.ts packages/translate/test/set-has.test.ts packages/translate/test/facade.test.ts`;
   - `pnpm check`;
   - `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/translate/test/facade.test.ts`:
  - (a) per-form emission unit tests without Lean: each `FormId`'s `emit` on synthetic calls gives today's text, covering every layout rule of step 2 and the number/string key choices;
  - (b) the real-Lean probe: `#check @<name>` for every `facadeNames()` entry, plus the control that a non-existent name is rejected (both moved from `libcall-rows.test.ts:46-58`);
  - (c) a type-level assertion that `FACADE` has exactly the keys of `FORM_IDS`.
- **Deleted:**
  - `packages/translate/test/libcall-rows.test.ts`. Registry/rows agreement is now structural: status derives from forms, `FACADE` is keyed by the closed union, and the TSIR validator admits only row forms.
  - The `LIB_CALL_MODELS`-based `known` set in `recursive.test.ts`.
- **Rewritten:** `libconst-rows.test.ts` makes the same three assertions over `builtinConstants()`.
- **Kept unchanged (regression guards):**
  - the Node-vs-Lean e2e suites `array-index-callbacks`, `array-sort`, `set-has`, `frac-search` and `callback-recursion`;
  - the corpus check;
  - `packages/smt/test/precision.test.ts`.

## Optional widening deliverable: `String.split` on a string-literal-typed receiver

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report (`[claude-filer19]`). T-BLT-07 owns the string forms (`String.split` is the only string row today).

A receiver typed as a string literal (`s: "lit"`, or a `const` of literal type) lost the `String.split` libCall after T-BLT-03 and is lowered opaque: a conservative over-refusal, not a wrong translation. If the implementer widens it, the `String.split` form's accepts rule treats a string-literal type as `string` (one rule in the catalogue, in `packages/tsir/src/builtins/es/string.ts` / `forms.ts`; no lowering special case), with a front test that `s: "lit"` lowers to the libCall, a translate test that the emitted Lean agrees with Node, and a mutation proof. If not widened, the handoff records the decision and the case stays a pinned opaque test so a later widening is a conscious change. Either way the choice is recorded; it does not block the merge.


## Acceptance criteria
- [ ] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0.
- [ ] Completeness by type: temporarily deleting one `FACADE` entry makes `pnpm typecheck:packages` fail (shown once in the handoff).
- [ ] New and guard suites: `pnpm vitest run packages/translate/test/facade.test.ts packages/translate/test/libconst-rows.test.ts packages/translate/test/array-index-callbacks.test.ts packages/translate/test/array-sort.test.ts packages/translate/test/set-has.test.ts packages/translate/test/recursive.test.ts packages/smt` → pass.
- [ ] Deletion check: `test ! -e packages/translate/test/libcall-rows.test.ts` exits 0.
- [ ] Deletion check: `rg -n "LIB_CALL_TABLE|SET_HAS_MODELS|INDEX_CALLBACK_ROWS|LIB_CALL_MODELS|LIB_CALL_FACADE_NAMES|DEFAULT_SORT_ROWS|LIB_CONST_VALUES|LIB_CONSTS|libRow\b" packages/*/src packages/*/test` → no match.
- [ ] Deletion check: `rg -n '"lib:es/' packages/translate/src packages/smt/src` → no match.
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Byte identity.** The rendered text includes parenthesisation and the binding name (`bindMonadic(fn.split(".").pop(), …)`). Port `emit` to return exactly today's `fn` and argument strings, and keep the binding logic in `emitExpr`.
- **The number-keyed facade choice is Lean representation.** `hasM`, `ofValuesM` and `sortDefault` depend on the element kind, not on the form (D-03 §8). Keep that choice in the row's `emit`, which reads `receiverType`/`resultType`. Don't split forms by key kind: that would change TSIR.
- **`Set.new` and `Set.new:array`.** Today `Set.new:array` emits `(List.map key xs)`, or `[]` without an argument (`:724-727`). The `Set.new` form (no argument) must keep emitting `TsLean.JsSet.ofValues []` exactly; check a corpus declaration with `new Set()` before and after.
- **`pkg:` libCalls (Effect).** They have `form: null` and are refused with TSL-E500 as today. No Effect row enters `FACADE` (ADR-EL-016).
- **Shared files.** T-P2-55 must be done, since it owned `translate/src/expr.ts`. `smt/src/encode.ts` is shared with FLOW-09 (before) and RUN-05 (after); keep this task's change to `ROUNDING` and its one use.

## Out of scope
- Lowering method calls on an optional-chain receiver (`o?.a.map(f)`; refused TSL-E500 by T-BLT-10 until then): T-BLT-12, which builds on the `FACADE` rows this task creates.
- New forms and their Lean facade (`JsMap.copy`, `ofEntries` from a TSIR array of tuples, `JsSet.copy`): T-BLT-08.
- Making `libCall.form` a required TS field and deleting `libCallForm`'s fallback: T-BLT-08.
- The production `LibraryFlowFacts` and library callback conversions: T-FLOW-06.
- The id-literal gate: T-BLT-09.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
