import TsLean

/-!
`Math.max` / `Math.min` as the translator emits them (T-P2-18): the variadic JS
call `Math.max(a, b)` becomes `TsLean.Math.max [a, b]` (the argument LIST). These
guards pin the JS behaviour of that exact shape, checked against Node
(`Math.max() = -Infinity`, `Math.min() = Infinity`, NaN wins wherever it sits,
`Math.max(-0, 0) = 0` with the zero sign folded per EL-COMP-006 §2, infinities
compare exactly). A `frac` argument is a model failure, never a wrong value.
-/

namespace TsLean.Tests.MathCallee

open TsLean

private def run (r : JsResult Unit JsNum) := r.run

-- no arguments (JS: -Infinity / Infinity)
#guard run (TsLean.Math.max []) = some (.ok .negInf)
#guard run (TsLean.Math.min []) = some (.ok .posInf)
-- one and three arguments
#guard run (TsLean.Math.max [.int 5]) = some (.ok (.int 5))
#guard run (TsLean.Math.max [.int 2, .int 5, .int 3]) = some (.ok (.int 5))
#guard run (TsLean.Math.min [.int 2, .int 5, .int 3]) = some (.ok (.int 2))
-- NaN propagation from any position, including past an infinity
#guard run (TsLean.Math.max [.int 1, .nan, .int 2]) = some (.ok .nan)
#guard run (TsLean.Math.min [.int 3, .nan]) = some (.ok .nan)
#guard run (TsLean.Math.max [.posInf, .nan]) = some (.ok .nan)
#guard run (TsLean.Math.min [.negInf, .nan]) = some (.ok .nan)
-- signed zero (folded): Math.max(-0, 0) is 0
#guard run (TsLean.Math.max [.int 0, .int 0]) = some (.ok (.int 0))
#guard run (TsLean.Math.min [.int 0, .int 0]) = some (.ok (.int 0))
-- infinities
#guard run (TsLean.Math.min [.posInf, .negInf]) = some (.ok .negInf)
#guard run (TsLean.Math.max [.posInf, .negInf, .int 7]) = some (.ok .posInf)
#guard run (TsLean.Math.max [.negInf]) = some (.ok .negInf)
-- frac: model failure, even against an infinity
#guard run (TsLean.Math.max [.frac, .int 1]) = some (.error (.model .nonIntegral))
#guard run (TsLean.Math.min [.posInf, .frac]) = some (.error (.model .nonIntegral))
-- NaN wins over frac (NaN row is checked first)
#guard run (TsLean.Math.max [.frac, .nan]) = some (.ok .nan)

end TsLean.Tests.MathCallee
