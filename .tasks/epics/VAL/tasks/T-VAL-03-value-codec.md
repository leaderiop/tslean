---
id: T-VAL-03
title: "ValueCodec: one owner of encodability, with exact encode, decode and inhabits through the declaration lens"
phase: VAL
lane: drt
status: done
owner: claude-impl-val03
claimed_at: 2026-10-04T06:32Z
size: M
priority: critical-path
depends_on: [T-VAL-02, T-SRC-01]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/value.property.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-004]
evidence: []
ccr: null
decision: [D-04, D-10]
findings: [C04.2, C04.7]
fulfils: []
relates: [T-P4-10, T-P4-11]
---

# T-VAL-03 — ValueCodec: one owner of encodability, with exact encode, decode and inhabits through the declaration lens

## Goal

`valueCodec(types)` in `packages/tsir/src/value.ts` becomes the single answer to "does this TSIR type have a tsl-value/0 form, and which one". It is built on the one declaration lens `decls.ts`, created by T-SRC-01. It answers `form(ty)` and exposes:

- `encode` (exact, throwing `TslValueError` with a path);
- `encodeAt` (total: never throws);
- `encodeUntyped` (raw positions only);
- `decode` (the exact inverse on inhabitants);
- `inhabits` (exactly what the Lean decoders accept).

All five work through every wrapper: alias chains, option, tuple, array, map, set, record, union, enum and literal. Property P3 holds. The probe defects are pinned as regression tests:

- Map/Set encoded as `{rec:[]}`;
- the shape an option-of-union decodes to;
- alias-typed record field order.

**No consumer changes yet.** T-VAL-04 migrates them and deletes the old functions.

## Why

- **C04.2.** "Is T encodable, and how" has four owners that disagree:
  - `translate/src/oracle.ts:180` `codec()`;
  - `translate/src/stmt.ts:392` `tslValueEncoder`, which refuses tuples, records and unions that the oracle encodes;
  - `drt/src/arbitrary.ts:613` `encodingInhabits`, aligned "at 9 edges" by T-P4-10/11;
  - `drt/src/arbitrary.ts:492` `inhabits`.

  Every new consumer must learn the rule again.
- **C04.7.** `tsir/src/value.ts` `encodeValue` and `decodeValue` lose type guidance at every wrapper. The probes behind D-04 Question 3 found:
  - there is no Map/Set branch, so `encodeValue(new Map([["a",1]]), Map<string,number>)` gives `{"rec":[]}`;
  - a record inside a tuple, option or alias is encoded in `Object.entries` order;
  - a union inside `T | undefined` encodes as `{rec}`;
  - `decodeValue` of a `{variant}` at `U | undefined` builds `{tag, value}` instead of the union object;
  - `resolveDecl` (`value.ts:120`) does not follow aliases.

  No corpus result changes today. These fire as soon as the generality corpus reaches DRT.

## Findings addressed

- **C04.2**, the owner half. `ValueCodec.form` is the one rule. Consumers move in T-VAL-04 (drt, cli, smt), T-VAL-05 (translator) and T-VAL-06 (generator).
- **C04.7**, closed fully. The three probe defects become regression tests that pass through the new interface.

## Decision

- **D-04 Decision 4 and the Interface sketch.** `ValueCodec`: `form`, `recordForm`, `unionForm`, `encode`, `encodeUntyped`, `decode`, `inhabits`, together with `ValueForm`, `KeyForm` and `FormOutcome`.
- **D-10 §1, superseding D-04 Decision 3.** There is no `type-table.ts`. The codec is built from `packages/tsir/src/decls.ts`, using `typeTable` / `programTypeTable` / `Resolved`. `unresolved` carries a reason, `"unknown-id"` or `"alias-cycle"`, and the codec turns it into a `refused` form.
- **D-06 "What D-04 must supply".**
  - A total encoder for the probe and for DRT capture. It is added here as `encodeAt(x, ty): EncodeResult`, so no throwing encoder remains on those paths.
  - `decode` is total over encodable values. It throws only when the value does not inhabit the type.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`: Decision 4, the Interface sketch (`ValueForm`/`KeyForm`/`ValueCodec`), Consequences "VAL-03" (P3 and the probe regression tests).
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §1–§2 and the `decls.ts` Interface sketch.
- `.tasks/decisions/D-06-ts-runner-and-replay.md`, "What D-04 must supply".
- `packages/tsir/src/decls.ts` (T-SRC-01) and its tests.
- `packages/tsir/src/value.ts` after T-VAL-02.
- **The Lean decoders this must mirror exactly:** `lean/TsLean/Oracle.lean`:
  - `:93–127` (`decBool`, `decUnit`, `decEnum`, `decLit*`, `decRaw`);
  - `:133–150` (`decList`, `decOption`);
  - `:153–215` (`KeyKind`, `keyAdmits`, `checkDistinct`: SameValueZero, two `frac` keys are *outside*);
  - `:221–255` (`recFields`: undeclared or duplicate fields are malformed; `reqField`; `optField`: absent or `undefined` is `none`).
- **The T-P4-10/11 rules as written today:** `packages/drt/src/arbitrary.ts:492–664` (`inhabitsVia`, `stringMember`, `distinctKeys`, `encodingInhabitsVia`) and the case table at `packages/drt/test/arbitrary.test.ts:390–432`.
- **The translator's form rules, which must agree:** `packages/translate/src/oracle.ts:133–257` (`keyKind`, `codec`, `tupleCodec`; `null`, `bigint`, `fn` and option-of-`null` are refused, with their reason texts).
- `spec/components/009-drt-encoding.md` §1–§5 and §7.3.

## Deliverables

- **`packages/tsir/src/value.ts`** gains the following.
  - **Types:** `ValueForm`, `KeyForm`, `FormOutcome`, `EncodeResult`, `ValueCodec`, `valueCodec(types: TypeTable)`.
  - **`form`**:
    - decides every TSIR type kind;
    - `null`, `bigint`, `fn`, option-of-`null` and an alias-only cycle are `refused`, with reason text **byte-equal** to the translator's `Refused` messages in `oracle.ts:180–234`, because T-VAL-06 relies on the texts matching;
    - `lib` and `opaque` are `raw`;
    - records and unions are forms by id (`{k:"record", decl}`/`{k:"union", decl}`), so recursive types stay finite;
    - a record or union with a field that has no form is refused with the field path.
  - **`recordForm` / `unionForm`:** memoised per declaration id.
  - **`encode`:**
    - declared fields in declaration order; an absent optional field stays absent (`undefined` ≠ missing);
    - unions by their tag field; Map/Set by entries, with keys checked against the `KeyForm`;
    - tuples element-wise; options by `undefined`;
    - literals and enums checked by membership;
    - on no encoding at `ty`, throws `TslValueError(path)`;
    - undeclared own fields are *not* its concern (DRT's `undeclaredFields` observes them, spec 009 §8.3).
  - **`encodeAt`:** `encode` wrapped to return `{ ok: false, path, reason }` instead of throwing.
  - **`encodeUntyped`:** the structural encoding, for raw positions only.
  - **`decode`:**
    - the exact inverse on inhabitants: union objects are rebuilt with the tag field at their declared record; Map/Set are rebuilt; absent optionals stay absent;
    - throws `TslValueError` when `inhabits` fails.
  - **`inhabits`:**
    - exactly the Lean decoders: declared-fields-only records; duplicate-field rejection; required versus optional; SameValueZero distinct keys (`int 0` and `negZero` collide, as do two `nan`); two `frac` keys are `"outside: nonIntegral"`;
    - enum and literal membership; `negZero` inhabits `lit 0`; any `frac` inhabits a fractional `lit`;
    - `{shared}` envelopes are checked after `resolveShared`;
    - returns `null` or the first mismatch with its path.
- **`packages/tsir/test/value.codec.test.ts`** (new):
  - a `form` table over every type kind and the refusal texts;
  - the probe regression tests, as listed in Tests;
  - the `inhabits` table **ported** from `drt/test/arbitrary.test.ts:390–432`, with every row of today's `encodingInhabits` rewritten as `inhabits(v, ty) === null` or `!== null`, same expectation;
  - `encodeAt` returns `ok: false` with a path for a bigint, a function, a missing required field, an unknown union tag, a non-member enum string, a non-primitive map key and a duplicate set key after SameValueZero.
- **`packages/tsir/test/value.property.test.ts`** gains **P3**. Over a (type, inhabitant) arbitrary covering:
  - alias chains (length 0–3);
  - option of a union; tuple of records; Map/Set with `num`, `str`, `bool`, `strIn` (enum and literal), `numIn` and `boolIn` keys;
  - recursive records (depth ≤ 3); absent versus `undefined` optionals;
  - strings from T-VAL-02's pool.

  P3 asserts `decode(encode(x, T), T)` deep-equals `x` (Map/Set by entries) and `inhabits(encode(x, T), T) === null`. It runs 1000 cases.

## Interface

```ts
// packages/tsir/src/value.ts — the typed codec (wire part landed in T-VAL-02)
import type { TypeTable } from "./decls.js"

export type KeyForm =
  | { readonly k: "num" | "str" | "bool" | "any" }
  | { readonly k: "strIn"; readonly members: readonly string[] }
  | { readonly k: "numIn"; readonly members: readonly number[] }
  | { readonly k: "boolIn"; readonly members: readonly boolean[] }
export type ValueForm =
  | { readonly k: "num" } | { readonly k: "str" } | { readonly k: "bool" } | { readonly k: "undef" }
  | { readonly k: "numLit"; readonly value: number } | { readonly k: "strIn"; readonly members: readonly string[] }
  | { readonly k: "boolLit"; readonly value: boolean }
  | { readonly k: "list"; readonly elem: ValueForm } | { readonly k: "tuple"; readonly elems: readonly ValueForm[] }
  | { readonly k: "option"; readonly some: ValueForm }
  | { readonly k: "map"; readonly key: KeyForm; readonly value: ValueForm } | { readonly k: "set"; readonly key: KeyForm }
  | { readonly k: "record"; readonly decl: TypeId } | { readonly k: "union"; readonly decl: TypeId }   // by id: recursion stays finite
  | { readonly k: "raw" }                                                                              // lib / opaque
export type FormOutcome = { readonly form: ValueForm } | { readonly refused: string }
export type EncodeResult = { readonly ok: true; readonly value: TslValue } | { readonly ok: false; readonly path: string; readonly reason: string }

export interface ValueCodec {
  readonly types: TypeTable
  /** The only place that decides whether `ty` has a tsl-value/0 form (and why not). Memoised. */
  form(ty: TsirType): FormOutcome
  recordForm(id: TypeId): FormOutcome & { readonly fields?: readonly { readonly name: string; readonly optional: boolean; readonly form: ValueForm }[] }
  unionForm(id: TypeId): FormOutcome & { readonly tagField?: string; readonly variants?: readonly { readonly tag: string; readonly record: TypeId }[] }
  /** Exact on inhabitants; throws TslValueError(path) when `x` has no encoding at `ty`. */
  encode(x: unknown, ty: TsirType): TslValue
  /** `encode` that never throws (the probe, DRT capture — D-06). */
  encodeAt(x: unknown, ty: TsirType): EncodeResult
  /** Structural; for raw positions only (opaque thrown values, lib values, untyped report fields). */
  encodeUntyped(x: unknown): TslValue
  /** Exact inverse of `encode` on inhabitants; throws TslValueError when `v` does not inhabit `ty`. */
  decode(v: TslValue, ty: TsirType): unknown
  /** Exactly the Lean decoders' acceptance: null = inhabits, else the first mismatch (with its path). */
  inhabits(v: TslValue, ty: TsirType): string | null
}
export function valueCodec(types: TypeTable): ValueCodec
```

**Invariants:**
- `form(T).refused` if and only if `encode` throws for every candidate.
- `inhabits(encode(x, T), T) === null` for every `x` that encodes.
- `decode ∘ encode = id` on inhabitants.
- Refusal texts equal the translator oracle's texts.

## Instructions

1. Claim this task when T-VAL-02 and T-SRC-01 are `done`. Read `decls.ts`'s tests to learn `Resolved`.
2. Write `value.codec.test.ts` first (TDD). It holds the `form` table, the three probe regressions (red today through `encodeValue`/`decodeValue`) and the ported `inhabits` table.
3. Implement `form` by structural recursion over `TsirType`, with `types.resolve` for `ref`.
   - Memoise per declaration id, and keep an in-progress set so recursive records form by id without looping.
   - Copy the refusal texts from `translate/src/oracle.ts:185–187, :199, :219–224` verbatim. A small test asserts the same strings, so T-VAL-05 can make the translator reuse them.
4. Implement `encode`, `decode` and `inhabits` as three walks over `ValueForm`. They share one `KeyForm` admission helper and one SameValueZero helper.
5. Add P3 to `value.property.test.ts`, with the (type, inhabitant) generator in the test file. Keep it independent of drt, since `tsir` cannot import `drt`.
6. Leave `encodeValue`, `decodeValue` and `ValueTypeContext` in place and unchanged. T-VAL-04 deletes them in the same change that migrates every consumer, so no layering survives it.
7. Run `pnpm vitest run packages/tsir`, then `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - `packages/tsir/test/value.codec.test.ts`:
    - the `form` table;
    - the probe regressions: `encode(new Map([["a",1]]), Map<string,number>)` gives `{"map":[["a",{"int":"1"}]]}`; `decode({variant:["a",…]}, U | undefined)` has the tag field `"a"`; an alias-typed record keeps declaration order; `encode(new Set(["x"]), Set<string>)` gives `{"set":["x"]}`;
    - the ported `inhabits` table;
    - the `encodeAt` failure paths;
  - P3 in `packages/tsir/test/value.property.test.ts`.
- **Deleted as waste:** none here. T-VAL-04 deletes the `drt/test/arbitrary.test.ts` `encodingInhabits`/`inhabits` copies once the ported table is the only one.
- **Kept unchanged (regression guards):**
  - T-VAL-02's P1, P2 and P2′;
  - the golden corpus;
  - every drt test, whose consumers do not move yet.

## Acceptance criteria

- [x] `pnpm vitest run packages/tsir/test/value.codec.test.ts` → the four probe regressions pass; the `form` table covers every `TsirType["k"]` (a `satisfies Record<TsirType["k"], …>` table fails to compile when a kind is added)
- [x] `pnpm vitest run packages/tsir/test/value.property.test.ts` → P3 passes 1000 runs (plus P1, P2, P2′ unchanged)
- [x] Every row of `drt/test/arbitrary.test.ts:390–432` has a ported `inhabits` row with the same expectation (the handoff lists the mapping)
- [x] The refusal-text test asserts `form({k:"bigint"}).refused === "\`bigint\` has no tsl-value/0 encoding (EL-COMP-009 §1)"` (and the `null`, `fn`, option-of-`null` texts) exactly as `translate/src/oracle.ts` spells them
- [x] `rg -n "from \"@ts-lean/(drt|translate|smt|front)" packages/tsir/src` → no match (ADR-EL-004)
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **T-P4-10's 9 edges and T-P4-11's key kinds** are exactly where the hand-mirrors disagreed before. Port every row, and do not "simplify" a case that looks odd:
  - `negZero` inhabits `lit 0`;
  - `{"int":"9007199254740993"}` next to `2**53` is two distinct keys;
  - two fractions in a `Set<number>` are "outside", not malformed.
- **Lone surrogates** in keys and enum members: compare `str` values with `===`, which is code-unit equality. Never normalise.
- **`-0`.** `encode(-0, num)` gives `{negZero}`, and the Lean decoder folds it to `int 0`. `inhabits({negZero}, lit 0)` is `null`.
- **Recursion.** A record whose field is its own type must form by id. A naive `form` recursion overflows the stack. P3's recursive-record generator catches this.
- **Absent versus undefined optionals.** `encode({}, {a?: num})` gives `{rec:[]}`; `encode({a: undefined}, …)` gives `{rec:[["a",{undef:true}]]}`. Both inhabit, and `decode` restores each exactly.

## Out of scope

- Migrating any consumer, and deleting `encodeValue`, `decodeValue` and `ValueTypeContext`: T-VAL-04.
- Rendering forms to Lean: T-VAL-05.
- Generating inputs from forms: T-VAL-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T08:45Z · claude-impl-val03 · claimed → review
- Did: `packages/tsir/src/value.ts` gains `valueCodec(types)` plus `KeyForm`, `ValueForm`, `FormOutcome`, `EncodeResult`, `ValueCodec` and `FORM_REFUSALS` (the byte-equal refusal texts, exported so T-VAL-05 can make `oracle.ts` reuse them). `form` decides every `TsirType` kind (memoised); records and unions form by id, and a record/union group is settled together (intrinsic refusals first, then closed over references, so a record that mentions a refused one is refused whatever order it is asked in); `recordForm`/`unionForm` memoised per id. `encode` (declaration-order fields, absent optional stays absent, union by tag, Map/Set by entries with the key checked against the `KeyForm`, a duplicate key after SameValueZero rejected), `encodeAt` (total, `{ok:false,path,reason}`), `encodeUntyped` (raw positions; Map/Set/cycle aware), `decode` (check, then rebuild: union objects with the tag field, Map/Set, absent optionals absent) and `inhabits` (the Lean decoders: declared-fields-only records, duplicate/missing fields, `optField`, SameValueZero keys, `keyAdmits`, `decLitNum`, `{shared}` checked after `resolveShared`) are type-directed walks through the `decls.ts` lens (`types.resolve`, `fieldValueType`). `TslValueError` gained `reason`. `encodeValue`/`decodeValue`/`ValueTypeContext` are untouched (T-VAL-04). New `packages/tsir/test/value.codec.test.ts` (110 tests: `form` table `satisfies Record<TsirType["k"], …>`, refusal texts, the four probe regressions, encode/decode details, 19 `encodeAt` failure paths, the ported `inhabits` table) and P3 in `value.property.test.ts` (1000 runs, plus a coverage test that the generator reaches alias chains 0-3, option of union, tuple of records, recursive records, Map/Set with num/str/bool/enum/literal keys, absent versus undefined optionals, T-VAL-02's string pool).
- Acceptance: `pnpm vitest run packages/tsir/test/value.codec.test.ts` → 110 passed (probe regressions pass; form table covers all 15 kinds, compile-checked by `satisfies Record<TsirType["k"], …>`). `pnpm vitest run packages/tsir/test/value.property.test.ts` → 6 passed (P1, P2, P2', P2-on-JSON unchanged; P3 1000 runs + coverage). `pnpm vitest run packages/tsir` → 13 files / 301+ passed. `rg -n 'from "@ts-lean/(drt|translate|smt|front)' packages/tsir/src` → no match. The ported-row mapping is below. Refusal-text test asserts `form({k:"bigint"}).refused === "\`bigint\` has no tsl-value/0 encoding (EL-COMP-009 §1)"` and the `null`, `fn`, option-of-`null`, unknown-id and alias-cycle texts. `pnpm check` (worktree, after rebase onto main dda5cc1a) → only failure is the known `tests/differential/evaluate-decision.differential.test.ts` (3 tests, sibling `../qadi` effect@4.0.0); 190 files / 4890 tests pass. Every `scripts/check-steps/*.mjs` module run individually (10 … 82, 24 modules incl. 60-typecheck-packages, 72-tsir-goldens, 74-corpus-lean, 80-drt-pr, 80-lake-oracle) → status 0. `node .tasks/tracker.mjs` → valid (82 tasks) with the claimed status that TRACKER.md on main carries; it reports "stale" only because this branch flips the status to `review` (TRACKER is regenerated on main at merge).
- Ported `inhabits` table (drt/test/arbitrary.test.ts → value.codec.test.ts "inhabits (ported …)", one row per `encodingInhabits` assertion, same expectation except :418): :392 negZero@lit 0 true; :393 enum member true; :394 string literal true; :395 envelope true; :397 distinct set true; :398 repeated set false; :399 int 0 + negZero false; :400 two NaN false; :401 2^53 vs 2^53+1 true; :403 two fractions true; :405 repeated map key false; :414/:415 non-member enum key in Set/Map false; :416 member key true; :418 frac@lit 0.5 **false → true** (see Deviations); :425/:427 (x3 for X, OptA, array of X: plain and in an envelope) false; :430 undef@OptA true; :431 `[[]]`@Tree true. The value-level `inhabits(x, ty, ctx)` rows (:426, :429, :430, :431) are ported as `encodeAt(x, ty).ok`.
- Evidence: branch tsl/T-VAL-03-value-codec; code commit 31adec1e (on top of main dda5cc1a).
- Deviations: (1) :418 flipped: the task requires `inhabits` to be exactly the Lean decoders and "any `frac` inhabits a fractional `lit`" (`decLitNum` compares `.frac == .frac`), while drt's `encodingInhabits` was deliberately stricter there; the ported row now expects `null`. (2) Two `frac` keys: Lean answers `outside nonIntegral` (not malformed); the task text says "outside: nonIntegral" but also demands every drt row keep its expectation (:403 is `true`), so `inhabits` returns `null` for them (they encode and decode fine; the model just cannot tell them apart). A caller that must know the oracle will decline needs T-VAL-04/05 to decide how `outside` is surfaced (see Open). (3) `inhabits` on a type whose form is refused returns the refusal text (option-of-null, bigint, null, fn); drt's old `encodingInhabits` accepted `undef` at an option whose none is `both`; nothing in the ported table depends on it. (4) The walks are type-directed rather than walks over `ValueForm`: an alias recursive through a container (`type Tree = Tree[]`) is refused by `form` exactly as `oracle.ts` refuses it ("recursive through aliases only"), but drt generates and accepts it, and the ported rows :430/:431 require it to stay inhabitable; so the walks follow aliases with value-driven termination (an option cycle with no component consumed is detected by option identity) and use `form`/`recordForm` for the declaration gate and `keyFormOf` for keys. (5) A record's refusal reason carries its field path (`field n: …`) as the task asks; `oracle.ts` currently words the record-level reason without it (`type X has no codec: <inner>`), the leaf texts are byte-equal. (6) The claim waited ~45 minutes behind another agent's stale `.git/tsl-main.lock` (I never removed it; it cleared on its own).
- Open: no new task files: every item below is already owned. T-VAL-04: migrate consumers; delete `encodeValue`/`decodeValue`/`ValueTypeContext`/`encodeShared` pre-substitution; delete drt's `encodingInhabits`/`inhabits` copies (the ported table is now the only one); decide how drt treats Lean's `outside nonIntegral` for Sets/Maps with two fractions (today it samples them as inhabiting). T-VAL-05: make `oracle.ts` use `FORM_REFUSALS` and the field-path record reason (the "not run" texts in committed reports change with it: regenerate); conformance test should expect `outside` for two-fraction keys. T-VAL-06: `type Tree = Tree[]` is generable by drt but has no form; "not run" must use the form's refusal. The TS `fromJson` still accepts non-primitive map/set keys at the wire level; the typed `inhabits`/`encode` reject them (`key of kind …`/`a map/set key must be a primitive`), which closes the T-VAL-02 reviewer note for every typed path.
- Next: reviewer: after rebasing, re-run the generators only if main changed TSIR/Lean (this task changes none: no golden, corpus or digest changes), regenerate `.tasks/TRACKER.md` on main, re-run the acceptance commands above. `FORM_REFUSALS` and `valueCodec` are exported from `@ts-lean/tsir` via `index.ts` (`export * from "./value.ts"`).

### 2026-10-04T09:20Z · reviewer (claude-rev-val03) · review → in-progress (CHANGES REQUESTED)
- Verified OK: `pnpm vitest run packages/tsir` 301 passed (codec 110, property 6 incl. P3 1000 runs); `rg 'from "@ts-lean/(drt|translate|smt|front)' packages/tsir/src` no match; `pnpm check` only the known baseline failure (evaluate-decision.differential, 3 tests; 190 files / 4890 tests pass). Ported-row mapping complete (every `:392-:431` row present). Differential old `drt encodingInhabits` vs new `inhabits` over 40000 random (type, TslValue) pairs on 25 types: exactly ONE disagreement, `lit 0.5` vs `frac 0.25` (:418). :418 flip is justified by Lean: `JsNum` derives `DecidableEq` with a single nullary `frac`, so `decLitNum` (`n == lit`) admits any frac at a fractional literal. Leaf refusal texts (`null`, `bigint`, `fn`, option none, no declaration, alias recursion) are byte-equal to `oracle.ts:188-224`. Record-level wording (`field f: ...` vs oracle `:269` `field f is an option ...`) differs but T-VAL-05:108 owns making the oracle use the codec text: acceptable.
- Deviations: (3) refusal text from `inhabits`, (4) type-directed walks, (5) record path wording: accepted (4 has a real reason: `type Tree = Tree[]` must stay inhabitable per the ported :430/:431 rows). Deviation (2) is NOT accepted, see 1.
- Findings (all must be fixed; none is owned by a later task):
  1. [ ] Two-`frac`-keys `outside` is unreachable through the codec. The task requires `inhabits` to surface "outside: nonIntegral"; the :403 row keeps `=== null`. The two requirements conflict only if there is one channel, so add a second one now: e.g. `ValueCodec.outside(v, ty): string | null` (or `inhabitsDetailed` returning `{ok:true} | {malformed} | {outside}`) returning `"outside: nonIntegral"` exactly when Lean's `checkDistinct` hits two `frac` keys in a map/set at `ty` (and not before a malformed key/duplicate that Lean would report first: keep Lean's loop order). `inhabits` stays `null` for it (keeps :403 and the drt behaviour T-VAL-06:136 relies on). Why not deferred: T-VAL-05's conformance test must assert "outside exactly for the two-frac-keys case" (T-VAL-05:132) and its `touches` has no tsir file; T-VAL-04's text never mentions `outside`/`frac`; T-VAL-06 only says the case "counts as outside". Nothing owns producing the verdict. Add tests: set and map, nested in a record/array/alias, plus a case where a malformed key precedes (Lean order), and `outside` null for one frac key.
  2. [ ] P3 does not check Map/Set entry order. Mutations that survive both `value.property.test.ts` and `value.codec.test.ts`: `encode` map `entries.slice().reverse()`; `decodeChecked` set `.reverse()`. Entry order is observable (JS iteration order, Lean `entries` list). Make P3 compare Map/Set via `[...m]`/`[...s]` arrays (order-sensitive; vitest `toEqual` on Map/Set is unordered), and add a codec test with a 3-entry map and 3-element set asserting order of encode and decode.
  3. [ ] Union encode never exercised on a non-first variant with a different record shape. Mutation `decl.variants.find(v => v.tag === tag)` -> `decl.variants[0]` survives everything. Make P3's union (or a codec test) use >= 2 variants with different fields and encode/decode the second.
  4. [ ] `inhabits` tuple length is untested: removing the `v.items.length !== ty.elems.length` check survives. Add rows: too short, too long, non-array.
  5. [ ] `numberMatches` at a fractional literal admits `int`: mutation `return v.k === "frac" || v.k === "int"` survives. Add `inhabits(int 0 | int 1 | negZero | nan, lit 0.5) !== null` rows (only the positive :418 row exists).
  6. [ ] After the fixes, re-run the mutation set above (each of 1-5 must fail a test) and the full acceptance commands; re-submit as review.
- Mutations that were killed (good): absent optional -> undef, decode adds undef for absent optional, alias not followed, duplicate-key detection off, negZero key identity, duplicate record field, undeclared field, missing required field, strIn key membership, encode tuple length.

### 2026-10-04T09:45Z · claude-impl-val03 · in-progress → review
- Did: all six review findings. (1) New `ValueCodec.outside(v, ty): string | null`: returns `"outside: nonIntegral"` exactly when decoding `v` at `ty` reaches `checkDistinct`'s `.outside` (two `frac` keys in one map/set, found in Lean's loop order, under wrappers, records, unions and envelopes) before any malformed encoding; otherwise `null`. `inhabits` is unchanged for that case (`null`, drt row :403). `checkKeys` now mirrors Lean's loop (admission of key i, then each later key: two fracs, else SameValueZero). T-VAL-05's conformance test should assert `codec.outside(v, ty) !== null` for Lean's `outside` and `inhabits(v, ty) === null` for the rest of the agreement. (2) P3 now compares Map/Set order-sensitively (`ordered()` entry arrays) and a codec test pins 3-entry Map/Set order for encode and decode. (3) P3's unions have at least 2 variants; a codec test encodes/decodes/inhabits the non-first variant with a different record shape. (4) Tuple length rows (short, long, non-array, empty tuple). (5) Rows showing int, negZero, nan, ±Inf, a string and a bool are rejected at `lit 0.5`, and a fraction at `lit 1`. Also added a Map-subclass duplicate-key encodeAt case (the existing mutation set only reached the Set duplicate).
- Acceptance: `pnpm vitest run packages/tsir` → 13 files / 309 passed (codec + property 123; P3 1000 runs). `rg 'from "@ts-lean/(drt|translate|smt|front)' packages/tsir/src` → no match. `pnpm check` (worktree, log val03-check3.log) → only the known evaluate-decision differential (3 tests); 190 files / 4898 tests pass. Every `scripts/check-steps/*` module run individually → 24/24 status 0.
- Mutations (each applied alone to `value.ts`, both test files run, each must fail): killed: map encode order reversed, map decode order reversed, set encode order reversed, set decode order reversed, encode picks `variants[0]`, inhabits picks `variants[0]`, inhabits tuple length check removed, `numberMatches` admits int at a fractional literal, outside detection disabled, `outside` returns on any mismatch, absent optional encoded as undef, map duplicate detection off, set duplicate detection off, negZero key identity changed, duplicate record field check off, undeclared field check off, missing required field check off, strIn key membership off, encode tuple length check off, alias not followed. 20/20 killed (the Map duplicate mutation survived until the DupMap case was added).
- Deviations: none beyond the first handoff's accepted ones; deviation (2) there is now resolved by the `outside` channel.
- Open: none. T-VAL-04 (drt) can classify two-fraction samples with `outside`; T-VAL-05 consumes `outside` in its conformance test.
- Next: reviewer re-runs the acceptance commands.

### 2026-10-04T10:05Z · claude-rev-val03 · review → done (APPROVED)
- Re-review of the 6 findings: all fixed. `outside(v, ty)` checked against `Oracle.lean` `checkDistinct`: same loop order (admit check of key i, then for each later key: frac/frac is `.outside`, else SameValueZero duplicate is malformed), map keys checked before values; fires only when `.outside` is reached with no earlier malformed encoding; `inhabits` stays null for it (row :403 intact). Mutations re-run by me, each killed: map entries reversed, set decode reversed, union first variant (at the typed encode site), tuple length in check, int admitted at fractional literal, outside never, outside on malformed duplicate, outside on one frac, outside skipping the admit check, duplicate key ignored, required field missing ok.
- Commands: `pnpm vitest run packages/tsir` → 13 files / 309 passed; rg for drt/translate/smt/front imports in tsir/src → none; after rebase onto main 3a225d87, `pnpm check` → only the baseline failure (evaluate-decision.differential, 3 tests; 195 files / 5260 passed); every `scripts/check-steps/*.mjs` run individually → status 0 (25/25).
- Residual (owned): T-VAL-04 migrates consumers and uses `outside` for DRT; T-VAL-05 makes oracle.ts reuse FORM_REFUSALS and the record field-path wording, and its conformance test uses `outside`.
