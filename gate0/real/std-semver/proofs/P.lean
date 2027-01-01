import TsLeanProject.Semver.Shared
import TsLeanProject.Semver.Difference
import TsLeanProject.Semver.ParseRange
namespace P
open TsLean TsLeanProject.Semver
abbrev V := TsLeanProject.Shapes.Shape_build_major_minor_patch_prerelease_de89865b
theorem split {ε α β : Type} {m : JsResult ε α} {f : α → JsResult ε β} {b : β} (h : (m >>= f) = pure b) : ∃ a, m = pure a ∧ f a = pure b := by
  rcases m with _ | (e | a)
  · cases h
  · cases h
  · exact ⟨a, rfl, h⟩
theorem value {ε α : Type} {a b : α} (h : (pure a : JsResult ε α) = pure b) : a = b := by injection h with h; injection h
theorem compareNumber_int (a b : Int) : Shared.compareNumber (.int a) (.int b) = pure (.int (if a = b then 0 else if a < b then -1 else 1)) := by
  by_cases h : a = b
  · subst h; simp [Shared.compareNumber, JsNum.isNaN, JsNum.strictEq]
  · by_cases l : a < b <;> simp [Shared.compareNumber, JsNum.isNaN, JsNum.strictEq, JsNum.lt, h, l] <;> rfl
/-- a fraction beside a whole number stops, so `NaN` is the only other answer that is known: it throws -/
theorem compareNumber_nan (a : JsNum) : ∃ e, Shared.compareNumber .nan a = throwJs e := ⟨_, rfl⟩
theorem checkIdentifier_val (a b : List Shared.Sum_StringOrNumber) :
    Shared.checkIdentifier (ε := Empty) (some a) (some b) = pure (.int (if a ≠ [] ∧ b = [] then -1 else if a = [] ∧ b ≠ [] then 1 else 0)) := by
  cases a <;> cases b <;> rfl
theorem compareIdentifier_empty : Shared.compareIdentifier (ε := Empty) none none = pure (.int 0) := by 
  unfold Shared.compareIdentifier
  refine (congrArg (fun m => m >>= _) (show _ = pure (JsNum.int 0) from rfl)).trans ?_
  rw [pure_bind]; dsimp only; rw [pure_bind, Loop.run_unfold]; rfl
theorem isValidNumber_int (i : Int) : Shared.isValidNumber (ε := Empty) (.num (.int i)) = pure (decide (0 ≤ i ∧ i ≤ 9007199254740991)) := by
  show (do let a ← (JsNum.le (.int 0) (.int i) : JsResult Empty Bool); if a then JsNum.le (.int i) (.int 9007199254740991) else pure false) = _
  show (if decide (0 ≤ i) then (pure (decide (i ≤ 9007199254740991)) : JsResult Empty Bool) else pure false) = _
  by_cases h : 0 ≤ i <;> simp [h]
theorem isValidNumber_text (s : JsString) : Shared.isValidNumber (ε := Empty) (.str s) = pure false := by rfl
theorem isValidString_num (n : JsNum) : Shared.isValidString (ε := Empty) (.num n) = pure false := by rfl
theorem isValidString_empty : Shared.isValidString (ε := Empty) (.str (.ofUtf16 "")) = pure false := by rfl
/-- what it returns is a valid number -/
theorem parseNumber_valid (s e : JsString) (n : JsNum) (h : Shared.parseNumber s e = pure n) : (Shared.isValidNumber (.num n) : JsResult TslValue Bool) = pure true := by
  obtain ⟨a, _, h⟩ := split h
  obtain ⟨b, hb, h⟩ := split h
  cases b with
  | false => cases h
  | true => cases value h; exact hb
theorem difference_major (v w : V) (a b : Int) (hv : v.major = .int a) (hw : w.major = .int b) (h : a ≠ b) (p : v.prerelease = none) (q : w.prerelease = none) :
    Difference.difference (ε := Empty) v w = pure (some (.ofUtf16 "major")) := by
  simp [Difference.difference, hv, hw, p, q, JsNum.strictEq, h, Logic.nullish]
theorem wildcard_major (c : Shared.Record_RecordBuildMajorMinorOperatorPatchPrereleaseᵤ002Dc4f471195848) (i : Int) (h : c.major = .int i) : Shared.isWildcardComparator (ε := Empty) c = pure false := by
  simp [Shared.isWildcardComparator, h, JsNum.isNaN]
theorem wildcard_none : ParseRange.isWildcard (ε := Empty) none = pure true := by rfl
end P
