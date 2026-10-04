---
id: T-VAL-03
title: "ValueCodec: one owner of encodability, with exact encode, decode and inhabits through the declaration lens"
phase: VAL
lane: drt
status: claimed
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

- [ ] `pnpm vitest run packages/tsir/test/value.codec.test.ts` → the four probe regressions pass; the `form` table covers every `TsirType["k"]` (a `satisfies Record<TsirType["k"], …>` table fails to compile when a kind is added)
- [ ] `pnpm vitest run packages/tsir/test/value.property.test.ts` → P3 passes 1000 runs (plus P1, P2, P2′ unchanged)
- [ ] Every row of `drt/test/arbitrary.test.ts:390–432` has a ported `inhabits` row with the same expectation (the handoff lists the mapping)
- [ ] The refusal-text test asserts `form({k:"bigint"}).refused === "\`bigint\` has no tsl-value/0 encoding (EL-COMP-009 §1)"` (and the `null`, `fn`, option-of-`null` texts) exactly as `translate/src/oracle.ts` spells them
- [ ] `rg -n "from \"@ts-lean/(drt|translate|smt|front)" packages/tsir/src` → no match (ADR-EL-004)
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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
