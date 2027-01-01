import TsLeanProject.Index
namespace P
open TsLean TsLeanProject.Index
/-- a zone 5 h 41 min 16 s before UTC, as Kathmandu before 1920 -/
instance kathmandu : JsDate.Zone := JsDate.Zone.ofOff (fun _ => 20476000) (fun _ => by decide)
/-- FALSE in Node: V8 answers -341, a whole number. -/
theorem not_whole : whole (ε := Empty) (.int (-5000000000000)) = pure false := by rfl
theorem not_int (b : Bool) (n : Nat) (hn : n < 2 ^ 53) (h : ¬ 60000 ∣ n) : JsNum.isInteger (JsNum.ofRatio b n 60000) = false := by
  obtain ⟨f, hf⟩ := JsNum.ofRatio_frac b n 60000 hn (by decide) (by decide) h
  rw [hf]; rfl
/-- In every time zone and at every instant. FALSE in Node: with TZ=Asia/Kathmandu and -5e12 it answers false. -/
theorem seconds_stay [JsDate.Zone] (i : Int) : secondsStay (ε := Empty) (.int i) = pure true := by
  unfold secondsStay
  simp only [JsDate.ofTime, JsDate.clipNum, pure_bind, bind_pure]
  by_cases hv : i < -JsDate.maxTimeValue ∨ JsDate.maxTimeValue < i
  · have : JsDate.cellOfInt i = JsDate.nanCell := by
      unfold JsDate.cellOfInt JsDate.nanCell; congr 1; simp [JsDate.timeClip, hv]
    rw [this]; rfl
  · have tv : (JsDate.cellOfInt i).tv = .int i := by simp [JsDate.cellOfInt, JsDate.timeClip, hv]
    have b := JsDate.Zone.off_bound i
    by_cases hd : (i - JsDate.localTime i) % JsDate.msPerMinute = 0
    · have e : JsDate.secFromTime (JsDate.localTime i) = JsDate.secFromTime i := by
        simp only [JsDate.secFromTime, JsDate.localTime, JsDate.msPerMinute, JsDate.msPerSecond] at *
        rw [Int.fdiv_eq_ediv_of_nonneg _ (by decide), Int.fdiv_eq_ediv_of_nonneg _ (by decide), Int.fmod_eq_emod_of_nonneg _ (by decide), Int.fmod_eq_emod_of_nonneg _ (by decide)]
        omega
      have s1 : JsDate.getSeconds (JsDate.cellOfInt i) = .int (JsDate.secFromTime i) := by simp [JsDate.getSeconds, JsDate.localField, tv, e]
      have s2 : JsDate.getUTCSeconds (JsDate.cellOfInt i) = .int (JsDate.secFromTime i) := by simp [JsDate.getUTCSeconds, JsDate.utcField, tv]
      have o : JsNum.isInteger (JsDate.getTimezoneOffset (JsDate.cellOfInt i)) = true := by simp [JsDate.getTimezoneOffset, tv, hd, JsNum.isInteger]
      rw [s1, s2, o]; simp [JsNum.strictEq]
    · have o : JsNum.isInteger (JsDate.getTimezoneOffset (JsDate.cellOfInt i)) = false := by
        simp only [JsDate.getTimezoneOffset, tv, hd, if_false]
        apply not_int
        · simp only [JsDate.localTime, JsDate.msPerDay] at *; omega
        · simp only [JsDate.localTime, JsDate.msPerMinute] at *; omega
      rw [o]; rfl
end P
