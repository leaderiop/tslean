import TsLeanProject.Src.DiffRound
import TsLeanProject.Src.DiffMilliseconds
import TsLeanProject.Src.DiffSeconds
import TsLeanProject.Src.IsEqual
import TsLeanProject.Src.IsBefore
import TsLeanProject.Src.IsAfter
import TsLeanProject.Src.SameYear
import TsLeanProject.Src.Common
namespace P
open TsLean TsLeanProject TsLeanProject.Src
variable [JsDate.Zone]
abbrev D := Shapes.Sum_string_object_c099aa61
/-- a real time of a `Date` -/
def At (d : JsDate.Cell) (t : Int) : Prop := d.tv = .int t
theorem date_copy (c : JsDate.Clock) (d : JsDate.Cell) : Date.date c (.val (.object d)) = pure (JsDate.copy d) := by rfl
theorem diffRound_int (i : Int) : DiffRound.diffRound (ε := Empty) (.int i) none = pure (.int i) := by
  show (pure (if decide (i = 0) then JsNum.int 0 else JsNum.int i) : JsResult Empty JsNum) = _
  by_cases h : i = 0 <;> simp [h]
theorem isEqual_dates (c : JsDate.Clock) (a b : JsDate.Cell) (s t : Int) (h : a.tv = .int s) (k : b.tv = .int t) : IsEqual.isEqual c (some (.object a)) (.val (.object b)) = pure (decide (s = t)) := by
  show JsNum.strictEq a.tv b.tv = _; rw [h, k]; rfl
theorem isBefore_dates (c : JsDate.Clock) (a b : JsDate.Cell) (s t : Int) (h : a.tv = .int s) (k : b.tv = .int t) : IsBefore.isBefore c (some (.object a)) (.val (.object b)) = pure (decide (s < t)) := by
  show JsNum.lt a.tv b.tv = _; rw [h, k]; rfl
theorem isAfter_dates (c : JsDate.Clock) (a b : JsDate.Cell) (s t : Int) (h : a.tv = .int s) (k : b.tv = .int t) : IsAfter.isAfter c (some (.object a)) (.val (.object b)) = pure (decide (t < s)) := by
  show JsNum.gt a.tv b.tv = _; rw [h, k]; rfl
theorem diffMilliseconds_dates (c : JsDate.Clock) (a b : JsDate.Cell) (s t : Int) (h : a.tv = .int s) (k : b.tv = .int t) (r : JsNum.safeInt (s - t)) (p : JsNum.safeInt s) (q : JsNum.safeInt t) :
    DiffMilliseconds.diffMilliseconds c (some (.object a)) (.val (.object b)) = pure (.int (s - t)) := by
  show JsNum.sub a.tv b.tv = _; rw [h, k]; exact JsNum.sub_int_safe p q r
/-- in every time zone -/
theorem sameYear_self (c : JsDate.Clock) (a : JsDate.Cell) (t : Int) (h : a.tv = .int t) : SameYear.sameYear c (some (.object a)) (.val (.object a)) = pure true := by
  show JsNum.strictEq (JsDate.getFullYear a) (JsDate.getFullYear a) = _
  simp [JsDate.getFullYear, JsDate.localField, h, JsNum.strictEq]
def ans {ε α : Type} (r : JsResult ε α) : Option α := match r.run with | some (.ok v) => some v | _ => none
theorem offsetLength : ["+05:30", "-0530", "+05:30:10", "+053010"].map (fun s => ans (Common.fixedLengthByOffset (.ofString s))) = [some (.int 6), some (.int 5), some (.int 9), some (.int 8)] := by decide +kernel
end P
