import TsLean.Num
/-!
The v0 model of the `Math` namespace (EL-COMP-015 §4) over `JsNum`: every
admitted `Math.*` function is the EL-COMP-006 row of the same name, re-exposed
under its JavaScript name as the translator's emission target. The numeric
semantics, model failures, and refused functions (random, trigonometric,
logarithmic, `Math.PI` and other non-integral constants) are governed by
EL-COMP-006 §§3.1 and 7 — this module adds no numeric rules of its own.

Node-derived grid tests (`lean/TsLean/Tests/GridCollections.lean`, generated
by `scripts/grids/collections.mjs`) validate the executable model against
JavaScript.
-/
namespace TsLean

namespace Math

variable {ε : Type}

/-- JS `Math.floor(a)` (EL-COMP-006 §3.1). -/
def floor (a : JsNum) : JsResult ε JsNum := JsNum.floor a

/-- JS `Math.ceil(a)` (EL-COMP-006 §3.1). -/
def ceil (a : JsNum) : JsResult ε JsNum := JsNum.ceil a

/-- JS `Math.trunc(a)` (EL-COMP-006 §3.1). -/
def trunc (a : JsNum) : JsResult ε JsNum := JsNum.trunc a

/-- JS `Math.round(a)` (EL-COMP-006 §3.1; half ties toward `+∞` are dormant
over the v0 domain). -/
def round (a : JsNum) : JsResult ε JsNum := JsNum.round a

/-- JS `Math.abs(a)` (EL-COMP-006 §3.1). -/
def abs (a : JsNum) : JsResult ε JsNum := JsNum.abs a

/-- JS `Math.sign(a)` (EL-COMP-006 §3.1; the zero sign folds per §2). -/
def sign (a : JsNum) : JsResult ε JsNum := JsNum.sign a

/-- JS `Math.min(...)` (EL-COMP-006 §3.1). -/
def min (numbers : List JsNum) : JsResult ε JsNum := JsNum.min numbers

/-- JS `Math.max(...)` (EL-COMP-006 §3.1). -/
def max (numbers : List JsNum) : JsResult ε JsNum := JsNum.max numbers

/-- JS `a ** b` / `Math.pow(a, b)` (EL-COMP-006 §3). -/
def pow (a b : JsNum) : JsResult ε JsNum := JsNum.pow a b

end Math
end TsLean
