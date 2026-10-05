---
id: T-FLOW-05
title: "The translator converts or refuses at every flow site through one conversion point"
phase: FLOW
lane: translate
status: done
owner: impl-T-FLOW-05
claimed_at: 2026-10-04T22:20Z
size: L
priority: critical-path
depends_on: [T-FLOW-03, T-FLOW-04, T-OUT-01, T-BLT-10, T-BLT-13, T-P2-55]
human_gate: null
touches:
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-conversions/**"
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/local-callee.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "vitest.config.ts"
  - "lean/TsLeanCorpus/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/choice-width.test.ts"
  - "packages/front/test/fixtures/choice-width/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-196
decision: [D-02, D-10, D-11]
findings: [C01.1, C01.6, C01.10]
fulfils: []
relates: [T-P2-57, T-BLT-13, T-BLT-15]
---

# T-FLOW-05 — The translator converts or refuses at every flow site through one conversion point

## Goal
`convert.ts#conversion` is the only place a conversion is emitted, and `emitExpr` applies `targetOf` once. It covers records, variant injection, Option, element-wise arrays, `fn` eta, the non-null unwrap at `assumeCast` and the optional-slot wrap. The nine `coerceTo` sites and `coerceTo` itself are deleted, a missing conversion is a located TSL-E50x refusal, T-P2-57's non-library probes build, the corpus differs only by explicit `some …`, and DRT `pr` shows 0 divergences.

## Why
The translator's conversions are the first of the five hand-kept flow lists (C01.1): `coerceTo` is called by hand at
- `translate/src/expr.ts`: 648 and 649 (the `cond` arms), 769 (required object slots only), 842 (the lambda expression body), 893 (`assumeCast`) and 1313 (`emitArgs`);
- `translate/src/stmt.ts`: 312 (`let`), 348 (`return`) and 385 (`throw`).

Wherever no one called it, the translator emits ill-typed Lean, which T-P2-57 records (C01.6):
- a whole-local `assign` (`stmt.ts:317` emits the value as it is);
- a `spreadMerge` `props` field;
- a logic operand;
- an array item;
- an optional slot (wrapped by `fieldValue`, never converted);
- a variant record of a separate declaration into its union (`qTag`);
- a non-null assertion over an option (`qNonNull`).

"Everything else is left to Lean's own unification" (the `coerceTo` doc comment) is the failure mode. D-02 Decision 6 puts every conversion in one module, applied at every site of the one enumeration, and turns every missing conversion into a located refusal.

## Findings addressed
- **C01.10** (new, filed 2026-10-04 under PROTOCOL §6.5 from the T-BLT-10 reviewer's report; pre-existing on `main`): the non-null assertion `x!` lowers to a comment, so `a[xs[0]!]` leaves an `Option` where a `JsNum` index is required and Lean reports a type error. **This gap is covered here, not by a new task:** the non-null unwrap at an `assumeCast` from `Option T` to `T` is already this task's conversion (Decision 6, the `assumeCast` non-null row below), and the leak is exactly the case where the `assumeCast` operand is an `index` read whose Lean value is an `Option` and whose recorded `type` is also an option, so the current `coerceTo(arg, arg.type, expr.type)` sees option-to-non-option only when the types differ and emits the comment alone. The deliverables, probes and acceptance below are extended for it; closed in full by this task.
- **C01.1** (part): the translator's list (nine call sites) is deleted.
- **C01.6** (part): the non-library shapes of T-P2-57 (`qTag`, `qNonNull`), plus the whole-local `assign` and `spreadMerge` `props` shapes from the T-P3-11 review, each either convert (and build and agree with Node) or are refused with a located code. The library shapes (`pMapTyped`, `pFnValue`, `qReduce`) are T-FLOW-06's, which fulfils T-P2-57.

## Decision
- **D-02 Decision 6:**
  - `packages/translate/src/convert.ts` owns `conversion(from, to, site, scope)`. It absorbs `coerceTo` and `coerceValue` and adds:
    - `fn` eta (parameters contravariant over the arity the callback declares, result covariant);
    - variant injection from a separately declared record;
    - the non-null unwrap at an `assumeCast` from `Option T` to `T` under its ASSUMED `nonNull` id;
    - the single optional-slot wrap (`fieldValue` stops wrapping on its own).
  - `emitExpr` applies `targetOf(expr)` once, at its end; all nine `coerceTo` call sites are deleted.
  - A thrown value under the opaque carrier (`errName = TsLean.TslValue`) is encoded, not converted: this task keeps today's `tslValueEncoder` path at that site, and T-VAL-05 renders it from value forms.
  - No conversion means the declaration is refused with a located code naming the site's `rule` and `path`.
- **D-10 §6:**
  - The translator column is T-P2-55 → T-BUG-04 → T-REF-01 → T-NAME-01 → T-OUT-01 → { T-OUT-02 ∥ **T-FLOW-05** → T-VAL-05 → T-CHK-06 → T-BLT-07 → T-FLOW-06 → T-BLT-08 → T-OUT-03 }.
  - This task builds on `translate()` and `DeclarationScope` (D-05, T-OUT-01), not on `EmitContext`.
  - Spec 005 §6.x was written by T-FLOW-03; this task edits only spec 008 (append-only).
- **D-10 §10:** T-P2-57 is fulfilled by T-FLOW-06; this task only `relates`.

## Read first
- `packages/translate/src/expr.ts` (as left by T-OUT-01):
  - `coerceTo` (338–346) and `coerceValue` (367–411), including the record rebuild form `(let x := …; ({ … } : T))` that `widening-flows.test.ts` detects by `note := none`;
  - `effectiveFieldType` and `typeKey`;
  - `fieldValue` (1165–1169);
  - `emitIndex` (1147–1158);
  - the `cond`, `object`, `spreadUpdate`, `lambda`, `assumeCast` and `libCall`/`extCall` cases;
  - `emitArgs` (1302–1318);
  - `narrow` and `leanIsOption`.
- `packages/translate/src/stmt.ts`:
  - `let` (296–314, including `keepsOption`);
  - `assign` (315–318);
  - `return` (346–349);
  - `thrownValue` and `tslValueEncoder` (370–400).
- `packages/translate/src/translation.ts` and `DeclarationScope` (T-OUT-01; D-05 "Interface sketch"). The scope gains a required `flows: DeclFlows` field.
- `packages/tsir/src/flows.ts` (T-FLOW-03): `programFlows`, `NO_LIBRARY_FACTS`, `DeclFlows.targetOf`, `FlowSite.checkOnly`.
- `packages/front/src/ownership/exact.ts#missingOnWidening`, exported by T-FLOW-04 (union targets, `fn` variance).
- `packages/translate/src/refusal.ts` (`TRANSLATOR_CODES`), `spec/components/008-tsl-diagnostics.md` "Translator block": `TSL-E511`–`TSL-E599` are reserved for the translator lane, and D-05 takes `TSL-E511`.
- `.plan/phases/P2-translator/tasks/T-P2-57-unconverted-record-flows-ill-typed.md`: the five probes.
- `packages/translate/test/widening-flows.test.ts`, the pin test "the whole-local assignment and a spreadMerge `props` field are not conversions today (T-P3-11 review)" (l. 227). It becomes false by design here.

## Deliverables
- **`packages/translate/src/convert.ts`** (new): `Conversion`, `conversion(from, to, site, scope)`, `applyConversion(emission, conversion)`, and the catalogue:
  - identity: same canonical type ignoring `readonly`, or records of the same shape (`shapeOfRecord`, as today);
  - record → record of another declaration: field-by-field rebuild; a slot the source lacks is `none` only when the target slot is optional;
  - record → union: the variant constructor when the source is the variant's own record (today's `ctorName`), **or a separately declared record** rebuilt into the variant record, then injected;
  - option ↔ option (`Option.map`), non-option → option (`some …`), nil → option (`none`);
  - array → array element-wise (`List.map`);
  - `fn` → `fn` eta: `fun p₁ … pₙ => do let r ← f (conv p₁) … ; pure (conv r)`, over the number of parameters the **value** declares (never the target's arity);
  - `assumeCast` non-null: `Option T` → `T` as `.getDM (TsLean.failModel TsLean.ModelError.unsupported)`, reusing `NARROW_FAIL`, with the assumption id comment kept;
  - the `keepsOption` `let` (an `index` initializer kept as `Option T`): an explicit identity case (named `declaredIndexKeepsOption`).
  - **`x!` is total (C01.10).** The behaviour decided for `x!` on `none` is the one already specified: spec 016 lists `NonNullExpression` as `modelled` ("`assumeCast` with a recorded nonNull assumption", TSL-S4), the front records an ASSUMED `nonNull` id (`lowerNonNull`), and the translator's existing narrowing failure is `TsLean.failModel TsLean.ModelError.unsupported` (`NARROW_FAIL`). So `x!` lowers to the value it asserts, and on `none` it fails as a model failure (the ASSUMED fact is violated), never as `undefined` flowing on and never as an `Option` left in a position that needs `T`. No new diagnostic code and no refusal are introduced for the well-typed case. The conversion is chosen from the **Lean** shape of the operand, not the recorded type alone: when the operand's emitted Lean value is an `Option` (including an `index` read, `field` read, `libCall` element reader or optional-chain result) and the `assumeCast` result type is not an option, the unwrap is applied; the `index` operand case (`a[xs[0]!]`, `xs[i]!.f`, `xs[i]! + 1`) must be covered, and so must a `!` on an operand already of the target type (identity: no unwrap, `!` is a comment only). Where the operand's Lean shape cannot be decided from the TSIR type, the declaration is refused `TSL-E5NN` naming the site, never emitted with an `Option` in a `T` position.
- **`packages/translate/src/expr.ts`:**
  - `emitExpr` becomes a thin wrapper: `const e = emitExprInner(expr, scope); const to = scope.flows.targetOf(expr); return to === undefined ? e : applyConversion(e, conversion(expr.type, to, site, scope))`;
  - `coerceTo` and `coerceValue` are **deleted** (moved into `convert.ts`);
  - all `coerceTo(...)` calls are removed;
  - `fieldValue` no longer wraps (the optional slot's site converts to `Option T`);
  - `emitArgs` loses `paramTypes`;
  - `assumeCast` emits its operand (converted by the site) plus the assumption comment.
- **`packages/translate/src/stmt.ts`:**
  - `let`, `return` and `throw` (declared record or union error type) no longer call `coerceTo`;
  - `assign` gets conversion from its site automatically through `emitExpr`;
  - the `keepsOption` path is kept, but relies on `convert.ts`'s named identity case.
- **`packages/translate/src/translation.ts`:**
  - builds `programFlows({ modules }, NO_LIBRARY_FACTS)` once per `translate()` call;
  - every `DeclarationScope` gets the declaration's `DeclFlows`.
- **`packages/translate/src/refusal.ts`:** the new code `TSL-E5NN` ("A value flows into a declared type the translation cannot convert to"). Take the next free number in the translator block at claim time; expected `TSL-E512`. Check `spec/components/008-tsl-diagnostics.md` and every in-flight task.
- **`spec/components/008-tsl-diagnostics.md`:** its row (append-only), plus the Change History row (CCR).
- **`packages/translate/test/convert.test.ts`** (new): the conversion catalogue table and the parity with `missingOnWidening` (Tests).
- **`packages/translate/test/flow-conversions.test.ts`** plus **`test/fixtures/flow-conversions/{input.ts,tsconfig.json}`** (new): end to end, TS → `extractProgram` → `translate()` → `lake env lean` → Node vs Lean, following the pattern of `array-index-callbacks.test.ts` and `test/support/lean-probe.ts`.
- **`packages/translate/test/widening-flows.test.ts`:** delete only the pin test at l. 227 (false by design now); the rest stays until T-FLOW-07.
- **`lean/TsLeanCorpus/**`:** regenerated; the diff is only the classes listed in the handoff.

## Interface
```ts
// packages/translate/src/convert.ts — the only module that emits a conversion term
export type Conversion =
  | { readonly k: "identity" }
  | { readonly k: "term"; readonly apply: (term: string) => string; readonly absent: readonly string[] } // `absent`: field paths filled with `none`
export function conversion(from: TsirType, to: TsirType, site: FlowRule, scope: DeclarationScope): Conversion | TranslatorRefusal
export function applyConversion(e: Emission, c: Conversion): Emission
// invariant: a `term` whose `absent` is non-empty exists only where front `missingOnWidening(from, to)` reports the same first path
// error mode: no conversion ⇒ TranslatorRefusal("TSL-E5NN", `${site.rule} at ${site.path}: ${describe(from)} → ${describe(to)} has no conversion`)
```

## Instructions
1. **Soundness precondition.** `depends_on` lists T-FLOW-04 (added by the planner): this task converts at sites the old front lists never checked, so exactness must already be enforced at every site before it lands.
   - This task starts converting at sites the old front lists do not check: whole-local `assign`, `spreadMerge` `props`, logic operands, array items, optional slots, variant injection.
   - Before T-FLOW-04 lands, a conversion that fills `note := none` at such a site would be **unrefused**: Lean gives `none` where Node reads an excess own key, the T-P3-11 witness.
   - `widening-flows.test.ts` would also go red.
2. **Start from a clean base.** Check T-OUT-01, T-P2-55 and T-FLOW-03 are `done`. Re-read `expr.ts`/`stmt.ts` as merged; names moved in T-OUT-01. Reserve the CCR (spec 008) and the code number in the claim commit.
3. **Create `convert.ts`.**
   - Move `coerceValue`'s catalogue there as it is, and make `conversion` return `Conversion`/`TranslatorRefusal`.
   - Add the `absent` list, the new cases (Deliverables) and the `keepsOption` identity case.
   - Unit-test each case in `convert.test.ts` before wiring. Each row is `(rule, from, to)` → the expected Lean term text, or the expected refusal code.
4. **Wire the single application point.**
   - Rename the switch body to `emitExprInner`. `emitExpr` applies `scope.flows.targetOf(expr)`.
   - Remove the nine `coerceTo` calls one by one, running `pnpm vitest run packages/translate` after each.
   - Remove `fieldValue`'s wrap and `emitArgs`' `paramTypes`.
   - Delete `coerceTo`.
5. **Thrown values.** At a `thrown` site under `errName = TsLean.TslValue`, keep `thrownValue`'s encoder path; the flow target is not applied there. Under a declared record or union, the site converts through `convert.ts`.
6. **Refuse instead of leaving it to Lean.** A site whose conversion is neither identity nor a catalogue case raises the new code. Delete the phrase "Everything else is left to Lean's own unification" and its behaviour.
7. **Parity with the front predicate.** In `convert.test.ts`, for every catalogue row whose conversion has a non-empty `absent`, assert `missingOnWidening(from, to, decls)?.path === absent[0]`. For every row without, assert it is `undefined`.
   - Import `missingOnWidening` from `../../front/src/ownership/exact.ts`. It is test-only; the existing `widening-flows.test.ts` already imports front sources.
   - A mismatch means the front and the translator disagree about which conversions read absent fields. That is a soundness bug: stop and fix whichever side is wrong.
8. **End-to-end probes** in `test/fixtures/flow-conversions/input.ts`, each run through extract (with `reportOwnershipOnly: false`, i.e. enforcing) → `translate()` → `lake env lean` → Node vs Lean on 2–3 inputs:

   | Probe | Expected |
   |---|---|
   | `qNonNull`: `(r: Rule \| undefined) => r!.condition` | converts (`getDM`); agrees with Node on a defined input |
   | `idxNonNull`: `(a: number[], xs: number[]) => a[xs[0]!]` (C01.10) | converts (`getDM` unwrap on the index read, so the index is a `JsNum`); agrees with Node where `xs[0]` is defined, and with `xs = []` fails as a model failure in Lean (the ASSUMED nonNull violated), the Node outcome (`a[undefined]` is `undefined`) is recorded as the ASSUMED boundary |
   | `idxNonNullField`: `(xs: {readonly a: number}[], i: number) => xs[i]!.a` and `xs[i]! + 1` | converts; agrees on in-range `i` |
   | `idxNonNullChain`: `(o: {readonly a: number[]} \| undefined, xs: number[]) => o?.a[xs[0]!]` | converts or is refused TSL-E5NN; never an `Option` in the index (record the outcome) |
   | `bangIdentity`: `(x: number) => x!` | identity, no unwrap, only the assumption comment |
   | `qTag` with a non-exact `r` | refused TSL-E305 by exactness (T-FLOW-04) |
   | `qTag` with an exact local `ra` | converts (variant injection with `note := none`); agrees |
   | whole-local `assign`, exact variant | converts |
   | whole-local `assign`, non-exact variant | refused TSL-E305 |
   | `spreadMerge` `props` into `NotedRule`, exact variant | converts |
   | `spreadMerge` `props` into `NotedRule`, non-exact variant | refused TSL-E305 |
   | logic operand `a ?? b` at a record type differing by declaration | converts |
   | array item `[x]` at `Dst[]` | converts |
   | optional slot `{ inner: x }` | converts |
   | a same-program function value passed where a `fn` of a differing record type is expected | `fn` eta, 1- and 2-parameter variants |
   | a shape with no conversion (e.g. `str` into a record through an `as unknown as`-free path the checker admits) | refused with TSL-E5NN naming rule and path |

   If a predicted outcome differs, record the actual one. **A non-exact widening that converts instead of being refused is a soundness bug: stop.**
9. **Corpus.**
   - Run `node --experimental-strip-types scripts/gen-corpus-lean.mjs` and inspect the diff. Allowed classes: an explicit `(some …)` or `none` where Lean's `Option` coercion elaborated before; a now-explicit conversion at a site that type-checked by unification before.
   - List each class with one example in the handoff, then commit the regenerated corpus and re-run `--check`.
   - Run the lake corpus build (check step 75, part of `pnpm check`).
10. **DRT:** `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → 0 divergences, 0 harness errors.
11. **Spec 008 row, CCR:** `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`. Then `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/translate/test/convert.test.ts`: the catalogue per rule and shape (records across declarations, variant injection (own record and separate declaration), option in and out, nil, arrays, `fn` 1/2/3 parameters against a 3-parameter target, non-null unwrap, optional slot, the `keepsOption` identity, the refusal row), plus the parity with `missingOnWidening`;
  - `packages/translate/test/flow-conversions.test.ts`: the end-to-end probes.
- **Deleted (waste):** the pin test "the whole-local assignment and a spreadMerge `props` field are not conversions today" in `widening-flows.test.ts`. Its premise is false by design; the property it protected is now T-FLOW-04's exactness at `place`/`slot` sites.
- **Kept unchanged (regression guards):**
  - the rest of `widening-flows.test.ts` (until T-FLOW-07), which must stay green: every rebuild is still refused;
  - every translator e2e test (`array-index-callbacks`, `array-sort`, `set-has`, `throw-values`, `null-undef`, `option-eq`, …);
  - `oracle.test.ts`.

## Acceptance criteria
- [x] Precondition — `T-FLOW-04` is `done` at claim time (enforced by `depends_on`; the handoff records it)
- [x] One conversion point — `rg -n "coerceTo|coerceValue" packages/translate/src` → no match; `rg -n "conversion\(" packages/translate/src` → only `convert.ts` and the single call in `emitExpr`
- [x] Catalogue and parity — `pnpm vitest run packages/translate/test/convert.test.ts` → all pass, parity rows included
- [x] Non-null assertion (C01.10) — `pnpm vitest run packages/translate/test/flow-conversions.test.ts` includes the four probes above and they pass; the pre-change control (`a[xs[0]!]` fails Lean elaboration with a type mismatch on `Option JsNum`) is recorded in the handoff; `rg -n "assumeCast " lean/TsLeanCorpus` shows no remaining comment-only `assumeCast` whose operand is an `Option`; mutation expectations (recorded KILLED or SURVIVED with a reason for any survivor): (N1) emit the operand unchanged under `assumeCast` (the main behaviour) KILLED by `idxNonNull`; (N2) unwrap when the operand is already `T` (`getDM` on a non-option) KILLED by `bangIdentity` (Lean elaboration); (N3) unwrap only when the recorded types differ (ignore the Lean shape) KILLED by `idxNonNull`; (N4) replace the unwrap's failure by `pure default` KILLED by the `xs = []` row.
- [x] Probes — `pnpm vitest run packages/translate/test/flow-conversions.test.ts` → all pass; each probe's actual outcome is listed in the handoff
- [x] Guard still green — `pnpm vitest run packages/translate/test/widening-flows.test.ts` → all pass (minus the deleted pin test)
- [x] External signatures unchanged — `git diff main -- lean/TsLeanCorpus | rg "FunsExternal_Template"` → no change (opaque sites are never converted; ADR-EL-013)
- [x] Corpus — `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical after regeneration; the diff classes are listed in the handoff
- [x] DRT — `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → 0 divergences, 0 harness errors
- [x] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Soundness window** (Instruction 1). This task widens where conversions happen. Only T-FLOW-04's exactness at every site keeps the new `none`-fills sound. The missing `depends_on` edge is a plan defect; honour it by hand.
- **`fn` eta arity.** Convert only the parameters the callback **value** declares. A 1-parameter callback passed to a 3-parameter calling type must not be eta-expanded to 3 (D-02 Open risks). Covered by `convert.test.ts` rows for 1-, 2- and 3-parameter callbacks.
- **Double wrapping.** `fieldValue` wrapped optional slots, and the `object` case skipped optional slots for that reason (`expr.ts:766-769`). Now the site wraps once; remove the wrap in `fieldValue`, or `some (some x)` appears. The corpus diff and `null-undef`/`option-eq` e2e tests catch this.
- **The `keepsOption` `let`** (`stmt.ts:311`) must stay an option in Lean (`const x = a[i]; if (x === undefined) …`). Its identity case is named in `convert.ts`, not a bypass in `stmt.ts`.
- **Opaque sites are never converted.** Library arguments under `NO_LIBRARY_FACTS` and all `extCall` arguments: external signatures are built from the call site, and users implement them (ADR-EL-013).
- **Refusal ≠ exception.** A `TranslatorRefusal` refuses the declaration (and users via TSL-E507), with the located message. It never throws out of `translate()` (D-05 error modes).
- **Code number collision.** D-05 took `TSL-E511`; other epics may take more. Allocate at claim and re-check at merge.

## Out of scope
- The catalogue-backed `LibraryFlowFacts` and conversions of library arguments and callbacks: T-FLOW-06.
- Encoding thrown values from value forms (TSL-E509's remaining cases): T-VAL-05.
- Deleting `widening-flows.test.ts` and adding the source guard: T-FLOW-07.
- SMT sort checks at sites: T-FLOW-09.
- The bracket negative-index semantics (T-BLT-13, which must land first) and the `Option (Option T)` from an index into an array of optionals (T-BLT-15, after this task). The `x!` rows here use arrays of non-optionals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T23:15Z · impl-T-FLOW-05 · claimed → review
- Did: `packages/translate/src/convert.ts` (new) is the one conversion point: `conversion(from, to, site, scope)` (identity; record rebuild with `absent` paths; variant injection of the union's own variant record and of a separately declared record, rebuilt as the variant its discriminant names; a variant record into a record that holds its tag; option `some`/`none`/`Option.map`; arrays `List.map`; `fn` eta over the value's parameters; the non-null unwrap), `applyConversion`, `declaredIndexKeepsOption`/`keptIndexConversion` (the named `keepsOption` identity case), `spreadReadAt`, `siteOf`. `emitExpr` is a thin wrapper over `emitExprInner` and applies `scope.flows`' target of the expression once; `coerceTo`, `coerceValue`, `fieldValue`, `effectiveFieldType`, `emitArgs`' `paramTypes` and the nine `coerceTo` call sites are deleted. `DeclarationScope.flows` (`funs.ts`, `scope.ts`, `translation.ts`). New code `TSL-E512` (`refusal.ts`, spec 008 row + rev 1.31, `spec/README.md` rev 1.198, CCR-EL-196). Tests: `convert.test.ts` (57 tests incl. parity with `missingOnWidening`), `flow-conversions.test.ts` + fixture `flow-conversions/{input.ts,tsconfig.json,unchecked/}` (added to `SPAWNING_TESTS` in `vitest.config.ts`); the pin test of `widening-flows.test.ts` is deleted and `assign.value`/`spreadMerge.props` joined its "known conversion sites"; hand-built TSIR in `stmt`/`expr`/`local-callee`/`wellformed` tests repaired (see Deviations 5). Corpus regenerated by its generator: 3 files, one class.
- Acceptance (real exit codes, in the worktree `../tsl-T-FLOW-05`, base 22bc45b8):
  - Precondition: T-FLOW-04 `done` at claim time (also T-FLOW-03, T-OUT-01, T-BLT-10, T-BLT-13, T-P2-55). OK.
  - `rg -n "coerceTo|coerceValue" packages/translate/src` → no match (exit 1); `rg -n "conversion\(" packages/translate/src` → `convert.ts` (definition, internal uses, doc) and the single call in `expr.ts#emitExpr`.
  - `pnpm vitest run packages/translate/test/convert.test.ts` → exit 0, 57 passed (catalogue and parity rows, identities, refusals, the unwrap, calling-arity, `spreadReadAt`).
  - `pnpm vitest run packages/translate/test/flow-conversions.test.ts` → exit 0, 5 passed (real Lean, 38 + 8 guarded rows). Pre-change control (old translator at 22bc45b8, same fixture, `lake env lean`): `a[xs[0]!]` fails with `Application type mismatch: Array.getIndex xs (JsNum.int 0) has type Option JsNum but is expected to have type JsNum` (`return TsLean.Array.getIndex a (TsLean.Array.getIndex xs (TsLean.JsNum.int 0))`), and `qNonNull` with `Invalid field condition: Option.condition`.
  - `pnpm vitest run packages/translate/test/widening-flows.test.ts` → exit 0, 15 passed. Whole `packages/translate` project: 54 files, 501 tests passed (before the late tests); the final tests are in the `pnpm check` run.
  - `rg -n "assumeCast " lean/TsLeanCorpus` → no match. `git diff main -- lean/TsLeanCorpus | rg FunsExternal_Template` → no match (exit 1).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → wrote 129 files; `--check` → exit 0, 129 byte-identical. `scripts/gen-tsir-goldens.mjs --check` → exit 0, 48 identical (no front change).
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0 (`lake build TsLeanCorpus TsLeanProofs` ok; 586 theorems PROVEN; audit clean); the digest file is byte-identical to main's, so the claims comparison (`diff <(git show main:… | jq …) <(jq …)`) is empty.
  - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → exit 0, PASS, 86 functions, 16603 cases (agree 14591, outside the model 2012), divergences 0, flaky 0, harness 0.
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 each (194 registered, 194 cited).
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (280 tasks); `node .tasks/tracker.mjs` 0 with the task `claimed` (V8 clean with the added touches), exit 1 only after the status flip because TRACKER.md is regenerated on main at merge (T-BLT-10/13 precedent).
  - `pnpm check` → exit 0 ("run-check: all steps passed"), 219 files, 7005 tests, 7002 passed, exactly 3 `KNOWN-FAILURE` lines (`tests/differential/evaluate-decision.differential.test.ts`). Run on commit 19b0b42e after the last code change (only this entry and the status flip follow).
- Tree: `b75a75ad12e27326b14d81b90bbaf66e348b144d` (19b0b42e); base 22bc45b8 (claim commit on main).
- Baseline-only: yes (the 3 known failures; every step passed).
- Probes (outcomes of the table of Instruction 8; ran through `extractProgram` enforcing, `translate()`, `lake env lean`, Node vs Lean):
  - `qNonNull` converts (`getDM`); agrees on a defined input; `undefined` is a Lean model error, a TypeError in Node (the ASSUMED boundary).
  - `idxNonNull` (`a[xs[0]!]`) converts; agrees where `xs[0]` is defined (also out-of-range and negative values: `none`); `xs = []`: Lean fails as a model failure, Node reads `a[undefined]` = `undefined` (recorded ASSUMED boundary).
  - `idxNonNullField` (`xs[i]!.a`) and `idxNonNullPlus` (`xs[i]! + 1`) convert and agree in range; out of range Lean fails (Node throws, resp. gives `NaN`).
  - `idxNonNullChain` (`o?.a[xs[0]!]`) converts (never an `Option` in the index); the chain short-circuits before the assertion (`o` undefined with `xs = []` is `none` in both); `o` defined with `xs = []` fails in Lean (Node: `undefined`).
  - `bangIdentity` (`x!` on a number): identity, the assumption comment only, no unwrap. `bangPlain` (no `noUncheckedIndexedAccess`) unwraps the read.
  - `qTag` non-exact (`r: RA` parameter) refused TSL-E305; `qTagExact` (exact local `ra`) converts (`Union_Tag.A (let x := ra; { note := none })`), agrees. Whole-local `assign` exact converts, non-exact refused TSL-E305.
  - `spreadMerge` `props`, logic operand, array item with a field FILLED by `none` (`mergeExact`, `logicOperandAbsent`, `arrayItemAbsent`) are all refused TSL-E305, not converted: the nested value is a local (or a parameter) and R-Exact's deep reading refuses a nested local; the table's "exact variant converts" row is therefore unreachable through the extractor. The conversions of those sites are exercised with a rebuild that fills no field (`mergeDrop`, `logicOperand`, `arrayItem`, `bangRecordDrop`), which converts and agrees.
  - Optional slot `{ inner: s }` converts (`some` once; no `some (some`). `fn` eta: 1- and 2-parameter values, and a 1-parameter value at a 3-parameter same-program calling type (`etaShort`), agree.
  - No-conversion shape: `x as number` over `number | undefined` (`castOption`) is extracted by the front and refused by the translator `TSL-E512: self at body[0].value.arg: num | undefined → num has no conversion` (before: ill-typed Lean). The `str` into a record shape of the table is refused earlier by the front (T-P3-15 `nonRecordFlow`, TSL-E305), so `castOption` is the E512 witness reachable from TypeScript; `convert.test.ts` has the refusal rows (str → record, union → union, tuple of records, more parameters than the calling type, `as` without `!`, …).
- Mutations (implementation and new tests; each run against `flow-conversions.test.ts` + `convert.test.ts` unless noted; the script is `.tmp/mutate.py`, not committed):
  - N1 operand emitted unchanged under `assumeCast` (no unwrap): KILLED (Lean type mismatch on `idxNonNull`, `qNonNull`, … and `convert.test.ts`).
  - N2 unwrap also a non-option operand: KILLED (`bangIdentity` and `bangPlain`: Lean cannot evaluate `getDM` on a `JsNum`; `convert.test.ts` identity row).
  - N3 unwrap only when the recorded types differ: SURVIVED, an EQUIVALENT mutant in this design: the unwrap is reached only when `plan` found no conversion, i.e. when the recorded types differ, and every emitter narrows an `Option` exactly when the recorded type is not an option (`emitIndex`, `narrow`, the optional-field read, `libCall` rows), so the Lean shape of the operand IS the recorded one. The case the task text imagines (recorded types equal, Lean value an `Option`) does not exist: the `keepsOption` `let` is the only kept `Option` and it never reaches an `assumeCast`.
  - N4 failure replaced by `pure default`: KILLED (`default` has no instance; and, isolated with a hand-patched `JsNum` default on `idxNonNull` alone, the in-range row passes and the `xs = []` row fails the guard).
  - Own mutations: emitExpr never converts K; absent paths not recorded K; value into option wrapped twice K; `fn` eta at the target arity without the flag K; variant injection by position instead of by tag K; unwrap allowed for an `as` cast K; logic left operand not taken at `Option` K (null-undef, option-eq, truthiness); set spread converted to the array type K (frac-search, sourcemap); `keepsOption` conversion skipped K (after the `unchecked/` rows were added; it survived before them); tag slot of a variant record into a record not filled K; `calling` ignored K; spread read through an absent fill K (after the `spreadReadAt` unit rows were added; it survived before them). SURVIVED: the thrown-site skip under `TslValue` (M10): equivalent through the extractor, because the front refuses a function that throws two types (`throw 7` and `throw undefined`), so a thrown site under the opaque carrier has a target whose Lean type is the value's.
- Regenerated artifacts: changed: `lean/TsLeanCorpus/Apps/{PolicyFieldOptions,PolicyHistoryOptions,PolicyRelationshipSignature}.lean` only (generator `gen-corpus-lean.mjs`, run after `gen-tsir-goldens.mjs --check`; the TSIR goldens are unchanged). One class, an explicit `(some …)` where Lean's `Option` coercion elaborated before: `({ fields := x.fields } : Record_FieldOptions)` → `({ fields := (some x.fields) } : …)` for a required `fields: string[]` rebuilt into the optional `fields?`, and `depth` likewise (4 lines in 3 files; the old catalogue compared the effective field types, found them different and then fell back to the bare read). Digest: unchanged (the claims part and the file). Source maps unchanged (47 modules). Front census `qadi.json`: regenerated by `scripts/tsl-census.mjs` in a worktree at the base commit and on the branch, `cmp` identical (the front is untouched); the committed file differs from both regenerations (qadi checkout drift, present on main), so it is not part of this change and was restored. Real code (read-only, extract → translate of qadi's core in both trees): 152 declarations, identical outcomes, the same 5 translator refusals (TSL-E502 constants), no TSL-E512, one Lean line differs (`fieldsKey` in `Src/Policy.lean`, the same `some` class).
- Flakes: none (the one `pnpm check` and the vitest runs were stable; load average 17 to 30 from other agents).
- Evidence: commits 7b876831 and 19b0b42e on branch `tsl/T-FLOW-05-conversion-point`; the control output above.
- Deviations:
  1. `programFlows` is not called once per translation: the declaration's `DeclFlows` is built from its EMISSION source (`names.source`, the function after `withEmissionNames` renames its locals; the nodes are rebuilt, so a program-level identity-keyed `targetOf` would miss them). The `ProgramFlowContext` is built once per `translate()` (`programFlowContext`), a callee the program does not contain gets no parameter sites (its users are TSL-E507 anyway). Accepted: same sites, same targets. Rejected alternative: none.
  2. Interface: `conversion(from, to, site, scope)` takes a `ConversionSite { rule, path, nonNull?, calling? }` (the refusal needs the path) instead of a bare `FlowRule`; `applyConversion(e, c, scope)` takes the scope (fresh names); `Conversion` has a third variant `unwrap` (the unwrap binds through `getDM`, so it is monadic). Accepted.
  3. `site.calling` (set by `emitExpr` for every site): a function value is adapted to the arity of the TARGET (the extra parameters bound and dropped, as JavaScript ignores extra arguments), because a 1-parameter callback at a 3-parameter same-program parameter was emitted ill-typed (`apply3 f …`, pre-existing, reproduced). `conversion()` without the flag is the value's arity exactly as the task and `convert.test.ts` rows say (never expanded). T-FLOW-06 must pass `calling: false` for library parameters (the row picks the callback shape by the callback's arity). Accepted; flagged for T-FLOW-06.
  4. `x!`: only an `assumeCast` whose assumption is `a:nonNull.N` unwraps. An `as` cast `T | undefined` → `T` is now TSL-E512 (before: ill-typed Lean). Accepted; spec 008 row.
  5. Hand-built TSIR in existing tests was ill-typed in ways Lean's unification used to tolerate and the sites now reject (a `bool` returned at `num`, a number returned at `void`, assignment to an undeclared local, `l:f` called without being declared, an array literal typed `num`, a spread update with no record). Repaired in `stmt.test.ts`, `expr.test.ts`, `local-callee.test.ts`, `wellformed.test.ts`; `widening-flows.test.ts` sweep: fillers beside the probe in a `cond` are copies of the probe and a `let` of a lambda is declared at the lambda's type (otherwise the declaration is refused and the sweep sees nothing). These files were added to `touches` with `funs.ts`, `scope.ts`, `vitest.config.ts`, `spec/README.md`; `node .tasks/tracker.mjs` is clean.
  6. `valueLogic`: its same-Lean-type check of the operands is replaced by the operands' conversions (a `||` over records of two declarations now converts); `0 || ""` still refuses TSL-E500 (a conversion refusal under a value `||`/`&&` is reported as TSL-E500, the existing message); the left operand of `&&` (no site) keeps the check.
  7. `[...set]` in an array literal: the set is not converted to the array type (the emission takes the set's values itself); `a ?? b` / `a || b` take the left operand at `Option` of the result (the logic consumes the `Option`). Both are `emitExpr` overrides, not second conversion points.
  8. Variant record → record that holds the tag (`throw { _tag: "A", n } as A`, T-P2-39 shape): the missing tag slot is the variant's own tag, filled with its literal (not a `none`-fill). Accepted; unit row in `convert.test.ts`.
- Open (gaps; the first needs filing by the filer, none is filed by me):
  1. SOUNDNESS, front, pre-existing on main: anonymous object types with the same property names and different property types are conflated into ONE record declaration. `function f(xs: { readonly a: number }[])` and `function g(o: { readonly a: number[] })` in one module give a single `t:…#RecordA` with `a: number[]`, so `f`'s parameter silently has the wrong element type (found by the first draft of the fixture: Lean rejected `nonNull.a`). Needs a finding and a task (front `types.ts`, naming of anonymous records). My fixture uses named interfaces to avoid it.
  2. `qadi-e2e.json` (`tsl-census.mjs --translate`) was not regenerated: it builds Lean in a cache inside the qadi checkout (writes under `../qadi/node_modules/.cache`), which this task may not touch. The read-only comparison above shows no new refusal and one `some` line; whoever may write there should rerun it (expected: unchanged counts).
  3. The table rows "spreadMerge props / array item / logic operand, exact variant, converts" are not reachable from TypeScript while R-Exact's deep reading refuses a nested local: they convert only when no field is filled with `none`. A deeper exactness (a nested local initialised by a literal) is a front task if the owner wants those rows to convert; nothing unsound today.
  4. `Option (Option T)` from an index into an array of optionals: T-BLT-15 (out of scope). Library argument conversions: T-FLOW-06 (it must set `calling: false`, see Deviation 3).
- Next: T-FLOW-06 builds on `conversion`/`applyConversion` (library facts become sites; pass `calling: false` for library callbacks; delete `interimLibraryFlowFacts`). T-VAL-05 renders the thrown-value encoder (kept in `stmt.ts#thrownValue`; `emitExpr` leaves a thrown site under `TsLean.TslValue` unconverted). T-FLOW-07 deletes `widening-flows.test.ts`.

### 2026-10-05T00:01Z · reviewer-T-FLOW-05 · review → in-progress (CHANGES REQUESTED)
- Did: read the diff against Deliverables / Out of scope / Pitfalls; re-ran every acceptance command on 50d35b08 (not rebased: changes requested, so no full `pnpm check`); ~150 throwaway Node-vs-Lean probes of conversion shapes beyond the fixture, each run on the clean base (22bc45b8) and on the branch; 31 mutations. Verdict: the design is sound and the acceptance list is met, but the change regresses one class of programs that built and agreed with Node before (F1, small fix, verified), and a pre-existing front hole becomes a silent miscompile at one new site (F2, to be filed on the front, not fixable here).
- Acceptance (re-run, real exit codes, in the worktree on 50d35b08):
  - `rg -n "coerceTo|coerceValue" packages/translate/src` exit 1 (no match); `rg -n "conversion\(" packages/translate/src` exit 0: `convert.ts` (definition, doc, `keptIndexConversion`, `spreadReadAt`) and the single call in `expr.ts#emitExpr`; `rg -n "assumeCast " lean/TsLeanCorpus` exit 1; `git diff main -- lean/TsLeanCorpus | rg FunsExternal_Template` exit 1.
  - `pnpm vitest run packages/translate/test/convert.test.ts` exit 0, 57 passed; `... flow-conversions.test.ts widening-flows.test.ts` exit 0, 20 passed; `pnpm vitest run packages/translate` (clean checkout of HEAD) exit 0, 54 files, 511 tests.
  - `gen-tsir-goldens.mjs --check` exit 0 (48); `gen-corpus-lean.mjs --check` exit 0 (129); `pnpm ts-lean verify --gate --report ... --digest ...` exit 0 (586 PROVEN, build ok, audit clean); the digest file `diff`s empty against main's.
  - DRT: `drt --profile pr` exit 0 (16603 cases, 0 divergences); `--profile nightly` exit 0 (1,000,070 cases, PASS); on 22bc45b8 and on 50d35b08 the `pr.json`/`divergences.json` and `nightly.json`/`divergences.json` are `cmp`-identical.
  - `check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` exit 0 (194/194); `pnpm typecheck:packages` 0; `check-front-hygiene.mjs` 0; `check-plan.mjs` 0 (280 tasks); `node .tasks/tracker.mjs` exit 1 only because TRACKER.md is regenerated on main at merge (expected, as the implementer said).
  - C01.10 probes: `a[xs[0]!]`, `xs[i]!.a`, `xs[i]! + 1`, `o?.a[xs[0]!]`, `x!` on a number all convert and agree (flow-conversions.test.ts), and my own `x!` rows (see F-notes) agree, including the lazy positions: `n > 0 ? xs[0]! : 0`, `xs.length > 0 && xs[0]! > 1`, `xs.length === 0 || xs[0]! > 1`, `y ?? xs[0]!`, `while (n > 0 && xs[n-1]! > 100)`, a `for` body, a `try`, a `switch` case, a lambda body: the `getDM` binding is never run in a branch Node does not run. Old translator control (22bc45b8): every one of them was ill-typed Lean (`Type mismatch` / `Application type mismatch`).
  - Census: `scripts/tsl-census.mjs` run on 22bc45b8 and on 50d35b08: `.reports/tsl/census/qadi.json` `cmp` identical (the front is untouched). qadi core extract (`ts-lean extract --project ../qadi/packages/core/tsconfig.src.json --json`, read-only) then `translate()` with the base and the branch translator on the same TSIR: 152 declarations, the same 5 refusals (TSL-E502), per-declaration outcomes identical, one emitted line differs (`fieldsKey`: `fields := x.fields` to `fields := (some x.fields)`), no TSL-E512.
- Tree: unchanged (reviewer changes only this entry). Base 22bc45b8; main has since moved (see Next).
- Baseline-only: not applicable (no full gate: changes requested).
- Probes: 31 mutations, 28 killed, 3 survivors, all equivalent (details under "Mutations"). ~150 differential probes old vs new (details under "Probe results"); my harness and fixtures are in `.tmp/rv-probes/` (README.txt; never commit).
- Findings (checklist for the implementer):
  - [x] F1 REGRESSION (previously built and agreed with Node, now ill-typed Lean, loud, fails the Lean build of the project): a local declared `U | undefined` where `U` is a union, narrowed by assignment to one variant and used at that variant. `convert.ts` now converts the `let` / assignment to the DECLARED type (`Option Union_Shape`), but `expr.ts#narrow` handles only declared-option -> payload and declared-union -> variant, never declared `Option<U>` read at a variant of `U`. The var use then injects the variant constructor again: `Union_Shape.c s_some` with `s_some : Union_Shape` (`Application type mismatch`), or projects `.r` out of the union (`Invalid field r`). Witnesses (all `agrees` before, `LEAN-ERROR` now): `const c: Circ = {...}; const s: Shape | undefined = n > 0 ? c : undefined; return s === undefined ? "u" : shapeText(s)`; `let s: Shape | undefined = undefined; if (n > 0) { s = c } ...`; `const s: Shape | undefined = c; if (s === undefined) return "u"; return shapeText(s)`; `... if (s !== undefined && s.kind === "c") return "C" + s.r`; `shapeText(s!)`. The same read of a PARAMETER `s: Shape | undefined` (`if (s !== undefined && s.kind === "c") ...`) was already ill-typed on main, so the root cause is `narrow`, which the new `let` conversion exposes for locals. Verified fix (7 lines, in a scratch tree, not committed): in `narrow`, before the `declared is option` case, when `declared.k === "option"` and `unionOf(declared.some)` is the union of the `variant` the use reads, bind `x_some <- x.getDM FAIL` and then `x_<tag> <- (asFn x_some).getDM FAIL` and return the second; with it all eight witnesses plus the parameter case agree with Node. Add the rows to `flow-conversions` (fixture + guards), plus a unit row, and re-run the corpus/qadi comparison.
  - [x] F2 (decision for the lead; fix belongs to the front, T-FLOW-04's R-Exact, not to this task): R-Exact accepts a conditional (and presumably any choice) between two exact locals of DIFFERENT declared widths. `notedText(n > 0 ? a : b)` with `a: Rule` (exact) and `b: NotedRule` carrying `note: "n"`: the checker types the conditional `Rule` (subtype reduction), the translator rebuilds `b` to `Rule` (dropping `note`) and then `Rule -> NotedRule` fills `note := none`; Node reads `"bn"`, Lean `"b-"`. Silent. Identical on main for the let / argument / return sites (c1, c2, c8 diverge on 22bc45b8 too); this task adds ONE new reachable site, the whole-local assignment (`let m: NotedRule = b; m = n > 0 ? a : b`), which was a loud Lean error on main and is now a silent divergence (c4). All the array item / slot / logic-operand / spread variants of the same shape are refused TSL-E305 (nested values are not provably exact). Cause (read of `flowExact`): the leaves of a choice are judged exact at their own types, not at the type the choice is recorded at. I recommend filing a front task (flowExact: a leaf whose type differs from the choice's recorded type is not exact for the widening); it does not need to block this task if the lead accepts that, but state the decision in the next handoff.
  - [x] F3 (small, mechanical): after the rebase (main moved 14+ commits): `spec/README.md` is at revision 1.198 on main (CCR-EL-197): keep both Change History rows, renumber this one 1.199 (CCR-EL-196 stays), re-run the three spec checks; `vitest.config.ts` conflicts with T-TRK-06 (gherkin timeouts, rule (e) pins every project's timeouts): keep `flow-conversions.test.ts` in `SPAWNING_TESTS` and check `tests/vitest-projects.test.ts`; `packages/translate/test/{program,sourcemap,translation}.test.ts` and `support/goldens.ts` changed on main; then the full `pnpm check`.
  - Not findings, recorded so nobody re-derives them: see "Rulings" and "Probe results".
- Rulings on the 8 deviations: (1) per-declaration `DeclFlows` from the renamed emission source: ACCEPT (same sites and targets as the front; identity-keyed `targetOf` needs the emitted node objects; the translator uses `NO_LIBRARY_FACTS` while the front still uses the interim facts, which is the intended gap until T-FLOW-06). (2) interface: ACCEPT. (3) `calling` set for every site: ACCEPT, sound (JavaScript ignores extra arguments; probes with 1-parameter, 2-parameter, 0-parameter values and module functions at 2- and 3-parameter same-program parameters agree; a value that declares MORE parameters than the target, e.g. `(a, b?) => ...` at `(a) => ...`, is refused TSL-E512, conservative, ill-typed before). T-FLOW-06's task text does NOT say `calling: false` is needed: its pitfall ("callback arity versus calling type") states the goal but not the flag, and `emitExpr` sets `calling: true` for every site, so T-FLOW-06 would expand a 1-parameter callback to the 3-parameter calling type. The lead must add to T-FLOW-06 Instructions: library `parameter` sites pass `calling: false` (or `emitExpr` derives it from the callee kind). (4) only `a:nonNull.N` unwraps; an `as` from option to payload is TSL-E512: ACCEPT. Not a regression: all nine `as` shapes probed (`(x as number) + 1`, `const y = x as number`, `f(x as number)`, `(x as number) === 1`, `(x as string).length`, `xs[i] as number`, `x as number` over `number | null`, `s as Circ` union to variant, in checked and unchecked mode) were ill-typed Lean on the base and are located refusals now; no program that built before is refused. Worth a later task: `xs[i] as number` is a common idiom and could follow the `!` semantics. (5) test repairs: ACCEPT, no gate weakened (the hand-built TSIR was ill-typed; the `cond` filler change in `widening-flows.test.ts` keeps the sweep non-vacuous, and F2 shows the sweep does not cover unequal-width arms). (6) `valueLogic`: ACCEPT (`0 || ""` stays TSL-E500, pinned by truthiness.test.ts; `a || b` over two record declarations now converts and agrees; before it was E500 or `Type mismatch`). (7)/(8) `[...set]` and `a ?? b` overrides: ACCEPT, they go through `conversion` with another `to`; the variant-record-into-record-with-tag fill: ACCEPT (unit row, p09 probes agree).
- Probe results (old = 22bc45b8, new = 50d35b08, Node vs real Lean, 12 fixtures): improvements (ill-typed or divergent before, agree now): record widening in let / return / argument / array (p01-p04), cond arms, `??` and `||` over records, optional slots, record into variant (own record, separately declared, array of variants, option of variants, a field holding a variant, `return`, argument, assignment, spread), fn eta (1-, 2-, 0-parameter values, module functions, 3-parameter targets), every `x!` shape above. Refusals instead of ill-typed Lean: `as` casts (9 shapes), callbacks with optional parameters at a shorter calling type (E512), a union of two variant records into a union (E512). Aliasing: every array alias plus mutation shape (push, reverse, sort-like, `length = 0`, index assignment, mutation through a closure, a callee that mutates its parameter, nested arrays) is refused TSL-E313 / TSL-E314 by ownership before conversion is reached, so the `List.map` copy is not observable; all excess-key shapes (a `wide` constant widened to `Rule` then to `NotedRule`, through an array, an option, a slot, a spread, a return, a function result, a cond of equal types) are refused TSL-E305, none converts. Unchanged old/new (not this task): the narrowed-optional-function call `g(x)` throws a front `internal error: call of local l:g` out of `extractProgram` (also on main; a `ts-lean internal error` thrown as an exception, not a refusal); `{...optionalSource, ...requiredSource}` into a required slot throws `emitExpr: spreadMerge required field p has only an optional source` out of `translate()` (also on main; an exception, not a refusal); `xs[i]?.f` over `(T | undefined)[]` is ill-typed (T-BLT-15's area); `xs.pop()!` is TSL-E313.
- Mutations (31; `.tmp/rv-mutate.py`, `.tmp/rv-mutate2.py`; each against convert, flow-conversions, widening-flows, null-undef, option-eq, truthiness, throw-values, stmt, expr, local-callee, wellformed, array-index-callbacks, plus frac-search and sourcemap for the second set): N1 unwrap not applied K; N2 unwrap also on a non-option K; N3 unwrap only when the recorded types differ SURVIVED; N4 failure replaced by `pure default` K (a compile failure; a type-correct replacement, `getD`, is not needed: the `xs = []` rows assert the failure); R1 `absent` forgotten in the term K; R2 nil into option as `some` K; R3 fn eta skipped K; R4 variant injection takes the last variant K; R5 conversion applied twice K; R7 E512 refusal dropped K; R8 array element conversion dropped K; R9 `Option.map` dropped K; R10 eta result conversion dropped K; R11 eta parameter direction swapped K; R12 `castTo` (checkOnly) site converted SURVIVED; R13 separately declared record injection disabled K; R14 value into option not wrapped K; R15 thrown skip under `TslValue` removed SURVIVED; R16 `as` cast unwrap allowed K; R17 `calling` ignored K; R18 nested absent dropped K; R19 kept-index conversion skipped K; R20 `a ?? b` left operand not taken at Option K; M5 emitExpr never converts K; M7 `some` twice K; M8 eta at the target arity without the flag K; M13 set spread converted to the array type K; M15 tag slot of a variant record not filled K; M17 spread read through an absent fill K; R21 unwrap without the `nonNull` id check K; R22 own-variant shortcut dropped K. Survivors: N3 is a tautology of the code (the unwrap branch is reached only after `plan` found no conversion, which is exactly when `typeKey(from) !== typeKey(to)`); the task's reading ("Lean shape rather than recorded type") has no witness because every emitter narrows an `Option` exactly when the recorded type is not an option (`bangPlain`, `k1`-`k6` in unchecked mode, `xs.find(...)!` agree; `m.get(k)!` is ill-typed on both sides for an unrelated reason, the external `Map.prototype.get` is not in the corpus signature file), so no test can kill it and none is owed. R12 is equivalent by ordering: the `self` site is registered before the `castTo` site of the same node, so the `!built.has` guard already keeps the first. R15 is equivalent through the extractor: 16 thrown shapes (numbers, strings, literal unions, arrays, options, records, a rethrown catch binding, a lambda that throws) translate to identical text with and without the skip, because the front refuses a function that throws two types (TSL-E240); it is not equivalent for hand-built TSIR whose thrown type differs from the value's (a unit row in `stmt.test.ts` would kill it: optional, not requested).
- Gaps listed by the implementer, for the lead to file (I filed nothing): (a) anonymous-record same-name merge: already T-CHK-11. (b) `qadi-e2e.json`: nothing gates or reads the committed file: `tests/tsl-census-e2e.test.ts` runs `e2eCensus` on synthetic rows only, and `scripts/tsl-census.mjs --translate` is the only writer; so nothing fails if it is stale, and my read-only extract-and-translate comparison stands in for it (152 declarations identical, 5 TSL-E502 refusals unchanged). (c) exactness-refused rows that could convert (a nested local not provably exact: TSL-E305): not a soundness concern, they are over-refusals; their conversions are exercised e2e in real Lean in my probes (a nested record absent fill `BoxR -> BoxN`, an array `Rule[] -> NotedRule[]`, an optional slot, a variant injection), so the unit rows are not the only coverage. Additional items for the lead to file: F2 (front); the two pre-existing exceptions above (front internal error on a call of a narrowed optional function local; the `spreadMerge ... only an optional source` Error out of `translate()`), both violating "refusal, not exception".
- Next: implementer: fix F1 (+ tests), rebase (F3), re-run the acceptance list and the full `pnpm check` once, set `review`. I will re-review: steps 1-4 on the new diff, the F1 tests and mutations, then the full gate and merge.

### 2026-10-05T02:30Z · impl-T-FLOW-05 · in-progress → review
- Did: F1, F2, F3 of the review, plus the optional unit row.
  - F1 (`packages/translate/src/expr.ts#narrow`): a local declared `Option U` read at a variant of `U` binds `x_some <- x.getDM FAIL`, then `x_<tag> <- (asFn x_some).getDM FAIL` (both model failures if the checker's narrowing were wrong). Fixture rows `optCond`, `optLetAssign`, `optDirect`, `optVariantField`, `optBang`, `optParam` (the parameter case, ill-typed on main too) in `flow-conversions` (Node vs real Lean; Shape is a union of anonymous variants, as in the reviewer's witnesses) and a unit row in `expr.test.ts`. A first run of my own mutation script reverted this uncommitted source edit (`git checkout` of the mutated file); I noticed when the Lean rows failed and re-applied it (commit d47a43b6 follows the tests).
  - F2 (`packages/front/src/ownership/exact.ts#flowExact`, decided by the lead to be fixed here): the leaves of a choice were judged at the type of a site that had no target (`flowExact(site.value, undefined)`), i.e. each at its OWN type. A choice is now judged at the type it is RECORDED at (`target ?? typeOf(expr)`), so a leaf wider than the recorded type (`b: NotedRule` in `n > 0 ? a : b` typed `Rule`) is refused TSL-E305. The same hole existed for the spread of a conditional (lowered to a `spreadMerge` with a `when`, recorded `Rule`, copying b's `note`): each spread source is now also required to have its keys within the merge's recorded type (`keysWithin` in `sourcesExact`). New `packages/front/test/choice-width.test.ts` + fixture `fixtures/choice-width/`: the wider arm refused at let, argument, return, whole-local assignment, array item, slot, `??` operand, `||` operand, spread of a conditional, a conditional of calls, and `Object.keys` of a conditional (17 tests); controls (same-width arms, both arms wide) extracted. The accepted same-width cases have Node-vs-Lean rows in `flow-conversions` (`sameWidthLet/Argument/Assign`, `bothWide`: agree).
  - F3: rebased onto main (three times as main moved; last at 550da0f6+). `spec/README.md`: our row is now 1.199 (CCR-EL-196), main's 1.198 (CCR-EL-197) and the older rows kept; spec 008 stays 1.31; the three spec checks exit 0 (195 registered, 195 cited). `vitest.config.ts` merged cleanly (our `flow-conversions.test.ts` line, T-TRK-06's `TIMEOUTS`); `tests/vitest-projects.test.ts` 7 passed.
  - Thrown-site unit row (`stmt.test.ts`, hand-built TSIR, `throws: number | undefined`, `throw 7` under `TslValue`): expects `throwJs (TsLean.Oracle.encNum (TsLean.JsNum.int 7))`; kills R15/M10.
- Acceptance (real exit codes, worktree `../tsl-T-FLOW-05`; the task file was set back to `claimed` for the gates so that TRACKER.md, regenerated on main, matches; it is `review` in the final commit):
  - `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `node .tasks/tracker.mjs` 0 (113 tasks); `check-plan` 0 (280); spec checks 0/0/0.
  - `gen-tsir-goldens --check` 0 (48 byte-identical); `gen-corpus-lean --check` 0 (129); `pnpm ts-lean verify --gate --report ... --digest ...` 0 (586 PROVEN), digest file unchanged (git shows no diff).
  - DRT: `drt --profile pr` 0 (16603 cases, 0 divergences, 0 harness), then `--profile nightly --jobs 4` 0 (1000070 cases, 0 divergences, 0 flaky, 0 harness); tracked `pr.json`, `nightly.json`, `divergences.json` unchanged (`git status` clean for `.reports/tsl/drt`).
  - Census: `scripts/tsl-census.mjs` on the branch and in a clean worktree of main: `qadi.json` `cmp` identical (so the F2 change refuses no qadi declaration). Corpus goldens and Lean unchanged by F2 (no corpus program is a wider-arm choice).
  - Targeted: `packages/front/test/choice-width.test.ts` + `packages/front/test/ownership*` + `widening-flows.test.ts`: 8 files, 2885 tests passed; `flow-conversions.test.ts` + `expr.test.ts` pass (Lean rows included).
  - `pnpm check` exit 0 ("run-check: all steps passed"), 223 files, 7081 tests, 7078 passed, exactly 3 `KNOWN-FAILURE` lines (`evaluate-decision.differential`); started at 1-min load 21; no `tsrunner.property` flake.
- Tree: `da85fb89e12987527138e1f45cd1019e7b5b8577` (c32ff686, the code; this entry and the status flip follow). Base: main at 550da0f6.
- Baseline-only: yes.
- Probes / mutations of this round:
  - KILLED: F1a (the `Option U` narrowing disabled) by `expr.test.ts` and the `opt*` Lean rows; F2a (leaves judged at the target only, the old behaviour) by `choice-width` (every `wide*` site except the ones with a target); F2b (spread-source keys not checked) by `wideSpread`; M10 / R15 (thrown skip under `TslValue` removed) by the new `stmt.test.ts` row.
  - SURVIVED, then the code removed (a change nothing needed): F2c (spreadUpdate base keys within its type) and F2d (looking through an option in the same-type test of a `var`/`call` leaf). Neither is in the final diff.
  - Equivalent mutants, recorded as the reviewer ruled: N3 (unwrap only when the recorded types differ: the unwrap branch is reached only after `plan` found no conversion, i.e. exactly when they differ) and R12 (the `castTo` check-only site converted: `castTo` has `checkOnly`, `siteOf` ignores it, and the cast's own type is the converted one).
  - Finding while testing F2: `{ ...(n > 0 ? a : b) }` is lowered to a `spreadMerge` whose recorded type is the conditional's (`Rule`), so the translator copied only the declared fields and the Node-vs-Lean row (`b` with `note`) diverged ("bn" vs "b-") although the front accepted it. Fixed in the same place as F2 (see above); the row was removed from the agree-list because the front now refuses it.
- Regenerated artifacts: unchanged this round (goldens, corpus, digest, DRT reports, qadi.json all identical).
- Flakes: none.
- Deviations:
  1. `touches` gained `packages/front/test/choice-width.test.ts` and `packages/front/test/fixtures/choice-width/**` but NOT `packages/front/src/ownership/exact.ts`, which I changed: the tracker (V8) reports an unordered overlap with T-BLT-05 (`todo`, depends_on T-BLT-03, T-BUG-05), which lists that file. I did not add an edge to T-BLT-05 (not my file) and did not touch T-FLOW-06. The lead decides: either `T-BLT-05 depends_on T-FLOW-05` (the natural order) or accept the overlap. The exact.ts diff is 3 lines (one in `flowExact`, one in `sourcesExact`, a comment) and rebases trivially.
  2. The spread of a conditional is refused by the same rule (above) rather than admitted under realm assumption 6: it is not a reflective use of an unknown value but a copy of arms whose keys exceed the recorded type.
- Open: T-FLOW-06 must pass `calling: false` for library `parameter` sites (`emitExpr` sets `calling: true` for every site; a library row picks the callback shape by the callback's own arity, so a 1-parameter callback would be expanded to the 3-parameter calling type). I did not edit T-FLOW-06; the lead adds it. Gaps of the first entry stand (anonymous-record merge = T-CHK-11; `qadi-e2e.json` not regenerated, nothing reads it; over-refusals for nested locals).
- Next: re-review: F1 rows, F2 front test and mutations, then the full gate on the final tree and merge. After merge T-BLT-05's order edge, if the lead wants it.

### 2026-10-05T01:20Z · reviewer-T-FLOW-05 · review → done (round 2, APPROVED)
- Did: re-reviewed the fixes (F1 `narrow`, F2 `flowExact` / spread keys, F3 rebase, thrown-site unit row) at ae98d798, rebased onto main 0619aac2, ran the full gate once.
- Acceptance (real exit codes, rebased tree): `gen-tsir-goldens --check` 0 (48); `gen-corpus-lean --check` 0 (129); `ts-lean verify --gate --digest` 0, digest file unchanged and `diff`-equal to main; spec registries/links/ccr 0 (195/195, README 1.199 above 1.198/CCR-EL-197, spec 008 1.31); `typecheck:packages` 0; `check-plan` 0; DRT pr 0 and nightly 0 (1,000,070 cases): `pr.json`, `nightly.json`, `divergences.json` cmp-identical to a clean main worktree; `vitest packages/front packages/translate` (pre-rebase) 0, 108 files, 4349 tests; `.reports/tsl/census/qadi.json` cmp-identical to the base census; qadi core extract + translate (read-only): 152 declarations, outcomes identical to round 1 (= base apart from the one `some` line).
- `pnpm check` (once, rebased on 0619aac2): exit 0, "run-check: all steps passed", 224 files, 7097 tests, 7094 passed, exactly the 3 `KNOWN-FAILURE` lines (evaluate-decision.differential). Baseline-only: yes. No flakes (load 28-35).
- F1 witnesses (all 8 incl. the parameter case, plus `s!`): agree with Node in real Lean (d1-d7, d11, d12, d14; d13 control). F2 witness `notedText(n > 0 ? a : b)`: refused TSL-E305 at let, argument, return, assignment, array item, slot, logic operand, `||`, spread, conditional of calls, and through a helper (`pick`), an arrow, a generic `id`, nested and chained conditionals, `a || b`, `{...b}` arm, a tuple item (E115 earlier). Same-width cases extract and agree. Under-refusal probes (23 shapes) found none. Over-refusal: every probe that extracted before still extracts (old vs round 1 vs round 2 compared on 60+ functions); the only changes are the F2 witnesses now refused and p09d now agreeing; corpus, goldens, digest and qadi core unchanged.
- Dropped mutants judged: spreadUpdate-base key check: correctly dropped (`{...b, effect}` into `Rule`, `{...(n>0?a:b), effect}` are refused by the choice rule and by the old checks; probes s1-s5 refused/agree). Option look-through in the same-type test: correctly dropped (spreads of `x ?? a` with an option leaf extract and agree, o1-o3; no over-refusal).
- Mutations (round 2: N1-N4, my 19, plus 9 on the new code = 32): 27 killed, 5 survivors, all equivalent: N3 (tautology), R12 (site order), F1d (union id comparison: a variant of another union cannot be read from `Option<U>`), F2b (first-leaf type vs recorded type: any two leaves of different types fail the same-type test either way), F2d (non-deep `keysWithin` for a spread source: the nested wider arm is already refused by the choice rule, probes k1-k3). R15 (thrown skip) is now KILLED by the new stmt.test.ts row. F1a/b/c, F2a/c/e killed.
- Merge: ff-merge under the main lock; at merge `T-FLOW-05` touches gain `packages/front/src/ownership/exact.ts`, `packages/front/test/choice-width.test.ts`, `packages/front/test/fixtures/choice-width/**`, and `T-FLOW-05` is added to T-BLT-05's `depends_on` (tracker rejects the unordered overlap); then `node .tasks/tracker.mjs --write`.

### 2026-10-05T10:00Z · claude-filer20 · review → done (status correction)
- Reviewer-T-FLOW-05's round-2 approval (3efa5b59) and the merge commit (675c413a) appended the entry and the touches change but never flipped `status: review` to `done`; the file stayed `review` on main, so T-FLOW-07, T-BLT-05 and T-VAL-05 were not eligible. Corrected in the plan commit titled `plan(tasks): ... status correction` [claude-filer20]; no code change.
