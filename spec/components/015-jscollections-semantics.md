# EL-COMP-015 — `Map`, `Set`, `Math`, and exact-record `Object` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-015 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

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

**Fractions.** The model does not compare two `frac` keys (until T-P11-05).
Key equality over numbers is therefore fallible, like `JsNum.strictEq` (EL-COMP-006 §4): the
`…M` operations (`JsKey.sameValueZeroM`; `JsMap.hasM/getM/setM/deleteM/
ofEntriesM`; `JsSet.hasM/addM/deleteM/ofValuesM`) fail `nonIntegral` as soon as
two `frac` keys are compared, and decide every other pair exactly. The pure
`JsKey.sameValueZero` and the pure `has`/`get`/`set`/`add`/`delete`/`ofValues`
forms are exact for string and boolean keys and for integral, NaN and infinite
number keys, and MUST NOT be used with a key that may be `frac`: the
translator emits `JsSet.ofValuesM` for a `Set` of numbers and the pure
forms only for string and boolean sets.

**Tables in a module constant.** `JsMap.ofEntries`, `JsMap.fromEntries`, `JsSet.ofValues` and
their `…M` forms compare each key with all keys before it, and Lean does that for every pair
when it computes the value of a module constant. Where such a form stands in the text of a
constant, the translator emits another one: for strings `JsMap.ofTexts`, `JsMap.fromTexts` and
`JsSet.ofTexts` (T-P6-814), for numbers `JsMap.ofNumbersM` and `JsSet.ofNumbersM` (T-P6-818). They
sort the keys once and look at neighbours: when all keys are different, the list is the result as
it stands; when one comes twice, they are the plain forms. So are the forms for numbers where a key
is no whole number (NaN, an infinity, -0 or a fraction). For every list they are equal to the plain
forms (`ofTexts_eq`, `fromTexts_eq`, `ofNumbersM_eq`), so every rule below holds for them unchanged,
the order of insertion and the failure on two fractions included. A function keeps the plain forms,
also one that a constant calls.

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
| `Map.has` | `m.has(k)`, `m` a `Map`/`ReadonlyMap` whose key type has a kind, `k` of the key's kind, the values of any type | `JsMap.has m (JsKey.<kind> k)`; `JsMap.hasM` when the key is a number (§1) |
| `Map.get` | `m.get(k)`, `m` a `Map`/`ReadonlyMap` whose key type has a kind (string, number or boolean, below), `k` of the key's kind | `JsMap.get m (JsKey.<kind> k)`; `JsMap.getM` when the key is a number (§1); joined (`Option.join`) when the value type is `V \| undefined`, and a `Nilable` when it may be `null` |
| `Map.new` | `new Map()` | `JsMap.empty` |
| `Map.new:copy` | `new Map(m)`, `m` a `Map`/`ReadonlyMap` whose keys are of the constructed map's key type, or of its kind | `JsMap.copy m` |
| `Map.new:entries` | `new Map(entries)`, `entries` an array (or read-only array) of `[K, V]` tuples, `K` of the kind of its key type (string, number or boolean, below) | `JsMap.ofEntries (List.map (Prod.map key id) xs)`; `JsMap.ofEntriesM` when `K` is number (the model does not compare two `frac` keys, §1) |

The **kind** of a type is that of the Lean value that carries it: a string literal, a union of
string literals and a string enum are strings, a number literal is a number, a boolean literal
is a boolean, and aliases are followed (T-P6-181). An option, a union of several kinds, a
record or a `bigint` has none. A key type that has a kind keys a `Map` type
(T-P6-186); any other is refused where the map is mapped (TSL-E113).

`m.has(k)` (ECMA-262 §24.1.3.7) tells an entry from an absent key: a stored `undefined` or `null` is an
entry, which `m.get(k)` cannot tell for `undefined` (T-P6-328).

`m.get(k)` (ECMA-262 §24.1.3.6) answers the value stored at the key, or `undefined`. JavaScript
has one `undefined`, so a stored `undefined` and an absent key are the same result (T-P2-138). A stored
`null` is another one: over values that may be `null` the result is a `TsLean.Nilable`, whose `null` is
the stored one and whose `undef` an absent key or a stored `undefined` (T-P6-792). So are `xs[i]`,
`xs.at(i)` and `xs.find(f)` over such elements and `r[k]` of a string-keyed plain object of such values. The array or record
returned is the stored one: writing it in place is governed by EL-COMP-007 §4a (*The write-back
of a map entry*), which the form does not change.

ECMA-262 §24.1.1.1 iterates the argument in order and `set`s each entry, so a copy
holds the source's entries in the source's order, and an entries array with a
duplicated key keeps the key's **first** position and its **last** value (the rows of
`scripts/grids/collections.mjs` are Node's own results: a key `-0` comes in as `0`, a value `-0` stays, and `NaN`
keys are found). Under value semantics the copy is the same value: `JsMap.copy` is the
identity (`@[simp] copy_eq`, `rfl`), a named function so the row has a name to emit.

The values land at the constructed map's value type (T-P6-396), as the elements of an
assigned list land at its element type: a record of another declaration, a variant at its
union or a value at an option is converted, before the map is built. The flow is judged by
EL-COMP-007 §6 (a value that may have a key the new type reads is `TSL-E305`), and one
without a conversion is `TSL-E512`.

Every other argument is refused **TSL-E205** (EL-COMP-008) with a detail that names its
kind: a string (iterating one, code units or code points, is EL-COMP-012's decision), an
iterator or other non-array iterable (a `Set`, a `Map` as entries, `m.keys()`), an
undefined, null or optional argument, a non-`[K, V]` array, or a mismatched element type
(the keys differ when their kind does, and the values when both have a kind and the kinds
differ). A `tsir/0.2`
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
(`a ** b`). `abs` is exact on `frac` (the fraction without its sign); `floor`/`ceil`/`trunc`/`round`/`sign` do not compute with a `frac`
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
value in declaration order (EL-COMP-018, *The order of fields and variants*); this document fixes
the generic pieces those lowered records call:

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
Five calls over it are their own call forms (T-P6-46, T-P6-786); every other shape of these calls (a key that is not a string, whose
ToPropertyKey is not modelled; an iterable that is not an array, whose iteration may run user code; a value of another type
than the result's) keeps the opaque external, and an ES `Map` (whose `entries` is the iterator member) is never one:

| Form | Source | Emission |
| --- | --- | --- |
| `Object.entries:record` | `Object.entries(o)`, `o` a plain object, the result its `[string, V]` pairs (§20.1.2.5) | `TsLean.JsMap.ownEntries o` (pure) |
| `Object.keys:record` | `Object.keys(o)`, `o` a plain object, the result a list of strings (§20.1.2.18) | the first parts of `TsLean.JsMap.ownEntries o` (pure) |
| `Object.values:record` | `Object.values(o)`, `o` a plain object, the result a list of `V` (§20.1.2.23) | the second parts of `TsLean.JsMap.ownEntries o` (pure) |
| `Object.hasOwn:record` | `Object.hasOwn(o, k)`, `o` a plain object and `k` a string (§20.1.2.13) | `TsLean.JsMap.has o (JsKey.str k)` (pure) |
| `Object.fromEntries:record` | `Object.fromEntries(xs)`, `xs` an array of `[string, V]` pairs, the result a plain object of `V` (§20.1.2.7) | `TsLean.JsMap.fromEntries xs` (§1 for a constant; pure: a later duplicate key overwrites the value at the first key's position; `__proto__` is an own key) |

The empty literal of `Object.fromEntries([])` (checker type `never[]`) is the empty list of the result's `[string, V]`
pairs; with no context fixing the result's value type it stays refused (EL-COMP-008 `TSL-E116`).

`Object.hasOwn` also answers `true` for an own key that is not enumerable, and the carrier does not hold such a key. So the
call is accepted only for an object that has none: one that the program made and that no other code can have changed (R-Exact,
EL-COMP-007 §6). Every other one stays a finding, `TSL-E305`.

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
