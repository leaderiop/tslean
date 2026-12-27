import Lean.Parser.Term
import TsLean.Num
/-!
The v0 model of `Object.keys` / `Object.values` / `Object.entries` /
`Object.hasOwn` over **exact records** (EL-COMP-015 §5, ADR-EL-012).

The translator lowers an exact record — a monomorphic, statically complete
object whose fields are all present and no others — to an association list of
field name to value, in declaration order. This module provides the generic
pieces those lowered records call. Field names are Lean `String`s: they are
translator-generated ASCII identifiers, never observed as JavaScript values
(§5 documents the boundary).

Inherited properties, excess/missing properties, symbol keys, getters, and
`Object.assign`/`freeze`-family operations are refused (ADR-EL-012's exactness
rule); declaration order is the model's key order because record field names
are never integer-like, so ECMA-262's integer-key-first ordering never
reorders them.
-/
namespace TsLean

namespace Object

/-- An exact record: field name to value pairs in declaration order. -/
abbrev JsRecord (α : Type) := List (String × α)

/-- JS `Object.keys(r)` (§5): the declared field names in declaration
order. -/
def keys (r : JsRecord α) : List String := r.map (·.1)

/-- JS `Object.values(r)` (§5): the field values in declaration order. -/
def values (r : JsRecord α) : List α := r.map (·.2)

/-- JS `Object.entries(r)` (§5): the field pairs in declaration order. -/
def entries (r : JsRecord α) : JsRecord α := r

/-- JS `Object.hasOwn(r, k)` (§5): whether `k` is a declared own field. The
record is exact, so "own" is the whole story — there is no prototype chain
to consult. -/
def hasOwn (r : JsRecord α) (k : String) : Bool :=
  r.any (fun p => p.1 == k)

/-- The record's field value at `k`, else `none` (undefined) — the lowered
form of property reads on exact records. -/
def get (r : JsRecord α) (k : String) : Option α :=
  match r.find? (fun p => p.1 == k) with
  | some p => some p.2
  | none => none

end Object

/-- JS object spread update `{ ...base, f: v, … }` (ECMA-262 §13.2.5.5) on an
exact record (ADR-EL-012): `TsLean.Record.update base { f := v, … }` is Lean's
structure update `{ base with f := v, … }` — every field not listed keeps
`base`'s value, listed fields take the new values, and the result has
`base`'s type. Being syntax, the patch is checked against the record's own
fields, so an unknown field is a Lean error, not a silent add. -/
macro "TsLean.Record.update " base:term:max "{" fields:Lean.Parser.Term.structInstField,* "}" : term =>
  `({ $base with $fields,* })

end TsLean
