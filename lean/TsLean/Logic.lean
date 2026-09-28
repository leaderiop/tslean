import TsLean.Value
/-!
Short-circuit logic the translator lowers to library calls: the nullish
coalescing operator `??` (ECMA-262 §13.13), whose right operand is only
evaluated when the left is `null` or `undefined`.

The translator emits `TsLean.Logic.nullish l (fun () => r)`: the thunk keeps
the right operand lazy. `l` is an `Option` (the front-end's model of an
optional value: `none` is `undefined`/`null`) or a `TslValue` (where only
`undef` is nullish — the value model has no separate `null`).
-/
namespace TsLean

namespace Logic

/-- Values with a JavaScript `null`/`undefined` case: `unwrap` is `none`
exactly for a nullish value, else the present payload of type `α`. -/
class Nullish (β : Type) (α : outParam Type) where
  unwrap : β → Option α

instance : Nullish (Option α) α := ⟨id⟩

/-- A `TslValue` is nullish only when it is `undef`; every other value
(including `false`, `0` and `""`, which `??` keeps) is present as itself. -/
instance : Nullish TslValue TslValue :=
  ⟨fun | .undef => none | v => some v⟩

/-- JS `l ?? r` (ECMA-262 §13.13): `l` unless it is `null`/`undefined`, in
which case `r ()` — the thunk is not forced otherwise. -/
def nullish [Nullish β α] (l : β) (r : Unit → α) : α :=
  match Nullish.unwrap l with
  | some v => v
  | none => r ()

end Logic
end TsLean
