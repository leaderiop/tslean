import TsLeanProject.Src.Utils
import TsLeanProject.Src.Validate
namespace P
open TsLean TsLeanProject.Src
/-- a result that is a value comes from a first step that is a value -/
theorem split {ε α β : Type} {m : JsResult ε α} {f : α → JsResult ε β} {b : β} (h : (m >>= f) = pure b) : ∃ a, m = pure a ∧ f a = pure b := by
  rcases m with _ | (e | a)
  · cases h
  · cases h
  · exact ⟨a, rfl, h⟩
theorem value {ε α : Type} {a b : α} (h : (pure a : JsResult ε α) = pure b) : a = b := by injection h with h; injection h
/-- exactly the three texts -/
theorem isWildcard_iff (s : JsString) : Utils.isWildcard (ε := Empty) s = pure true ↔ s = .ofUtf16 "*" ∨ s = .ofUtf16 "x" ∨ s = .ofUtf16 "X" := by
  constructor
  · intro h; have := value h; simpa [or_assoc] using this
  · intro h; unfold Utils.isWildcard; congr 1; simpa [or_assoc] using h
/-- a text that is kept is kept whole -/
theorem tryParse_text (v w : JsString) (h : Utils.tryParse (ε := Empty) v = pure (.string w)) : w = v := by
  obtain ⟨n, _, h⟩ := split h
  have := value h
  split at this <;> cases this; rfl
/-- what it returns is the match without its first part -/
theorem validateAndParse_tail (v : JsString) (l : List (Option JsString)) (h : Utils.validateAndParse v = pure l) :
    ∃ m, (JsString.matchRegExp v Utils.semver : JsResult TslValue _) = pure (some m) ∧ l = m.tail := by
  unfold Utils.validateAndParse at h
  simp only [Bool.not_true, Bool.false_eq_true, if_false, pure_bind] at h
  obtain ⟨m, hm, h⟩ := split h
  cases m with
  | none => cases h
  | some m => exact ⟨m, hm, (value h).symm⟩
/-- what is valid matches the pattern of the package -/
theorem validate_semver (v : JsString) (h : Validate.validate (ε := Empty) v = pure true) : (RegExp.test Utils.semver v : JsResult Empty Bool) = pure true := by
  obtain ⟨a, _, h⟩ := split h
  cases a with
  | false => cases h
  | true => obtain ⟨b, hb, h⟩ := split h; cases value hb; obtain ⟨c, hc, h⟩ := split h; obtain ⟨d, hd, h⟩ := split h; cases value hd; cases value h; exact hc
def ans {ε α : Type} (r : JsResult ε α) : Option α := match r.run with | some (.ok v) => some v | _ => none
/-- six texts -/
theorem strict_six : ["1.2.3", "0.0.0-a.1+b", "01.2.3", "1.2", "", "1.2.3-01"].map (fun s => ans (Validate.validateStrict (ε := Empty) (.ofString s))) = [some true, some true, some false, some false, some false, some false] := by decide +kernel
end P
