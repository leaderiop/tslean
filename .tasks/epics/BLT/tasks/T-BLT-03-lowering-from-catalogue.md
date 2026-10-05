---
id: T-BLT-03
title: "Lowering from the catalogue: forms selected once, constructors and constants are rows, the registry derives from the catalogue"
phase: BLT
lane: front
status: claimed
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
- [ ] Goldens: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exits 0 after regeneration. `git diff --stat main...HEAD -- fixtures/golden/tsir` lists only the declarations of step 7, each explained in the handoff (none is allowed to change if no fixture calls those constructors with a non-array argument).
- [ ] Corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exits 0.
- [ ] Deletion check: `test ! -e packages/front/src/registry/es.ts` exits 0.
- [ ] Deletion check: `rg -n "unmodelledCallShape|callbackShapeRejection|typedShapeRejection|callbackShape\b|readonly arity|DATA_FIRST|rowLabel|\\bROWS\\b" packages/front/src` → no match.
- [ ] Deletion check: `rg -n '"lib:es/|#constructor|#prototype\\.|includes\("Array#' packages/front/src/lower packages/front/src/registry` → no match, except lines inside the reflective/realm tables T-BUG-05 added (named in its handoff), which T-BLT-05 deletes. Constants are derived, and the ids come from `ref`/`constructorModelId`.
- [ ] New tests: `pnpm vitest run packages/front/test/lower-expr.test.ts packages/front/test/origin.test.ts packages/front/test/throws.test.ts` → pass.
- [ ] Guards: `pnpm vitest run packages/translate/test/libconst-rows.test.ts packages/translate/test/libcall-rows.test.ts packages/front/test/adapter-effect.test.ts` → pass unchanged.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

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
