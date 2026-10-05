---
id: T-BLT-03
title: "Lowering from the catalogue: forms selected once, constructors and constants are rows, the registry derives from the catalogue"
phase: BLT
lane: front
status: done
owner: impl-BLT-03
claimed_at: 2026-10-05T05:17Z
size: L
priority: normal
depends_on: [T-BLT-02, T-FLOW-08, T-BUG-06, T-P2-56]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/registry/es.ts"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/opaque-call-guard.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/ref.ts"
  - "packages/translate/test/libcall-rows.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03, D-10, D-11]
findings: [C03.1, C03.6, C03.8]
fulfils: []
relates: [T-P2-26, T-P2-53, T-P2-59]
---

# T-BLT-03 — Lowering from the catalogue: forms selected once, constructors and constants are rows, the registry derives from the catalogue

## Goal
`lowerCall` resolves an ES callee with `builtinRefOfOrigin`, takes the call form from `selectForm(row, call, types, callShapeFacts(ctx, node))`, and lowers:
- an accepted form to a `libCall`;
- an unmodelled method to the opaque external through `lowerOpaqueCall` (T-FLOW-08);
- an unmodelled constructor to TSL-E205 with the form's reason.

These are deleted:
- `unmodelledCallShape`, `callbackShapeRejection`, `typedShapeRejection` and `callbackShape`;
- the inline constructor id (`lower/expr.ts:450`) and the `qualifiedText` special cases;
- `registry/es.ts` and `LibraryModelEntry.arity`.

The Effect rows live in one table. `new Map`/`new Set`, `Array.isArray`, `Object.is` and the library constants are recognised by origin through the catalogue. Goldens are unchanged except the deltas step 7 lists.

## Why
- **C03.6: the call-shape decision exists twice.** The front takes it in `unmodelledCallShape`/`typedShapeRejection`, and the translator re-derives it in `libRow`, so the arity check is repeated.
- **C03.1: the lowering keeps its own tables.** `LIB_CONSTS` (table 5) and the registry area `es.ts` (table 1) state separately which members are modelled.
- **C03.8: dead data.** `LibraryModelEntry.arity` is never read, and the six Number/Object rows never match (`lib:es/Number#…` vs the resolved `es/NumberConstructor#…`).

After this task the lowering decides the form in one place, from one row, where both the checker facts and the TSIR types are at hand (D-03 "Decide once, record the decision"). T-BLT-06 then records it in TSIR.

## Findings addressed
- **C03.1 (part):** tables 1 (`registry/es.ts`), 3–4 (the adapter's `ROWS` and `DATA_FIRST` duplicated by `registry/effect.ts`) and 5 (`LIB_CONSTS` as data), plus the four shape functions. `LIB_CONSTS` survives only as a derived export for `translate/test/libconst-rows.test.ts`, deleted by T-BLT-07.
- **C03.6 (front half):** the shape decision is taken once, by `selectForm`. The translator half (`libRow` and the reshaping branches) is T-BLT-07; recording the decision in TSIR is T-BLT-06.
- **C03.8 (full):**
  - `arity` is deleted;
  - the six dead rows disappear, because status is derived from catalogue forms matched through canonicalisation;
  - the stale comment at `ownership/exact.ts:137` goes with T-BLT-05, which owns that file's reflective code.

  This task records it in the handoff.

## Decision
- **D-03 §4.** Constructors are catalogue rows. `new Map`/`new Set` are recognised by `builtinRefOfOrigin` on the `new` target's origin, not by `qualifiedText` plus `isEsGlobalAt`. `Array.isArray` is a catalogue form whose lowering is the `typeTest` node. `Object.is` is a row, and TSL-E207 is kept.
- **D-03 §5.** Constant rows replace `LIB_CONSTS`. The checker-symbol test that a spelling really is the ES global stays in front (`libConstOf`, T-P0-54).
- **D-03 §7.**
  - `LibraryRegistry` composes the ES catalogue with the adapter areas.
  - `registry/es.ts` is deleted, and so is `LibraryModelEntry.arity`.
  - `lowerCall` calls `selectForm(row, call, types, callShapeFacts(ctx, node))`. `callShapeFacts` is the only checker-dependent part, and D-09's adapter supplies it.
  - `registry/effect.ts` and the adapter share one Effect row table.
- **D-10 §7.** `lower/expr.ts` order: BUG-05 → CHK-04 → FLOW-08 → **BLT-03** → BLT-05 → BLT-06 → BLT-08. `lower/module.ts` order: T-P2-56 → BUG-06 → FLOW-01 → CHK-01 → **BLT-03**. `adapters/effect.ts` order: CHK-05 → FLOW-08 → **BLT-03**.
- **ADR-EL-005, ADR-EL-016.** TSIR model ids stay origin-exact (`lib:es/ReadonlyArray#prototype.map`). Effect rows stay in front, and no Effect name enters `@ts-lean/tsir`.

## Read first
- `.tasks/decisions/D-03-builtin-rows.md` §4, §5, §7 and "Inventory → Id-string parsing idioms" (items 6, 7, 8, 11, 12 are in this task's files).
- `packages/front/src/lower/expr.ts` on the merged base (CHK-04 and FLOW-08 reshaped it). On 87316129:
  - `lowerCall` :381-545;
  - the `Array.isArray`/`Object.is` special cases :386-399;
  - the constructor branch :444-457;
  - `extCallReceiverNode` :826-840 (`includes("#prototype.")`);
  - `:1714` (`includes("Array#prototype.")`);
  - `callbackShape` :545-567;
  - `unmodelledCallShape` :574-611;
  - `callbackShapeRejection` :617-624;
  - `typedShapeRejection` :652-715;
  - `LIB_CONSTS` :54-66 and `libConstOf` :241.
- `packages/front/src/registry/index.ts` (all), `registry/es.ts`, `registry/effect.ts`.
- `packages/front/src/adapters/effect.ts`: `ROWS` :55-66, `rowLabel` :626, `DATA_FIRST` :856-867, `lowerRow` :869.
- `packages/front/src/lower/call-flows.ts`: `lowerOpaqueCall` (T-FLOW-08).
- `packages/front/src/tsapi.ts`: the adapter's `callSignatures`, `signatureShape` and `typeAt` (T-CHK-01; `lower/expr.ts` moved onto it in T-CHK-04).
- `packages/tsir/src/builtins/forms.ts`: `selectForm`, `CallShapeFacts` and the reason strings (T-BLT-01).
- `packages/front/test/origin.test.ts:87-230` (registry assertions); `throws.test.ts:42-46` (a `LibraryModelEntry` literal with `arity`).

## Deliverables
- **`lower/expr.ts`.**
  - An ES callee is resolved as `const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined`, then `row = builtinRow(ref)`.
  - `selectForm` is called with a `FormCall` built from the lowered receiver and argument types and the call's type, a `TypeResolver` over `ctx.types.decls` (via `unaliased` from `@ts-lean/tsir`), and `callShapeFacts(ctx, node)`.
  - On `form`, it emits `libCall` with the origin-exact model id (`modelIdForOrigin(origin)`).
  - On `unmodelled`, it emits the opaque external for placements `instance`/`static`, and `refuseExpr(ctx, "TSL-E205", node, reason)` for placement `constructor`.
  - The receiver/static decision reads `ref.placement` (idioms 6–7). `Array.isArray` is recognised by `ref`, and its form lowers to `typeTest`. `Object.is` is recognised by `ref` and refuses TSL-E207 as today.
  - `libConstOf` reads `constantBySpelling`. `LIB_CONSTS` becomes `export const LIB_CONSTS = …` derived from `builtinConstants()`, with a comment "derived; deleted by T-BLT-07".
  - The four shape functions are deleted.
- **`callShapeFacts(ctx, node)`** (in `lower/expr.ts`). For every argument position a form of the row expects a callback at:
  - `"no-single-signature"` when `adapter.callSignatures(adapter.typeAt(arg))` has length ≠ 1;
  - otherwise `{ params, rest }` from `signatureShape`.
- **`registry/index.ts`.**
  - `LibraryModelEntry` loses `arity` (and `throws` for ES ids; the catalogue owns throws, T-BLT-02).
  - `LibraryRegistry.lookup(origin)`: an ES origin with a catalogued owner returns the origin-exact id; `get(id)` returns a derived entry `{ id, kind, status: row.forms.length > 0 ? "modelled" : "opaque" }`.
  - `pkg:` ids come from the area files as before, and area discovery for non-ES areas is unchanged (PROTOCOL §8).
- **Deleted:** `registry/es.ts`.
- **`registry/effect.ts`** holds the one Effect row table: `EFFECT_ROWS` with `{ arity, dataFirst, label }` per row, and the `gen`/port/type entries. **`adapters/effect.ts`** imports it; its `ROWS`, `DATA_FIRST` and `rowLabel` are deleted. The dependency goes adapter → registry data, never registry → adapter, which avoids the runtime import cycle that loading the whole adapter from the registry would create.
- **`lower/module.ts`:** it is listed only for a registry signature change, if the loading API changes. `collectExternals` stays as T-BUG-06 made it.
- **Tests and goldens:** see "Tests replaced" and step 7.

## Interface
```ts
// packages/front/src/registry/index.ts (after)
export interface LibraryModelEntry {
  readonly id: LibModelId
  readonly kind: "fn" | "method" | "type"
  readonly status: "modelled" | "opaque" | "block-owner" | "adapter"   // ES: derived from catalogue forms
  readonly packageRange?: string
  readonly throws?: BuiltinError                                        // adapter (pkg:) rows only
}
export class LibraryRegistry {
  constructor(adapterEntries: Iterable<LibraryModelEntry>)             // ES built-ins always come from @ts-lean/tsir/builtins
  lookup(origin: Origin): LibModelId | undefined                        // origin-exact id; ES: iff the owner is catalogued
  get(id: LibModelId): LibraryModelEntry | undefined
  entries(): ReadonlyArray<LibraryModelEntry>                           // adapter entries + one derived entry per catalogued ES row
}

// packages/front/src/registry/effect.ts (after): the one Effect row table (ADR-EL-016)
export const EFFECT_ROWS: Readonly<Record<string, { readonly arity: number; readonly dataFirst: string; readonly label: string }>>

// packages/front/src/lower/expr.ts (internal)
function callShapeFacts(ctx: LowerContext, node: Node, row: BuiltinRow): CallShapeFacts
```

## Instructions
1. **Claim.** Confirm T-BLT-02, T-FLOW-08, T-BUG-06 and T-P2-56 are merged, and that `lower/expr.ts` already goes through the checker adapter (T-CHK-04) and builds opaque calls only with `lowerOpaqueCall` (T-FLOW-08).

   Record the green baseline with `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`.

   If `.plan` T-P2-26 or T-P2-53 merged since T-BLT-01, confirm their rows are in the catalogue (T-BLT-01's rule) before deleting `registry/es.ts`.
2. **Constants first** (small, golden-identical).
   - `libConstOf` reads `constantBySpelling(qualified)`; `LIB_CONSTS` becomes the derived export.
   - Delete the parity section for table 5.
   - Run `pnpm vitest run packages/translate/test/libconst-rows.test.ts`: it must still pass unchanged.
3. **Registry.**
   - Implement the derived ES entries.
   - Delete `registry/es.ts` and `arity`.
   - Move the Effect table into `registry/effect.ts` and point the adapter at it.
   - Update the literal in `throws.test.ts:43` (drop `arity`). Rewrite `origin.test.ts`'s registry expectations:
     - (a) `lookup` of `es/Array#prototype.unshift` now returns the id, with status `opaque`; the lowered result is still the opaque external;
     - (b) the ES entry listing equals the derived catalogue listing;
     - (c) the discovery test keeps proving a second area needs no `index.ts` edit;
     - (d) "keeps the committed ES area discoverable" becomes "the catalogue rows are visible through `entries()`".
   - Delete the parity section for table 1.
4. **Form selection.**
   - Replace the `facade`/`unmodelledCallShape`/`typedShapeRejection` logic in `lowerCall` with `selectForm`, and add `callShapeFacts`.
   - Delete `callbackShape`, `unmodelledCallShape`, `callbackShapeRejection` and `typedShapeRejection`, keeping the `mayHoldUndefined`/`isNumType` helpers only if other code still uses them.
   - Delete the parity sections for the shape functions.
   - Run the goldens check: diagnostics must be byte-identical, because the reason strings are the same (T-BLT-01).
5. **Constructors, `Array.isArray` and `Object.is` by origin.**
   - `new` targets resolve through `builtinRefOfOrigin(resolveOrigin(…, callee))` with `placement === "constructor"`. The model id comes from `constructorModelId(ref.owner)`.
   - `Array.isArray` and `Object.is` resolve through `ref`.
   - Remove the `qualifiedText` + `isEsGlobalAt` checks for these, but keep `isEsGlobalAt` where T-P0-54's "a local named `Math`" rule needs it for constants.
6. **Idioms 6–8, 11 and 12 in this task's files.** Replace every `includes("#prototype.")`, `includes("Array#prototype.")`, literal `lib:es/` compare and inline `#constructor` spelling in `lower/expr.ts` with `ref` fields.
7. **Goldens.** Run `node --experimental-strip-types scripts/gen-tsir-goldens.mjs`. The **only** allowed diffs are declarations that call `new Map(x)`, `new Set(s)` or `new Set("…")` with an argument that is not an array of the element type. Those move from an ill-typed `libCall` (T-P2-59) to a located TSL-E205, and each one is listed in the handoff.

   If the qadi census would change for the same reason, record the delta in the handoff; T-BLT-05 regenerates `.reports/tsl/census/qadi.json`.
8. `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** in `packages/front/test/lower-expr.test.ts`, through extraction:
  - (a) `new Map<string, number>(m)` refuses TSL-E205 with the form reason;
  - (b) `new Set<string>("ab")` refuses TSL-E205;
  - (c) `new Set<number>(xs)` over an array lowers to `libCall lib:es/Set#constructor`;
  - (d) a local named `Map` or `Array` is not the ES constructor (T-P0-54 by origin);
  - (e) `Number.isInteger(x)` lowers to `extCall x:es/NumberConstructor#isInteger` (the canonicalised row is opaque; the id stays origin-exact);
  - (f) a callback declaring three parameters is the opaque external with the old reason text.
- **Deleted:** the parity sections for tables 1 and 5 and the four shape functions. The origin-test assertions pinning `registry/es.ts`'s literal entry list are replaced by (b) of step 3.
- **Kept unchanged (regression guards):**
  - `translate/test/libconst-rows.test.ts` (still imports the derived `LIB_CONSTS`);
  - `translate/test/libcall-rows.test.ts`: `status: "modelled"` ⇔ the row has forms, so both directions still hold;
  - `array-index-callbacks`, `array-sort`, `set-has` e2e;
  - `adapter-effect.test.ts` (Effect messages unchanged);
  - `lower-gen.test.ts`, `specs.test.ts`.

## Acceptance criteria
- [x] Goldens: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exits 0 after regeneration. `git diff --stat main...HEAD -- fixtures/golden/tsir` lists only the declarations of step 7, each explained in the handoff (none is allowed to change if no fixture calls those constructors with a non-array argument).
- [x] Corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0.
- [x] Deletion check: `test ! -e packages/front/src/registry/es.ts` exits 0.
- [x] Deletion check: `rg -n "unmodelledCallShape|callbackShapeRejection|typedShapeRejection|callbackShape\b|readonly arity|DATA_FIRST|rowLabel|\\bROWS\\b" packages/front/src` → no match.
- [x] Deletion check: `rg -n '"lib:es/|#constructor|#prototype\\.|includes\("Array#' packages/front/src/lower packages/front/src/registry` → no match, except lines inside the reflective/realm tables T-BUG-05 added (named in its handoff), which T-BLT-05 deletes. Constants are derived, and the ids come from `ref`/`constructorModelId`.
- [x] New tests: `pnpm vitest run packages/front/test/lower-expr.test.ts packages/front/test/origin.test.ts packages/front/test/throws.test.ts` → pass.
- [x] Guards: `pnpm vitest run packages/translate/test/libconst-rows.test.ts packages/translate/test/libcall-rows.test.ts packages/front/test/adapter-effect.test.ts` → pass unchanged.
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Dead `arity` (C03.8).** Nothing reads it. Deleting it must not delete the *adapter's* arity check (`lowerRow` `:870-875`), which keeps its arity in `EFFECT_ROWS`.
- **The six never-matching rows (C03.8).** After canonicalisation, `es/NumberConstructor#isInteger` finds the catalogued `Number.isInteger` row. That row has no forms, so the call is still the opaque external `x:es/NumberConstructor#isInteger`. The golden must not change; if it does, `builtinRefOfOrigin` is rewriting ids, which ADR-EL-005 forbids.
- **Owner aliases.** `ReadonlyArray#prototype.map` must select the `Array.map` form but keep `model: "lib:es/ReadonlyArray#prototype.map"` in TSIR, because T-BLT-07 and `libcall-rows.test.ts` key on it until the translator switches.
- **`lookup` of a catalogued opaque member now returns an id.** Every caller must branch on `status`, never on `lookup === undefined`. The only such caller, `collectExternals`, was re-based by T-BUG-06. Grep `registry.lookup(` before deleting the old path.
- **Runtime import cycles.** `registry/index.ts` discovers area files by dynamic import. An area file importing `adapters/effect.ts` would load the whole lowering at registry load. Keep the Effect data in `registry/effect.ts` and let the adapter import it.
- **Constructors refused early.** From this task until T-BLT-08, `new Map(m)`, `new Map(entries)` and `new Set(s)` are refused (TSL-E205) instead of extracted-and-ill-typed. That is the sound direction (T-P2-59: "or refuse … with a located code"). T-BLT-08 admits them.
- **`.plan` rows in flight.** T-P2-53 and T-P2-26 touch `registry/es.ts`. If one is claimed while this task is todo, V10 forces a `depends_on` edge, and its rows must reach the catalogue first (a `touches` amendment on T-BLT-01's area files, PROTOCOL §6.3).

## Out of scope
- Recording the form in TSIR (`libCall.form`, `tsir/0.3`): T-BLT-06.
- Enforcing `reflects`/`realm` facts (TSL-E305/E310) from the catalogue: T-BLT-05. T-BUG-05's enforcement stays as it is here.
- The translator's `libRow`/`LIB_CALL_TABLE`/`LIB_CONST_VALUES` and deleting the derived `LIB_CONSTS`: T-BLT-07.
- Admitting the constructor forms `Map.new:copy`, `Map.new:entries` and `Set.new:copy`: T-BLT-08.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T07:50Z · impl-BLT-03 · in-progress → review
- Did: `lowerCall` resolves an ES callee by `builtinRefOfOrigin`, selects the form once (`selectForm` + `callShapeFacts`, a `TypeResolver` over `ctx.types.decls`) and emits `libCall` (origin-exact id via `modelIdForOrigin`; constructors via `constructorModelId`), the opaque external through `lowerOpaqueCall` (unmodelled instance/static), `typeTest` (`Array.isArray` form) or TSL-E205 `new <Owner>: <form reason>` (unmodelled constructor). `Object.is` refuses TSL-E207 by `ref`. `new` targets get their constructor origin from `esConstructorOrigin` (symbol-checked global identifier; `resolveOrigin` gives a bare global no origin) + new `constructorOriginName` in tsir `ref.ts`. `LIB_CONSTS` derived from `builtinConstants()`, `libConstOf` reads `constantBySpelling`. Deleted: `callbackShape`, `unmodelledCallShape`, `callbackShapeRejection`, `typedShapeRejection`, `mayHoldUndefined`, `registry/es.ts`, `LibraryModelEntry.arity`, adapter `ROWS`/`DATA_FIRST`/`rowLabel`. `registry/index.ts`: ES entries derived from the catalogue (`lookup` = origin-exact id iff owner catalogued; `get`; `entries()` = adapter entries + one derived per row). `registry/effect.ts`: `EFFECT_ROWS {arity,dataFirst,label}` + `effectModelLabel`; adapter imports it (and uses `Object.hasOwn`, so `Effect.constructor` is no row). `extCallReceiverNode`/`consumedInPlace` read `ref` (consumedInPlace keeps Array + typed arrays, as the old substring did).
- Acceptance (cwd tsl-T-BLT-03):
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0, 48 byte-identical (no fixture calls `new Map(x)`/`new Set(s)` with a non-array: step-7 delta set is empty)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0, 129 identical
  - `test ! -e packages/front/src/registry/es.ts` exit 0; both `rg` deletion checks: no match (renamed the unrelated `ROWS` const of `lower/module-init.ts` to `CATALOGUE_ROWS`)
  - `pnpm vitest run packages/tsir packages/front packages/translate` exit 0, 132 files, 6259 tests; `pnpm vitest run packages/cli` 19 files, 469 tests pass
  - guards unchanged-in-spirit: `libconst-rows.test.ts` and `adapter-effect.test.ts` unchanged and pass; `libcall-rows.test.ts` had to change (deviation 3)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0; digest unchanged (no diff), 586/586 PROVEN
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (trackers stale on the branch by design)
  - Full `pnpm check`: NOT run (diff touches none of scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, tsir schema.ts). Reviewer runs it at merge.
- Tree: base 321c4bd0 (claim commit)
- Baseline-only: not applicable (no full run)
- Probes: 13 mutations (constructor skips selectForm; empty callShapeFacts; lookup hides opaque members; constructor not a throw site; sort:cmp arity check removed; shadowed `Map` seen as ES global; Object.is check dropped; instance receiver dropped from extCall; consumedInPlace owner; derived status always modelled; Effect `map` arity; Array.isArray lowering off; constants without the global check). 12 killed at first run; survivor M4 (params.ts constructor throw site) exposed a missing test, added in `ownership-params.test.ts`, re-run: killed.
- Regenerated artifacts: unchanged (goldens, corpus, digest; claims-part diff empty). Census: `tsl-census.mjs` on the branch vs a clean worktree at the claim commit, same ../qadi checkout -> `cmp` identical (note: committed `qadi.json` has qadi sha dd4d247 while ../qadi is now at c75220e, so the committed file is stale against the current qadi and was NOT touched; T-BLT-05 regenerates it).
- Flakes: none
- Evidence: n/a
- Deviations:
  1. Soundness fix in `packages/tsir/src/builtins/forms.ts`: `selectForm` lets a callback declare `params-1` parameters (right for the optional index of the element forms), which accepted a 1-parameter `sort` comparator as the `sort:cmp` libCall; the old front rule refused it (opaque). `Array.sort:cmp.accepts` now requires exactly 2 TSIR params (test in `builtins-forms.test.ts`, lower-expr `sortOneParam`). Accepted.
  2. `touches` amended (no in-flight owner): `ownership/params.ts` (a constructor `libCall` is a throw site by its row's throw rule; the registry now has an entry for `lib:es/Map#constructor`, which would have loosened TSL-E307), `lower/module-init.ts` (rename), `tsir ref.ts` (`constructorOriginName`), `forms.ts`, `translate/test/libcall-rows.test.ts`, and the test files below.
  3. `libcall-rows.test.ts` could not stay unchanged: derived `entries()` lists every catalogue row (857 opaque ones), and `lib:es/Array#isArray` is modelled but lowers to `typeTest`. It now allows the typeTest ids and checks "opaque => no form and no translator row" plus the old 13 ids are opaque.
  4. `new Map(m)`, `new Map(entries)`, `new Set(s)` now refuse TSL-E205 (expected, task Pitfalls). Consequences: fixtures `nrExtMapFromMap`/`extRecordMapFromMap` expect E205 (`ownership-exact.test.ts`, `opaque-call-guard.test.ts`, `lower-panic.test.ts`); the tuple branch of `call-flows.ts#elementFlow` is now reached by no sweep fixture and sits in `lower-panic.test.ts` `UNREACHED` with the reason (its relation stays covered by `call-flows.test.ts`); T-BLT-08 must remove that entry when it admits the copy/entries forms.
  5. Behaviour now stricter, from T-BLT-01 forms (goldens unaffected): `Math.floor` etc. with a non-number argument and `Set.has` etc. are opaque; `lookup` of a catalogued opaque member returns an id (callers branch on `status`; `collectExternals` checked).
  6. E205 message text for unmodelled catalogued constructors now carries the reason (`new Date: no facade row models this call`); uncatalogued/unresolved `new X` keeps `new X`.
- Open: stale committed `qadi.json` sha (qadi moved) -> should be filed or left to T-BLT-05's regeneration; `registry.lookup` for ES origins is now only used for block-owner detection (could be simplified in T-BLT-09). Stale comment `ownership/exact.ts:137` left to T-BLT-05 as planned.
- Next: T-BLT-08 must delete the `UNREACHED` entry in lower-panic.test.ts and re-point `nrExtMapFromMap`/`extRecordMapFromMap` to E305/extracted. T-BLT-06 can read the selected form at the `selectForm` call in `lowerCall`.

### 2026-10-05T09:05Z · reviewer-BLT-03 · review → done
- Verdict: APPROVED. Base = main 321c4bd0 (unmoved, no rebase needed); tree 12fc3fbe plus this handoff.
- Differential (old = clean worktree at 321c4bd0, new = branch; same driver `extractProgram`, TSIR walked per declaration): 18,785 generated declarations (arrays of number/string/record/optional/null/boolean/nested/Uint8Array x 35 array methods x 40 argument shapes incl. callbacks of arity 0..4, rest, optional param, spread, undefined/NaN/-1 args; strings x 28 methods; Map/Set x 12 receiver types x 10 methods; 60 statics x 29 arg shapes; 20 constructors x 25 args; optional-chaining, `.bind`, `.call`, `xs["m"]`, detached/destructured, `globalThis.X`, renamed `const M = Map`, user classes `Map`/`Set`/`extends Map`, shadowed `Math`/`Array`/`Object`/`NaN` params and module consts, overloaded/union/optional callbacks) plus 38 hand-written shadowing/constants cases. 18,428 identical. 357 differ, every one in the sound direction: (a) 202 libCall -> opaque extCall: ill-typed arity or argument (`Math.floor(xs)`, `Math.pow(1)`, `s.split(1)`), `xs?.map(f)` over an option receiver (the old libCall carried an `option` receiver, ill-typed), and `s.split(...)` on a string-LITERAL-typed receiver (valid TS; now opaque, conservative); (b) 11 `Array.isArray(a, b)` typeTest -> opaque extCall (extra args, ill-typed TS); (c) 130 refusals that were already refusals changed code (E100/E101/E115 -> E205) because the constructor refusal now fires first; (d) 11 `new Map(m)`/`new Map(m, 1)`/`new Set(new Set())` libCall -> E205 (Pitfalls, expected); (e) `globalThis.Object.is(1,2)` extCall -> TSL-E207 (was missed by the old root-identifier check; now by origin). NO call that was refused or opaque became accepted, NO accepted call changed model id or form kind except toward opaque/refusal. Shadowed/renamed/derived constructors (user `class Map`, `const M = Map`, `class X extends Map/Set`, user `Math`/`Array`/`Object`/`NaN`) are identical to old. Callback arity 0..4 / rest / optional / overload / union for map, filter, find, some, every, reduce, sort, `Array.from`: identical to old; sort with a one-parameter comparator is opaque (the deviation-1 claim holds; forms other than sort:cmp pass `expected-1` only for the optional index of the element forms, and `reduce`/`map` index parameters are type-checked on the TSIR `fn` type, unchanged). Qadi: `extractProgram` over `packages/core/tsconfig.src.json` (270 declarations, per-function sha1 of the TSIR JSON + outcomes) old vs new identical; `tsl-census.mjs` qadi.json cmp-identical (31/560 both sides, qadi @ c75220e).
- Node-vs-Lean rows: not written. The differential shows no call newly reaching a facade row (nothing refused/opaque became a libCall, no libCall changed row), so the only rows in play are the ones already proven by `libcall-rows.test.ts` (real Lean, passes) and the DRT runs below.
- Acceptance re-run (cwd tsl-T-BLT-03, real exit codes): `pnpm vitest run packages/tsir packages/front packages/translate` 0 (132 files, 6259 tests); `packages/cli` 0 (19 files, 469); `gen-tsir-goldens --check` 0 (48); `gen-corpus-lean --check` 0 (129); `pnpm ts-lean verify --gate ... --digest` 0 and the digest cmp-identical; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; guard files (libconst-rows, libcall-rows, adapter-effect, lower-expr, origin, throws, verify) 0 (184); `test ! -e registry/es.ts` 0; both `rg` deletion checks exit 1 (no match). DRT: `drt --profile pr` 0 and `--profile nightly` 0 (1,000,070 cases), `pr.json`, `divergences.json`, `nightly.json` cmp-identical with the clean main worktree.
- Mutations: the implementer's 13 re-run, 13/13 killed. 16 of my own (script .tmp/rmut.py): killed R1 selectForm ignores max arity, R3 constructor throw rule, R5 LIB_CONSTS drops Math.E, R6 rest check removed, R7 unmodelled becomes libCall, R8 E205/E207 swapped, R9 derived entries filtered, R10 static member gets a receiver, R13 Set.new:array accepts anything (9). Survivors (7): R4 typeTest takes last arg (equivalent: max 1 arg); R14 `Map.new:copy` accepted (equivalent: the form is not in the Map row's `forms`, so it is dead until T-BLT-08); R16 constructor origin from spelling (equivalent for an identifier that `isEsGlobalAt` already proved is the global); R2 Object.is recognised by callee text (a user value named `Object` is refused E213 either way, only the code changes); R11 extCall receiver fallback for an uncatalogued lib origin; R12 `callShapeFacts` accepting a multi-signature callback (unreachable today: overloads/unions are refused E232/E103 earlier); R15 `typeResolverOf.declares` always true (real behaviour is right, `sortAlias` over `number | undefined` alias stays opaque, but no test pins the front resolver). R11, R12, R15, R2 are test gaps, not behaviour defects.
- Full `pnpm check` (once, on the final tree, load 2.7): first run exit 1 with ONE unexpected failure `tests/test-tree-purity.test.ts > identical before, inside and after a call` (a transient `.ts-lean-specs-*` dir of the parallel `analyze-bigint` cli test was in the walked tree; passes alone, 32/32); re-run of the full gate: exit 0, exactly 3 KNOWN-FAILURE lines (the `evaluate-decision.differential` tests), ratchet `0 unexpected failure(s)`. baseline-only: yes.
- Rulings on deviations: (1) accepted, verified; (2) accepted, no corpus/qadi acceptance lost; (3) accepted (`Array.isArray` modelled but lowers to typeTest; the opaque assertion is now "no form and no translator row" for every opaque entry); (4) accepted; (5) accepted; (6) accepted (`Effect.constructor` via `Object.hasOwn` is a bug fix; `Math.floor` with a non-number is opaque, sound).
- Gaps for the orchestrator to file (not filed): (G1) tests for the four surviving mutants R2/R11/R12/R15 (front resolver `declares`, multi-signature callback, uncatalogued-origin receiver, user value named `Object`) - fold into T-BLT-05/09 or a small test task; (G2) a string-literal-typed receiver (`s: "lit"`) loses the `String.split` libCall (conservative; widen `String.split` accepts to literal strings if wanted, T-BLT-07/08); (G3) committed `qadi.json` records qadi dd4d247 but `../qadi` is c75220e: T-BLT-05 regenerates it, no separate task needed provided its touches list the file; (G4) pre-existing defects found by the sweep, present on main: `extract.ts:219` `push(...trust)` overflows the call stack (RangeError) on a module with about 1,000+ functions, and `tsir/flows.ts:347` throws `ts-lean internal error: array literal of non-array type` for the ill-typed `Number.parseFloat([["a", 1]])`; (G5) flake: `tests/test-tree-purity.test.ts` races the parallel cli `analyze-bigint` fixture (walks the tree while a temp specs dir exists); (G6) `scripts/tsl-census.mjs` writes `../qadi/node_modules/.cache/tsl-census`, contradicting the read-only `../qadi` rule; (G7) `Map.new:copy`, `Map.new:entries` and `Set.new:copy` are FORMS entries no row lists, so the reasons are only reached via the catalogue message; T-BLT-08 must wire them and remove the `lower-panic.test.ts` UNREACHED entry; (G8) the stale comment at `ownership/exact.ts:137` stays with T-BLT-05, `registry.lookup` for ES origins now only serves block-owner detection (T-BLT-09).
- Merge: ff-only into main, `node scripts/check-plan.mjs --write`, both trackers committed in the merge, `--check-trackers` exit 0 (recorded in the merge commit message below).
