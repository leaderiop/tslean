import TsLean.Map
/-!
The v0 model of ECMAScript `Set` over primitive keys — EL-COMP-015, ADR-EL-012
(identity on primitives only). Built on `JsKey`/SameValueZero from
`TsLean.Map`.

A `Set` is an insertion-ordered duplicate-free list of keys: `new Set(values)`
keeps the first position of a duplicated value, `add` on a present value is a
no-op that preserves order, `delete`-then-`add` moves the value to the end,
and iteration follows insertion order (ECMA-262 §24.2). Set mutation is
modeled as functional updates; whether a call may mutate a given set is the
front-end's ownership decision (ADR-EL-012).

Node-derived grid tests (`lean/TsLean/Tests/GridCollections.lean`, generated
by `scripts/grids/collections.mjs`) validate the executable model against
JavaScript.
-/
namespace TsLean

/-- An insertion-ordered duplicate-free set of primitive keys. -/
structure JsSet where
  entries : List JsKey
  deriving Repr, DecidableEq

namespace JsSet

/-- The empty set (`new Set()`). -/
def empty : JsSet := ⟨[]⟩

/-- Whether `k` is present (SameValueZero). -/
def has (s : JsSet) (k : JsKey) : Bool :=
  s.entries.any (·.sameValueZero k)

/-- JS `s.add(v)` (§3) as a functional update: a present value keeps its
position and the set is unchanged; a fresh value is appended. -/
def add (s : JsSet) (k : JsKey) : JsSet :=
  if s.has k then s else ⟨s.entries ++ [k]⟩

/-- JS `s.delete(v)` (§3) as a functional update. A later `add` of the
deleted value appends it at the end. -/
def delete (s : JsSet) (k : JsKey) : JsSet :=
  ⟨s.entries.filter (·.sameValueZero k |>.not)⟩

/-- JS `s.size` (§3): the number of values as `int`. -/
def size (s : JsSet) : JsNum := .int s.entries.length

/-- JS `s.values()` (§3): the values in insertion order (the snapshot
`for…of` iterates, ADR-EL-010). -/
def values (s : JsSet) : List JsKey := s.entries

/-- JS `new Set(values)` (§3): seeds the set by `add`-ing each value in
order, so a duplicated value keeps its first position — the insertion-order
rule. -/
def ofValues (xs : List JsKey) : JsSet :=
  xs.foldl add empty

end JsSet
end TsLean
