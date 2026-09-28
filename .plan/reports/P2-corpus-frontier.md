# P2 corpus frontier — what `lake build TsLeanCorpus` still rejects, and which slice fixes each class

> Measured 2026-09-28 by T-P2-09-F2 (branch `tsl/T-P2-09-F2-externals`, commit F3 `bb6a41b` then the F2 commit), Lean v4.34.0.
> Supersedes the 2026-09-28 T-P2-09 ledger (four hand-listed classes). Numbers below are
> **measured**, one `lake build TsLeanCorpus.Apps.<Module>` per module (47 application modules;
> `TsLeanCorpus.External` and the root import list are the other two files).

## Headline

| State | Modules green / 47 | Errors | Note |
|---|---:|---:|---|
| T-P2-09 corpus on `main` (`5434f12`) | 27 | 177 | 27 are records-only or empty modules; parse errors mask everything behind them |
| + T-P2-09-F3 (well-formed emission) | 27 | 124 | syntax gone; the failures move to *missing names* (facade functions, externals) and field notation |
| + T-P2-09-F2 (externals), facade before T-P2-09-F1 (implementer's measurement) | 29 | 76 | the rest was waiting on T-P2-09-F1 (facade functions) and the front-end |
| **+ T-P2-09-F1 merged on `main` (reviewer's measurement, rebased branch, `eec76a2` + F3 + F2)** | **41** | 12 | 6 modules left, all with a front-end / record-identity cause (below) |
| **+ T-P0-24 (front-end: shorthand, `{}`/`[]` typing, callee scoping) and the `Option.bind` argument order (implementer's measurement, branch `tsl/T-P0-24-shorthand-props`)** | **47** | 0 | `lake build TsLeanCorpus` (root) also builds; `check-lean-axioms TsLeanCorpus`: 49 files, 1622 declarations, clean. Two functions (`hasRelationship`, `hasSignature`) are now refused (two spreads) and absent, see below; green is still a type-check result |

The F3 row is worth reading twice: fixing the syntax did not raise the green count, because every module
that now parses was previously masked by a parse error on its way to a missing facade name. The F2 and F1
rows are where the count moves (27 → 29 → 41).

`node scripts/check-lean-axioms.mjs TsLeanCorpus` cannot pass on the whole library while any module is red
(it enumerates declarations from the root `.olean`, which needs every import to build). Evidence on the
green subset: with a scratch root importing `External` + the 29 green modules, it reports
`49 source files, 449 declarations, clean`, exit 0 (the scratch root was reverted; the committed root
imports all modules). The source scan covers all 49 files, `External.lean` included: `opaque`, never `axiom`.

## Residual failure classes (branch HEAD, ranked by error count)

| # | Class | Errors | Modules | Fixed by |
|---:|---|---:|---|---|
| 1 | `Unknown constant TsLean.JsString.ofUtf16` — string literals / template parts | 60 | 12: AuthorizationService, CombiningAlgorithms, DecisionsFailClosed, EvaluatorKernels, FieldPathProject, FieldPathShape, LabelLattice, PaymentService, PermissionKey, PredicateAgreement, SecurityLabel, ServicePort | **T-P2-09-F1** (facade function; in flight) |
| 2 | `Unknown identifier TsLean.List.ofArray` — array literals | 9 | 6: EvaluatorKernels, FieldPathProject, GroupByHead, LedgerService, PaymentService, PredicateAgreement | **T-P2-09-F1** |
| 3 | `Unknown identifier TsLean.Logic.nullish` — `??` | 1 | 1: InlineObjectParam (PolicyHistoryOptions uses it too, but stops earlier on class 4) | **T-P2-09-F1** |
| 4 | `Unknown identifier TsLeanCorpus.Apps.VoidAndReturnRecord.fieldsKey` + `expected structure` — the callee is not in its module's golden (silently unlowered exported arrow) | 3 + 3 | 3: PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature | **T-P0-24** (front-end) |

Classes 1–3 vanish with F1, now on `main` (measured by the reviewer after the rebase: 41 / 47, 12 errors). After F1 the remaining 6 modules fail on:

| # | Class (with F1) | Errors | Modules | Fixed by |
|---:|---|---:|---|---|
| 4 | `fieldsKey` unlowered (as above; fixed by T-P0-24: `{}` typed by context, and the local `fieldsKey` no longer resolves to the last module's) | 6 | PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature | **T-P0-24** |
| 5 | `Fields missing: level / account / paymentId, receipt` — object-literal **shorthand** properties dropped by `lowerObjectLiteral` (`{ level, compartments }` becomes `{ compartments }`) | 3 (+1 overloaded) | LabelLattice (2), LedgerService, PaymentService | **T-P0-24** |
| 6 | `Application type mismatch` — the same structural record `{ level, compartments }` is declared once per module, so `LabelLattice.Record_…` ≠ `SecurityLabel.Record_…` at the cross-module call | 2 | LabelLattice | **T-P2-09-F4** (translator, new) |

Order of work that reaches 47 / 47: F1 merged → 41 (now); T-P0-24 → 46 (LabelLattice still blocked on class 6); F4 → 47;
then flip `scripts/check-steps/75-lake-corpus.mjs` from `SKIP` to a real `lake build TsLeanCorpus` and run
`check-lean-axioms TsLeanCorpus` on the whole library.

## Findings that are not build errors (recorded, not fixed here)

- **Object literals with two spreads are refused, not translated** (T-P0-24): `hasRelationship` and `hasSignature` (`policy-relationship-signature.ts`)
  spread two records. The front-end used to keep only the last spread (a silent drop of the first); it now refuses with TSL-E214, so the two
  functions are absent from the golden and the module is green without them. Needs a multi-source `spreadUpdate` (proposed T-P0-25).
- **The front-end drops the receiver of every member-call `extCall`** (`xs.find(f)` is `find(f)`): 38 receiver-less
  extCalls in the corpus (19 distinct signatures). The corpus externals are therefore receiver-less
  (`ext_es_ReadonlyArray_prototype_find_<hash> (p0 : α0 → …)`).
  **A module that is green only because of such an external is NOT source-faithful: the Lean function calls an
  opaque constant that cannot mean the searched collection, so it is a type-checking result and must never be
  counted as translated or proved.** Green means "the emitter output is well-typed", nothing more, for every
  module that contains an `ext_*` call (`grep -l External.ext_ lean/TsLeanCorpus/Apps/*.lean`).
  Owner: **T-P0-23** (front-end; the ownership passes already document it as a "known v0 frontier").
- **The front-end effect summary is intraprocedural**: a caller of a throwing function can have `throws: null`. The emitter closes
  the summary over the call graph (`throwingFunctions`), otherwise the two `JsResult` error types do not unify.
- **Narrowing is not modelled by Lean's `Option`**: a local declared `T | undefined` and used at `T` after an `=== undefined` guard is unwrapped
  with `Option.getDM (TsLean.failModel .unsupported)` (13 sites in 7 modules). Sound (a wrong narrowing is a model failure, never a wrong value)
  but the guard is not a proof; a future slice can replace it with a match on the guard.
- Uninterpreted in v0, unused by the corpus today: `Union_*` declarations (`TsLean.TslValue`), `loop` statements (a comment;
  `loops.ts` is not wired in), `try`/`catch` bodies with `return`, `typeTest` (`TsLean.Value.*` predicates do not exist), `yieldStar`.
- Scalar mapping caveats: enums are `abbrev … := TsLean.JsString` (string-literal unions); an optional record field is `Option`; a
  `map`/`set` type is `JsMap`/`JsSet` (keys are `JsKey`, so only primitive keys are expressible, as in the facade).

## What is gated today

- `gen-corpus-lean --check` (merge-gate 28): the committed `lean/TsLeanCorpus/**` (47 modules, `External.lean`, the root) equals a fresh
  translation of the TSIR goldens, byte-for-byte, across processes (TSL-S6 at the Lean layer). `External.lean` is covered.
- `check-lean-axioms TsLeanCorpus` source scan: no `axiom`/`sorry` enters the committed corpus (green-subset declaration audit: clean).
- Translator unit tests: 98 (`packages/translate/test`), including `wellformed.test.ts` and `externals.test.ts`.
- Check-step 75 (`lake build TsLeanCorpus`) stays SKIPPED until the classes above are gone; flipping it earlier would only re-report this table.
