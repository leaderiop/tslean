---
id: D-04
title: "How does the tsl-value/0 codec become round-trip safe and the single owner of \"is type T encodable, and how\", and does the fix need an encoding version change?"
status: decided
decided_by: claude-decider-d04
date: 2026-09-30
epics: [VAL]
adrs: [ADR-EL-014, ADR-EL-004, ADR-EL-012, ADR-EL-009]
reopens:
  - "T-P2-39: records, unions and tuples thrown under the opaque carrier are refused TSL-E509 because their codecs live in the per-module oracle files"
  - "EL-COMP-009 §8.4: the harness-side sentinel-spelling workaround (typed re-reading, ambiguity as a harness failure)"
human_gate: null
---

# D-04 — One round-trip-safe tsl-value/0 codec that owns encodability

## Question

`tsl-value/0` (EL-COMP-009, ADR-EL-014) carries every value DRT compares. Five facts, all confirmed in code or by probe on 2026-09-30, make it the root of the value-encoding defect class (T-P2-39, T-P4-10, T-P4-11, T-P4-12, T-P4-05 nightly finding):

1. **The canonical form is ambiguous.** `toJson({k:"str", value:"NaN"})` writes `"NaN"`, and `fromJson("NaN")` reads it back as the number (`packages/tsir/src/value.ts:305–319` → `:212–215`). The Lean encoder has the same collision: `toJsonWith (.str s)` prints the plain string, and `decodeJson` reads `"NaN"` as `.nan` (`lean/TsLean/Value.lean:86–101`, `:261–271`). Three consumers patch around it:
   - `drt/src/run.ts:511–531` `unambiguousJson`;
   - `cli/src/commands/analyze.ts:232–250` `unambiguous`;
   - `drt/src/compare.ts:197–250` `retype`, plus the ambiguity guard in `cmp` (`:299`) that turns an unguided sentinel into a harness failure (spec 009 §8.4).
2. **"Is type T encodable, and how" has at least four owners, and they disagree:**
   - `translate/src/oracle.ts:180` `codec()` handles tuples, records and unions.
   - `translate/src/stmt.ts:392` `tslValueEncoder` refuses tuples, records and unions (TSL-E509). The reason is that record and union codecs are generated into the per-module oracle file, which the corpus cannot import.
   - `drt/src/arbitrary.ts:613` `encodingInhabits` hand-mirrors the Lean decoders and was aligned "at 9 edges" (T-P4-10, T-P4-11).
   - `drt/src/arbitrary.ts:492` `inhabits` does the same over JS values.
   - `tsir/src/value.ts:168` `encodeValue` is a type-guided encoder.
3. **The type-guided encoder and decoder lose guidance at every wrapper.** Probe `scratchpad/probe-map.mts` and `probe-dec.mts` show:
   - `encodeValue(new Map([["a",1]]), Map<string,number>)` gives `{"rec":[]}`, and so does a `Set` (there is no Map/Set branch).
   - A record inside a tuple, option or alias is encoded structurally, in `Object.entries` order, not declaration order.
   - A union inside `T | undefined` encodes as `{rec}` instead of `{variant}`.
   - `decodeValue` of a `{variant}` at `U | undefined` builds `{tag, value}` instead of the union object, which is the wrong JS input for a TS function.
   - `resolveDecl` (`value.ts:120`) does not follow aliases.

   **No verdict changes today:** the front end emits no `alias` declarations (0 in `fixtures/golden/tsir`), and no DRT-corpus signature has a Map, Set, tuple or option-of-union position. All of these are latent, and they will fire as soon as the generality corpus runs DRT.
4. **Two in-memory string representations.** `TslValue` has both `str` and `utf16` on the TS side, and Lean `TslValue` has `.str` and `.utf16`. String → UTF-16 units is re-implemented at `compare.ts:152`, `arbitrary.ts:549`, `value.ts:324`, `analyze.ts:242` and `run.ts:521`, and `reify.ts:738` decodes back.
5. **Five alias resolvers:**
   - `compare.ts resolveType`;
   - `reify.ts:120 recordOf`;
   - `encode.ts:153 sortFor` (its alias walk);
   - `arbitrary.ts encodingInhabitsVia`;
   - `oracle.ts resolveAlias`.

   Plus `tsir resolveDecl`, which does not resolve aliases at all.

The implementer cannot choose on their own between keeping the wire version and bumping it, or where the single encodability rule lives. That choice decides ADR-EL-014's named encoding, the Lean library, committed goldens and reports, and how codecs are laid out in the corpus.

## Constraints

- **ADR-EL-014** names `tsl-value/0` as the translation-validation encoding. A version bump rewrites that ADR's decision text, which needs the human owner (PROTOCOL §1).
- **ADR-EL-004 / ARCHITECTURE §3:**
  - `translate → tsir` only; `drt → tsir`, `smt → tsir`, `cli → all`.
  - Anything shared by the translator, DRT, SMT and the CLI must live in `@ts-lean/tsir`.
  - tsir's only runtime dependency is `effect`. A test-only `fast-check` devDependency is allowed, pinned at `4.10.2` like drt and translate.
- **ADR-EL-009 / EL-COMP-014:** a string is its UTF-16 code units. A JS `string` already holds any unit sequence, including lone surrogates, so the TS side needs no second representation.
- **EL-COMP-009 §6:** both decoders MUST reject malformed encodings instead of guessing, and the golden corpus pins both decoders.
- **ADR-EL-013:** generated files carry no `axiom`. Codecs emitted into the corpus must be `def`/`partial def`, never `axiom`.
- **In-flight `.plan` tasks:**
  - T-P2-55 (claimed) touches the module import layout in `emit.ts` and the corpus generator. Codec placement lands after it merges.
  - T-P4-12 (todo) is absorbed by this decision (see Consequences).
  - T-P4-07 (claimed) edits the DRT harness mutation check and must rebase over the comparator deletions.
- **Neighbouring decisions:**
  - D-06 owns the real-TS runner. Replay's `tslToJs` is deleted there and must be replaced by this codec's typed `decode`.
  - D-05 owns translator structure: `oracle.ts`'s reference scan (`scanBody`), the printer's literal writers (`leanStr`, `numLiteral` vs `expr.ts numLit`), and the per-declaration emission layout. This decision owns *what* a codec is and where its Lean definitions sit relative to `Funs`.
  - D-02 and D-09 may adopt the tsir type table for the front-end's own alias walkers (`exact.ts:655 unaliased`, `call-flows.ts:204 resolveDecl`, `lower/expr.ts:365 declaredHolder`). That adoption is their call.

## Options considered

### Option A — Keep `tsl-value/0`; make the canonical form unambiguous, and deepen the codec behind it

**Wire:**
- The *set* of valid encodings is unchanged.
- Only the canonical choice changes: a string spelled `"NaN"`, `"+Inf"` or `"-Inf"` is canonically `{utf16:[…]}`. Every decoder already reads that form as the exact string (spec 009 §3).
- Both encoders (TS `toJson`, Lean `toJsonWith`) change. The decoders are unchanged for strings.

**Deepening:**
- `@ts-lean/tsir` gets one in-memory string representation, a type table that resolves aliases, and a type-directed codec. The codec answers "which form does T have" once, and encodes, decodes and checks values against that form.
- The Lean-side per-type codec terms are rendered from the same forms.
- Record and union codecs move out of the oracle file into the module file, so thrown values under the opaque carrier use them too.

**Cost and risk:**
- Cost: moderate. Spec 009 revision and CCR; a change to the Lean `Value.lean`/`Oracle.lean` library; golden corpus additions; consumer migrations; regenerated corpus.
- ADR-EL-014 is untouched, so there is no human gate.
- Old artifacts stay readable: a plain `"NaN"` still decodes as the number, as before, and the new `{utf16}` form was always valid.

- **Depth:** high. The interface is small (wire pair, type table, codec with four operations). Behind it sits all of: sentinel spelling, lone surrogates, canonical digits, aliases, wrappers, key kinds, record order, absent vs `undefined`, union dispatch, and shared envelopes.
- **Locality:** a future encoding bug is fixed in one module plus its Lean mirror, and the golden corpus proves agreement.

### Option B — `tsl-value/1`: tagged sentinels (`{nan:true}`, `{posInf:true}`, `{negInf:true}`)

**Wire:**
- Every JSON string is a string, so the decoder loses its only special case.
- A versioned migration touches:
  - `TSL_VALUE_FORMAT`;
  - both decoders (accept `/0` and `/1`, or refuse `/0`);
  - the Lean library;
  - the golden corpus;
  - the DRT oracle protocol (`args`/answers carry values);
  - `tsl-drt-report/0` and `divergences.json`;
  - the `smt-analyze/2` report values;
  - ADR-EL-014's title and decision.

**Cost and risk:**
- Cost: high, plus a human gate on ADR-EL-014.
- It buys nothing Option A does not. After A, every canonical encoding decodes to exactly one value without a type, which is the property the defects needed.
- The residual special case in A (three reserved spellings) is one line in each decoder, and it is already written.
- B also leaves problems 2–5 exactly where they are. Only the wire changes.

### Option C — Status quo, completed: type-directed reading everywhere

**Approach:**
- Keep the ambiguous canonical form.
- Make every reader decode at the declared type (generalise `retype`), and keep the ambiguity guard for unguided positions (opaque thrown values, `lib` values, untyped reports).

**Why it loses:**
- Unguided positions exist by design (`throws: "opaque"`, `encRaw`), so a harness failure for a *correct* translation stays possible forever.
- It keeps three patches and adds more.
- It is the shallow direction: every new consumer has to learn the rule.

## Decision

**Option A, completely:**

1. **Canonical wire (tsl-value/0, revision, no version bump).**
   - A string whose units spell exactly `NaN`, `+Inf` or `-Inf`, or that holds a lone surrogate, is canonically `{utf16:[units]}`. Every other string is a plain JSON string.
   - Integer digits are canonical: `-?(0|[1-9][0-9]*)`, never `-0`.
   - `{negZero}` and `{undef}` payloads are exactly `true`.
   - Both decoders accept every valid encoding, reject non-canonical digits and wrong payloads, and agree on a shared list of reject cases.
   - **Version policy (written into spec 009):** a revision that only (a) changes which of two already-valid encodings is canonical, or (b) rejects encodings that no conforming encoder ever emitted, keeps the `tsl-value/0` name. Any change that makes a previously emitted encoding decode differently, or be rejected, is `tsl-value/1` and an ADR-EL-014 amendment.
2. **One in-memory value, on both sides.**
   - The TS `TslValue` loses the `utf16` kind: `str` holds a JS string (any UTF-16 unit sequence).
   - The Lean `TslValue` loses `.utf16`: `.str` holds a `JsString` (units).
   - `{utf16}` becomes a wire form only.
   - Law: `fromJson(toJson(v))` is structurally equal to `v` for every `TslValue`, including `{shared}` envelopes. `fromJson` validates references but does not substitute them; `resolveShared` substitutes them.
   - Law: `toJson(fromJson(j))` is byte-equal to `j` for every canonical `j`.
3. **One type table** in `packages/tsir/src/type-table.ts`:
   - It follows aliases (bounded; an alias-only cycle is a named refusal) and answers record, union and enum lookups across modules.
   - It replaces `ValueTypeContext`, `compare.ts resolveType`, `arbitrary.ts encodingInhabitsVia`'s alias set, `oracle.ts resolveAlias`, `reify.ts recordOf`'s alias walk and `encode.ts sortFor`'s alias walk.
4. **One owner of encodability: `ValueCodec`** in `packages/tsir/src/value.ts`, built from a type table.
   - `form(ty)` is the only place that decides whether a TSIR type has a `tsl-value/0` form, which one, and the reason when it has none.
   - `encode`, `decode` and `inhabits` are exact through every wrapper (alias, option, tuple, array, map, set, record, union, enum, literal).
   - Consumers:
     - the oracle generator and the thrown-value encoder (translate);
     - the DRT generator, the ill-typed-sample check and the Node capture (drt);
     - replay decoding (smt, via D-06);
     - the analyze report (cli).
5. **Lean codecs rendered from forms.**
   - `translate/src/oracle.ts` renders each `ValueForm` to `TsLean.Oracle` combinator terms. The Lean library primitives (`encNum`/`decNum`, …, `KeyKind`) stay hand-written and are pinned by the golden corpus.
   - Per-declaration record and union codecs are emitted **in the module's own Lean file**, after its types and before its functions, in namespace `<Module>.Codec`. The oracle references them and no longer defines them.
   - Codecs are plain `def`s, with `partial def` only inside a recursive declaration group. D-05's reference graph provides the SCCs; until it lands, the translator's existing type-recursion detection decides.
   - `stmt.ts tslValueEncoder` is deleted. A thrown value under the opaque carrier is `(<form enc> v)` for every type with a form, so records, unions and tuples stop being refused.
   - TSL-E509 narrows to "no form": `null`, `bigint`, a function, an option whose `none` is `null`, an alias-only cycle, and a declaration whose own codec is refused.
6. **Consumers delete their copies:**
   - `unambiguousJson` and `SENTINEL_SPELLINGS` (drt `run.ts`);
   - `unambiguous` and its `SENTINEL_SPELLINGS` (cli `analyze.ts`);
   - from `compare.ts`: `retype`, `SENTINEL_TEXT`/`sentinelText`/`stringTyped`, `Guide.ambiguous` and the `ambiguous` flag of `compareDetailed`, `resolveType`, and `unitsOf` with its cache. Strings compare with `===`, which is code-unit equality.
   - from `arbitrary.ts`: `encodingInhabits`/`encodingInhabitsVia`, `stringUnits`, `stringMember`, `distinctKeys` and `inhabits`;
   - `stmt.ts tslValueEncoder`;
   - `oracle.ts resolveAlias`/`keyKind`'s type walk;
   - `ValueTypeContext`.

   Spec 009 §8.4's workaround text and §8.1's "an answer whose meaning the encoding leaves open" harness row are removed.
7. **T-P4-12 is absorbed.** Its goal, deliverables and acceptance criteria become the first VAL task's, unchanged in substance. It is closed as superseded by the mechanism D-01 defines. It is not implemented separately.

## Rationale

- **Soundness first.** After (1), no JSON value has two readings, so the comparator never needs a type to tell a string from a number. This removes the TSL-S3 hole T-P4-12 describes: a Lean string `"NaN"` compared equal to a Node NaN at an unguided position. It also removes the harness failures on correct translations that §8.4 accepts today.
- **Depth over patches.** Option B would fix only (1) and at the highest cost. A deepened codec also fixes (2)–(5): the Map/Set `{rec:[]}` encoding, option-of-union decode shapes, alias order and the four-way encodability disagreement. That leverage covers the translator, DRT, SMT replay and the CLI at once.
- **Seam placement follows the dependency rules.** `@ts-lean/tsir` is the only package every consumer may import, so the type table and codec live there. The translator keeps only the *rendering* of forms to Lean text, which is translator knowledge.
- **No human gate.** The wire name and ADR-EL-014 stay. The spec change is a revision under the version policy the decision itself writes down.
- **One source of truth for the Lean side, where it pays.** Generating the Lean library primitives from TS would add a generator for about 15 small functions that the golden corpus already pins. Generating the per-type *composition* from `ValueForm` removes the drift that actually happened (tuple/record refusals, key kinds, alias recursion).

## Interface sketch

```ts
// packages/tsir/src/type-table.ts — the one TSIR type resolver
export type Resolved =
  | { readonly k: "type"; readonly ty: Exclude<TsirType, { k: "ref" }> }                // structural
  | { readonly k: "decl"; readonly ty: Extract<TsirType, { k: "ref" }>; readonly decl: RecordDecl | UnionDecl | EnumDecl }
  | { readonly k: "unresolved"; readonly reason: string }                               // unknown id, alias-only cycle
export interface TypeTable {
  /** Follow `alias` declarations (bounded); never returns an alias. */
  resolve(ty: TsirType): Resolved
  decl(id: TypeId): TsirTypeDecl | undefined
}
export function typeTable(decls: Iterable<TsirTypeDecl>): TypeTable
export function programTypeTable(modules: ReadonlyArray<TsirModule>): TypeTable

// packages/tsir/src/value.ts — the tsl-value/0 codec
export type TslValue =                                   // no "utf16": `str` is any UTF-16 unit sequence
  | { k: "int"; digits: string } | { k: "negZero" } | { k: "frac"; decimal: string }
  | { k: "nan" } | { k: "posInf" } | { k: "negInf" } | { k: "bool"; value: boolean } | { k: "undef" }
  | { k: "str"; value: string }
  | { k: "arr"; items: readonly TslValue[] } | { k: "rec"; fields: readonly (readonly [string, TslValue])[] }
  | { k: "map"; entries: readonly (readonly [TslValue, TslValue])[] } | { k: "set"; values: readonly TslValue[] }
  | { k: "variant"; tag: string; value: TslValue }
  | { k: "ref"; slot: number } | { k: "shared"; slots: readonly TslValue[]; root: TslValue }

export class TslValueError extends Error { readonly path: string }   // malformed wire or outside a form

// Wire — laws: fromJson(toJson(v)) ≡ v; toJson(fromJson(j)) ≡ j for canonical j; isCanonical(toJson(v))
export function toJson(v: TslValue): unknown
export function fromJson(raw: unknown): TslValue           // strict (§6), refs validated, not substituted
export function isCanonical(raw: unknown): boolean
export function resolveShared(v: TslValue): TslValue       // the one ref substitution (compare.ts's copy is deleted)

// Forms — the single answer to "has T a tsl-value/0 form, and which"
export type KeyForm =
  | { k: "num" | "str" | "bool" | "any" }
  | { k: "strIn"; members: readonly string[] } | { k: "numIn"; members: readonly number[] } | { k: "boolIn"; members: readonly boolean[] }
export type ValueForm =
  | { k: "num" } | { k: "str" } | { k: "bool" } | { k: "undef" }
  | { k: "numLit"; value: number } | { k: "strIn"; members: readonly string[] } | { k: "boolLit"; value: boolean }
  | { k: "list"; elem: ValueForm } | { k: "tuple"; elems: readonly ValueForm[] } | { k: "option"; some: ValueForm }
  | { k: "map"; key: KeyForm; value: ValueForm } | { k: "set"; key: KeyForm }
  | { k: "record"; decl: TypeId } | { k: "union"; decl: TypeId }   // by id: recursive types stay finite
  | { k: "raw" }                                                   // lib / opaque: a TslValue passes through
export type FormOutcome = { readonly form: ValueForm } | { readonly refused: string }

export interface ValueCodec {
  readonly types: TypeTable
  form(ty: TsirType): FormOutcome
  recordForm(id: TypeId): FormOutcome & { fields?: readonly { name: string; optional: boolean; form: ValueForm }[] }
  unionForm(id: TypeId): FormOutcome & { tagField?: string; variants?: readonly { tag: string; record: TypeId }[] }
  /** JS value → encoding at `ty`; exact on inhabitants (declared fields in declaration order, absent optional
   *  stays absent, union by tag, Map/Set by entries); throws TslValueError(path) when `x` has no encoding at `ty`.
   *  Undeclared own fields are not the codec's concern (DRT's §8.3 observation walker reports them). */
  encode(x: unknown, ty: TsirType): TslValue
  /** Structural encoding for raw positions only (opaque thrown values, lib values, untyped report fields). */
  encodeUntyped(x: unknown): TslValue
  /** Encoding → JS value at `ty`; exact inverse of `encode` on inhabitants (union objects rebuilt with the tag
   *  field, Maps/Sets rebuilt, absent optional absent). Throws TslValueError when `v` does not inhabit `ty`. */
  decode(v: TslValue, ty: TsirType): unknown
  /** Does `v` decode strictly at `ty` exactly as the Lean decoders do (T-P4-10/11 rules, SameValueZero
   *  distinct keys, literal/enum membership, declared-fields-only records)? `null` = yes, else the first mismatch. */
  inhabits(v: TslValue, ty: TsirType): string | null
}
export function valueCodec(types: TypeTable): ValueCodec
```

```ts
// packages/translate/src/oracle.ts — rendering only (translator knowledge)
function leanCodec(form: ValueForm, at: ModulePath): { readonly enc: string; readonly dec: string }
// record/union: `<Module>.Codec.enc_<decl>` / `dec_<decl>`, emitted in the module file, referenced by
// the oracle entries AND by thrown-value encoding in function bodies.
```

## Consequences for the plan

**Tasks (epic VAL), in order.** Each one ends with `pnpm check` green.

- **VAL-01 — Canonical sentinel spelling (absorbs T-P4-12).**
  - TS `toJson` and Lean `toJsonWith` emit `{utf16}` for the three spellings.
  - Spec 009:
    - §1 and §3 state the canonical rule;
    - §8.4 is rewritten ("the canonical encoding separates them");
    - §8.1's ambiguity harness row goes;
    - the version-policy paragraph is added;
    - revision 1.3.
  - Spec README CCR.
  - Golden cases: the three strings bare, inside `{rec}`, inside `{arr}`, and as a map key. The generator (`packages/tsir/test/update-value-golden.mjs`) regenerates the golden file and the Lean mirror.
  - Deletes `unambiguousJson`, `unambiguous`, `retype`, the ambiguity guard and the `ambiguous` field.
  - The DRT `pr` report is regenerated (expected byte-identical: it carries no values for agreeing cases), and one nightly run confirms 0 divergences and 0 harness failures.
  - T-P4-12's acceptance criteria are copied verbatim.
- **VAL-02 — One in-memory string, strict decoders, and wire laws.**
  - Drop `utf16` from TS `TslValue` and `.utf16` from Lean `TslValue`: `decodeJson {utf16}` gives `.str (JsString.ofUnits …)`. `decStr`, `keyFromValue` and `Tests/Oracle.lean` follow.
  - Canonical-digit and payload strictness on both decoders.
  - The golden corpus gains a `rejects` list, mirrored into Lean as `#guard (TslValue.fromJsonString s).isNone`.
  - `fromJson` stops substituting refs, and `resolveShared` moves into tsir; compare's copy is deleted.
  - fast-check (`4.10.2`, devDependency) property tests in `packages/tsir/test/value.property.test.ts`:
    - P1: `fromJson∘toJson = id` over a `TslValue` arbitrary whose string pool includes the sentinel spellings, lone high and low surrogates, astral pairs and `""`;
    - P2: canonical idempotence.
  - A one-off acceptance check: every committed tsl-value artifact decodes under the strict `fromJson`. That covers `packages/tsir/test/value.golden.json`, `.reports/tsl/drt/*.json` and the committed analyze reports.
  - Deletes the `unitsOf` cache and every "string → units" copy.
- **VAL-03 — Type table and typed codec.**
  - Adds `type-table.ts` and `ValueCodec` (`form`, `encode`, `encodeUntyped`, `decode`, `inhabits`).
  - Property test P3: `decode(encode(x, T), T)` deep-equals `x`, and `inhabits(encode(x, T), T) === null`, over a (type, inhabitant) arbitrary that covers alias chains, option-of-union, tuple-of-record, Map/Set with literal and enum keys, recursive records, and absent-vs-`undefined` optionals.
  - Regression tests pin the probe findings:
    - Map/Set encode as `{map}`/`{set}`;
    - option-of-union decodes to the union object;
    - alias-typed records keep declaration order.
  - Consumers migrate: drt `run.ts`, `tsrunner.ts`, `compare.ts`, `arbitrary.ts`; cli `analyze.ts`, `drt.ts`; smt `reify.ts` `recordOf` and `encode.ts` `sortFor` alias walks.
  - `ValueTypeContext` is deleted.
  - drt's ill-typed-sample check becomes "`encode` throws".
- **VAL-04 — Lean codecs from forms; thrown values through them.**
  - `oracle.ts codec()` becomes `leanCodec(form)`, and declaration refusals come from `codec.form`.
  - Record and union codecs are emitted into the module file (`<Module>.Codec`), `def` outside recursive groups.
  - `stmt.ts tslValueEncoder` is deleted, and thrown records, unions and tuples under the opaque carrier are encoded.
  - The TSL-E509 row in spec 008 is narrowed (CCR).
  - `gen-corpus-lean` regenerated; `--check` must be byte-identical twice.
  - `throw-values.test.ts` gains record, union and tuple throws compared with Node's capture.
  - The Lean decoder conformance test (`translate/test/oracle.test.ts`, consolidating the key-kind property at :593) runs the generated decoders in real Lean on the P3 samples and asserts agreement with `codec.inhabits`.
  - Depends on T-P2-55 merged, and on D-05's emission-layout task if that one lands first. Rebase over it.
- **VAL-05 — DRT generator through forms.**
  - `arbitraryFor` resolves types through `codec.form`/`TypeTable`, so a declaration without a form is "not run" with *the same reason text* as its oracle refusal.
  - `drt` report "not run" reasons are regenerated.

**Tests: replace, don't layer.**
- The sentinel-ambiguity rows in `drt/test/compare.test.ts`, the `unambiguous` tests in `cli/test/analyze.test.ts`, and the `unambiguousJson` test in `drt/test/run.test.ts` are deleted in VAL-01.
- The `encodingInhabits`/`inhabits` cases in `drt/test/arbitrary.test.ts` move to `packages/tsir/test/value.codec.test.ts` as `inhabits`/`encode` cases in VAL-03, and the drt copies are deleted.
- The `tslValueEncoder` refusal rows (`nullThrower` stays; `recordListThrower` becomes an agreeing throw) are updated in VAL-04.

**Spec / ADR / CCR:**
- EL-COMP-009 revision 1.3 (VAL-01), 1.4 (VAL-02 §6 laws and rejects), and 1.5 (VAL-04 §7.3 codecs in the module file; thrown values).
- EL-COMP-008 TSL-E509 row (VAL-04).
- One CCR per spec-changing task.
- ADR-EL-014 is unchanged. No new ADR.

**Hand-offs:**
- **D-06:** replay decodes the runner's result with `codec.decode(result, fn.result)`, which replaces `tslToJs`. That also fixes `tslToJs`'s `{tag, value}` union shape, so an `ensures` clause reading `__result.<tagField>` sees the real object.
- **D-05:** `oracle.ts scanBody` and the printer literals (`leanStr` vs `print.ts`, `numLiteral` vs `expr.ts numLit`) are consolidated by translator tasks. VAL-04 calls whichever printer API exists at the time.

## Migration path

1. **VAL-01.** Change the encoders only. Decoders already accept `{utf16}`, so old and new artifacts both read. Regenerate goldens and the Lean mirror, delete the three workarounds in the same change, and rebuild the oracle (`lake build tsl-oracle`) before the DRT gate.
2. **VAL-02.** Change the representation.
   - The TS change ripples through the compiler: every `k === "utf16"` site is a compile error until removed, so the removal is complete by construction.
   - The Lean change is library-local, plus the regenerated mirror.
   - Strictness lands with the artifact-decoding check, so nothing committed becomes unreadable.
3. **VAL-03.** Add the type table and codec next to the old functions, migrate every consumer, then delete the old functions and `ValueTypeContext` in the same task. No layering survives the task.
4. **VAL-04.** Change emission. The corpus changes are:
   - (a) record and union codecs move from `<Module>/Oracle.lean` to the module file;
   - (b) bodies with thrown records, unions or tuples under the opaque carrier become encodings instead of refusals.

   `gen-corpus-lean --check` and `lake build` run twice. The DRT `pr` profile must stay at 0 divergences and 0 harness failures, and PROVEN counts must not drop (VAL-04 records the before and after).
5. **VAL-05.** Move the generator to forms. The DRT `pr` report is expected byte-identical except "not run" reason text.

## Verification

- **Probes, turned into regression tests:**
  - `fromJson(toJson(str "NaN"))` is `str "NaN"` (TS and Lean);
  - `encode(new Map([["a",1]]), Map<string,number>)` is `{"map":[["a",{"int":"1"}]]}`;
  - `decode({variant:["a",…]}, U | undefined)` has `kind === "a"`;
  - an alias-typed record keeps declaration order.
- **T-P4-12's acceptance:** a DRT case with a `string` parameter `"NaN"` compares (agree) and does not error.
- **Grep gates** in the VAL task acceptance lists; each must return nothing:
  - `SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext` in `packages/*/src`;
  - `k: "utf16"` or `k === "utf16"` outside `packages/tsir/src/value.ts`;
  - `resolveAlias` in `oracle.ts`.
- **Gates:** `pnpm check`. The DRT `pr` profile shows 0 divergences and 0 harness failures. One nightly run (≥ 10⁶ cases) shows 0 divergences and 0 harness failures. `gen-corpus-lean --check` passes twice, byte-identical.
- **Metrics:**
  - TSL-E509 refusals across corpus and census (expected to drop);
  - oracle entries (expected to rise, or stay the same);
  - PROVEN count (must not drop).

## Open risks

- **Codec placement changes the generated layout while T-P2-55 is in flight.**
  - Risk: both edit `emit.ts` imports and the corpus generator.
  - Mitigation: VAL-04 `depends_on` T-P2-55 (via D-01's cross-reference), and its `touches` exclude T-P2-55's files until it merges.
- **Proofs over throw paths see encoder applications.**
  - Risk: a theorem that unfolds a thrown record's value hits `enc_R`.
  - Mitigation: `def` (not `partial`) outside recursive groups, so `enc_R` unfolds. Recursive groups stay `partial`. The existing proofs throw library-encodable values or declared records, which are unaffected. VAL-04 re-runs `lake build TsLeanProofs` and the axiom audit.
- **A stale `tsl-oracle` binary** would still print plain `"NaN"`.
  - Mitigation: the oracle is built by the same `lake build` as the library, and the golden Lean mirror guards `toJsonWith` in that build. The DRT harness already builds before running.
- **Stricter decoders reject a committed artifact.**
  - Mitigation: the VAL-02 artifact check runs before strictness lands. Any hit is a producer bug, reported, never loosened (PROTOCOL §11.4).
- **The typed `encode` finds latent disagreements in the qadi/generality corpus** (Map/Set results, option-of-union).
  - This is the intended outcome. Each one is a real divergence or harness finding, triaged in VAL-03's handoff and never masked by falling back to structural encoding.
- **Other harness work touching the same files.** T-P4-07 (claimed) touches the DRT harness.
  - Mitigation: VAL-01/VAL-03 `touches` list `drt/src/compare.ts` and `drt/src/run.ts`, so the PROTOCOL §3.4 overlap rule serialises them.
