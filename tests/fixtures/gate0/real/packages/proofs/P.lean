import TsLeanProject
namespace P
open TsLean TsLeanProject
abbrev J := JsResult Empty
theorem split {ε α β : Type} {m : JsResult ε α} {f : α → JsResult ε β} {b : β} (h : (m >>= f) = pure b) : ∃ a, m = pure a ∧ f a = pure b := by
  rcases m with _ | (e | a)
  · cases h
  · cases h
  · exact ⟨a, rfl, h⟩
theorem value {ε α : Type} {a b : α} (h : (pure a : JsResult ε α) = pure b) : a = b := by injection h with h; injection h

theorem trunc_int {ε : Type} (i : Int) : (TsLean.Math.trunc (.int i) : JsResult ε JsNum) = pure (.int i) := rfl
theorem floor_int {ε : Type} (i : Int) : (TsLean.Math.floor (.int i) : JsResult ε JsNum) = pure (.int i) := rfl
theorem signed_zero {ε : Type} (b : Bool) (i : Int) : (JsNum.strictEq (JsNum.signed b i) (.int 0) : JsResult ε Bool) = pure (decide (i = 0)) := by
  unfold JsNum.signed; split
  · next h => simp [JsNum.strictEq, h.1]
  · simp [JsNum.strictEq]

/-! numbers: @std/math, es-toolkit, date-fns -/
theorem clamp_int (a lo hi : Int) (h : lo ≤ hi) : Std.Math.Clamp.clamp (.int a) (.int lo) (.int hi) = pure (.int (min (max a lo) hi)) := by
  have n : ¬ hi < lo := by omega
  simp only [Std.Math.Clamp.clamp, JsNum.gt, JsNum.lt, n, decide_false, pure_bind, Bool.false_eq_true, ite_false, TsLean.Math.max, TsLean.Math.min, JsNum.max, JsNum.min, JsNum.hasNan, JsNum.hasFrac, List.foldl, JsNum.maxStep, JsNum.minStep]
  rfl
theorem clamp_wrong (n : JsNum) (lo hi : Int) (h : hi < lo) : ∃ e, Std.Math.Clamp.clamp n (.int lo) (.int hi) = throwJs e := by
  exact ⟨_, by simp only [Std.Math.Clamp.clamp, JsNum.gt, JsNum.lt, h, decide_true, pure_bind, ite_true]; rfl⟩
/-- the sign of the result is the one of the modulus, `-0` for a whole multiple of a negative one -/
theorem modulo_int (a m : Int) (h : m ≠ 0) (p : JsNum.safeInt m) (q : JsNum.safeInt a) :
    Std.Math.Modulo.modulo (ε := Empty) (.int a) (.int m) = pure (if Int.fmod a m = 0 ∧ m < 0 then .negZero else .int (Int.fmod a m)) := by
  have t := @Int.fmod_eq_tmod a m
  have b : (Int.tmod a m).natAbs < m.natAbs := by rw [Int.natAbs_tmod]; exact Nat.mod_lt _ (by omega)
  have n1 : 0 ≤ a → 0 ≤ Int.tmod a m := fun g => Int.tmod_nonneg m g
  have n2 : a ≤ 0 → Int.tmod a m ≤ 0 := fun g => by have := Int.tmod_nonneg m (show 0 ≤ -a by omega); rw [Int.neg_tmod] at this; omega
  have d : m ∣ a ↔ Int.tmod a m = 0 := Int.dvd_iff_tmod_eq_zero
  simp only [Std.Math.Modulo.modulo, JsNum.mod, h, ite_false, pure_bind, signed_zero]
  by_cases z : Int.tmod a m = 0
  · have f : Int.fmod a m = 0 := by rw [t, ite_eq_left (d.mpr z), z]; rfl
    by_cases g : m < 0 <;> simp [z, f, g, JsNum.lt, JsNum.neg, JsNum.flip]
  · have nd : ¬ m ∣ a := fun g => z (d.mp g)
    rw [ite_eq_right nd] at t
    have sf : JsNum.safeInt (Int.tmod a m) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
    by_cases g : m < 0
    · by_cases u : Int.tmod a m < 0
      · have e : Int.fmod a m = Int.tmod a m := by omega
        simp [z, g, u, e, JsNum.lt, JsNum.signed_ne]
      · have e : Int.fmod a m = Int.tmod a m + m := by omega
        have w : ¬ (Int.tmod a m + m = 0) := by omega
        have y : JsNum.safeInt (Int.tmod a m + m) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
        simp [z, g, u, e, w, JsNum.lt, JsNum.signed_ne, JsNum.add_int_safe sf p y]
    · by_cases u : Int.tmod a m < 0
      · have e : Int.fmod a m = Int.tmod a m + m := by omega
        have y : JsNum.safeInt (Int.tmod a m + m) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
        simp [z, g, u, e, JsNum.lt, JsNum.signed_ne, JsNum.add_int_safe sf p y]
      · have e : Int.fmod a m = Int.tmod a m := by omega
        simp [z, g, u, e, JsNum.lt, JsNum.signed_ne]
theorem lerp_ends (a b : Int) (p : JsNum.safeInt a) (q : JsNum.safeInt b) (r : JsNum.safeInt (b - a)) :
    EsToolkit.Math.Lerp.lerp (ε := Empty) (.int a) (.int b) (.int 1) = pure (.int b) ∧ (b ≥ a → EsToolkit.Math.Lerp.lerp (ε := Empty) (.int a) (.int b) (.int 0) = pure (.int a)) := by
  constructor
  · rfl
  · intro h
    have z : JsNum.safeInt 0 := by decide
    simp [EsToolkit.Math.Lerp.lerp, JsNum.strictEq, JsNum.sub_int_safe q p r, JsNum.mul_int_safe r z (by simpa using z) (Or.inr ⟨by omega, by omega⟩), JsNum.add_int_safe p z (by simpa using p)]
theorem inverseLerp_ends (a b : Int) (n : a ≠ b) (p : JsNum.safeInt a) (q : JsNum.safeInt b) (r : JsNum.safeInt (b - a)) :
    EsToolkit.Math.InverseLerp.inverseLerp (ε := Empty) (.int a) (.int b) (.int b) = pure (.int 1) := by
  simp [EsToolkit.Math.InverseLerp.inverseLerp, JsNum.strictEq, n, JsNum.sub_int_safe q p r, JsNum.div_int_exact r r (by omega) (Int.dvd_refl _) (Or.inl (by omega)), Int.tdiv_self (show b - a ≠ 0 by omega)]
theorem inverseLerp_point (a : JsNum) (i : Int) : EsToolkit.Math.InverseLerp.inverseLerp (ε := Empty) (.int i) (.int i) a = pure (.int 0) := by
  simp [EsToolkit.Math.InverseLerp.inverseLerp, JsNum.strictEq]
theorem daysToWeeks_mul (k : Int) (p : JsNum.safeInt (k * 7)) : DateFns.DaysToWeeks.Index.daysToWeeks (ε := Empty) (.int (k * 7)) = pure (.int k) := by
  have q : JsNum.safeInt 7 := by decide
  by_cases h : k = 0
  · subst h; rfl
  · have e : Int.tdiv (k * 7) 7 = k := Int.mul_tdiv_cancel k (by decide)
    simp [DateFns.DaysToWeeks.Index.daysToWeeks, DateFns.Constants.Index.daysInWeek, JsNum.div_int_exact p q (by decide) (Int.dvd_mul_left k 7) (Or.inr (by decide)), e, trunc_int, JsNum.strictEq, h]
theorem weeksToDays_neg_zero : DateFns.WeeksToDays.Index.weeksToDays (ε := Empty) .negZero = pure .negZero := by rfl
theorem weeks_there_and_back (k : Int) (p : JsNum.safeInt (k * 7)) :
    (DateFns.WeeksToDays.Index.weeksToDays (ε := Empty) (.int k) >>= DateFns.DaysToWeeks.Index.daysToWeeks) = pure (.int k) := by
  have q : JsNum.safeInt 7 := by decide
  have r : JsNum.safeInt k := by simp only [JsNum.safeInt, JsNum.MAX_SAFE] at *; omega
  have e : DateFns.WeeksToDays.Index.weeksToDays (ε := Empty) (.int k) = pure (.int (k * 7)) ∨ k = 0 := by
    by_cases h : k = 0
    · exact Or.inr h
    · left; simp [DateFns.WeeksToDays.Index.weeksToDays, DateFns.Constants.Index.daysInWeek, JsNum.mul_int_safe r q p (Or.inl (by omega)), trunc_int]
  rcases e with e | e
  · rw [e, pure_bind, daysToWeeks_mul k p]
  · subst e; rfl

/-! dates -/
section
variable [JsDate.Zone]
theorem leap (y : Int) : Std.Datetime.IsLeap.isLeap (ε := Empty) (.number (.int y)) = pure (decide ((4 ∣ y ∧ ¬ 100 ∣ y) ∨ 400 ∣ y)) := by
  have e : ∀ m : Int, (Int.tmod y m = 0) = (m ∣ y) := fun m => propext Int.dvd_iff_tmod_eq_zero.symm
  show Std.Datetime.IsLeap.isYearNumberALeapYear (ε := Empty) (.int y) = _
  by_cases a : (4 : Int) ∣ y <;> by_cases b : (100 : Int) ∣ y <;> by_cases c : (400 : Int) ∣ y <;>
    simp [Std.Datetime.IsLeap.isYearNumberALeapYear, JsNum.mod, signed_zero, e, a, b, c]
theorem sub_self_int {ε : Type} (i : Int) (r : JsNum) (h : (JsNum.sub (.int i) (.int i) : JsResult ε JsNum) = pure r) : r = .int 0 := by
  by_cases s : JsNum.safeInt i
  · rw [JsNum.sub_int_safe s s (by simp [JsNum.safeInt, JsNum.MAX_SAFE])] at h; have := value h; simp at this; exact this.symm
  · rw [JsNum.sub_int_unsafe (by simp [s])] at h; cases h
/-- what is given for twice the same date, in every time zone -/
theorem months_self (d : JsDate.Cell) (t : Int) (r : JsNum) (h : d.tv = .int t) (g : Std.Datetime.Difference.calculateMonthsDifference (ε := Empty) d d = pure r) : r = .int 0 := by
  simp only [Std.Datetime.Difference.calculateMonthsDifference, JsDate.getFullYear, JsDate.getMonth, JsDate.getDate, JsDate.localField, h, JsNum.lt, Int.lt_irrefl, decide_false] at g
  obtain ⟨a, ha, g⟩ := split g; cases sub_self_int _ _ ha
  obtain ⟨b, hb, g⟩ := split g; cases value hb
  obtain ⟨c, hc, g⟩ := split g; cases sub_self_int _ _ hc
  exact (value g).symm
end

/-! texts -/
def ans {ε α : Type} (r : JsResult ε α) : Option α := match r.run with | some (.ok v) => some v | _ => none
theorem truncate_keeps (s : JsString) (n : Int) (o) (p : 0 < n) (h : JsNum.le (JsString.length s) (.int n) = (pure true : JsResult TslValue Bool)) : Std.Text.Truncate.truncate s (.int n) o = pure s := by
  have n0 : ¬ n < 0 := by omega
  have n1 : ¬ n = 0 := by omega
  simp [Std.Text.Truncate.truncate, JsNum.isInteger, JsNum.lt, JsNum.strictEq, n0, n1, h]
theorem truncate_nothing (s : JsString) (o) : Std.Text.Truncate.truncate s (.int 0) o = pure (.ofUtf16 "") := by rfl
theorem truncate_negative (s r : JsString) (n : Int) (o) (h : n < 0) : Std.Text.Truncate.truncate s (.int n) o ≠ pure r := by
  intro g
  simp only [Std.Text.Truncate.truncate, JsNum.isInteger, Bool.not_true, Bool.false_eq_true, ite_false, JsNum.lt, h, decide_true, pure_bind, ite_true] at g
  obtain ⟨_, _, g⟩ := split g
  cases g
theorem escapeChar_length (c : JsString) : Std.Html.UnstableEscapeCss.escapeChar (ε := Empty) c = pure (.append (.ofUtf16 "\\") c) := by rfl

/-! parsers -/
/-- with white space behind it the text comes back as it is -/
theorem funescape_space (a e w r : JsString) (h : e ≠ .ofUtf16 "") (g : CssWhat.Parse.funescape a e (some w) = pure r) : r = e := by
  simp [CssWhat.Parse.funescape, h] at g
  obtain ⟨_, _, g⟩ := split g
  exact (value g).symm
theorem funescape_empty (a : JsString) (w) : CssWhat.Parse.funescape a (.ofUtf16 "") w = pure (.ofUtf16 "�") := by rfl
theorem negate_turns (a b : JsString) (h : JsNum.gt (JsString.length b) (JsString.length a) = (pure true : J Bool)) : PathToRegexp.Index.negate (ε := Empty) a b = PathToRegexp.Index.negate b a := by
  rw [PathToRegexp.Index.negate]; simp [h]
theorem quoted : ["", "a", "a\"b", "\\", "\"\\\""].map (fun s => ans (PathToRegexp.Index.quoteName (ε := Empty) (.ofString s))) = ["\"\"", "\"a\"", "\"a\\\"b\"", "\"\\\\\"", "\"\\\"\\\\\\\"\""].map (fun s => some (.ofString s)) := by decide +kernel
theorem escaped : ["/a.b", "", "(x|y)*", "é$"].map (fun s => ans (PathToRegexp.Index.escape (ε := Empty) (.ofString s))) = ["\\/a\\.b", "", "\\(x\\|y\\)\\*", "é\\$"].map (fun s => some (.ofString s)) := by decide +kernel

/-! records and lists -/
theorem axis_twice (a : JsString) (h : a = .ofUtf16 "x" ∨ a = .ofUtf16 "y") : (FloatingUi.Index.getOppositeAxis (ε := Empty) a >>= FloatingUi.Index.getOppositeAxis) = pure a := by
  rcases h with h | h <;> subst h <;> rfl
theorem rect_edges (x y w h : Int) (a : JsNum.safeInt x) (b : JsNum.safeInt y) (c : JsNum.safeInt w) (d : JsNum.safeInt h) (e : JsNum.safeInt (x + w)) (f : JsNum.safeInt (y + h)) :
    FloatingUi.Index.rectToClientRect (ε := Empty) { x := .int x, y := .int y, width := .int w, height := .int h }
      = pure { bottom := .int (y + h), height := .int h, left := .int x, right := .int (x + w), top := .int y, width := .int w, x := .int x, y := .int y } := by
  simp [FloatingUi.Index.rectToClientRect, JsNum.add_int_safe a c e, JsNum.add_int_safe b d f]
/-- both children of a place in the heap have it as their parent -/
theorem parent_of_children (i : Int) (p : 0 ≤ i) (q : i < 4503599627370490) :
    Std.DataStructures.BinaryHeap.getParentIndex (ε := Empty) (.int (2 * i + 1)) = pure (.int i) := by
  have a : JsNum.safeInt (2 * i + 1) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
  have b : JsNum.safeInt (2 * i + 1 + 1) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
  have c : JsNum.safeInt (i + 1) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
  have d : JsNum.safeInt (i + 1 - 1) := by simp only [JsNum.safeInt, JsNum.MAX_SAFE]; omega
  have e : Int.tdiv (2 * i + 1 + 1) 2 = i + 1 := by rw [show 2 * i + 1 + 1 = (i + 1) * 2 by omega]; exact Int.mul_tdiv_cancel _ (by decide)
  have o : JsNum.safeInt 1 := by decide
  have t : JsNum.safeInt 2 := by decide
  simp only [Std.DataStructures.BinaryHeap.getParentIndex, JsNum.add_int_safe a o b, pure_bind, JsNum.div_int_exact b t (by decide) (by omega) (Or.inr (by decide)), e, floor_int]
  simp [JsNum.sub_int_safe c o d]
theorem priority_nan : ∃ e, Std.DataStructures.UnstableIndexedHeap.checkPriority (.num .nan) = throwJs e := ⟨_, rfl⟩
theorem priority_int (i : Int) : Std.DataStructures.UnstableIndexedHeap.checkPriority (.num (.int i)) = pure () := by rfl
end P
