import TsLean.Num
import TsLean.String
import TsLean.Array
import TsLean.Result
/-!
The v0 model of ECMAScript `Map` (and the shared key vocabulary) over
primitive keys — EL-COMP-015, ADR-EL-012. `Set` lives in `TsLean.Set` on top
of the `JsKey` type defined here.

A `Map` is an insertion-ordered association list: `new Map(entries)` keeps the
first position of a duplicated key while its value is overwritten,
`delete`-then-`set` moves the key to the end, and iteration follows insertion
order (ECMA-262 §24.1.2, Table: [[MapData]] is an ordered list). Map mutation
is modeled as functional updates; whether a call may mutate a given map is
the front-end's ownership decision (ADR-EL-012).

Node-derived grid tests (`lean/TsLean/Tests/GridCollections.lean`, generated
by `scripts/grids/collections.mjs`) validate the executable model against
JavaScript.
-/
namespace TsLean

/-- The vocabulary of primitive map/set keys (ADR-EL-012: identity on
primitives only). Object keys are refused by the front-end (§1 of
EL-COMP-015). -/
inductive JsKey where
  | num (v : JsNum)
  | str (v : JsString)
  | bool (v : Bool)
  deriving Repr, DecidableEq

/-- SameValueZero key equality (ECMA-262 §7.2.11): NaN equals NaN, either
zero sign matches, and only same-typed keys can ever be equal.

PURE, so it is only meaningful for keys that are not `.num .frac`: `.frac`
erases the value of a finite non-integer, and this predicate answers `frac ==
frac` as `true` (`0.5` vs `0.7` would be "equal"). Use `JsKey.sameValueZeroM`
(and the `…M` operations of `JsMap`/`JsSet`) for `number` keys; the translator
does. String and boolean keys are exact here. -/
def JsKey.sameValueZero (a b : JsKey) : Bool :=
  match a, b with
  | .num x, .num y => (match x, y with | .nan, .nan => true | _, _ => x == y)
  | .str x, .str y => x.units == y.units
  | .bool x, .bool y => x == y
  | _, _ => false

/-- SameValueZero key equality with the `frac` fault (ECMA-262 §7.2.11):
number keys go through `Array.sameValueZeroNumM`, so two `.num .frac` keys
fail `nonIntegral` instead of being guessed equal; every other pair is decided
exactly like `JsKey.sameValueZero`. -/
def JsKey.sameValueZeroM {ε : Type} (a b : JsKey) : JsResult ε Bool :=
  match a, b with
  | .num x, .num y => Array.sameValueZeroNumM x y
  | _, _ => pure (a.sameValueZero b)

/-- An insertion-ordered `Map` from primitive keys to values of type `α`.
The `entries` list is duplicate-free in keys and ordered by first
insertion. -/
structure JsMap (α : Type) where
  entries : List (JsKey × α)
  deriving Repr, DecidableEq

namespace JsMap

variable {ε α : Type}

/-- The empty map (`new Map()`). -/
def empty : JsMap α := ⟨[]⟩

/-- Whether `k` is present (SameValueZero). Pure: see `JsKey.sameValueZero`
for the `.num .frac` caveat; number keys use `hasM`. -/
def has (m : JsMap α) (k : JsKey) : Bool :=
  m.entries.any (fun p => p.1.sameValueZero k)

/-- JS `m.get(k)` (§2): the value at the first entry with key `k`, else
`none` (undefined). PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `getM` (see `JsKey.sameValueZero`). -/
def get (m : JsMap α) (k : JsKey) : Option α :=
  match m.entries.find? (fun p => p.1.sameValueZero k) with
  | some p => some p.2
  | none => none

/-- JS `m.set(k, v)` (§2) as a functional update: an existing key keeps its
position and receives the new value; a fresh key is appended. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `setM` (see `JsKey.sameValueZero`). -/
def set (m : JsMap α) (k : JsKey) (v : α) : JsMap α :=
  if m.has k then
    ⟨m.entries.map (fun p => if p.1.sameValueZero k then (p.1, v) else p)⟩
  else
    ⟨m.entries ++ [(k, v)]⟩

/-- JS `m.delete(k)` (§2) as a functional update. A later `set` of the
deleted key appends it at the end — the instruction-1 ordering row. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `deleteM` (see `JsKey.sameValueZero`). -/
def delete (m : JsMap α) (k : JsKey) : JsMap α :=
  ⟨m.entries.filter (fun p => !p.1.sameValueZero k)⟩

/-- `m.has(k)` with the `frac` fault (§2): a comparison of two `frac` keys
reached before a hit fails `nonIntegral`. -/
def hasM (m : JsMap α) (k : JsKey) : JsResult ε Bool :=
  Array.someM (fun p => p.1.sameValueZeroM k) m.entries

/-- `m.get(k)` with the `frac` fault (§2). -/
def getM (m : JsMap α) (k : JsKey) : JsResult ε (Option α) := do
  let hit ← Array.findM (fun p => p.1.sameValueZeroM k) m.entries
  pure (hit.map (·.2))

/-- `m.set(k, v)` with the `frac` fault (§2): the same functional update as
`set`, deciding key equality by `sameValueZeroM`. -/
def setM (m : JsMap α) (k : JsKey) (v : α) : JsResult ε (JsMap α) := do
  let present ← m.hasM k
  if present then
    let entries ← Array.mapM (fun p => do
      let same ← p.1.sameValueZeroM k
      pure (if same then (p.1, v) else p)) m.entries
    pure ⟨entries⟩
  else
    pure ⟨m.entries ++ [(k, v)]⟩

/-- `m.delete(k)` with the `frac` fault (§2). -/
def deleteM (m : JsMap α) (k : JsKey) : JsResult ε (JsMap α) := do
  let entries ← Array.filterM (fun p => do
    let same ← p.1.sameValueZeroM k
    pure !same) m.entries
  pure ⟨entries⟩

/-- JS `m.size` (§2): the number of entries as `int`. -/
def size (m : JsMap α) : JsNum := .int m.entries.length

/-- JS `m.keys()` (§2): the keys in insertion order (the snapshot `for…of`
iterates, ADR-EL-010). -/
def keys (m : JsMap α) : List JsKey := m.entries.map (·.1)

/-- JS `m.values()` (§2): the values in insertion order. -/
def values (m : JsMap α) : List α := m.entries.map (·.2)

/-- JS `m.entries()` (§2): the key/value pairs in insertion order. -/
def entriesOf (m : JsMap α) : List (JsKey × α) := m.entries

/-- JS `new Map(entries)` (§2): seeds the map by `set`-ting each pair in
order, so a duplicated key keeps its first position while its value is
overwritten — the instruction-1 rule. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `ofEntriesM` (see `JsKey.sameValueZero`). -/
def ofEntries (xs : List (JsKey × α)) : JsMap α :=
  xs.foldl (fun acc p => set acc p.1 p.2) empty

/-- `new Map(entries)` with the `frac` fault (§2): seeds by `setM`, failing as
soon as two `frac` keys are compared. -/
def ofEntriesM (xs : List (JsKey × α)) : JsResult ε (JsMap α) :=
  Array.reduceM (fun acc p => acc.setM p.1 p.2) empty xs

/-- JS `new Map(m)` over a `Map` argument (§2; ECMA-262 §24.1.1.1): the source is iterated in insertion order and
every entry is `set` into a fresh map, so the copy has the same entries in the same order. Under value semantics
the copy is the same value, hence an identity definition; it is a named function so the translator's facade row
(`Map.new:copy`) has a name to emit and the lemma below states why it is faithful. -/
def copy (m : JsMap α) : JsMap α := m

@[simp] theorem copy_eq (m : JsMap α) : copy m = m := rfl

/-! ### A string-keyed plain object (T-P2-158)

A `Record<string, V>` (or an index signature `{ [k: string]: V }`) is a plain object, carried as the `JsMap` of its own
enumerable string keys (the TSIR `map` marked `plain`). Its property read `o[k]` / `o.k` (ECMA-262 §10.1.8.1
OrdinaryGet) reads an own key or, for a key the object does not own, walks the prototype chain to `Object.prototype`. -/

/-- The own properties of `Object.prototype` (ECMA-262 §20.1.3, with the Annex B members §B.2.2): what a read of a key a
plain object does not own finds on the prototype chain (`o["toString"]` is a function, `o["__proto__"]` the prototype).
The same list as `TsLean.Unknown.objectPrototypeKeys`. -/
def objectPrototypeKeys : List String :=
  ["constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
   "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"]

/-- Whether `Object.prototype` defines the key `k` (`objectPrototypeKeys`). -/
def isPrototypeKey (k : JsString) : Bool :=
  objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k))

/-- `o[k]` of a string-keyed plain object `o` (T-P2-158): the own value at `k` (`some v`); for a key `o` does not own,
`none` (`undefined`) when the prototype chain has no such key either, and a model failure when `Object.prototype` defines
it (the read would be a function or the prototype, never a value of the record's type). An own key shadows the
prototype's: an own `"__proto__"` or `"toString"` reads its own value. Keys are compared as strings, exactly. -/
def ownGetM (m : JsMap α) (k : JsString) : JsResult ε (Option α) :=
  match m.entries.find? (fun p => p.1 == .str k) with
  | some p => pure (some p.2)
  | none => if isPrototypeKey k then failModel .unsupported else pure none

theorem ownGetM_own {m : JsMap α} {k : JsString} {v : α} (h : m.entries.find? (fun p => p.1 == .str k) = some (.str k, v)) :
    (ownGetM m k : JsResult ε (Option α)) = pure (some v) := by
  simp [ownGetM, h]

theorem ownGetM_absent {m : JsMap α} {k : JsString} (h : m.entries.find? (fun p => p.1 == .str k) = none)
    (hk : isPrototypeKey k = false) : (ownGetM m k : JsResult ε (Option α)) = pure none := by
  simp [ownGetM, h, hk]

theorem ownGetM_prototype {m : JsMap α} {k : JsString} (h : m.entries.find? (fun p => p.1 == .str k) = none)
    (hk : isPrototypeKey k = true) : (ownGetM m k : JsResult ε (Option α)) = failModel .unsupported := by
  simp [ownGetM, h, hk]

end JsMap
end TsLean
