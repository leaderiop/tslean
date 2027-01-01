import TsLeanProject.Src.Utils
import TsLeanProject.Src.Validate
namespace P
open TsLean TsLeanProject.Src
/-- exactly the three texts -/
theorem isWildcard_iff (s : JsString) : Utils.isWildcard (ε := Empty) s = pure true ↔ s = .ofUtf16 "*" ∨ s = .ofUtf16 "x" ∨ s = .ofUtf16 "X" := by
  simp [Utils.isWildcard, pure, ExceptT.pure, ExceptT.mk, or_assoc]
/-- a text that is kept is kept whole -/
theorem tryParse_text (v w : JsString) (h : Utils.tryParse (ε := Empty) v = pure (.string w)) : w = v := by
  unfold Utils.tryParse at h
  cases hp : (JsNum.parseInt v (some (.int 10)) : JsResult Empty JsNum) using JsResult.casesOn' <;> simp_all
/-- what it returns is the match without its first part -/
theorem validateAndParse_tail (v : JsString) (l : List (Option JsString)) (h : Utils.validateAndParse v = pure l) :
    ∃ m, (JsString.matchRegExp v Utils.semver : JsResult TslValue _) = pure (some m) ∧ l = m.tail := by
  sorry
theorem validate_semver (v : JsString) (h : Validate.validate (ε := Empty) v = pure true) : RegExp.test Utils.semver v = (pure true : JsResult Empty Bool) := by
  sorry
/-- six texts -/
theorem strict_six : [("1.2.3" : String), "0.0.0-a.1+b", "01.2.3", "1.2", "", "1.2.3-01"].map (fun s => Validate.validateStrict (ε := Empty) (.ofUtf16 s)) = [pure true, pure true, pure false, pure false, pure false, pure false] := by decide +kernel
end P
