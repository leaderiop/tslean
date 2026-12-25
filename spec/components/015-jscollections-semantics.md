# EL-COMP-015 — `Map`, `Set`, `Math`, and exact-record `Object` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-015 |
> | Revision | 1.10 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.10 (2026-12-25): CCR-EL-390 — T-P6-186 (TSL-C3): a `Map` or `ReadonlyMap` keyed by a union of string literals or by a string enum has a TSIR type (§2); its keys are `JsKey.str`, and every form and reader of a string-keyed map takes it. It was refused `TSL-E113`. |
> | Change History | 1.9 (2026-12-25): CCR-EL-389 — T-P6-181 (ADR-EL-012) judges the element type of `Set.has`, the key type of `Map.get` and `Map.new:entries`, and their arguments, by the kind of their Lean carrier (§2, §3): a string, number or boolean literal, a union of string literals and a string enum are read as their kind. Until now `has` and `get` over such a type were opaque externals and `new Map(entries)` was TSL-E205. A `Map` type keyed by a union of string literals or a string enum is still refused (TSL-E113). No modelled operation changes. |
> | Change History | 1.8 (2026-12-22): CCR-EL-354 — T-P2-138 (ADR-EL-012) names the call form of `m.get(k)` on a `Map` or `ReadonlyMap` (§2): `Map.get`, emitted as `TsLean.JsMap.get` over string and boolean keys and the fallible `TsLean.JsMap.getM` over number keys (§1), a stored `undefined` and an absent key joined into one option. Until now the call was an opaque external. A map whose values may be `null` keeps the opaque external, and so does a map keyed by a literal type. No modelled operation changes. |
> | Change History | 1.7 (2026-12-18): CCR-EL-342 — T-P6-46 (ADR-EL-001, ADR-EL-009) adds the call forms of a string-keyed plain object (§5; a `Record<string, V>` or a string index signature, the TSIR `map` marked `plain`, T-P2-158): `Object.entries(o)` is `Object.entries:record` (`TsLean.JsMap.ownEntries`, the own `[key, value]` pairs, ECMA-262 §20.1.2.5) and `Object.fromEntries(xs)` over an array of `[string, V]` pairs is `Object.fromEntries:record` (`TsLean.JsMap.fromEntries`, §20.1.2.7: a later duplicate key overwrites the value at the first key's position). The carrier keeps its own keys in [[OwnPropertyKeys]] order (§10.1.11.1: array-index names first, ascending, then creation order), which `fromEntries` establishes and `ownEntries` reads (`ownKeyOrder_idem`, `fromEntries_ordered`). A key that is not a string, an iterable that is not an array and a value of another type keep the opaque external; an ES `Map` is never routed through these forms. |
> | Change History | 1.6 (2026-12-16): CCR-EL-319 — T-P0-77 names the call form of the `in` operator over the carrier `TsLean.Unknown` (§5; EL-COMP-008 `TSL-E201`): `k in v`, where `v` is a local read typed `unknown` that the checker narrowed to an object and `k` is a string, is `Reflect.has:unknown` (`TsLean.Unknown.hasProperty`, ECMA-262 §13.10.1 and §28.1.9), a model failure where the carrier erased the answer; a source `Reflect.has(v, k)` call stays realm-refused `TSL-E310`; the other rows are unchanged. |
> | Change History | 1.5 (2026-12-12): CCR-EL-294 — T-P0-45 names the call forms of §5 over the carrier `TsLean.Unknown` (EL-COMP-008 `TSL-E101`): `Object.hasOwn(v, k)`, `Object.keys(v)` and `Object.values(v)` of a value typed `unknown` that the checker narrowed to an object are `Object.hasOwn:unknown`, `Object.keys:unknown` and `Object.values:unknown` (`TsLean.Unknown.hasOwn` / `keys` / `values`); the exact-record rows are unchanged. |
> | Change History | 1.4 (2026-10-06): CCR-EL-211 — T-BLT-08 (C03.5, C03.11; D-03 §4; fulfils T-P2-59) models the constructor argument forms (§2, §3): `new Map(m)` is `Map.new:copy` (`JsMap.copy`), `new Map(entries)` over an array of `[K, V]` tuples is `Map.new:entries` (`JsMap.ofEntries`, `ofEntriesM` for number keys), `new Set(s)` is `Set.new:copy` (`JsSet.copy`); every other argument (a string, an iterator, a non-array iterable, a mismatched element type) is refused TSL-E205 with the argument's kind. |
> | Change History | 1.3 (2026-10-05): CCR-EL-203 — T-BLT-06 (C03.6; D-03 §6) names the call forms of the `Map`, `Set` and `Math` rows (§2–§4): the selected form is recorded on the `libCall` (`libCall.form`, EL-COMP-005 revision 1.15 §6.2, `tsir/0.3`). No modelled shape changes. |
> | Change History | 1.2 (2026-09-29): CCR-EL-150 — T-P2-22 adds the `Set.prototype.has` translator row (§3): `JsSet.has` for string and boolean elements, `JsSet.hasM` for numbers; other element types stay the opaque external. |
> | Change History | 1.1 (2026-09-29): CCR-EL-149 — T-P1-21 adds the `frac` fault to number keys (§1): two erased `frac` keys cannot be told apart, so the fallible `…M` operations fail `nonIntegral` and the translator emits `JsSet.ofValuesM` for a `Set` of numbers; the pure operations stay exact for string, boolean and integral/NaN/infinity keys only. |
> | Change History | 1.0 (2026-09-27): The `JsKey` SameValueZero key vocabulary, insertion-ordered `JsMap`/`JsSet` functional-update rules including the first-position overwrite and delete-then-set reordering, the `Math` namespace as the EL-COMP-006 rows under JavaScript names, and the exact-record `Object` surface are established by CCR-EL-106. |

This document is the normative contract for ECMAScript `Map`, `Set`, `Math`,
and exact-record `Object` operations in verified code. It implements
[ADR-EL-012](../decisions/012-tier1-ownership.md)'s identity rule (primitive
keys only) against [ECMA-262 Map/Set](https://tc39.es/ecma262/#sec-map-objects),
[Math](https://tc39.es/ecma262/#sec-math-object), and
[Object](https://tc39.es/ecma262/#sec-objects) semantics; section references
`§n` point at this document's own sections. Where the model cannot determine
the JavaScript result it fails explicitly; it MUST NOT guess.

## 1. Keys: the `JsKey` SameValueZero vocabulary

A map or set key is a `JsKey`: a modeled number (EL-COMP-006), a modeled
string (EL-COMP-012), or a `Bool`. Key equality is **SameValueZero**
([ECMA-262 §7.2.11](https://tc39.es/ecma262/#sec-samevaluezero)): NaN equals
NaN, either zero sign matches, and only same-typed keys can be equal —
`1`, `"1"`, and `true` are three distinct keys. Object keys, symbol keys,
`WeakMap`, and `WeakSet` are refused by the front-end (§6).

**Erased fractions.** A number key that is a finite non-integer is `frac` in
the model with its value erased, so two `frac` keys cannot be told apart
(`new Set([0.5, 0.7])` has two elements in JavaScript). Key equality over
numbers is therefore fallible, like `JsNum.strictEq` (EL-COMP-006 §4): the
`…M` operations (`JsKey.sameValueZeroM`; `JsMap.hasM/getM/setM/deleteM/
ofEntriesM`; `JsSet.hasM/addM/deleteM/ofValuesM`) fail `nonIntegral` as soon as
two `frac` keys are compared, and decide every other pair exactly. The pure
`JsKey.sameValueZero` and the pure `has`/`get`/`set`/`add`/`delete`/`ofValues`
forms are exact for string and boolean keys and for integral, NaN and infinite
number keys, and MUST NOT be used with a key that may be `frac`: the
translator emits `JsSet.ofValuesM` for a `Set` of numbers and the pure
`ofValues` only for string and boolean sets.

## 2. `Map`

A `JsMap` is an insertion-ordered association list: `[[MapData]]` is
duplicate-free in keys and ordered by first insertion. Mutation is modeled as
functional updates; whether a call may mutate a given map is the front-end's
ownership decision (ADR-EL-012).

| JavaScript form | Normative result |
| --- | --- |
| `new Map(entries)` | seed by `set`-ting each pair in order: a duplicated key keeps its **first position** while its value is **overwritten** (the instruction-1 rule) |
| `m.set(k, v)` | existing key: same position, new value; fresh key: appended |
| `m.get(k)` | value at the first entry with key `k`, else `none` (undefined) |
| `m.has(k)` | SameValueZero membership |
| `m.delete(k)` | removes the entry; a later `set` of the same key appends it at the **end** |
| `m.size` | entry count as `int` |
| `m.keys()`, `m.values()`, `m.entries()` | snapshots in insertion order (the `for…of` iteration source; live iteration is ADR-EL-010's refusal) |

The call forms (`FormId`, recorded on the `libCall` as `form`, EL-COMP-005 §6.2) of
the `Map` rows:

| Form | Source | Emission |
| --- | --- | --- |
| `Map.get` | `m.get(k)`, `m` a `Map`/`ReadonlyMap` whose key type has a kind (string, number or boolean, below) and whose values are never `null`, `k` of the key's kind | `JsMap.get m (JsKey.<kind> k)`; `JsMap.getM` when the key is a number (§1); joined (`Option.join`) when the value type is `V \| undefined` |
| `Map.new` | `new Map()` | `JsMap.empty` |
| `Map.new:copy` | `new Map(m)`, `m` a `Map`/`ReadonlyMap` of the constructed map's key and value types | `JsMap.copy m` |
| `Map.new:entries` | `new Map(entries)`, `entries` an array (or read-only array) of `[K, V]` tuples, `V` the constructed map's value type, `K` of the kind of its key type (string, number or boolean, below) | `JsMap.ofEntries (List.map (Prod.map key id) xs)`; `JsMap.ofEntriesM` when `K` is number (two erased `frac` keys cannot be told apart, §1) |

The **kind** of a type is that of the Lean value that carries it: a string literal, a union of
string literals and a string enum are strings, a number literal is a number, a boolean literal
is a boolean, and aliases are followed (T-P6-181). An option, a union of several kinds, a
record or a `bigint` has none. A key type that has a kind keys a `Map` type
(T-P6-186); any other is refused where the map is mapped (TSL-E113).

`m.get(k)` (ECMA-262 §24.1.3.6) answers the value stored at the key, or `undefined`. JavaScript
has one `undefined`, so a stored `undefined` and an absent key are the same result. A value
that may be `null` would make `null` and the absent `undefined` one Lean value: that call
stays an opaque external (T-P2-138). The array or record
returned is the stored one: writing it in place is governed by EL-COMP-007 §4a (*The write-back
of a map entry*), which the form does not change.

ECMA-262 §24.1.1.1 iterates the argument in order and `set`s each entry, so a copy
holds the source's entries in the source's order, and an entries array with a
duplicated key keeps the key's **first** position and its **last** value (the rows of
`scripts/grids/collections.mjs` are Node's own results, `-0` folded into `0` and `NaN`
keys found). Under value semantics the copy is the same value: `JsMap.copy` is the
identity (`@[simp] copy_eq`, `rfl`), a named function so the row has a name to emit.

Every other argument is refused **TSL-E205** (EL-COMP-008) with a detail that names its
kind: a string (iterating one, code units or code points, is EL-COMP-012's decision), an
iterator or other non-array iterable (a `Set`, a `Map` as entries, `m.keys()`), an
undefined, null or optional argument, a non-`[K, V]` array, or a mismatched element type
(an argument whose key or value type differs from the constructed map's; the keys of an
entries array differ when their kind does). A `tsir/0.2`
document is decoded by the same rules (EL-COMP-005 §8.2).

## 3. `Set`

A `JsSet` is an insertion-ordered duplicate-free list of `JsKey`s, with the
same ordering rules: `new Set(values)` keeps the first position of a
duplicated value, `add` on a present value is a no-op that preserves order,
`delete`-then-`add` moves the value to the end, `has`/`size`/`values()`
follow §2's rows, and mutation is modeled as functional updates under
ADR-EL-012. Set union/intersection/difference (ES2024) are refused in v0 (§6).

`s.has(v)` on a `Set` or `ReadonlySet` whose element type has the kind string or
boolean (§2), `v` of the same kind, is a translator row onto `JsSet.has` with the argument wrapped in the key the element type
names (`JsKey.str`/`JsKey.bool`); over numbers it is the fallible `JsSet.hasM`
(§1). A set of another element type (records: identity-keyed, EL-COMP-007
R-Identity; unions) keeps the opaque external (T-P2-22).

Call forms: `s.has(v)` is `Set.has`; `new Set()` is `Set.new`; `new Set(xs)` over an
array is `Set.new:array`; `new Set(s)` over a `Set`/`ReadonlySet` of the constructed
set's element type is `Set.new:copy`, emitted as `JsSet.copy s` (ECMA-262 §24.2.1.1: the
copy holds the source's values in the source's order; under value semantics it is the
same value, `JsSet.copy` is the identity with `@[simp] copy_eq`, `rfl`). `new Set("ab")`,
an iterator, any other non-array iterable and a mismatched element type are refused
TSL-E205 with the argument's kind (§2).

## 4. `Math`

Every admitted `Math.*` function **is** the EL-COMP-006 row of the same name,
re-exposed under its JavaScript name as the translator's emission target:
`floor`, `ceil`, `trunc`, `round`, `abs`, `sign`, `min`, `max`, and `pow`
(`a ** b`). `abs` is exact on `frac` (the magnitude of an erased value is
still `frac`); `floor`/`ceil`/`trunc`/`round`/`sign` need the erased value
and fail `nonIntegral`; `min`/`max`/`pow` follow their EL-COMP-006 rows.
`Math.random` (nondeterminism), trigonometric and logarithmic functions, and
non-integral constants such as `Math.PI` are refused per EL-COMP-006 §7.

Each admitted function is one call form of the same name: `Math.max`, `Math.min`,
`Math.floor`, `Math.ceil`, `Math.trunc`, `Math.round`, `Math.abs`, `Math.sign`,
`Math.pow` (EL-COMP-005 §6.2).

## 5. `Object` over exact records

An **exact record** is a monomorphic, statically complete object: every
declared field is present, no others exist, and there is no prototype chain.
The translator lowers an exact record to an association list of field name to
value in declaration order; this document fixes the generic pieces those
lowered records call:

| JavaScript form | Normative result |
| --- | --- |
| `Object.keys(r)` | the declared field names in declaration order, as strings |
| `Object.values(r)` | the field values in declaration order |
| `Object.entries(r)` | the field pairs in declaration order |
| `Object.hasOwn(r, k)` | whether `k` is a declared field; the record is exact, so "own" is the whole story |
| property read `r.k` | the field value, else `none` (undefined) |

Field names are translator-generated ASCII identifiers and are never observed
as JavaScript values, so the model uses Lean `String`s for them. Declaration
order is the model's key order: record field names are never integer-like, so
ECMA-262's integer-key-first ordering never reorders them. Inherited
properties, excess or missing properties, symbol keys, getters, and the
`assign`/`freeze` family are refused (ADR-EL-012's exactness rule).

The same three reads of a value typed `unknown` (the carrier `TsLean.Unknown`,
EL-COMP-008 `TSL-E101`, T-P0-45) that the checker narrowed to an object are their
own call forms (`FormId`, recorded on the `libCall` as `form`, EL-COMP-005 §6.2); the
carrier keeps its keys in [[OwnPropertyKeys]] order (an array's own keys are its
indices, and `hasOwn` also finds its `length`), and a value that is neither an object
nor an array is a model failure:

| Form | Source | Emission |
| --- | --- | --- |
| `Object.hasOwn:unknown` | `Object.hasOwn(v, k)`, `k` a string | `TsLean.Unknown.hasOwn v k` |
| `Object.keys:unknown` | `Object.keys(v)` | `TsLean.Unknown.keys v` |
| `Object.values:unknown` | `Object.values(v)` | `TsLean.Unknown.values v` |

The `in` operator over the same narrowed carrier (`k in v`, `v` a local read, `k` a
string; T-P0-77) is the call form `Reflect.has:unknown`: HasProperty of the object at
the key (ECMA-262 §13.10.1, §28.1.9), an own key or a key of the object prototype
(`objectPrototypeKeys`). Where the carrier erased the answer (an array, an `other`
object such as a `Date` or a class instance) it is a model failure. Every other `in` stays EL-COMP-008 `TSL-E201`, and a
source call of the `Reflect` member stays realm-refused `TSL-E310`:

| Form | Source | Emission |
| --- | --- | --- |
| `Reflect.has:unknown` | `k in v`, `k` a string | `TsLean.Unknown.hasProperty v k` (`none` a model failure) |

A **string-keyed plain object** (`Record<string, V>`, an index signature `{ [k: string]: V }`: the TSIR `map` marked
`plain`, EL-COMP-005, T-P2-158) is carried as the `JsMap` of its own enumerable string keys, in [[OwnPropertyKeys]]
order (ECMA-262 §10.1.11.1: the array-index names, canonical numeric strings of an integer in [0, 2³² − 2], first and
ascending by value, then the other names in creation order). The `tsl-value/0` codec checks that order on every plain
object it encodes, and `fromEntries` establishes it; re-ordering is the identity on such a carrier (`ownKeyOrder_idem`).
Two calls over it are their own call forms (T-P6-46); every other shape of these calls (a key that is not a string, whose
ToPropertyKey is not modelled; an iterable that is not an array, whose iteration may run user code; a value of another type
than the result's) keeps the opaque external, and an ES `Map` (whose `entries` is the iterator member) is never one:

| Form | Source | Emission |
| --- | --- | --- |
| `Object.entries:record` | `Object.entries(o)`, `o` a plain object, the result its `[string, V]` pairs (§20.1.2.5) | `TsLean.JsMap.ownEntries o` (pure) |
| `Object.fromEntries:record` | `Object.fromEntries(xs)`, `xs` an array of `[string, V]` pairs, the result a plain object of `V` (§20.1.2.7) | `TsLean.JsMap.fromEntries xs` (pure: a later duplicate key overwrites the value at the first key's position; `__proto__` is an own key) |

The empty literal of `Object.fromEntries([])` (checker type `never[]`) is the empty list of the result's `[string, V]`
pairs; with no context fixing the result's value type it stays refused (EL-COMP-008 `TSL-E116`). `Object.keys` and
`Object.values` of a plain object stay R-Exact findings (EL-COMP-007 §6, `TSL-E305`).

## 6. Explicitly refused operations

`forEach` on `Map`/`Set` (until a callback-mutation story exists), object and
symbol keys, `WeakMap`/`WeakSet`, Map/Set constructor iterables beyond the
modeled entry lists, `mapGroupId`-style coercion of keys, Set
union/intersection/difference (ES2024), `Math.random` and the refused
numeric functions of EL-COMP-006 §7, and every non-exact object shape of §5.
These MUST be rejected by the front-end, not silently approximated.

## 7. Justification and validation obligations

The model is validated against Node by the generated grid
`lean/TsLean/Tests/GridCollections.lean` (from
`scripts/grids/collections.mjs`): every row computes the real JavaScript
result at generation time. Reviews MUST include rows at: the instruction-1
Map rules (duplicate-key overwrite keeping the first position;
delete-then-set reordering) and their Set analogues, the `frac`-versus-`frac` failure rows of the number-key `…M` operations beside the exact `frac`-versus-integer rows, the SameValueZero NaN
and ±0 key rows, the cross-type `1` versus `"1"` key rows, a Math `frac`
failure row beside the exact `abs` `frac` row, and empty collections. A
mismatch between this document and Node is a specification defect and
requires a new CCR; Node wins for the observable JavaScript result, while
the deliberate refusal boundary is governed by this document, EL-COMP-006,
and ADR-EL-012.
