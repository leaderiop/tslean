import TsLean.Num
import TsLean.Result
import TsLean.String
import TsLean.Array

/-!
IndexSemantics (T-BLT-13): bracket indexing `xs[i]` / `s[i]` is not `.at()`.

`TsLean.Array.getIndex` and `TsLean.JsString.get` are the bracket reads (a
negative, fractional, `NaN`, infinite or out-of-range index is `undefined`);
`TsLean.Array.atIndex` and `TsLean.JsString.atIdx` are the `.at()` models (a
negative index counts from the end). The translator emits the first pair for an
`index` node. These rows pin the split; the generated grids pin each function
on its own (`GridArray`, `GridString`).
-/
namespace TsLean.Tests.IndexSemantics

open TsLean

/-- `[10, 20, 30]` as a modeled array. -/
private def xs : List JsNum := [.int 10, .int 20, .int 30]


-- Arrays: the bracket read.
#guard Array.getIndex xs (.int 0) = some (.int 10)
#guard Array.getIndex xs (.int 2) = some (.int 30)
#guard Array.getIndex xs (.int 3) = none
#guard Array.getIndex xs (.int (-1)) = none
#guard Array.getIndex xs (.int (-3)) = none
#guard Array.getIndex xs (.int (-4)) = none
#guard Array.getIndex xs .nan = none
#guard Array.getIndex xs .frac = none
#guard Array.getIndex xs .posInf = none
#guard Array.getIndex xs .negInf = none
#guard Array.getIndex ([] : List JsNum) (.int 0) = none
#guard Array.getIndex ([] : List JsNum) (.int (-1)) = none
#guard Array.getIndex ([] : List JsNum) .nan = none

-- Strings: the bracket read (units: `a`, `b`, `c`).
private def abc : JsString := JsString.ofUnits #[97, 98, 99]

#guard JsString.get abc (.int 0) = some (JsString.ofUnits #[97])
#guard JsString.get abc (.int 2) = some (JsString.ofUnits #[99])
#guard JsString.get abc (.int 3) = none
#guard JsString.get abc (.int (-1)) = none
#guard JsString.get abc (.int (-3)) = none
#guard JsString.get abc .nan = none
#guard JsString.get abc .frac = none
#guard JsString.get abc .posInf = none
#guard JsString.get abc .negInf = none
#guard JsString.get (JsString.ofUnits #[]) (.int 0) = none
#guard JsString.get (JsString.ofUnits #[]) (.int (-1)) = none

-- The differential rows: the two constructs differ exactly where the spec says.
-- `xs[-1]` is `undefined`, `xs.at(-1)` is the last element.
#guard Array.getIndex xs (.int (-1)) = none
#guard (Array.atIndex xs (.int (-1)) : JsResult Empty (Option JsNum)).run = some (.ok (some (.int 30)))
#guard (Array.atIndex xs (.int (-3)) : JsResult Empty (Option JsNum)).run = some (.ok (some (.int 10)))
-- `xs[NaN]` is `undefined`, `xs.at(NaN)` reads element 0.
#guard Array.getIndex xs .nan = none
#guard (Array.atIndex xs .nan : JsResult Empty (Option JsNum)).run = some (.ok (some (.int 10)))
-- `xs[1.5]` is `undefined`, `xs.at(1.5)` fails (`nonIntegral`) in the model.
#guard Array.getIndex xs .frac = none
#guard (match (Array.atIndex xs .frac : JsResult Empty (Option JsNum)).run with | some (.ok _) => false | _ => true)
-- Strings: `s[-1]` is `undefined`, `s.at(-1)` is the last unit.
#guard JsString.get abc (.int (-1)) = none
#guard (JsString.atIdx abc (.int (-1)) : JsResult Empty (Option JsString)).run = some (.ok (some (JsString.ofUnits #[99])))
-- Where they coincide: a non-negative integer.
#guard (Array.atIndex xs (.int 1) : JsResult Empty (Option JsNum)).run = some (.ok (Array.getIndex xs (.int 1)))
#guard (Array.atIndex xs (.int 3) : JsResult Empty (Option JsNum)).run = some (.ok (Array.getIndex xs (.int 3)))
#guard (JsString.atIdx abc (.int 1) : JsResult Empty (Option JsString)).run = some (.ok (JsString.get abc (.int 1)))

-- The lemmas, instantiated: the library states the split once, for every array.
example : Array.getIndex xs (.int (-1)) = none := Array.getIndex_neg xs (by decide)
example : Array.getIndex xs .nan = none := Array.getIndex_nonInt xs (Or.inl rfl)
example : Array.getIndex xs (.int 3) = none := Array.getIndex_ge xs (by decide)
example : (Array.atIndex xs (.int 1) : JsResult Empty (Option JsNum)) = pure (Array.getIndex xs (.int 1)) :=
  Array.getIndex_eq_atIndex_nonneg xs (by decide)
example : JsString.get abc (.int (-1)) = none := JsString.get_neg abc (by decide)
example : JsString.get abc .frac = none := JsString.get_nonInt abc (Or.inr (Or.inl rfl))
example : JsString.get abc (.int 3) = none := JsString.get_ge abc (by decide)

end TsLean.Tests.IndexSemantics
