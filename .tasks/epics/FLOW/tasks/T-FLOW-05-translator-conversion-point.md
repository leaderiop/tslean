---
id: T-FLOW-05
title: "The translator converts or refuses at every flow site through one conversion point"
phase: FLOW
lane: translate
status: claimed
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
- [ ] Precondition — `T-FLOW-04` is `done` at claim time (enforced by `depends_on`; the handoff records it)
- [ ] One conversion point — `rg -n "coerceTo|coerceValue" packages/translate/src` → no match; `rg -n "conversion\(" packages/translate/src` → only `convert.ts` and the single call in `emitExpr`
- [ ] Catalogue and parity — `pnpm vitest run packages/translate/test/convert.test.ts` → all pass, parity rows included
- [ ] Non-null assertion (C01.10) — `pnpm vitest run packages/translate/test/flow-conversions.test.ts` includes the four probes above and they pass; the pre-change control (`a[xs[0]!]` fails Lean elaboration with a type mismatch on `Option JsNum`) is recorded in the handoff; `rg -n "assumeCast " lean/TsLeanCorpus` shows no remaining comment-only `assumeCast` whose operand is an `Option`; mutation expectations (recorded KILLED or SURVIVED with a reason for any survivor): (N1) emit the operand unchanged under `assumeCast` (the main behaviour) KILLED by `idxNonNull`; (N2) unwrap when the operand is already `T` (`getDM` on a non-option) KILLED by `bangIdentity` (Lean elaboration); (N3) unwrap only when the recorded types differ (ignore the Lean shape) KILLED by `idxNonNull`; (N4) replace the unwrap's failure by `pure default` KILLED by the `xs = []` row.
- [ ] Probes — `pnpm vitest run packages/translate/test/flow-conversions.test.ts` → all pass; each probe's actual outcome is listed in the handoff
- [ ] Guard still green — `pnpm vitest run packages/translate/test/widening-flows.test.ts` → all pass (minus the deleted pin test)
- [ ] External signatures unchanged — `git diff main -- lean/TsLeanCorpus | rg "FunsExternal_Template"` → no change (opaque sites are never converted; ADR-EL-013)
- [ ] Corpus — `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical after regeneration; the diff classes are listed in the handoff
- [ ] DRT — `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → 0 divergences, 0 harness errors
- [ ] Spec — `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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
