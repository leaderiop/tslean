import TsLean.Num
import TsLean.String
import TsLean.Array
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
zero sign matches, and only same-typed keys can ever be equal. -/
def JsKey.sameValueZero (a b : JsKey) : Bool :=
  match a, b with
  | .num x, .num y => Array.sameValueZeroNum x y
  | .str x, .str y => x.units == y.units
  | .bool x, .bool y => x == y
  | _, _ => false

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

/-- Whether `k` is present (SameValueZero). -/
def has (m : JsMap α) (k : JsKey) : Bool :=
  m.entries.any (fun p => p.1.sameValueZero k)

/-- JS `m.get(k)` (§2): the value at the first entry with key `k`, else
`none` (undefined). -/
def get (m : JsMap α) (k : JsKey) : Option α :=
  match m.entries.find? (fun p => p.1.sameValueZero k) with
  | some p => some p.2
  | none => none

/-- JS `m.set(k, v)` (§2) as a functional update: an existing key keeps its
position and receives the new value; a fresh key is appended. -/
def set (m : JsMap α) (k : JsKey) (v : α) : JsMap α :=
  if m.has k then
    ⟨m.entries.map (fun p => if p.1.sameValueZero k then (p.1, v) else p)⟩
  else
    ⟨m.entries ++ [(k, v)]⟩

/-- JS `m.delete(k)` (§2) as a functional update. A later `set` of the
deleted key appends it at the end — the instruction-1 ordering row. -/
def delete (m : JsMap α) (k : JsKey) : JsMap α :=
  ⟨m.entries.filter (fun p => !p.1.sameValueZero k)⟩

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
overwritten — the instruction-1 rule. -/
def ofEntries (xs : List (JsKey × α)) : JsMap α :=
  xs.foldl (fun acc p => set acc p.1 p.2) empty

end JsMap
end TsLean
