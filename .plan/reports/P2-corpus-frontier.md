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
| **+ T-P0-23 (receivers of member-call extCalls kept; `[...set]` emitted as the element list) (implementer's measurement, branch `tsl/T-P0-23-extcall-receiver`, based on the T-P0-24 branch)** | **47** | 0 | keeping the receivers exposed one new error (`visible-fields`: `[...new Set(..)].sort()` passed the set where a list was expected), fixed in the translator; root `lake build TsLeanCorpus` builds, `check-lean-axioms TsLeanCorpus`: 49 files, 1624 declarations, clean |
| **+ T-P0-26 (imported callees and identifiers resolved by symbol identity; a generic's name no longer hides a plain declaration of another module) (implementer's measurement, branch `tsl/T-P0-26-symbol-callees`, based on `main` `f75dc0a`, NOT on the T-P0-25 branch)** | **47** | 0 | one function moved: `grantOf` (`permission-key.ts`) was refused with a wrong TSL-E122 (`permissionKey` is generic in `permission-support.ts`, and the generic's NAME hid this module's plain `permissionKey`); it is now translated and builds. Root `lake build TsLeanCorpus` builds, `check-lean-axioms TsLeanCorpus`: 49 files, 1647 declarations, clean |
| **+ T-P0-25 (multi-source `spreadMerge`; an optional field read at its narrowed type is unwrapped) (implementer's measurement, branch `tsl/T-P0-25-multi-spread`, based on `main` `ddde19a`)** | **47** | 0 | `hasRelationship` and `hasSignature` are now in the golden and the module (`policy-relationship-signature`) builds WITH them; 47 / 47 per-module builds, root `lake build TsLeanCorpus` builds, `check-lean-axioms TsLeanCorpus`: 49 files, 1650 declarations, clean |
| **+ T-P0-28 (record with an unmappable field refused, not emitted without it; type-collection diagnostics surfaced; interface collection un-nested from the alias loop) (implementer's measurement, branch `tsl/T-P0-28-record-field-refusal`, based on `main` `3b5eefe`)** | **47** | 0 | 68 functions extracted / 91 refused, unchanged; type declarations refused 12 -> 36 (24 newly refused, listed in [T-P0-28-frontier](P2-proof-port/T-P0-28-frontier.md)); records 70 -> 98 (32 records + 1 enum from interfaces that never reached a golden now do, 4 wrongly shaped ones removed); root build ok, `check-lean-axioms TsLeanCorpus`: 50 files, 1320 declarations, clean |
| **+ T-P2-18 (static members of the global `Math` object, `Math.max/min/floor/abs`, lower as receiver-less `libCall`s; emitted as `TsLean.Math.max [a, b]` over the argument list) (implementer's measurement, branch `tsl/T-P2-18-math-callees`, based on `main` `fb72136`)** | **47** | 0 | `join` and `meet` (`security-label.ts`) are translated and the module builds WITH them; 47 / 47 per-module builds, root `lake build TsLeanCorpus` builds, `check-lean-axioms TsLeanCorpus`: 50 files, 1040 declarations, clean (the drop from the 1650 of earlier rows is T-P2-09-F4: records became abbrevs, 1624 -> 1009). Refusals 103 -> 101, translated functions 68 -> 70. Reviewer, merged on top of T-P0-28 (`main` `d51064e`): 70 functions extracted / 89 refused (`v:`), 36 type declarations refused, 98 records, 26 enums, 125 front refusals in total, `check-lean-axioms TsLeanCorpus`: 50 files, 1324 declarations, clean. The other six TSL-E213 refusals (`lookupName`, `checkout`, `activate`, `SignatureHistoryNone`, `signatureHistoryFromSignatures`, `signatureCount`) have a different root cause (Effect service tags and `Context.Service` static members), not Math; they stay refused (T-P5 adapters) |
| **+ T-P0-29 (named types collected before any signature maps; recursive and mutually recursive named types are declaration refs; unions are `inductive`s; array `map`/`filter`/`some`/`every`/`find`/`flat` lower to the monadic facade so recursion stays `partial_fixpoint`) (implementer's measurement, branch `tsl/T-P0-29-recursive-named-types`, based on `main` `5accb44`)** | **47** | 0 | 92 functions extracted / 67 refused (70 / 89 before), 29 type declarations refused (36), 10 `partial_fixpoint` functions (0), 2 unions, records 98 -> 85 (13 anonymous twins of named interfaces are now the interface's ref); all 11 declarations of `role-permissions`, `policy-trees`, `rule-policy-mutual` extract; three T-P0-28 aliases (`Grants`, `Rules`, `Accounts`, arrays of records) are no longer refused by mistake; root build ok, `check-lean-axioms TsLeanCorpus`: 50 files, 1788 declarations, clean. Full account, residuals and follow-ups T-P0-30/T-P0-31: [T-P0-29-frontier](P2-proof-port/T-P0-29-frontier.md) |
| **+ T-P0-30 (block-bodied lambdas in expression position; `reduce`/`slice`/`concat`/`includes`/`indexOf` rows and call-shape checks from the checker's signature; R-Identity wired at the lowering; structural recursion gate; alias in a recursive group expanded) (implementer's measurement, branch `tsl/T-P0-30-block-lambda-reduce`, based on `main` `72df5b1`)** | **47** | 0 | 92 functions extracted / 67 refused, 29 type declarations refused, 96 refusals in the manifest: unchanged. The one declaration that moved is `permission-provenance#visit`, TSL-E214 to TSL-E303: its block-bodied lambda now lowers, but `seen.some((r) => r === role)` compares two `Role` OBJECTS, which R-Identity (EL-COMP-007 §5) refuses; a structural `==` would flip JavaScript's identity answer, and the recursive `Role` has no `BEq` instance anyway. `permissionProvenance` stays TSL-E217 (through `visit`). The corpus Lean is byte-identical to T-P0-29's; root build ok, `check-lean-axioms TsLeanCorpus`: 50 files, 1788 declarations, clean. The new capabilities are pinned by `packages/translate/test/block-lambda.test.ts` (a `visit` variant that compares the primitive `name`, block lambdas in `map`/`reduce`, `slice`/`concat`/`includes`/`indexOf`, all `#guard`-evaluated against ECMAScript) |
| **+ T-P0-32 (gate H-11 option A: `permission-provenance#visit` compares `seen` by `name`) (implementer's measurement, branch `tsl/T-P0-32-permission-provenance-visit`, based on `main` `14d9b1c`)** | **47** | 0 | exactly two status changes over the whole manifest: `permission-provenance#visit` TSL-E303 -> extracted and `#permissionProvenance` TSL-E217 -> extracted (refused declarations 77 -> 75, error diagnostics 77 -> 75; corpus source maps: 94 -> 96 functions, 6 constants, 146 types, 75 front refusals, 0 translator refusals). Both are emitted with no external (`visit` a `partial_fixpoint` through `monotone_reduceM`) and get DRT oracle entries (`TsLeanCorpus/Apps/PermissionProvenance/Oracle.lean`). 47 / 47 per-module builds; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` ok; `check-lean-axioms` TsLean / TsLeanCorpus (82 files, 2398 declarations) / TsLeanCorpus.Oracle / TsLeanProofs clean. `packages/translate/test/permission-provenance.test.ts` `#guard`s the committed module against Node runs of the fixture (diamond, chain, repeated parent, same-name twins) |
| **+ T-P0-45 (inspected `unknown` values: the carrier `TsLean.Unknown`) (implementer's measurement, branch `tsl/T-P0-45-inspected-unknown`, based on `main` `da5c014b`)** | **47** | 0 | 11 declarations move from `TSL-E101` to extracted and built (below); the golden manifest's front refusals go from 75 to 65 |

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
| 6 | `Application type mismatch` — the same structural record `{ level, compartments }` is declared once per module, so `LabelLattice.Record_…` ≠ `SecurityLabel.Record_…` at the cross-module call | 2 | LabelLattice | superseded: did not reproduce after T-P0-24 (the cross-module call was the wrong callee resolved by last-writer-wins name lookup); the latent record-identity gap was settled by **T-P2-09-F4**: one canonical `structure` per record shape in `lean/TsLeanCorpus/Shapes.lean`, per-module `Record_X` are `abbrev`s of it |

Order of work (updated by the reviewer after T-P0-24 and T-P0-23 merged): the 47 / 47 per-module build and the root `lake build TsLeanCorpus`
are reached (measured by the reviewer on `main`; a type-check result, see the findings below). **T-P2-09-F4** then made
`scripts/check-steps/75-lake-corpus.mjs` a real gate (whole-library `lake build TsLeanCorpus` plus `check-lean-axioms TsLeanCorpus`) and settled the
cross-module record identity (structural shapes). Faithfulness work is separate: T-P0-25 (`hasRelationship` / `hasSignature` translated; done),
T-P0-26 (imported callees resolved by symbol; done) and the opaque externals (T-P5 adapters).

## Findings that are not build errors (recorded, not fixed here)

- **Object literals with several spreads are translated** (T-P0-25, CCR-EL-142): `hasRelationship` and `hasSignature`
  (`policy-relationship-signature.ts`) were refused with TSL-E214 after T-P0-24 (the front-end had silently kept only the last
  spread before that). They lower to a `spreadMerge` node (sources in JS order; later wins per key; an optional key of a spread source
  falls through when absent; an explicit property overrides even with `undefined`) and are emitted as a per-key fold. What is still
  refused, with TSL-E216: a spread of a non-record value, and a source whose optional key is declared `k?: T | undefined` (an explicit
  `undefined` overrides in JavaScript and an `Option` cannot tell it from an absent key). Not modelled: the extra runtime keys of a
  structural subtype spread into a literal (they are not in the static record type, as everywhere else in v0). `hasCustom` of the same
  module is still refused (TSL-E101, an `unknown` parameter): the module is green without it, so it is still not fully translated.
- **Optional record fields read at their narrowed type** (T-P0-25): `options.signerRole` after an `=== undefined` guard is typed `string`
  by the checker but is an `Option` in Lean; a `field` read of an optional field at a non-option type is now unwrapped with
  `getDM (failModel .unsupported)`, like a narrowed local (sound: a wrong narrowing is a model failure). 1 site in the corpus.
- **The receiver of a member-call `extCall` is now kept** (T-P0-23, CCR-EL-141): of the 38 `extCall`s in the corpus, 33 are member calls and carry
  `receiver` (`xs.find(f)` emits `ext_es_ReadonlyArray_prototype_find_<hash> xs f`, the receiver type is the first parameter, `p0`, of the
  signature-keyed external); the other 5 are static (`Number.isFinite(x)` and its siblings) and correctly have none. What is still NOT source-faithful:
  every `ext_*` constant is an **opaque, uninterpreted** declaration (`opaque`, no body, no spec), so the Lean function now applies the external
  to the right collection but nothing says `ext_…find` searches it. A module that contains an `ext_*` call (11 of the 47,
  `grep -l External.ext_ lean/TsLeanCorpus/Apps/*.lean`) is well-typed and structurally right about WHAT is passed, and that is all: it must not be
  counted as translated or proved until the operation has a facade function or a spec (T-P5 adapters). Receiver-mutating calls (`push`, `set`)
  are not yet modelled as mutation of the receiver's root (the ownership passes attribute them to the receiver in the live-iteration check only).
- **Record shapes are structural and COARSER than TypeScript's** (T-P2-09-F4, reviewer's finding): the shape key is the sorted field names with their canonical Lean types, so two record types that differ only in what the carrier does not distinguish are ONE Lean type: a string-literal field (`_tag: "A"` vs `_tag: "B"`) and `string` are `JsString`, an enum is `JsString`, every union is `TslValue`, `readonly` is ignored (TS ignores it for assignability too), and `k?: T | undefined` equals `k: T | undefined` (both `Option T`). The Lean type-check therefore no longer separates such records: a translator mistake that wired a `Record_A` where a `Record_B` of the same shape is expected passes the corpus build (it used to be a type error), and a Lean statement about `Record_A` also ranges over every same-shape record. It cannot make an ill-typed TypeScript program pass (the front-end and the checker gate run first, and the discriminating value is still a field of the value), and none of these distinctions were in the Lean types before (literal, enum and union fields were already opaque), but the corpus build is a weaker guard against record confusion than before and a proof must never rely on a record's Lean TYPE for its tag, brand or variant.
- **The front-end effect summary is intraprocedural**: a caller of a throwing function can have `throws: null`. The emitter closes
  the summary over the call graph (`throwingFunctions`), otherwise the two `JsResult` error types do not unify.
- **Narrowing is not modelled by Lean's `Option`**: a local declared `T | undefined` and used at `T` after an `=== undefined` guard is unwrapped
  with `Option.getDM (TsLean.failModel .unsupported)` (13 sites in 7 modules). Sound (a wrong narrowing is a model failure, never a wrong value)
  but the guard is not a proof; a future slice can replace it with a match on the guard.
- Uninterpreted in v0, unused by the corpus today: `Union_*` declarations (`TsLean.TslValue`), `loop` statements (a comment;
  `loops.ts` is not wired in), `try`/`catch` bodies with `return`, `yieldStar`. A `typeTest` of an `unknown` value is the
  carrier's predicate (`TsLean.Unknown.typeOf` / `isArray` / `isNull` / `isUndef`, T-P0-45).
- Scalar mapping caveats: enums are `abbrev … := TsLean.JsString` (string-literal unions); an optional record field is `Option`; a
  `map`/`set` type is `JsMap`/`JsSet` (keys are `JsKey`, so only primitive keys are expressible, as in the facade).

## Inspected `unknown` values (T-P0-45, CCR-EL-294)

A value typed `unknown` is the carrier `TsLean.Unknown` (`lean/TsLean/Value.lean`) where every use inspects it
(`typeof`, `Array.isArray`, `=== null` / `=== undefined`, `Object.hasOwn` / `keys` / `values`, a read at the narrowed kind,
`includes`); any other use stays `TSL-E101`, naming the use. Census of the golden manifest (`fixtures/golden/tsir/manifest.json`),
before (`main` `da5c014b`) and after: front refusals 75 → 65; `TSL-E101` refusals of the four target modules 11 → 1.

| Declaration | Before | After |
|---|---|---|
| `json-predicates.ts#isPlainObject`, `#isObject`, `#lengthOf`, `#containsValue` | `TSL-E101` | extracted, built |
| `json-get-by-path.ts#isPlainObject`, `#getByPathAt`, `#getByPath` | `TSL-E101` | extracted, built |
| `json-depth-guard.ts#exceedsJsonDepthRec`, `#exceedsJsonDepth` | `TSL-E101` | extracted, built |
| `iterative-json-depth-guard.ts#isPlainObject` | `TSL-E101` | extracted, built |
| `iterative-json-depth-guard.ts#exceedsJsonDepth` | `TSL-E101` | **still `TSL-E101`**: its explicit stack holds frames `{ value: unknown; depth: number }`, a record that stores an `unknown` value (a stored value, not an inspection) |
| `field-path-project.ts#isPlainObject` (not a target) | `TSL-E101` | extracted, built |
| `policy-relationship-signature.ts#hasCustom` | `TSL-E101` | still refused, now `TSL-E123` (its `{ params }` literal is typed `params?: {} \| null`); its result record `CustomPolicy` is refused `TSL-E101` (field `params?: unknown`) |
| `schema-union-widening.ts#literal`, `matcher-union.ts`, `cross-module-tagged-error.ts` | `TSL-E101` | unchanged (`TSL-E101`: a record field typed `unknown`) |

`containsValue`'s string branch still calls the opaque external `String.prototype.includes` (no `String.includes` facade
row). The DRT pins no case for the new declarations: a position typed `unknown` has no tsl-value/0 codec (the wire has no
`null`), so their oracle entries are refused with that reason and the carrier is checked against Node by
`packages/drt/test/unknown-carrier.test.ts` and `packages/translate/test/unknown-inspection.test.ts`. The proofs
(T-P2-23) are out of scope; the `proof/TsLeanProofs/Json*.lean` stubs still describe the module as refused.

## What is gated today

- `gen-corpus-lean --check` (merge-gate 28): the committed `lean/TsLeanCorpus/**` (47 modules, `External.lean`, the root) equals a fresh
  translation of the TSIR goldens, byte-for-byte, across processes (TSL-S6 at the Lean layer). `External.lean` is covered.
- `check-lean-axioms TsLeanCorpus` source scan: no `axiom`/`sorry` enters the committed corpus (green-subset declaration audit: clean).
- Translator unit tests: 98 (`packages/translate/test`), including `wellformed.test.ts` and `externals.test.ts`.
- Check-step 75 (`lake build TsLeanCorpus` + whole-library `check-lean-axioms`) is a live gate since T-P2-09-F4; every corpus module must build.
