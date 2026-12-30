import TsLean

/-!
Facade functions the generated corpus references (T-P2-09-F1): `Logic.nullish`,
`Record.update`, `List.ofArray`, `JsString.ofUtf16`, `Inhabited TslValue`; and
the verification facade's JsNum leaf specs and let-transparent `tsl_finish`
(T-P2-44).
-/

namespace TsLean.Tests.Facade

open TsLean

structure Point where
  tag : JsString
  x : Nat
  y : Nat
  deriving DecidableEq

-- JsString.ofUtf16: literal text becomes UTF-16 units; astral scalars pair up.
#guard (JsString.ofUtf16 "ab").units == #[0x61, 0x62]
#guard (JsString.ofUtf16 "😀").units == #[0xD83D, 0xDE00]
#guard JsString.ofUtf16 "" == JsString.ofUnits #[]
#guard JsString.ofUtf16 (JsString.ofUtf16 "hi") == JsString.ofString "hi"
#guard JsString.ofUtf16 "a" ++ JsString.ofUtf16 "b" == JsString.ofString "ab"

-- Logic.nullish over Option: only none is nullish; the thunk stays lazy.
#guard Logic.nullish (some (3 : Nat)) (fun () => 7) = 3
#guard Logic.nullish (none : Option Nat) (fun () => 7) = 7
#guard Logic.nullish (some false) (fun () => true) = false
#guard Logic.nullish (some (0 : Nat)) (fun () => panic! "forced") = 0

-- Logic.nullish over TslValue: only undef is nullish.
#guard (Logic.nullish TslValue.undef (fun () => TslValue.bool true)) matches .bool true
#guard (Logic.nullish (TslValue.bool false) (fun () => TslValue.bool true)) matches .bool false
#guard (Logic.nullish (TslValue.int 0) (fun () => TslValue.nan)) matches .int 0

-- List.ofArray keeps element order.
#guard List.ofArray [1, 2, 3] = [1, 2, 3]
#guard (List.ofArray ([] : List Nat)) = []
#guard List.ofArrayData #[1, 2, 3] = [1, 2, 3]

-- Record.update: listed fields change, the rest are kept.
def base : Point := { tag := JsString.ofUtf16 "P", x := 1, y := 2 }
#guard TsLean.Record.update base { x := 5 } = { tag := JsString.ofUtf16 "P", x := 5, y := 2 }
#guard TsLean.Record.update base { tag := JsString.ofUtf16 "Q", y := 9 } =
  { tag := JsString.ofUtf16 "Q", x := 1, y := 9 }
#guard TsLean.Record.update base { } = base

-- Inhabited TslValue is undef.
#guard (default : TslValue) matches .undef

inductive Thrown where
  | boom (payload : TslValue)
  deriving Inhabited

#guard (default : Thrown) matches .boom .undef

/-! ## JsNum leaf specs and `tsl_finish` (T-P2-44)

Each theorem fails to build if a registered leaf spec stops applying (the
generator would stop at the operation and `tsl_finish` could not close it),
or if `tsl_finish` stops seeing through `let`-bound locals. -/

open Std.Do

/-- The comparison leaf specs on `int` operands: `lt`, `le`, `gt`, `ge`,
`strictEq` step to the exact comparison. -/
theorem cmp_int_specs (i j : Int) (h : i < j) :
    ⦃⌜True⌝⦄ (do
      let a ← JsNum.lt (.int i) (.int j)
      let b ← JsNum.le (.int i) (.int j)
      let c ← JsNum.gt (.int j) (.int i)
      let d ← JsNum.ge (.int j) (.int i)
      let e ← JsNum.strictEq (.int i) (.int j)
      pure (a && b && c && d && !e) : JsResult Empty Bool) ⦃⇓ r => ⌜r = true⌝⦄ := by
  tsl_vcgen
  tsl_finish

/-- The arithmetic leaf specs: `sub` and `mul` leave their EL-COMP-006 §1
safety premises as goals; `neg` and `mod` (a zero divisor gives `NaN`) need
none. `7 - 10 = -3`, `-3 * 4 = -12`, `-(-12) = 12`, `12 % 5 = 2`. -/
theorem arith_int_specs :
    ⦃⌜True⌝⦄ (do
      let a ← JsNum.sub (.int 7) (.int 10)
      let b ← JsNum.mul a (.int 4)
      let c ← JsNum.neg b
      let d ← JsNum.mod c (.int 5)
      let z ← JsNum.mod c (.int 0)
      pure (d, z) : JsResult Empty (JsNum × JsNum)) ⦃⇓ r => ⌜r = (.int 2, .nan)⌝⦄ := by
  tsl_vcgen
  all_goals (try simp only [JsNum.safeInt, JsNum.MAX_SAFE])
  all_goals (try decide)
  tsl_finish

/-- The unsafe row is never assumed away: with the exact triple in place of
the registered one, `MAX_SAFE + 1` is the model failure `unsafeNumber` (where
JavaScript would round). -/
theorem add_unsafe_exact :
    ⦃⌜True⌝⦄ (JsNum.add (.int JsNum.MAX_SAFE) (.int 1) : JsResult Empty JsNum)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .unsafeNumber⌝, fun _ => ⌜False⌝⟩⦄ := by
  tsl_vcgen [-JsNum.add_int_spec, JsNum.add_int_exact]

/-- A `frac` operand has no registered spec; the generator reduces the
comparison to its model failure `nonIntegral` (`JsNum.failModel_spec`), never
to a value. -/
theorem lt_frac_fails :
    ⦃⌜True⌝⦄ (JsNum.lt (.frac .oneHalf) (.int 0) : JsResult Empty Bool)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .nonIntegral⌝, fun _ => ⌜False⌝⟩⦄ := by
  tsl_vcgen

/-- `tsl_finish` is let-transparent: a goal about a loop state's projection,
bound the way `tsl_vcgen` binds it, closes without unfolding by hand. -/
theorem finish_sees_lets (k : Int) :
    ∀ t : Int, let i : JsNum := (JsNum.int k, JsNum.int t).fst; i = JsNum.int k := by
  intro t i
  tsl_finish

/-- The division leaf specs state every `int` row with no premise: an exact
quotient (`div`, `floorDiv` rounding down, `truncDiv` toward zero), a `frac`
quotient, and `0 / 0 = NaN`. `7 / 2` is the fraction 3.5; `Math.floor(-7 / 2) = -4`;
`Math.trunc(-7 / 2) = -3`. -/
theorem div_int_specs :
    ⦃⌜True⌝⦄ (do
      let a ← JsNum.div (.int 6) (.int (-3))
      let b ← JsNum.div (.int 7) (.int 2)
      let c ← JsNum.floorDiv (.int (-7)) (.int 2)
      let d ← JsNum.truncDiv (.int (-7)) (.int 2)
      let e ← JsNum.div (.int 0) (.int 0)
      pure (a, b, c, d, e) : JsResult Empty (JsNum × JsNum × JsNum × JsNum × JsNum))
    ⦃⇓ r => ⌜r = (.int (-2), .frac ⟨false, 3, 0⟩, .int (-4), .int (-3), .nan)⌝⦄ := by
  tsl_vcgen
  tsl_finish

/-- A nonzero int over a zero divisor fails `signOfZero` (JavaScript gives
`±Infinity` by the folded zero's sign), never a value. -/
theorem div_zero_fails (i : Int) (hi : JsNum.safeInt i) (h0 : i ≠ 0) :
    ⦃⌜True⌝⦄ (JsNum.div (.int i) (.int 0) : JsResult Empty JsNum)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .signOfZero⌝, fun _ => ⌜False⌝⟩⦄ := by
  have h0safe : JsNum.safeInt 0 := by decide
  tsl_vcgen
  tsl_finish

/-- An unsafe dividend fails `unsafeNumber` through the registered spec
(JavaScript would round the quotient). -/
theorem floorDiv_unsafe_fails :
    ⦃⌜True⌝⦄ (JsNum.floorDiv (.int (JsNum.MAX_SAFE + 1)) (.int 3) : JsResult Empty JsNum)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .unsafeNumber⌝, fun _ => ⌜False⌝⟩⦄ := by
  tsl_vcgen
  tsl_finish

/-- Symbolic operands: under the model's safety and divisibility facts,
`tsl_finish` selects the exact-quotient row of the `if`-form precondition. -/
theorem div_int_symbolic (i j : Int) (hi : JsNum.safeInt i) (hj : JsNum.safeInt j)
    (hj0 : j ≠ 0) (hd : j ∣ i) :
    ⦃⌜True⌝⦄ (JsNum.div (.int i) (.int j) : JsResult Empty JsNum)
    ⦃⇓ r => ⌜r = .int (Int.tdiv i j)⌝⦄ := by
  tsl_vcgen
  tsl_finish

/-- The power leaf spec: `2 ** 10 = 1024`, `(-1) ** 3 = -1`, `0 ** 0 = 1`;
`2 ** 60` (unsafe result) fails `unsupported` and `2 ** -1` (a fraction)
fails `nonIntegral` (T-P0-62). -/
theorem pow_int_specs :
    ⦃⌜True⌝⦄ (do
      let a ← JsNum.pow (.int 2) (.int 10)
      let b ← JsNum.pow (.int (-1)) (.int 3)
      let c ← JsNum.pow (.int 0) (.int 0)
      pure (a, b, c) : JsResult Empty (JsNum × JsNum × JsNum))
    ⦃⇓ r => ⌜r = (.int 1024, .int (-1), .int 1)⌝⦄ := by
  tsl_vcgen
  tsl_finish

/-- Symbolic exponent: `1 ** j = 1` for every integral `j` (T-P0-62: no
safety or sign premise; `1 ** -3 = 1` and `1 ** 2^60 = 1` in Node too), through
the registered `pow_int_spec` (the concrete rows above also reduce without
it; this one does not). -/
theorem pow_one_symbolic (j : Int) :
    ⦃⌜True⌝⦄ (JsNum.pow (.int 1) (.int j) : JsResult Empty JsNum) ⦃⇓ r => ⌜r = .int 1⌝⦄ := by
  tsl_vcgen
  tsl_finish

theorem pow_unsafe_fails :
    ⦃⌜True⌝⦄ (JsNum.pow (.int 2) (.int 60) : JsResult Empty JsNum)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .unsupported⌝, fun _ => ⌜False⌝⟩⦄ := by
  tsl_vcgen
  tsl_finish

theorem pow_neg_exp_fails :
    ⦃⌜True⌝⦄ (JsNum.pow (.int 2) (.int (-1)) : JsResult Empty JsNum)
    ⦃post⟨fun _ => ⌜False⌝, fun f => ⌜f = .model .nonIntegral⌝, fun _ => ⌜False⌝⟩⦄ := by
  tsl_vcgen
  tsl_finish

-- JsString.includes, the `String.includes` call form (T-P0-78, ECMA-262 §22.1.3.8): a search over UTF-16
-- code units. Each expected value is Node's `s.includes(t, p)`, shown in the comment above the guard; the half of a
-- surrogate pair and a lone surrogate are units like any other, and the empty needle is found at every clamped position.
-- Node: "\u{1F600}".includes("\ude00") === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00]) (JsString.ofUnits #[0xDE00]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "\u{1F600}".includes("\ud83d") === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00]) (JsString.ofUnits #[0xD83D]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "\u{1F600}".includes("\u{1F600}") === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00]) (JsString.ofUnits #[0xD83D, 0xDE00]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "a\u{1F600}b".includes("\ud83db") === false
#guard (JsString.includes (JsString.ofUnits #[0x61, 0xD83D, 0xDE00, 0x62]) (JsString.ofUnits #[0xD83D, 0x62]) none : JsResult Unit Bool).run = some (.ok false)
-- Node: "a\u{1F600}b".includes("\ude00b") === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0xD83D, 0xDE00, 0x62]) (JsString.ofUnits #[0xDE00, 0x62]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "a\ud800b".includes("\ud800") === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0xD800, 0x62]) (JsString.ofUnits #[0xD800]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "\ud800".includes("\u{10000}") === false
#guard (JsString.includes (JsString.ofUnits #[0xD800]) (JsString.ofUnits #[0xD800, 0xDC00]) none : JsResult Unit Bool).run = some (.ok false)
-- Node: "".includes("") === true
#guard (JsString.includes (JsString.ofUnits #[]) (JsString.ofUnits #[]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "ab".includes("") === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0x62]) (JsString.ofUnits #[]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "".includes("a") === false
#guard (JsString.includes (JsString.ofUnits #[]) (JsString.ofUnits #[0x61]) none : JsResult Unit Bool).run = some (.ok false)
-- Node: "\u{1F600}\u{1F600}".includes("\ude00\ud83d") === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00, 0xD83D, 0xDE00]) (JsString.ofUnits #[0xDE00, 0xD83D]) none : JsResult Unit Bool).run = some (.ok true)
-- Node: "\u{1F600}".includes("\ude00", 1) === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00]) (JsString.ofUnits #[0xDE00]) (some (.int 1)) : JsResult Unit Bool).run = some (.ok true)
-- Node: "\u{1F600}".includes("\ude00", 2) === false
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00]) (JsString.ofUnits #[0xDE00]) (some (.int 2)) : JsResult Unit Bool).run = some (.ok false)
-- Node: "ab".includes("", 5) === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0x62]) (JsString.ofUnits #[]) (some (.int 5)) : JsResult Unit Bool).run = some (.ok true)
-- Node: "ab".includes("a", -3) === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0x62]) (JsString.ofUnits #[0x61]) (some (.int (-3))) : JsResult Unit Bool).run = some (.ok true)
-- Node: "\u{1F600}\u{1F600}".includes("\ud83d", 1) === true
#guard (JsString.includes (JsString.ofUnits #[0xD83D, 0xDE00, 0xD83D, 0xDE00]) (JsString.ofUnits #[0xD83D]) (some (.int 1)) : JsResult Unit Bool).run = some (.ok true)
-- Node: "ab".includes("b", NaN) === true
#guard (JsString.includes (JsString.ofUnits #[0x61, 0x62]) (JsString.ofUnits #[0x62]) (some .nan) : JsResult Unit Bool).run = some (.ok true)
-- Node truncates a fractional position ("ab".includes("b", 1.5) === true); the model does not and fails nonIntegral.
#guard (JsString.includes (JsString.ofUnits #[0x61, 0x62]) (JsString.ofUnits #[0x62]) (some (.frac .oneHalf)) : JsResult Unit Bool).run = some (.error (.model .nonIntegral))

-- JsString.trim, trimStart, trimEnd, the call forms of the same names (T-P6-99, ECMA-262 §22.1.3.32 to .34): total
-- functions that take the WhiteSpace and LineTerminator units off the ends. Each expected value is Node's, shown in the
-- comment above the guard; U+FEFF is white space, U+200B is not, and an inner white space unit stays.
-- Node: " \u0009ab\u00a0\u000a".trim() === "ab"
#guard JsString.trim (JsString.ofUnits #[0x20, 0x09, 0x61, 0x62, 0xA0, 0x0A]) = (JsString.ofUnits #[0x61, 0x62])
-- Node: " \u0009ab\u00a0\u000a".trimStart() === "ab\u00a0\u000a"
#guard JsString.trimStart (JsString.ofUnits #[0x20, 0x09, 0x61, 0x62, 0xA0, 0x0A]) = (JsString.ofUnits #[0x61, 0x62, 0xA0, 0x0A])
-- Node: " \u0009ab\u00a0\u000a".trimEnd() === " \u0009ab"
#guard JsString.trimEnd (JsString.ofUnits #[0x20, 0x09, 0x61, 0x62, 0xA0, 0x0A]) = (JsString.ofUnits #[0x20, 0x09, 0x61, 0x62])
-- Node: "\ufeffa\ufeffb\ufeff".trim() === "a\ufeffb"
#guard JsString.trim (JsString.ofUnits #[0xFEFF, 0x61, 0xFEFF, 0x62, 0xFEFF]) = (JsString.ofUnits #[0x61, 0xFEFF, 0x62])
-- Node: "\ufeffa\ufeffb\ufeff".trimStart() === "a\ufeffb\ufeff"
#guard JsString.trimStart (JsString.ofUnits #[0xFEFF, 0x61, 0xFEFF, 0x62, 0xFEFF]) = (JsString.ofUnits #[0x61, 0xFEFF, 0x62, 0xFEFF])
-- Node: "\ufeffa\ufeffb\ufeff".trimEnd() === "\ufeffa\ufeffb"
#guard JsString.trimEnd (JsString.ofUnits #[0xFEFF, 0x61, 0xFEFF, 0x62, 0xFEFF]) = (JsString.ofUnits #[0xFEFF, 0x61, 0xFEFF, 0x62])
-- Node: "\u200ba\u200b".trim() === "\u200ba\u200b"
#guard JsString.trim (JsString.ofUnits #[0x200B, 0x61, 0x200B]) = (JsString.ofUnits #[0x200B, 0x61, 0x200B])
-- Node: "\u200ba\u200b".trimStart() === "\u200ba\u200b"
#guard JsString.trimStart (JsString.ofUnits #[0x200B, 0x61, 0x200B]) = (JsString.ofUnits #[0x200B, 0x61, 0x200B])
-- Node: "\u200ba\u200b".trimEnd() === "\u200ba\u200b"
#guard JsString.trimEnd (JsString.ofUnits #[0x200B, 0x61, 0x200B]) = (JsString.ofUnits #[0x200B, 0x61, 0x200B])
-- Node: " \ud83d\u2028\ude00 ".trim() === "\ud83d\u2028\ude00"
#guard JsString.trim (JsString.ofUnits #[0x20, 0xD83D, 0x2028, 0xDE00, 0x20]) = (JsString.ofUnits #[0xD83D, 0x2028, 0xDE00])
-- Node: " \ud83d\u2028\ude00 ".trimStart() === "\ud83d\u2028\ude00 "
#guard JsString.trimStart (JsString.ofUnits #[0x20, 0xD83D, 0x2028, 0xDE00, 0x20]) = (JsString.ofUnits #[0xD83D, 0x2028, 0xDE00, 0x20])
-- Node: " \ud83d\u2028\ude00 ".trimEnd() === " \ud83d\u2028\ude00"
#guard JsString.trimEnd (JsString.ofUnits #[0x20, 0xD83D, 0x2028, 0xDE00, 0x20]) = (JsString.ofUnits #[0x20, 0xD83D, 0x2028, 0xDE00])
-- Node: "\u3000\u1680\u2000\u200a\u202f\u205f\u2029\u000d\u000b\u000c".trim() === ""
#guard JsString.trim (JsString.ofUnits #[0x3000, 0x1680, 0x2000, 0x200A, 0x202F, 0x205F, 0x2029, 0x0D, 0x0B, 0x0C]) = (JsString.ofUnits #[])
-- Node: "\u3000\u1680\u2000\u200a\u202f\u205f\u2029\u000d\u000b\u000c".trimStart() === ""
#guard JsString.trimStart (JsString.ofUnits #[0x3000, 0x1680, 0x2000, 0x200A, 0x202F, 0x205F, 0x2029, 0x0D, 0x0B, 0x0C]) = (JsString.ofUnits #[])
-- Node: "\u3000\u1680\u2000\u200a\u202f\u205f\u2029\u000d\u000b\u000c".trimEnd() === ""
#guard JsString.trimEnd (JsString.ofUnits #[0x3000, 0x1680, 0x2000, 0x200A, 0x202F, 0x205F, 0x2029, 0x0D, 0x0B, 0x0C]) = (JsString.ofUnits #[])
-- Node: "".trim() === ""
#guard JsString.trim (JsString.ofUnits #[]) = (JsString.ofUnits #[])
-- Node: "".trimStart() === ""
#guard JsString.trimStart (JsString.ofUnits #[]) = (JsString.ofUnits #[])
-- Node: "".trimEnd() === ""
#guard JsString.trimEnd (JsString.ofUnits #[]) = (JsString.ofUnits #[])

end TsLean.Tests.Facade
