import Lean
import TsLean

/-!
What each function of the library does with -0 (T-P6-683). -0 is a value of its own, so a function with a row for "all the other
numbers" can forget it, and nothing else in the build would say so. Each theorem here is about every number, by the function `fold`
that makes 0 of -0:

- `f a = f a.fold`: the function does not see the sign of a zero;
- `fold <$> f a = fold <$> f a.fold`: only the sign of a zero in the answer depends on it, and the rows below say which sign;
- a table, for the functions that JavaScript lets see the sign: the divisions, the powers, `neg` and the encoder.

The last command of the file stops the build when a function of the library that takes a number has no theorem of its own name here.
Which sign JavaScript gives is compared with Node by the grids (`GridNum` and the others).
-/

set_option linter.unusedSimpArgs false

namespace TsLean

/-- The number with 0 for -0. -/
def JsNum.fold : JsNum → JsNum
  | .negZero => .int 0
  | a => a

/-- The value with 0 for a number -0. -/
def Unknown.fold : Unknown → Unknown
  | .num a => .num a.fold
  | v => v

namespace Tests.MinusZero

variable {ε α β : Type}

private theorem fold_fold (a : JsNum) : a.fold.fold = a.fold := by cases a <;> rfl
private theorem fold_int (i : Int) : (JsNum.int i).fold = .int i := rfl
private theorem fold_zero : JsNum.negZero.fold = .int 0 := rfl
private theorem fold_frac (f : Fraction) : (JsNum.frac f).fold = .frac f := rfl
private theorem fold_nan : JsNum.nan.fold = .nan := rfl
private theorem fold_posInf : JsNum.posInf.fold = .posInf := rfl
private theorem fold_negInf : JsNum.negInf.fold = .negInf := rfl
private theorem neg_pure (a : JsNum) : (JsNum.neg a : JsResult ε JsNum) = pure a.flip := rfl
private theorem safe_zero : JsNum.safeInt 0 := by decide
private theorem fold_signed (s : Bool) (i : Int) : (JsNum.signed s i).fold = .int i := by
  unfold JsNum.signed; split
  · next h => simp [JsNum.fold, h.1]
  · rfl

private theorem fold_pure (a : JsNum) : JsNum.fold <$> (pure a : JsResult ε JsNum) = pure a.fold := rfl
private theorem fold_fail (e : ModelError) : JsNum.fold <$> (failModel e : JsResult ε JsNum) = failModel e := rfl
private theorem fold_bind (f : α → JsResult ε β) (a : α) : (pure a >>= f) = f a := rfl
private theorem fail_bind (f : α → JsResult ε β) (e : ModelError) : ((failModel e : JsResult ε α) >>= f) = failModel e := rfl
/-- Every row of the table of `f`, one by one. -/
local macro "rows " f:ident : tactic =>
  `(tactic| (simp only [$f:ident, JsNum.fold]; (repeat' split) <;> simp_all [fold_pure, fold_fail, fold_signed, fold_int, fold_zero, fold_frac, fold_nan, fold_posInf, fold_negInf, safe_zero]))
theorem JsNum.flip_zero (a : JsNum) : (JsNum.flip a).fold = (JsNum.flip a.fold).fold := by cases a <;> rfl

/-! ### Numbers: the sign of a zero is not seen -/

theorem JsNum.isSafeInt_zero (a : JsNum) : JsNum.isSafeInt a = JsNum.isSafeInt a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.isInteger_zero (a : JsNum) : JsNum.isInteger a = JsNum.isInteger a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.isSafeInteger_zero (a : JsNum) : JsNum.isSafeInteger a = JsNum.isSafeInteger a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.isFinite_zero (a : JsNum) : JsNum.isFinite a = JsNum.isFinite a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.isNaN_zero (a : JsNum) : JsNum.isNaN a = JsNum.isNaN a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.isFraction_zero (a : JsNum) : JsNum.isFraction a = JsNum.isFraction a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.toBool_zero (a : JsNum) : JsNum.toBool a = JsNum.toBool a.fold := by cases a <;> first | rfl | (simp [JsNum.fold, JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE])
theorem JsNum.toJsString_zero (a : JsNum) : (JsNum.toJsString a : JsResult ε _) = JsNum.toJsString a.fold := by cases a <;> rfl
theorem JsNum.toInt32_zero (a : JsNum) : (JsNum.toInt32 a : JsResult ε _) = JsNum.toInt32 a.fold := by cases a <;> rfl
theorem JsNum.toUint32_zero (a : JsNum) : (JsNum.toUint32 a : JsResult ε _) = JsNum.toUint32 a.fold := by cases a <;> rfl
theorem JsNum.bitNot_zero (a : JsNum) : (JsNum.bitNot a : JsResult ε _) = JsNum.bitNot a.fold := by cases a <;> rfl
theorem JsNum.bitOp_zero (f : Nat → Nat → Nat) (a b : JsNum) : (JsNum.bitOp f a b : JsResult ε _) = JsNum.bitOp f a.fold b.fold := by cases a <;> cases b <;> rfl
theorem JsNum.bitOr_zero (a b : JsNum) : (JsNum.bitOr a b : JsResult ε _) = JsNum.bitOr a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.bitOr, eq_comm]
theorem JsNum.bitAnd_zero (a b : JsNum) : (JsNum.bitAnd a b : JsResult ε _) = JsNum.bitAnd a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.bitAnd, eq_comm]
theorem JsNum.bitXor_zero (a b : JsNum) : (JsNum.bitXor a b : JsResult ε _) = JsNum.bitXor a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.bitXor, eq_comm]
theorem JsNum.shl_zero (a b : JsNum) : (JsNum.shl a b : JsResult ε _) = JsNum.shl a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.shl, eq_comm]
theorem JsNum.shr_zero (a b : JsNum) : (JsNum.shr a b : JsResult ε _) = JsNum.shr a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.shr, eq_comm]
theorem JsNum.shrU_zero (a b : JsNum) : (JsNum.shrU a b : JsResult ε _) = JsNum.shrU a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.shrU, eq_comm]
theorem JsNum.lt_zero (a b : JsNum) : (JsNum.lt a b : JsResult ε _) = JsNum.lt a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.lt, eq_comm]
theorem JsNum.le_zero (a b : JsNum) : (JsNum.le a b : JsResult ε _) = JsNum.le a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.le, eq_comm]
theorem JsNum.gt_zero (a b : JsNum) : (JsNum.gt a b : JsResult ε _) = JsNum.gt a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.gt, eq_comm]
theorem JsNum.ge_zero (a b : JsNum) : (JsNum.ge a b : JsResult ε _) = JsNum.ge a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.ge, eq_comm]
theorem JsNum.strictEq_zero (a b : JsNum) : (JsNum.strictEq a b : JsResult ε _) = JsNum.strictEq a.fold b.fold := by cases a <;> cases b <;> first | rfl | simp [JsNum.fold, JsNum.strictEq, eq_comm]

/-! ### Numbers: only the sign of a zero in the answer depends on it -/

theorem JsNum.floor_zero (a : JsNum) : JsNum.fold <$> (JsNum.floor a : JsResult ε _) = JsNum.fold <$> JsNum.floor a.fold := by cases a <;> rfl
theorem JsNum.ceil_zero (a : JsNum) : JsNum.fold <$> (JsNum.ceil a : JsResult ε _) = JsNum.fold <$> JsNum.ceil a.fold := by cases a <;> rfl
theorem JsNum.trunc_zero (a : JsNum) : JsNum.fold <$> (JsNum.trunc a : JsResult ε _) = JsNum.fold <$> JsNum.trunc a.fold := by cases a <;> rfl
theorem JsNum.round_zero (a : JsNum) : JsNum.fold <$> (JsNum.round a : JsResult ε _) = JsNum.fold <$> JsNum.round a.fold := by cases a <;> rfl
theorem JsNum.abs_zero (a : JsNum) : JsNum.fold <$> (JsNum.abs a : JsResult ε _) = JsNum.fold <$> JsNum.abs a.fold := by cases a <;> rfl
theorem JsNum.sign_zero (a : JsNum) : JsNum.fold <$> (JsNum.sign a : JsResult ε _) = JsNum.fold <$> JsNum.sign a.fold := by cases a <;> rfl
theorem JsNum.add_zero (a b : JsNum) : JsNum.fold <$> (JsNum.add a b : JsResult ε _) = JsNum.fold <$> JsNum.add a.fold b.fold := by
  cases a <;> cases b <;> (try rfl) <;> rows JsNum.add
theorem JsNum.sub_zero (a b : JsNum) : JsNum.fold <$> (JsNum.sub a b : JsResult ε _) = JsNum.fold <$> JsNum.sub a.fold b.fold := by
  simp only [JsNum.sub]; rw [JsNum.add_zero, JsNum.flip_zero, JsNum.add_zero a.fold b.fold.flip, fold_fold]
theorem JsNum.mul_zero (a b : JsNum) : JsNum.fold <$> (JsNum.mul a b : JsResult ε _) = JsNum.fold <$> JsNum.mul a.fold b.fold := by
  cases a <;> cases b <;> (try rfl) <;> rows JsNum.mul
theorem JsNum.mod_zero (a b : JsNum) : JsNum.fold <$> (JsNum.mod a b : JsResult ε _) = JsNum.fold <$> JsNum.mod a.fold b.fold := by
  cases a <;> cases b <;> (try rfl) <;> rows JsNum.mod
theorem JsNum.hasNan_zero (xs : List JsNum) : JsNum.hasNan xs = JsNum.hasNan (xs.map JsNum.fold) := by
  induction xs with
  | nil => rfl
  | cons x xs ih => cases x <;> first | rfl | exact ih
theorem JsNum.hasFrac_zero (xs : List JsNum) : JsNum.hasFrac xs = JsNum.hasFrac (xs.map JsNum.fold) := by
  induction xs with
  | nil => rfl
  | cons x xs ih => cases x <;> first | rfl | exact ih
theorem JsNum.minStep_zero (a b : JsNum) : (JsNum.minStep a b).fold = (JsNum.minStep a.fold b.fold).fold := by
  cases a <;> cases b <;> (try rfl) <;> simp only [JsNum.minStep, JsNum.fold] <;> (repeat' split) <;> simp_all <;> omega
theorem JsNum.maxStep_zero (a b : JsNum) : (JsNum.maxStep a b).fold = (JsNum.maxStep a.fold b.fold).fold := by
  cases a <;> cases b <;> (try rfl) <;> simp only [JsNum.maxStep, JsNum.fold] <;> (repeat' split) <;> simp_all <;> omega
private theorem foldl_zero (f : JsNum → JsNum → JsNum) (h : ∀ a b, (f a b).fold = (f a.fold b.fold).fold) (xs : List JsNum) :
    ∀ a b : JsNum, a.fold = b.fold → (xs.foldl f a).fold = ((xs.map JsNum.fold).foldl f b).fold := by
  induction xs with
  | nil => exact fun _ _ e => e
  | cons x xs ih => intro a b e; exact ih _ _ (by rw [h a x, h b x.fold, e, fold_fold])
theorem JsNum.min_zero (xs : List JsNum) : JsNum.fold <$> (JsNum.min xs : JsResult ε _) = JsNum.fold <$> JsNum.min (xs.map JsNum.fold) := by
  simp only [JsNum.min, ← JsNum.hasNan_zero, ← JsNum.hasFrac_zero]
  split
  · rfl
  · split
    · rfl
    · rw [fold_pure, fold_pure, foldl_zero _ JsNum.minStep_zero xs _ _ rfl]
theorem JsNum.max_zero (xs : List JsNum) : JsNum.fold <$> (JsNum.max xs : JsResult ε _) = JsNum.fold <$> JsNum.max (xs.map JsNum.fold) := by
  simp only [JsNum.max, ← JsNum.hasNan_zero, ← JsNum.hasFrac_zero]
  split
  · rfl
  · split
    · rfl
    · rw [fold_pure, fold_pure, foldl_zero _ JsNum.maxStep_zero xs _ _ rfl]

/-! ### Numbers: the functions that see the sign -/

theorem JsNum.neg_zero (a : JsNum) : JsNum.fold <$> (JsNum.neg a : JsResult ε _) = JsNum.fold <$> JsNum.neg a.fold ∧
    (JsNum.neg .negZero : JsResult ε _) = pure (.int 0) ∧ (JsNum.neg (.int 0) : JsResult ε _) = pure .negZero := by
  refine ⟨?_, rfl, rfl⟩; cases a <;> rfl
/-- A divisor -0 gives what 0 gives with the other sign; a dividend -0 changes the sign of a zero only. -/
theorem JsNum.div_zero (a b : JsNum) :
    (JsNum.div a .negZero : JsResult ε _) = (JsNum.div a (.int 0) >>= JsNum.neg) ∧
    JsNum.fold <$> (JsNum.div .negZero b : JsResult ε _) = JsNum.fold <$> JsNum.div (.int 0) b := by
  constructor
  · cases a <;> (try rfl) <;> simp only [JsNum.div, JsNum.neg] <;> (repeat' split) <;> simp_all [fold_bind, fail_bind, neg_pure, JsNum.flip, safe_zero] <;> omega
  · cases b <;> (try rfl) <;> rows JsNum.div
/-- A divisor -0 gives what 0 gives with the other sign; a dividend -0 changes the sign of a zero only. -/
theorem JsNum.floorDiv_zero (a b : JsNum) :
    (JsNum.floorDiv a .negZero : JsResult ε _) = (JsNum.floorDiv a (.int 0) >>= JsNum.neg) ∧
    JsNum.fold <$> (JsNum.floorDiv .negZero b : JsResult ε _) = JsNum.fold <$> JsNum.floorDiv (.int 0) b := by
  constructor
  · cases a <;> (try rfl) <;> simp only [JsNum.floorDiv, JsNum.neg] <;> (repeat' split) <;> simp_all [fold_bind, fail_bind, neg_pure, JsNum.flip, safe_zero] <;> omega
  · cases b <;> (try rfl) <;> rows JsNum.floorDiv
/-- A divisor -0 gives what 0 gives with the other sign; a dividend -0 changes the sign of a zero only. -/
theorem JsNum.truncDiv_zero (a b : JsNum) :
    (JsNum.truncDiv a .negZero : JsResult ε _) = (JsNum.truncDiv a (.int 0) >>= JsNum.neg) ∧
    JsNum.fold <$> (JsNum.truncDiv .negZero b : JsResult ε _) = JsNum.fold <$> JsNum.truncDiv (.int 0) b := by
  constructor
  · cases a <;> (try rfl) <;> simp only [JsNum.truncDiv, JsNum.neg] <;> (repeat' split) <;> simp_all [fold_bind, fail_bind, neg_pure, JsNum.flip, safe_zero] <;> omega
  · cases b <;> (try rfl) <;> rows JsNum.truncDiv
/-- The exponent -0 is 0. The base -0 is 0, but for a negative odd exponent the infinity has the sign. -/
theorem JsNum.pow_zero (a b : JsNum) :
    (JsNum.pow a .negZero : JsResult ε _) = JsNum.pow a (.int 0) ∧
    JsNum.fold <$> (JsNum.pow .negZero b : JsResult ε _) = JsNum.fold <$> (match b with
      | .int j => if j < 0 ∧ j % 2 ≠ 0 then pure .negInf else JsNum.pow (.int 0) b
      | b => JsNum.pow (.int 0) b) := by
  constructor
  · cases a <;> rfl
  · cases b <;> (try rfl) <;> rows JsNum.pow <;> omega

/-! ### `Math` -/

theorem Math.floor_zero (a : JsNum) : (Math.floor a : JsResult ε _) = JsNum.floor a ∧ (Math.floor .negZero : JsResult ε _) = pure .negZero := ⟨rfl, rfl⟩
theorem Math.ceil_zero (a : JsNum) : (Math.ceil a : JsResult ε _) = JsNum.ceil a ∧ (Math.ceil .negZero : JsResult ε _) = pure .negZero := ⟨rfl, rfl⟩
theorem Math.trunc_zero (a : JsNum) : (Math.trunc a : JsResult ε _) = JsNum.trunc a ∧ (Math.trunc .negZero : JsResult ε _) = pure .negZero := ⟨rfl, rfl⟩
theorem Math.round_zero (a : JsNum) : (Math.round a : JsResult ε _) = JsNum.round a ∧ (Math.round .negZero : JsResult ε _) = pure .negZero := ⟨rfl, rfl⟩
theorem Math.abs_zero (a : JsNum) : (Math.abs a : JsResult ε _) = JsNum.abs a ∧ (Math.abs .negZero : JsResult ε _) = pure (.int 0) := ⟨rfl, rfl⟩
theorem Math.sign_zero (a : JsNum) : (Math.sign a : JsResult ε _) = JsNum.sign a ∧ (Math.sign .negZero : JsResult ε _) = pure .negZero := ⟨rfl, rfl⟩
theorem Math.min_zero (xs : List JsNum) : JsNum.fold <$> (Math.min xs : JsResult ε _) = JsNum.fold <$> Math.min (xs.map JsNum.fold) := JsNum.min_zero xs
theorem Math.max_zero (xs : List JsNum) : JsNum.fold <$> (Math.max xs : JsResult ε _) = JsNum.fold <$> Math.max (xs.map JsNum.fold) := JsNum.max_zero xs
theorem Math.pow_zero (a b : JsNum) : (Math.pow a b : JsResult ε _) = JsNum.pow a b ∧ (Math.pow a .negZero : JsResult ε _) = Math.pow a (.int 0) := ⟨rfl, (JsNum.pow_zero a b).1⟩

/-! ### Arrays -/

theorem Array.canonicalIndex?_zero (len : Nat) (a : JsNum) : Array.canonicalIndex? len a = Array.canonicalIndex? len a.fold := by cases a <;> simp [Array.canonicalIndex?, JsNum.fold]
theorem Array.getIndex_zero (xs : List α) (a : JsNum) : Array.getIndex xs a = Array.getIndex xs a.fold := by unfold TsLean.Array.getIndex; rw [Array.canonicalIndex?_zero]
theorem Array.atIndex_zero (xs : List α) (a : JsNum) : (Array.atIndex xs a : JsResult ε _) = Array.atIndex xs a.fold := by
  cases a <;> first | rfl | (cases xs <;> simp [Array.atIndex, JsNum.fold])
theorem Array.clampedBound_zero (len : Nat) (a : JsNum) : (Array.clampedBound len a : JsResult ε _) = Array.clampedBound len a.fold := by cases a <;> simp [Array.clampedBound, JsNum.fold] <;> first | rfl | (congr 1; omega)
theorem Array.clampedCount_zero (len : Nat) (a : JsNum) : (Array.clampedCount len a : JsResult ε _) = Array.clampedCount len a.fold := by cases a <;> simp [Array.clampedCount, JsNum.fold] <;> first | rfl | (congr 1; omega)
theorem Array.slice_zero (xs : List α) (a b : JsNum) : (Array.slice xs a b : JsResult ε _) = Array.slice xs a.fold b.fold := by
  simp only [Array.slice]; rw [Array.clampedBound_zero, Array.clampedBound_zero _ b]
theorem Array.splice_zero (xs items : List α) (a b : JsNum) : (Array.splice xs a b items : JsResult ε _) = Array.splice xs a.fold b.fold items := by
  simp only [Array.splice]; rw [Array.clampedBound_zero]; congr 1; funext s; rw [Array.clampedCount_zero]
theorem Array.cmpSign_zero (a : JsNum) : (Array.cmpSign a : JsResult ε _) = Array.cmpSign a.fold := by cases a <;> rfl
theorem Array.sameValueZeroNumM_zero (a b : JsNum) : (Array.sameValueZeroNumM a b : JsResult ε _) = Array.sameValueZeroNumM a.fold b.fold := by
  cases a <;> cases b <;> first | rfl | simp [JsNum.fold, Array.sameValueZeroNumM, JsNum.strictEq, eq_comm]
theorem Array.strictNumM_zero (a b : JsNum) : (Array.strictNumM a b : JsResult ε _) = Array.strictNumM a.fold b.fold := JsNum.strictEq_zero a b
theorem Array.join_zero (sep : String) (xs : List JsNum) : (Array.join sep xs : JsResult ε _) = Array.join sep (xs.map JsNum.fold) := by
  have h : ∀ ys : List JsNum, (Array.mapM JsNum.toJsString ys : JsResult ε _) = Array.mapM JsNum.toJsString (ys.map JsNum.fold) := by
    intro ys; induction ys with
    | nil => rfl
    | cons y ys ih => simp only [Array.mapM, List.map_cons, ← JsNum.toJsString_zero, ih]
  simp only [Array.join, h xs]
theorem Array.sortDefault_zero (xs : List JsNum) : (fun ys => ys.map JsNum.fold) <$> (Array.sortDefault xs : JsResult ε _) = Array.sortDefault (xs.map JsNum.fold) := 
  (Array.sortDefault_map JsNum.fold (fun a => (JsNum.toJsString_zero a).symm) xs).symm

/-! ### Strings -/

theorem JsString.ofNum_zero (a : JsNum) : (JsString.ofNum a : JsResult ε _) = JsString.ofNum a.fold := by cases a <;> rfl
theorem Json.num_zero (a : JsNum) : (Json.num a : JsResult ε _) = Json.num a.fold := by cases a <;> rfl
theorem JsNum.parseInt_zero (s : JsString) (a : Option JsNum) : (JsNum.parseInt s a : JsResult ε _) = JsNum.parseInt s (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.get_zero (s : JsString) (a : JsNum) : JsString.get s a = JsString.get s a.fold := by cases a <;> simp [JsString.get, JsNum.fold]
theorem JsString.atIdx_zero (s : JsString) (a : JsNum) : (JsString.atIdx s a : JsResult ε _) = JsString.atIdx s a.fold := by cases a <;> rfl
theorem JsString.charAt_zero (s : JsString) (a : JsNum) : (JsString.charAt s a : JsResult ε _) = JsString.charAt s a.fold := by cases a <;> rfl
theorem JsString.charCodeAt_zero (s : JsString) (a : JsNum) : (JsString.charCodeAt s a : JsResult ε _) = JsString.charCodeAt s a.fold := by cases a <;> rfl
theorem JsString.codePointAt_zero (s : JsString) (a : JsNum) : (JsString.codePointAt s a : JsResult ε _) = JsString.codePointAt s a.fold := by cases a <;> rfl
theorem JsString.padStart_zero (s : JsString) (a : JsNum) (t : Option JsString) : (JsString.padStart s a t : JsResult ε _) = JsString.padStart s a.fold t := by cases a <;> rfl
theorem JsString.padEnd_zero (s : JsString) (a : JsNum) (t : Option JsString) : (JsString.padEnd s a t : JsResult ε _) = JsString.padEnd s a.fold t := by cases a <;> rfl
theorem JsString.repeatStr_zero (s : JsString) (a : JsNum) (e : ε) : JsString.repeatStr s a e = JsString.repeatStr s a.fold e := by cases a <;> first | rfl | simp [JsString.repeatStr, JsNum.fold, JsString.ofUnits]
theorem JsString.slice_zero (s : JsString) (a b : Option JsNum) : (JsString.slice s a b : JsResult ε _) = JsString.slice s (a.map JsNum.fold) (b.map JsNum.fold) := by
  rcases a with _ | a <;> rcases b with _ | b <;> (try cases a) <;> (try cases b) <;> rfl
theorem JsString.substring_zero (s : JsString) (a b : Option JsNum) : (JsString.substring s a b : JsResult ε _) = JsString.substring s (a.map JsNum.fold) (b.map JsNum.fold) := by
  rcases a with _ | a <;> rcases b with _ | b <;> (try cases a) <;> (try cases b) <;> rfl
theorem JsString.indexOf_zero (s t : JsString) (a : Option JsNum) : (JsString.indexOf s t a : JsResult ε _) = JsString.indexOf s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.lastIndexOf_zero (s t : JsString) (a : Option JsNum) : (JsString.lastIndexOf s t a : JsResult ε _) = JsString.lastIndexOf s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.includes_zero (s t : JsString) (a : Option JsNum) : (JsString.includes s t a : JsResult ε _) = JsString.includes s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.startsWith_zero (s t : JsString) (a : Option JsNum) : (JsString.startsWith s t a : JsResult ε _) = JsString.startsWith s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.endsWith_zero (s t : JsString) (a : Option JsNum) : (JsString.endsWith s t a : JsResult ε _) = JsString.endsWith s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.split_zero (s : JsString) (t : Option JsString) (a : Option JsNum) : (JsString.split s t a : JsResult ε _) = JsString.split s t (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl
theorem JsString.splitRegExp_zero (s : JsString) (r : RegExp) (a : Option JsNum) : (JsString.splitRegExp s r a : JsResult ε _) = JsString.splitRegExp s r (a.map JsNum.fold) := by rcases a with _ | a <;> (try cases a) <;> rfl

/-! ### Dates -/

theorem JsDate.integer?_zero (a : JsNum) : JsDate.integer? a = JsDate.integer? a.fold := by cases a <;> rfl
/-- No date holds -0: TimeClip (ECMA-262 §21.4.1.31) makes 0 of it. -/
theorem JsDate.validTime_zero : JsDate.validTime .negZero = false := rfl
theorem JsDate.clipNum_zero (a : JsNum) : (JsDate.clipNum a : JsResult ε _) = JsDate.clipNum a.fold := by cases a <;> rfl
theorem JsDate.ofTime_zero (a : JsNum) : (JsDate.ofTime a : JsResult ε _) = JsDate.ofTime a.fold := by cases a <;> rfl
theorem JsDate.setTime_zero (d : JsDate.Cell) (a : JsNum) : (JsDate.setTime d a : JsResult ε _) = JsDate.setTime d a.fold := by cases a <;> rfl
private theorem mapM_integer? (xs : List JsNum) : (xs.map JsNum.fold).mapM TsLean.JsDate.integer? = xs.mapM TsLean.JsDate.integer? := by
  induction xs with
  | nil => rfl
  | cons a xs ih => simp only [List.map_cons, List.mapM_cons, ih, ← JsDate.integer?_zero a]
private theorem any_isFinite (xs : List JsNum) : (xs.map JsNum.fold).any (fun a => !a.isFinite) = xs.any (fun a => !a.isFinite) := by
  simp only [List.any_map, Function.comp_def, ← JsNum.isFinite_zero]
theorem JsDate.withInts_zero (xs : List JsNum) (k : List Int → JsResult ε JsNum) : JsDate.withInts xs k = JsDate.withInts (xs.map JsNum.fold) k := by
  simp only [TsLean.JsDate.withInts, any_isFinite, mapM_integer?]
theorem JsDate.utc_zero (y m d h i s l : JsNum) : (JsDate.utc y m d h i s l : JsResult ε _) = JsDate.utc y.fold m.fold d.fold h.fold i.fold s.fold l.fold := by
  have f := any_isFinite [y, m, d, h, i, s, l]
  have g := mapM_integer? [y, m, d, h, i, s, l]
  simp only [List.map_cons, List.map_nil] at f g
  simp only [TsLean.JsDate.utc, f, g]
private theorem fold_getD (a : Option JsNum) (i : Int) : (a.map JsNum.fold).getD (.int i) = (a.getD (.int i)).fold := by cases a <;> rfl
theorem JsDate.setUTCMilliseconds_zero (t : JsDate.Cell) (a : JsNum) : (JsDate.setUTCMilliseconds t a : JsResult ε _) = JsDate.setUTCMilliseconds t a.fold := by
  unfold TsLean.JsDate.setUTCMilliseconds; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCSeconds_zero (t : JsDate.Cell) (a : JsNum) (b : Option JsNum) : (JsDate.setUTCSeconds t a b : JsResult ε _) = JsDate.setUTCSeconds t a.fold (b.map JsNum.fold) := by
  unfold TsLean.JsDate.setUTCSeconds; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCMinutes_zero (t : JsDate.Cell) (a : JsNum) (b c : Option JsNum) : (JsDate.setUTCMinutes t a b c : JsResult ε _) = JsDate.setUTCMinutes t a.fold (b.map JsNum.fold) (c.map JsNum.fold) := by
  unfold TsLean.JsDate.setUTCMinutes; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCHours_zero (t : JsDate.Cell) (a : JsNum) (b c d : Option JsNum) : (JsDate.setUTCHours t a b c d : JsResult ε _) = JsDate.setUTCHours t a.fold (b.map JsNum.fold) (c.map JsNum.fold) (d.map JsNum.fold) := by
  unfold TsLean.JsDate.setUTCHours; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCDate_zero (t : JsDate.Cell) (a : JsNum) : (JsDate.setUTCDate t a : JsResult ε _) = JsDate.setUTCDate t a.fold := by
  unfold TsLean.JsDate.setUTCDate; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCMonth_zero (t : JsDate.Cell) (a : JsNum) (b : Option JsNum) : (JsDate.setUTCMonth t a b : JsResult ε _) = JsDate.setUTCMonth t a.fold (b.map JsNum.fold) := by
  unfold TsLean.JsDate.setUTCMonth; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setUTCFullYear_zero (t : JsDate.Cell) (a : JsNum) (b c : Option JsNum) : (JsDate.setUTCFullYear t a b c : JsResult ε _) = JsDate.setUTCFullYear t a.fold (b.map JsNum.fold) (c.map JsNum.fold) := by
  unfold TsLean.JsDate.setUTCFullYear; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setMilliseconds_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) : (JsDate.setMilliseconds t a : JsResult ε _) = JsDate.setMilliseconds t a.fold := by
  unfold TsLean.JsDate.setMilliseconds; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setSeconds_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) (b : Option JsNum) : (JsDate.setSeconds t a b : JsResult ε _) = JsDate.setSeconds t a.fold (b.map JsNum.fold) := by
  unfold TsLean.JsDate.setSeconds; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setMinutes_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) (b c : Option JsNum) : (JsDate.setMinutes t a b c : JsResult ε _) = JsDate.setMinutes t a.fold (b.map JsNum.fold) (c.map JsNum.fold) := by
  unfold TsLean.JsDate.setMinutes; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setHours_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) (b c d : Option JsNum) : (JsDate.setHours t a b c d : JsResult ε _) = JsDate.setHours t a.fold (b.map JsNum.fold) (c.map JsNum.fold) (d.map JsNum.fold) := by
  unfold TsLean.JsDate.setHours; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setDate_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) : (JsDate.setDate t a : JsResult ε _) = JsDate.setDate t a.fold := by
  unfold TsLean.JsDate.setDate; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setMonth_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) (b : Option JsNum) : (JsDate.setMonth t a b : JsResult ε _) = JsDate.setMonth t a.fold (b.map JsNum.fold) := by
  unfold TsLean.JsDate.setMonth; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])
theorem JsDate.setFullYear_zero [JsDate.Zone] (t : JsDate.Cell) (a : JsNum) (b c : Option JsNum) : (JsDate.setFullYear t a b c : JsResult ε _) = JsDate.setFullYear t a.fold (b.map JsNum.fold) (c.map JsNum.fold) := by
  unfold TsLean.JsDate.setFullYear; (try split) <;> first | rfl | ((try dsimp only); rw [JsDate.withInts_zero]; simp only [List.map_cons, List.map_nil, fold_getD, fold_int])

/-! ### Keys of maps and sets: 0 is kept for -0, and nothing sees the difference -/

theorem JsKey.canonical_zero : JsKey.canonical (.num .negZero) = .num (.int 0) := rfl
theorem JsKey.sameValueZero_zero (a b : JsKey) : JsKey.sameValueZero a b = JsKey.sameValueZero a.canonical b.canonical := by
  cases a <;> cases b <;> try (first | rfl | (next a _ => cases a <;> rfl) | (next a => cases a <;> rfl))
  next a b => cases a <;> cases b <;> first | rfl | (simp only [JsKey.canonical, JsKey.sameValueZero]; rw [Bool.eq_iff_iff]; simp; try omega)
theorem JsKey.sameValueZeroM_zero (a b : JsKey) : (JsKey.sameValueZeroM a b : JsResult ε _) = JsKey.sameValueZeroM a.canonical b.canonical := by
  cases a <;> cases b <;> try (first | rfl | (next a _ => cases a <;> rfl) | (next _ b => cases b <;> rfl))
  next a b => cases a <;> cases b <;> first | rfl | simp [JsKey.canonical, JsKey.sameValueZeroM, Array.sameValueZeroNumM, JsNum.strictEq, eq_comm]
private theorem canonical_canonical (k : JsKey) : k.canonical.canonical = k.canonical := by
  cases k <;> first | rfl | (next a => cases a <;> rfl)
private theorem key_right (a k : JsKey) : TsLean.JsKey.sameValueZero a k = TsLean.JsKey.sameValueZero a k.canonical := by
  rw [JsKey.sameValueZero_zero a k, JsKey.sameValueZero_zero a k.canonical, canonical_canonical]
private theorem key_rightM (a k : JsKey) : (TsLean.JsKey.sameValueZeroM a k : JsResult ε _) = TsLean.JsKey.sameValueZeroM a k.canonical := by
  rw [JsKey.sameValueZeroM_zero a k, JsKey.sameValueZeroM_zero a k.canonical, canonical_canonical]
theorem JsMap.has_zero (m : JsMap α) (k : JsKey) : JsMap.has m k = JsMap.has m k.canonical := by simp only [TsLean.JsMap.has, ← key_right]
theorem JsMap.get_zero (m : JsMap α) (k : JsKey) : JsMap.get m k = JsMap.get m k.canonical := by simp only [TsLean.JsMap.get, ← key_right]
theorem JsMap.delete_zero (m : JsMap α) (k : JsKey) : JsMap.delete m k = JsMap.delete m k.canonical := by simp only [TsLean.JsMap.delete, ← key_right]
theorem JsMap.set_zero (m : JsMap α) (k : JsKey) (v : α) : JsMap.set m k v = JsMap.set m k.canonical v := by simp only [TsLean.JsMap.set, ← key_right, ← JsMap.has_zero, canonical_canonical]
theorem JsMap.hasM_zero (m : JsMap α) (k : JsKey) : (JsMap.hasM m k : JsResult ε _) = JsMap.hasM m k.canonical := by simp only [TsLean.JsMap.hasM, ← key_rightM]
theorem JsMap.getM_zero (m : JsMap α) (k : JsKey) : (JsMap.getM m k : JsResult ε _) = JsMap.getM m k.canonical := by simp only [TsLean.JsMap.getM, ← key_rightM]
theorem JsMap.deleteM_zero (m : JsMap α) (k : JsKey) : (JsMap.deleteM m k : JsResult ε _) = JsMap.deleteM m k.canonical := by simp only [TsLean.JsMap.deleteM, ← key_rightM]
theorem JsMap.setM_zero (m : JsMap α) (k : JsKey) (v : α) : (JsMap.setM m k v : JsResult ε _) = JsMap.setM m k.canonical v := by simp only [TsLean.JsMap.setM, ← key_rightM, ← JsMap.hasM_zero, canonical_canonical]
private def entry (p : JsKey × α) : JsKey × α := (p.1.canonical, p.2)
theorem JsMap.ofEntries_zero (es : List (JsKey × α)) : JsMap.ofEntries es = JsMap.ofEntries (es.map entry) := by
  simp only [TsLean.JsMap.ofEntries, List.foldl_map, entry, ← JsMap.set_zero]
theorem JsMap.ofEntriesM_zero (es : List (JsKey × α)) : (JsMap.ofEntriesM es : JsResult ε _) = JsMap.ofEntriesM (es.map entry) := by
  have h : ∀ (es : List (JsKey × α)) (acc : JsMap α), (Array.reduceM (fun acc p => acc.setM p.1 p.2) acc es : JsResult ε _) = Array.reduceM (fun acc p => acc.setM p.1 p.2) acc (es.map entry) := by
    intro es; induction es with
    | nil => intro _; rfl
    | cons p es ih => intro acc; simp only [Array.reduceM, List.map_cons, entry, ← JsMap.setM_zero, ih]
  exact h es _
theorem JsMap.isIndexEntry_zero (p : JsKey × α) : JsMap.isIndexEntry p = JsMap.isIndexEntry (entry p) := by obtain ⟨k, v⟩ := p; cases k <;> first | rfl | (next a => cases a <;> rfl)
theorem JsMap.entryIndex_zero (p : JsKey × α) : JsMap.entryIndex p = JsMap.entryIndex (entry p) := by obtain ⟨k, v⟩ := p; cases k <;> first | rfl | (next a => cases a <;> rfl)
theorem JsMap.indexLe_zero (p q : JsKey × α) : JsMap.indexLe p q = JsMap.indexLe (entry p) (entry q) := by simp only [TsLean.JsMap.indexLe, ← JsMap.entryIndex_zero]
theorem JsMap.insertByIndex_zero (p : JsKey × α) (es : List (JsKey × α)) : (JsMap.insertByIndex p es).map entry = JsMap.insertByIndex (entry p) (es.map entry) := by
  induction es with
  | nil => rfl
  | cons q es ih => simp only [TsLean.JsMap.insertByIndex, List.map_cons, ← JsMap.indexLe_zero]; split <;> simp [ih]
theorem JsMap.sortByIndex_zero (es : List (JsKey × α)) : (JsMap.sortByIndex es).map entry = JsMap.sortByIndex (es.map entry) := by
  induction es with
  | nil => rfl
  | cons p es ih => exact (JsMap.insertByIndex_zero p _).trans (congrArg _ ih)
theorem JsMap.ownKeyOrder_zero (es : List (JsKey × α)) : (JsMap.ownKeyOrder es).map entry = JsMap.ownKeyOrder (es.map entry) := by
  simp only [TsLean.JsMap.ownKeyOrder, List.map_append, JsMap.sortByIndex_zero, List.filter_map, Function.comp_def, ← JsMap.isIndexEntry_zero]
theorem JsSet.has_zero (s : JsSet) (k : JsKey) : JsSet.has s k = JsSet.has s k.canonical := by simp only [TsLean.JsSet.has, ← key_right]
theorem JsSet.delete_zero (s : JsSet) (k : JsKey) : JsSet.delete s k = JsSet.delete s k.canonical := by simp only [TsLean.JsSet.delete, ← key_right]
theorem JsSet.add_zero (s : JsSet) (k : JsKey) : JsSet.add s k = JsSet.add s k.canonical := by simp only [TsLean.JsSet.add, ← JsSet.has_zero, canonical_canonical]
theorem JsSet.ofValues_zero (ks : List JsKey) : JsSet.ofValues ks = JsSet.ofValues (ks.map JsKey.canonical) := by simp only [TsLean.JsSet.ofValues, List.foldl_map, ← JsSet.add_zero]
theorem JsSet.hasM_zero (s : JsSet) (k : JsKey) : (JsSet.hasM s k : JsResult ε _) = JsSet.hasM s k.canonical := by simp only [TsLean.JsSet.hasM, ← key_rightM]
theorem JsSet.deleteM_zero (s : JsSet) (k : JsKey) : (JsSet.deleteM s k : JsResult ε _) = JsSet.deleteM s k.canonical := by simp only [TsLean.JsSet.deleteM, ← key_rightM]
theorem JsSet.addM_zero (s : JsSet) (k : JsKey) : (JsSet.addM s k : JsResult ε _) = JsSet.addM s k.canonical := by simp only [TsLean.JsSet.addM, ← JsSet.hasM_zero, canonical_canonical]
theorem JsSet.ofValuesM_zero (ks : List JsKey) : (JsSet.ofValuesM ks : JsResult ε _) = JsSet.ofValuesM (ks.map JsKey.canonical) := by
  have h : ∀ (es : List JsKey) (acc : JsSet), (Array.reduceM (fun acc p => acc.addM p) acc es : JsResult ε _) = Array.reduceM (fun acc p => acc.addM p) acc (es.map JsKey.canonical) := by
    intro es; induction es with
    | nil => intro _; rfl
    | cons p es ih => intro acc; simp only [Array.reduceM, List.map_cons, ← JsSet.addM_zero, ih]
  exact h ks _

/-! ### Values of type `unknown` -/

theorem Unknown.isArray_zero (v : Unknown) : Unknown.isArray v = Unknown.isArray v.fold := by cases v <;> rfl
theorem Unknown.isNull_zero (v : Unknown) : Unknown.isNull v = Unknown.isNull v.fold := by cases v <;> rfl
theorem Unknown.isUndef_zero (v : Unknown) : Unknown.isUndef v = Unknown.isUndef v.fold := by cases v <;> rfl
theorem Unknown.typeOf_zero (v : Unknown) : Unknown.typeOf v = Unknown.typeOf v.fold := by cases v <;> rfl
theorem Unknown.typeTag_zero (v : Unknown) : Unknown.typeTag v = Unknown.typeTag v.fold := by cases v <;> rfl
theorem Unknown.asArr_zero (v : Unknown) : Unknown.asArr v = Unknown.asArr v.fold := by cases v <;> rfl
theorem Unknown.asBool_zero (v : Unknown) : Unknown.asBool v = Unknown.asBool v.fold := by cases v <;> rfl
theorem Unknown.asNull_zero (v : Unknown) : Unknown.asNull v = Unknown.asNull v.fold := by cases v <;> rfl
theorem Unknown.asObj_zero (v : Unknown) : Unknown.asObj v = Unknown.asObj v.fold := by cases v <;> rfl
theorem Unknown.asStr_zero (v : Unknown) : Unknown.asStr v = Unknown.asStr v.fold := by cases v <;> rfl
theorem Unknown.asUndef_zero (v : Unknown) : Unknown.asUndef v = Unknown.asUndef v.fold := by cases v <;> rfl
theorem Unknown.asNum_zero (v : Unknown) : (Unknown.asNum v).map JsNum.fold = Unknown.asNum v.fold := by cases v <;> rfl
theorem Unknown.getProp_zero (v : Unknown) (k : JsString) : (Unknown.getProp v k : JsResult ε _) = Unknown.getProp v.fold k := by cases v <;> rfl
theorem Unknown.hasOwn_zero (v : Unknown) (k : JsString) : (Unknown.hasOwn v k : JsResult ε _) = Unknown.hasOwn v.fold k := by cases v <;> rfl
theorem Unknown.hasProperty_zero (v : Unknown) (k : JsString) : Unknown.hasProperty v k = Unknown.hasProperty v.fold k := by cases v <;> rfl
theorem Unknown.keys_zero (v : Unknown) : (Unknown.keys v : JsResult ε _) = Unknown.keys v.fold := by cases v <;> rfl
theorem Unknown.values_zero (v : Unknown) : (Unknown.values v : JsResult ε _) = Unknown.values v.fold := by cases v <;> rfl
theorem Unknown.ownFields_zero (v : Unknown) : (Unknown.ownFields v : JsResult ε _) = Unknown.ownFields v.fold := by cases v <;> rfl
theorem Unknown.sameValueZero_zero (v w : Unknown) : Unknown.sameValueZero v w = Unknown.sameValueZero v.fold w.fold := by
  cases v <;> cases w <;> try (first | rfl | (next a => cases a <;> rfl) | (next a _ => cases a <;> rfl) | (next _ b => cases b <;> rfl))
  next a b => cases a <;> cases b <;> first | rfl | simp [Unknown.fold, JsNum.fold, Unknown.sameValueZero, eq_comm]
theorem Unknown.includes_zero (vs : List Unknown) (v : Unknown) : (Unknown.includes vs v : JsResult ε _) = Unknown.includes (vs.map Unknown.fold) v.fold := by
  simp only [Unknown.includes, List.map_map, Function.comp_def, ← Unknown.sameValueZero_zero]

/-- A literal type `0` admits -0 (`-0 === 0`). -/
theorem Json.dTag_zero : Json.dTag (.num (.int 0)) (.num .negZero) = some () := by simp [Json.dTag, Unknown.sameValueZero]

/-! ### The oracle: -0 goes to Node and comes back as -0, and has the type `0` -/

theorem TslValue.keyToValue_zero : TslValue.keyToValue (.num .negZero) = .negZero := rfl
theorem Oracle.encNum_zero : Oracle.encNum .negZero = .negZero ∧ Oracle.decNum .negZero = .ok .negZero := ⟨rfl, rfl⟩
theorem Oracle.encUnknown_zero : Oracle.encUnknown (.num .negZero) = .negZero := by simp [Oracle.encUnknown, Oracle.encNum]
theorem Oracle.decLitNum_zero : Oracle.decLitNum (.int 0) .negZero = .ok .negZero ∧ Oracle.decLitNum .negZero .negZero = .ok .negZero := ⟨rfl, rfl⟩
/-- No map and no set holds -0 (`JsKey.canonical`), and the decoder makes 0 of it. -/
theorem Oracle.keyAdmits_zero : TslValue.keyFromValue .negZero = some (.num (.int 0)) ∧ Oracle.keyAdmits .num (.num .negZero) = false := ⟨rfl, rfl⟩
theorem Oracle.checkDistinct_zero : (Oracle.checkDistinct .num [.num (.int 0), .num .negZero]).isOk = false := by decide
theorem Oracle.ownKey_zero : (Oracle.ownKey (.num .negZero)).isOk = false := rfl

/-! ### Members that the model does not define -/

theorem External.whole_zero (a : JsNum) : (External.whole a : JsResult ε _) = External.whole a.fold := by cases a <;> rfl
theorem External.key_zero (f : JsNum → JsResult ε Unit) (h : ∀ a, f a = f a.fold) (k : JsKey) : External.key f k = External.key f k.canonical := by
  cases k <;> first | rfl | (next a => cases a <;> first | rfl | exact h _)
theorem External.indices_zero (a : JsNum) (g : List (Nat × α)) (d : α) : (External.indices a g d : JsResult ε _) = External.indices a.fold g d := by cases a <;> rfl

/-! ### Every function has its theorem -/

open Lean Meta in
/-- Whether a value of type `t` is, or holds, a number that the function can read by itself. A function given as an argument, a map or
a set is not looked into: what it holds is read by a function of this list. -/
private partial def readsNumber (t : Expr) : MetaM Bool := do
  let t ← whnfR t
  if t.isForall || t.isSort then return false
  if t.isConstOf ``JsNum || t.isConstOf ``JsKey || t.isConstOf ``Unknown then return true
  unless t.getAppFn.isConstOf ``List || t.getAppFn.isConstOf ``Option || t.getAppFn.isConstOf ``Prod do return false
  t.getAppArgs.anyM readsNumber

/-- Functions that take a value of type `unknown` and look at no number: each asks for another kind of value, or moves the value. -/
private def notForNumbers : List Lean.Name := [
  ``Json.dArray, ``Json.dBool, ``Json.dField, ``Json.dNil, ``Json.dNullable, ``Json.dObject, ``Json.dOptField, ``Json.dStr,
  ``Json.dNum, ``Json.elements, ``Json.literal, ``Json.lookup, ``Json.members, ``Json.ownOrder, ``Json.setField]

open Lean Meta in
run_meta do
  let env ← getEnv
  let mut missing : Array Name := #[]
  let mut seen := 0
  for (n, c) in env.constants.toList do
    let .defnInfo d := c | continue
    unless (`TsLean).isPrefixOf n && (env.getModuleIdxFor? n).isSome do continue
    if n.isInternalDetail || isPrivateName n || isAuxRecursor env n || isNoConfusion env n || (← isInstance n) then continue
    let .str of last := n | continue
    if ["elim", "ctorElim", "ctorElimType", "ctorIdx", "noConfusionType", "decEq", "repr", "go"].contains last then continue
    if notForNumbers.contains n then continue
    let reads ← forallTelescopeReducing d.type fun xs _ => xs.anyM fun x => do readsNumber (← inferType x)
    unless reads do continue
    seen := seen + 1
    let theorem? := env.find? ((`TsLean.Tests.MinusZero ++ of.replacePrefix `TsLean .anonymous).str (last ++ "_zero"))
    unless theorem? matches some (.thmInfo _) && (theorem?.any fun t => (t.type.find? (·.isConstOf n)).isSome) do missing := missing.push n
  unless missing.isEmpty do throwError "no theorem in this file says what these functions do with -0: {missing}"
  unless seen ≥ 130 do throwError "only {seen} functions of the library were found"

end Tests.MinusZero
end TsLean
