import TsLean.Num
import TsLean.String
import TsLean.Result
/-!
The ES global functions `parseInt` and `parseFloat` (ECMA-262 §19.2.5, §19.2.4) and the
primitive conversions `String(x)`, `Number(x)`, `Boolean(x)` called without `new`
(§22.1.1.1, §21.1.1.1, §20.3.1.1), over the v0 number and string models
(EL-COMP-006 §5, ADR-EL-008; EL-COMP-012, ADR-EL-009). T-P6-18.

A string is read as its UTF-16 code units; only the ASCII digits, signs, `.`, `e`/`E`,
the radix prefixes and the word `Infinity` are syntax, exactly as ECMA-262's
`StringNumericLiteral` and the `parseInt`/`parseFloat` prefix grammars say. Leading
(and, for `Number`, trailing) white space is `JsString.trimStart` / `trim`: the
WhiteSpace ∪ LineTerminator set of ECMA-262 §12.2/§12.3, not ASCII only.

The parsed value is exact (a `Nat` mantissa and a decimal exponent). The double the
engine produces is decided only where every admissible rounding agrees
(`RoundMVResult` may truncate a decimal after its 20th significant digit): an integer
of safe magnitude is `int`, a value at least `2^1024` is an infinity, a value that
is far enough from every integer is `frac`, and a value at most `2^-1076` is `int 0`.
Everything else fails the model: an unsafe integer (`unsafeNumber`, ADR-EL-008: never a
silent rounding), a value whose rounding may land on an integer or on zero
(`unsupported`). `scripts/grids/globals.mjs` checks every row against Node.

`isNaN(x)` / `isFinite(x)` over a number (the lib's parameter type) are the
`JsNum.isNaN` / `JsNum.isFinite` predicates of `TsLean.Num`: ToNumber of a number is
the number itself.
-/
namespace TsLean

namespace JsNum

/-- `2^1024`: every real at least this large rounds to `+∞` under every rounding
`RoundMVResult` admits (the least real that rounds to `+∞` is `2^1024 − 2^970`). -/
def overflowBound : Nat := 2 ^ 1024

/-- An exact integer magnitude `n` with its sign, as a modeled number: an
infinity at or beyond `bound`, the integer when it is safe, and `unsafeNumber`
in between (JavaScript would round it; ADR-EL-008). A negative zero is `int 0`. -/
def ofIntegral (neg : Bool) (n : Nat) (bound : Nat) : JsResult ε JsNum :=
  if bound ≤ n then pure (if neg then .negInf else .posInf)
  else if (n : Int) ≤ MAX_SAFE then pure (.int (if neg then -(n : Int) else (n : Int)))
  else failModel .unsafeNumber

/-- The number of decimal digits of `n` (`1` for `0`). -/
def decimalLength (n : Nat) : Nat := (Nat.toDigits 10 n).length

/-- The exact decimal `(−1)^neg · mant · 10^exp` as the double ECMA-262's
`RoundMVResult` produces, where every admissible rounding agrees (module
docstring); a model failure elsewhere. The exponent is bounded before any power
is computed: a value below `10^−330` is `int 0`, one of at least `10^400` an
infinity. -/
def ofDecimal (neg : Bool) (mant : Nat) (exp : Int) : JsResult ε JsNum :=
  let inf : JsNum := if neg then .negInf else .posInf
  if mant = 0 then pure (.int 0)
  else if (decimalLength mant : Int) + exp ≤ -330 then pure (.int 0)
  else if 400 < (decimalLength mant : Int) + exp then pure inf
  else if 0 ≤ exp then ofIntegral neg (mant * 10 ^ exp.toNat) overflowBound
  else
    let d := 10 ^ (-exp).toNat
    let rem := mant % d
    if rem = 0 then ofIntegral neg (mant / d) overflowBound
    else if overflowBound * d ≤ mant then pure inf
    else if mant * 2 ^ 1076 ≤ d then pure (.int 0)
    else if mant * 2 ^ 1074 < d then failModel .unsupported
    else if mant < Nat.min rem (d - rem) * 2 ^ 52 then pure .frac
    else if (MAX_SAFE.toNat) * d < mant then failModel .unsafeNumber
    else failModel .unsupported

/-- The digit value of a code unit in `radix` (2–36): `0`–`9`, then `a`–`z` or
`A`–`Z` for 10–35 (ECMA-262 §19.2.5 step 11). -/
def digitIn (radix : Nat) (u : UInt16) : Option Nat :=
  let n := u.toNat
  let v :=
    if 48 ≤ n ∧ n ≤ 57 then some (n - 48)
    else if 97 ≤ n ∧ n ≤ 122 then some (n - 87)
    else if 65 ≤ n ∧ n ≤ 90 then some (n - 55)
    else none
  match v with
  | some d => if d < radix then some d else none
  | none => none

/-- The longest prefix of `radix` digits: its value accumulated onto `acc`, the
digit count added to `count`, and the rest of the units. -/
def digitsPrefix (radix : Nat) : List UInt16 → Nat → Nat → Nat × Nat × List UInt16
  | [], acc, count => (acc, count, [])
  | u :: rest, acc, count =>
    match digitIn radix u with
    | some d => digitsPrefix radix rest (acc * radix + d) (count + 1)
    | none => (acc, count, u :: rest)

/-- A leading `-` or `+`: whether the value is negated, and the rest. -/
def splitSign : List UInt16 → Bool × List UInt16
  | u :: rest => if u = 45 then (true, rest) else if u = 43 then (false, rest) else (false, u :: rest)
  | [] => (false, [])

/-- The units of `Infinity`. -/
def infinityUnits : List UInt16 := [73, 110, 102, 105, 110, 105, 116, 121]

/-- The longest prefix that is a `StrUnsignedDecimalLiteral` other than
`Infinity` (ECMA-262 §7.1.4.1): digits, an optional `.` and digits (at least one
digit in all), and an optional exponent `e`/`E`, sign, digits (kept only when it
has a digit). The mantissa digits as one `Nat`, the decimal exponent, and the
rest; `none` when no digit starts the string. -/
def decimalPrefix (s : List UInt16) : Option (Nat × Int × List UInt16) :=
  let (ip, ik, r1) := digitsPrefix 10 s 0 0
  let (mant, fk, r2) :=
    match r1 with
    | u :: r => if u = 46 then digitsPrefix 10 r ip 0 else (ip, 0, r1)
    | [] => (ip, 0, [])
  if ik + fk = 0 then none
  else
    let exp0 : Int := -(fk : Int)
    match r2 with
    | e :: r =>
      if e = 101 ∨ e = 69 then
        let (negExp, r') := splitSign r
        let (ev, ek, r'') := digitsPrefix 10 r' 0 0
        if ek = 0 then some (mant, exp0, r2)
        else some (mant, exp0 + (if negExp then -(ev : Int) else (ev : Int)), r'')
      else some (mant, exp0, r2)
    | [] => some (mant, exp0, [])

/-- JS `parseFloat(s)` (ECMA-262 §19.2.4): white space trimmed at the start, then
the longest `StrDecimalLiteral` prefix (a sign, `Infinity` or a decimal); `nan`
when there is none. Trailing text is ignored, and there is no radix prefix
(`parseFloat("0x1f")` is `0`). -/
def parseFloat (s : JsString) : JsResult ε JsNum :=
  let (neg, r) := splitSign s.trimStart.units.toList
  if infinityUnits.isPrefixOf r then pure (if neg then .negInf else .posInf)
  else
    match decimalPrefix r with
    | some (mant, exp, _) => ofDecimal neg mant exp
    | none => pure .nan

/-- JS `parseInt(s, radix)` (ECMA-262 §19.2.5): white space trimmed at the start, a
sign, the radix `ToInt32(radix)` (absent or `0`: 10, and a `0x`/`0X` prefix
switches to 16; 16 also strips the prefix; outside 2–36: `nan`), then the
longest prefix of digits of that radix; `nan` when there is none. A safe
integer is exact; beyond the safe range the model fails `unsafeNumber`, except
for a value of at least `2^1025`, an infinity under every approximation the
clause admits. A `frac` radix fails `nonIntegral` (`ToInt32` would truncate it). -/
def parseInt (s : JsString) (radix : Option JsNum) : JsResult ε JsNum := do
  let (neg, r) := splitSign s.trimStart.units.toList
  let rInt ← match radix with
    | none => pure 0
    | some n => toInt32 n
  if rInt ≠ 0 ∧ (rInt < 2 ∨ 36 < rInt) then pure .nan
  else
    let base : Nat := if rInt = 0 then 10 else rInt.toNat
    let (base, digits) :=
      if rInt = 0 ∨ rInt = 16 then
        match r with
        | z :: x :: rest => if z = 48 ∧ (x = 120 ∨ x = 88) then (16, rest) else (base, r)
        | _ => (base, r)
      else (base, r)
    let (value, count, _) := digitsPrefix base digits 0 0
    if count = 0 then pure .nan else ofIntegral neg value (2 ^ 1025)

/-- The digits of a `NonDecimalIntegerLiteral` after its prefix, which must be the
whole rest (ECMA-262 §7.1.4.1). -/
def nonDecimalAll (radix : Nat) (rest : List UInt16) : JsResult ε JsNum :=
  let (value, count, tail) := digitsPrefix radix rest 0 0
  if count = 0 ∨ tail ≠ [] then pure .nan else ofIntegral false value overflowBound

/-- A `StrDecimalLiteral` that must be the whole string: a sign, then `Infinity`
or a decimal literal. -/
def decimalAll (units : List UInt16) : JsResult ε JsNum :=
  let (neg, r) := splitSign units
  if r = infinityUnits then pure (if neg then .negInf else .posInf)
  else
    match decimalPrefix r with
    | some (mant, exp, []) => ofDecimal neg mant exp
    | _ => pure .nan

/-- JS `Number(s)` on a string, `StringToNumber` (ECMA-262 §7.1.4.1.1): the string
trimmed at both ends; empty is `0`; a `0x`/`0o`/`0b` literal (no sign) or a
decimal literal (`Infinity` included) that is the whole string; `nan` otherwise. -/
def ofJsString (s : JsString) : JsResult ε JsNum :=
  match s.trim.units.toList with
  | [] => pure (.int 0)
  | z :: x :: rest =>
    if z = 48 ∧ (x = 120 ∨ x = 88) then nonDecimalAll 16 rest
    else if z = 48 ∧ (x = 111 ∨ x = 79) then nonDecimalAll 8 rest
    else if z = 48 ∧ (x = 98 ∨ x = 66) then nonDecimalAll 2 rest
    else decimalAll (z :: x :: rest)
  | units => decimalAll units

/-- JS `Number(b)` on a boolean (ECMA-262 §7.1.4): `1` or `0`. -/
def ofBool (b : Bool) : JsNum := if b then .int 1 else .int 0

/-- JS `Boolean(a)` on a number, `ToBoolean` (ECMA-262 §7.1.2): `false` exactly for
either zero and NaN. A `frac` is a non-zero finite number: `true`. -/
def toBool (a : JsNum) : Bool :=
  match a with
  | .int i => i ≠ 0
  | .nan => false
  | _ => true

end JsNum

namespace JsString

/-- JS `String(a)` on a number (EL-COMP-006 §5): the `toJsString` row, as a
`JsString`; `frac` and an unsafe integer fail as there. -/
def ofNum (a : JsNum) : JsResult ε JsString := do
  let s ← a.toJsString
  pure (ofString s)

/-- JS `String(b)` on a boolean: `"true"` or `"false"`. -/
def ofBool (b : Bool) : JsString := ofString (if b then "true" else "false")

/-- JS `Boolean(s)` on a string, `ToBoolean`: `false` exactly for the empty string. -/
def toBool (s : JsString) : Bool := s.units.size ≠ 0

end JsString

end TsLean
