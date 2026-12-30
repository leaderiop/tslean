import TsLean

/-!
`Math.max` / `Math.min` as the translator emits them (T-P2-18): the variadic JS
call `Math.max(a, b)` becomes `TsLean.Math.max [a, b]` (the argument LIST). These
guards pin the JS behaviour of that exact shape, checked against Node
(`Math.max() = -Infinity`, `Math.min() = Infinity`, NaN wins wherever it sits,
`Math.max(-0, 0) = 0`, infinities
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
-- the zeros: Math.max(-0, 0) is 0, Math.min(0, -0) is -0
#guard run (TsLean.Math.max [.negZero, .int 0]) = some (.ok (.int 0))
#guard run (TsLean.Math.min [.int 0, .negZero]) = some (.ok .negZero)
#guard run (TsLean.Math.max [.int 0, .int 0]) = some (.ok (.int 0))
#guard run (TsLean.Math.min [.int 0, .int 0]) = some (.ok (.int 0))
-- infinities
#guard run (TsLean.Math.min [.posInf, .negInf]) = some (.ok .negInf)
#guard run (TsLean.Math.max [.posInf, .negInf, .int 7]) = some (.ok .posInf)
#guard run (TsLean.Math.max [.negInf]) = some (.ok .negInf)
-- frac: model failure, even against an infinity
#guard run (TsLean.Math.max [(.frac .oneHalf), .int 1]) = some (.error (.model .nonIntegral))
#guard run (TsLean.Math.min [.posInf, (.frac .oneHalf)]) = some (.error (.model .nonIntegral))
-- NaN wins over frac (NaN row is checked first)
#guard run (TsLean.Math.max [(.frac .oneHalf), .nan]) = some (.ok .nan)

/-! ### `ceil` / `trunc` / `round` / `sign` / `pow` (T-P2-20)

Each guard is checked against Node (`node -e` over the same inputs, recorded in the
T-P2-20 handoff). Over the v0 domain the three rounding members are the identity on
integers, NaN and the infinities (`Math.round`'s half-toward-+infinity rule only
concerns non-integers, and a `frac` is a model failure, never a wrong value). `Math.ceil(-0)`
and `Math.sign(-0)` are `-0` (EL-COMP-006 §2). `pow` is exact for safe
integer bases and non-negative exponents with a safe result (a 1375-case grid
over bases -40..40 and exponents 0..60 matched `Math.pow` and `**` exactly); since
T-P0-62 the exact special-value steps of Number::exponentiate are modeled too
(`NaN ** 0 = 1`, `1 ** Infinity = NaN`, `2 ** Infinity = Infinity`, `0 ** -2 =
Infinity`, `(-8) ** 0.5 = NaN`), a fraction fails `nonIntegral`, and an unsafe power fails `unsupported`. -/

-- ceil / trunc / round: integers, NaN and the infinities are fixed points
#guard run (TsLean.Math.ceil (.int 5)) = some (.ok (.int 5))
#guard run (TsLean.Math.ceil (.int (-7))) = some (.ok (.int (-7)))
#guard run (TsLean.Math.ceil .nan) = some (.ok .nan)
#guard run (TsLean.Math.ceil .posInf) = some (.ok .posInf)
#guard run (TsLean.Math.ceil .negInf) = some (.ok .negInf)
#guard run (TsLean.Math.ceil (.int 0)) = some (.ok (.int 0))
#guard run (TsLean.Math.trunc (.int (-7))) = some (.ok (.int (-7)))
#guard run (TsLean.Math.trunc .nan) = some (.ok .nan)
#guard run (TsLean.Math.trunc .posInf) = some (.ok .posInf)
#guard run (TsLean.Math.trunc .negInf) = some (.ok .negInf)
#guard run (TsLean.Math.round (.int 5)) = some (.ok (.int 5))
#guard run (TsLean.Math.round (.int (-5))) = some (.ok (.int (-5)))
#guard run (TsLean.Math.round .nan) = some (.ok .nan)
#guard run (TsLean.Math.round .posInf) = some (.ok .posInf)
#guard run (TsLean.Math.round .negInf) = some (.ok .negInf)
-- a frac (Math.round(2.5) is 3, Math.round(-2.5) is -2, Math.ceil(0.5) is 1, ...) is a model failure
#guard run (TsLean.Math.ceil (.frac .oneHalf)) = some (.error (.model .nonIntegral))
#guard run (TsLean.Math.trunc (.frac .oneHalf)) = some (.error (.model .nonIntegral))
#guard run (TsLean.Math.round (.frac .oneHalf)) = some (.error (.model .nonIntegral))
-- sign (Node: 1, -1, 0, NaN, 1, -1; sign(-0) = -0)
#guard run (TsLean.Math.sign .negZero) = some (.ok .negZero)
#guard run (TsLean.Math.ceil .negZero) = some (.ok .negZero)
#guard run (TsLean.Math.sign (.int 5)) = some (.ok (.int 1))
#guard run (TsLean.Math.sign (.int (-5))) = some (.ok (.int (-1)))
#guard run (TsLean.Math.sign (.int 0)) = some (.ok (.int 0))
#guard run (TsLean.Math.sign .nan) = some (.ok .nan)
#guard run (TsLean.Math.sign .posInf) = some (.ok (.int 1))
#guard run (TsLean.Math.sign .negInf) = some (.ok (.int (-1)))
#guard run (TsLean.Math.sign (.frac .oneHalf)) = some (.error (.model .nonIntegral))
-- pow (Node: 2**10 = 1024, 0**0 = 1, x**0 = 1, 0**5 = 0, (-1)**3 = -1, (-1)**4 = 1, (-2)**3 = -8, 1**50 = 1)
#guard run (TsLean.Math.pow (.int 2) (.int 10)) = some (.ok (.int 1024))
#guard run (TsLean.Math.pow (.int 0) (.int 0)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int 7) (.int 0)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int (-7)) (.int 0)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int 0) (.int 5)) = some (.ok (.int 0))
#guard run (TsLean.Math.pow (.int (-1)) (.int 3)) = some (.ok (.int (-1)))
#guard run (TsLean.Math.pow (.int (-1)) (.int 4)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int (-2)) (.int 3)) = some (.ok (.int (-8)))
#guard run (TsLean.Math.pow (.int 1) (.int 50)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int 3) (.int 33)) = some (.ok (.int 5559060566555523))
-- the exact special-value steps (T-P0-62; Node: NaN**0 = 1, 1**Infinity = NaN, (-8)**(1/3) = NaN,
-- 2**Infinity = Infinity, 0**-2 = Infinity, (-Infinity)**3 = -Infinity)
#guard run (TsLean.Math.pow .nan (.int 0)) = some (.ok (.int 1))
#guard run (TsLean.Math.pow (.int 1) .posInf) = some (.ok .nan)
#guard run (TsLean.Math.pow (.int (-8)) (.frac .oneHalf)) = some (.ok .nan)
#guard run (TsLean.Math.pow (.int 2) .posInf) = some (.ok .posInf)
#guard run (TsLean.Math.pow (.int 0) (.int (-2))) = some (.ok .posInf)
#guard run (TsLean.Math.pow (.int 0) (.int (-1))) = some (.ok .posInf)
#guard run (TsLean.Math.pow .negZero (.int (-1))) = some (.ok .negInf)
#guard run (TsLean.Math.pow .negInf (.int 3)) = some (.ok .negInf)
-- failing shapes (Node: 2**-1 = 0.5, a fraction;
-- 2**53 = 9007199254740992 is not a safe result, 10**308 = 1e308)
#guard run (TsLean.Math.pow (.int 2) (.int (-1))) = some (.error (.model .nonIntegral))
#guard run (TsLean.Math.pow (.int 2) (.int 53)) = some (.error (.model .unsupported))
#guard run (TsLean.Math.pow (.int 10) (.int 308)) = some (.error (.model .unsupported))

end TsLean.Tests.MathCallee
