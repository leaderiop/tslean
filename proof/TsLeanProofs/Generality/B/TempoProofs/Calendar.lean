import TsLean

/-!
# The Gregorian calendar of `TsLean.JsDate` (T-P6-03b)

Facts about the model's date arithmetic (`lean/TsLean/Lib/Date.lean`, ECMA-262 §21.4.1) that the proofs about
@formkit/tempo need, with no zone and no translated code:

* `yearOfDay_spec`: the era formula of `yearOfDay` gives the year whose days contain the day number;
* `fields_of_day`, `day_eq_fields`: year, month and day of the month are the calendar date of the day, and conversely;
* `makeDay_ok`, `makeDay_inv`: `MakeDay` in terms of `dateDay`, the day number of a date.

`Leap` and `monthLength` state the calendar as people do (every fourth year, not every hundredth, but every four
hundredth; 28 to 31 days), not with the model's tables, so the properties do not restate the implementation.
-/

namespace TempoProofs

open TsLean TsLean.JsDate

theorem fdiv_lit (a : Int) (b : Int) (h : 0 ≤ b) : Int.fdiv a b = a / b := Int.fdiv_eq_ediv_of_nonneg a h
theorem fmod_lit (a : Int) (b : Int) (h : 0 ≤ b) : Int.fmod a b = a % b := Int.fmod_eq_emod_of_nonneg a h

theorem dayFromYear_eq (y : Int) :
    dayFromYear y = 365 * (y - 1970) + (y - 1969) / 4 - (y - 1901) / 100 + (y - 1601) / 400 := by
  simp only [dayFromYear, fdiv_lit _ 4 (by decide), fdiv_lit _ 100 (by decide), fdiv_lit _ 400 (by decide)]

theorem daysInYear_eq (y : Int) :
    daysInYear y = if (y % 4 = 0 ∧ y % 100 ≠ 0) ∨ y % 400 = 0 then 366 else 365 := by
  simp only [daysInYear, fmod_lit _ 4 (by decide), fmod_lit _ 100 (by decide), fmod_lit _ 400 (by decide)]
  split <;> split <;> (try split) <;> (try split) <;> omega

theorem dayFromYear_succ (y : Int) : dayFromYear (y + 1) = dayFromYear y + daysInYear y := by
  rw [dayFromYear_eq, dayFromYear_eq, daysInYear_eq]
  split <;> omega

theorem dayFromYear_mono {y y' : Int} (h : y < y') : dayFromYear (y + 1) ≤ dayFromYear y' := by
  rw [dayFromYear_eq, dayFromYear_eq]; omega

theorem year_unique {d y y' : Int} (h1 : dayFromYear y ≤ d) (h2 : d < dayFromYear (y + 1))
    (h3 : dayFromYear y' ≤ d) (h4 : d < dayFromYear (y' + 1)) : y = y' := by
  rcases Int.lt_trichotomy y y' with h | h | h
  · have := dayFromYear_mono h; omega
  · exact h
  · have := dayFromYear_mono h; omega

/-- The digits of a day of the 400-year era: centuries `a`, leap cycles `c`, years `e` and the day `r` of the
March-based year. -/
theorem era_digits (n : Int) (h0 : 0 ≤ n) (h1 : n < 146097) :
    ∃ a c e r : Int, n = 36524 * a + 1461 * c + 365 * e + r ∧ 0 ≤ a ∧ a ≤ 3 ∧ 0 ≤ c ∧ c ≤ 24 ∧ 0 ≤ e ∧ e ≤ 3 ∧
      0 ≤ r ∧ r ≤ 365 ∧ (r = 365 → e = 3 ∧ (c < 24 ∨ a = 3)) := by
  obtain ⟨a, ha⟩ : ∃ a, a = if n = 146096 then 3 else n / 36524 := ⟨_, rfl⟩
  have ha' : 0 ≤ a ∧ a ≤ 3 ∧ 0 ≤ n - 36524 * a ∧ (n - 36524 * a ≤ 36523 ∨ (a = 3 ∧ n - 36524 * a = 36524)) := by
    split at ha <;> omega
  obtain ⟨m, hm⟩ : ∃ m, m = n - 36524 * a := ⟨_, rfl⟩
  rw [← hm] at ha'
  obtain ⟨c, hc⟩ : ∃ c, c = m / 1461 := ⟨_, rfl⟩
  obtain ⟨q, hq⟩ : ∃ q, q = m - 1461 * c := ⟨_, rfl⟩
  have hc' : 0 ≤ c ∧ c ≤ 24 ∧ 0 ≤ q ∧ q ≤ 1460 := by omega
  obtain ⟨e, he⟩ : ∃ e, e = if q = 1460 then 3 else q / 365 := ⟨_, rfl⟩
  have he' : 0 ≤ e ∧ e ≤ 3 ∧ 0 ≤ q - 365 * e ∧ q - 365 * e ≤ 365 ∧ (q - 365 * e = 365 → e = 3) := by
    split at he <;> omega
  exact ⟨a, c, e, q - 365 * e, by omega, by omega, by omega, by omega, by omega, by omega, by omega, by omega,
    by omega, fun h => ⟨he'.2.2.2.2 h, by omega⟩⟩

/-- The year-of-era formula of `yearOfDay` on the digits of `era_digits`: the year `100 a + 4 c + e`, and `r` is left. -/
theorem era_year (a c e r : Int) (ha0 : 0 ≤ a) (ha3 : a ≤ 3) (hc0 : 0 ≤ c) (hc24 : c ≤ 24) (he0 : 0 ≤ e) (he3 : e ≤ 3)
    (hr0 : 0 ≤ r) (hr365 : r ≤ 365) (hr : r = 365 → e = 3 ∧ (c < 24 ∨ a = 3)) (n : Int)
    (hn : n = 36524 * a + 1461 * c + 365 * e + r) :
    (n - n / 1460 + n / 36524 - n / 146096) / 365 = 100 * a + 4 * c + e := by
  obtain ⟨s, hs⟩ : ∃ s, s = 1461 * c + 365 * e + r := ⟨_, rfl⟩
  have hs' : 0 ≤ s ∧ s ≤ 36524 ∧ (s = 36524 → a = 3) := by omega
  have q2 : n / 36524 - n / 146096 = a := by
    have hn' : n = 36524 * a + s := by omega
    clear hr hs hn
    have : a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by omega
    rcases this with rfl | rfl | rfl | rfl <;> omega
  have q1 : ∃ δ, n / 1460 = 25 * a + c + δ ∧ 0 ≤ r - δ ∧ r - δ < 365 := by
    obtain ⟨w, hw⟩ : ∃ w, w = 24 * a + c + 365 * e + r := ⟨_, rfl⟩
    have hn' : n = 1460 * (25 * a + c) + w := by omega
    have hw' : 0 ≤ w ∧ w < 2920 := by omega
    by_cases h : w < 1460
    · exact ⟨0, by clear hn hs q2; omega, by omega, by clear hn hs q2 hn'; omega⟩
    · exact ⟨1, by clear hn hs q2; omega, by clear hn hs q2 hn'; omega, by omega⟩
  obtain ⟨δ, q1, hδ0, hδ1⟩ := q1
  have : n - n / 1460 + n / 36524 - n / 146096 = 365 * (100 * a + 4 * c + e) + (r - δ) := by
    generalize n / 1460 = x at *
    generalize n / 36524 = y at *
    generalize n / 146096 = z at *
    omega
  rw [this]
  clear q1 q2 this hs hn hr
  omega

/-- The days before the March-based year `100 a + 4 c + e` of the era, and before the next one, in `dayFromYear`. -/
theorem era_dayFromYear (era a c e : Int) (ha0 : 0 ≤ a) (ha3 : a ≤ 3) (hc0 : 0 ≤ c) (hc24 : c ≤ 24) (he0 : 0 ≤ e)
    (he3 : e ≤ 3) :
    dayFromYear (100 * a + 4 * c + e + era * 400 + 1) =
      146097 * era - 719468 + 36524 * a + 1461 * c + 365 * e + 306 := by
  have f1 : (100 * a + 4 * c + e + era * 400 + 1 - 1969) / 4 = 25 * a + c + 100 * era - 492 := by omega
  have f2 : (100 * a + 4 * c + e + era * 400 + 1 - 1901) / 100 = a + 4 * era - 19 := by omega
  have f3 : (100 * a + 4 * c + e + era * 400 + 1 - 1601) / 400 = era - 4 := by omega
  rw [dayFromYear_eq, f1, f2, f3]
  omega

/-- `yearOfDay` is the year whose days contain `d`: the characterisation of `YearFromTime` (§21.4.1.8). -/
theorem yearOfDay_spec (d : Int) :
    dayFromYear (yearOfDay d) ≤ d ∧ d < dayFromYear (yearOfDay d + 1) := by
  simp only [yearOfDay, fdiv_lit _ 146097 (by decide)]
  generalize hera : (d + 719468) / 146097 = era
  generalize hdoe : d + 719468 - era * 146097 = doe
  obtain ⟨a, c, e, r, hn, ha0, ha3, hc0, hc24, he0, he3, hr0, hr365, hr⟩ := era_digits doe (by omega) (by omega)
  have hd : doe - (365 * (100 * a + 4 * c + e) + (100 * a + 4 * c + e) / 4 - (100 * a + 4 * c + e) / 100) = r := by
    have h4 : (100 * a + 4 * c + e) / 4 = 25 * a + c := by omega
    have h100 : (100 * a + 4 * c + e) / 100 = a := by omega
    rw [h4, h100]; omega
  rw [era_year a c e r ha0 ha3 hc0 hc24 he0 he3 hr0 hr365 hr doe hn, hd]
  have hy := era_dayFromYear era a c e ha0 ha3 hc0 hc24 he0 he3
  have hde : d = 146097 * era - 719468 + 36524 * a + 1461 * c + 365 * e + r := by omega
  clear hera hdoe hn hd
  generalize hY : 100 * a + 4 * c + e + era * 400 = Y at *
  split
  · rename_i hmp
    have hr' : r < 306 := by omega
    rw [Int.add_zero]
    have hs := dayFromYear_succ Y
    have : 365 ≤ daysInYear Y := by rw [daysInYear_eq]; split <;> omega
    constructor <;> omega
  · rename_i hmp
    have hr' : 306 ≤ r := by omega
    have hs := dayFromYear_succ (Y + 1)
    have : 365 ≤ daysInYear (Y + 1) := by rw [daysInYear_eq]; split <;> omega
    constructor <;> omega

/-! ## Months and days of the month -/

/-- The Gregorian leap-year rule. -/
def Leap (y : Int) : Prop := (y % 4 = 0 ∧ y % 100 ≠ 0) ∨ y % 400 = 0

instance (y : Int) : Decidable (Leap y) := inferInstanceAs (Decidable (_ ∨ _))

/-- The number of days of month `m` (0 is January) of year `y`, as a calendar states it. -/
def monthLength (y m : Int) : Int :=
  if m = 1 then (if Leap y then 29 else 28) else if m = 3 ∨ m = 5 ∨ m = 8 ∨ m = 10 then 30 else 31

/-- The model's leap flag. -/
abbrev flag (y : Int) : Bool := daysInYear y == 366

theorem flag_eq (y : Int) : flag y = decide (Leap y) := by
  unfold flag Leap
  rw [daysInYear_eq]
  split <;> simp_all

theorem month_cases {m : Int} (h0 : 0 ≤ m) (h1 : m ≤ 11) :
    m = 0 ∨ m = 1 ∨ m = 2 ∨ m = 3 ∨ m = 4 ∨ m = 5 ∨ m = 6 ∨ m = 7 ∨ m = 8 ∨ m = 9 ∨ m = 10 ∨ m = 11 := by omega

/-- Month `m` ends where month `m + 1` starts (12 is the end of the year). -/
theorem monthStart_succ (y m : Int) (h0 : 0 ≤ m) (h1 : m ≤ 11) :
    monthStart (m + 1) (flag y) = monthStart m (flag y) + monthLength y m := by
  rw [flag_eq]
  by_cases hl : Leap y <;>
    rcases month_cases h0 h1 with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp [monthStart, monthLength, hl]

theorem monthStart_year (y : Int) : monthStart 12 (flag y) = daysInYear y := by
  have h : daysInYear y = if Leap y then 366 else 365 := daysInYear_eq y
  rw [h, flag_eq]
  by_cases hl : Leap y <;> simp [monthStart, hl]

theorem monthStart_bound (m : Int) (b : Bool) : 0 ≤ monthStart m b ∧ monthStart m b ≤ 366 := by
  cases b <;> unfold monthStart <;> simp only [Bool.false_eq_true, ite_false, ite_true] <;> split <;> omega

theorem monthLength_bound (y m : Int) : 28 ≤ monthLength y m ∧ monthLength y m ≤ 31 := by
  unfold monthLength; repeat' split
  all_goals omega

/-- The day number of the date `y`-`m`-`dt` (month 0 is January). -/
def dateDay (y m dt : Int) : Int := dayFromYear y + monthStart m (flag y) + dt - 1

theorem month_of_day (b : Bool) (m k : Int) (h0 : 0 ≤ m) (h1 : m ≤ 11) (hk0 : monthStart m b ≤ k)
    (hk1 : k < monthStart (m + 1) b) :
    (if k < monthStart 1 b then (0 : Int) else if k < monthStart 2 b then 1 else if k < monthStart 3 b then 2
      else if k < monthStart 4 b then 3 else if k < monthStart 5 b then 4 else if k < monthStart 6 b then 5
      else if k < monthStart 7 b then 6 else if k < monthStart 8 b then 7 else if k < monthStart 9 b then 8
      else if k < monthStart 10 b then 9 else if k < monthStart 11 b then 10 else 11) = m := by
  cases b <;>
    rcases month_cases h0 h1 with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp only [monthStart, Int.reduceAdd, Bool.false_eq_true, ite_false, ite_true] at hk0 hk1 ⊢ <;>
    repeat (first | rw [ite_eq_right (by omega)] | rw [ite_eq_left (by omega)])

/-- The fields of an instant on the day `y`-`m`-`dt` are `y`, `m` and `dt`. -/
theorem fields_of_day {t y m dt : Int} (h0 : 0 ≤ m) (h1 : m ≤ 11) (hd0 : 1 ≤ dt) (hd1 : dt ≤ monthLength y m)
    (h : day t = dateDay y m dt) : yearFromTime t = y ∧ monthFromTime t = m ∧ dateFromTime t = dt := by
  have hs := monthStart_succ y m h0 h1
  have hy12 := monthStart_year y
  have hb := monthStart_bound m (flag y)
  have hle : monthStart (m + 1) (flag y) ≤ daysInYear y := by
    rw [← hy12]
    generalize flag y = b
    cases b <;>
      rcases month_cases h0 h1 with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
      simp [monthStart]
  have hsucc := dayFromYear_succ y
  unfold dateDay at h
  have hyear : yearFromTime t = y := by
    have hspec := yearOfDay_spec (day t)
    unfold yearFromTime
    exact year_unique hspec.1 hspec.2 (by omega) (by omega)
  have hw : dayWithinYear t = monthStart m (flag y) + dt - 1 := by
    unfold dayWithinYear; rw [hyear]; omega
  have hl : inLeapYear t = flag y := by unfold inLeapYear; rw [hyear]
  have hm : monthFromTime t = m := by
    unfold monthFromTime
    simp only [hw, hl]
    exact month_of_day (flag y) m _ h0 h1 (by omega) (by omega)
  refine ⟨hyear, hm, ?_⟩
  unfold dateFromTime
  rw [hw, hm, hl]; omega

/-- Every instant is on the day its fields name, and the fields are a date of the calendar. -/
theorem day_eq_fields (t : Int) :
    day t = dateDay (yearFromTime t) (monthFromTime t) (dateFromTime t) ∧
      0 ≤ monthFromTime t ∧ monthFromTime t ≤ 11 ∧ 1 ≤ dateFromTime t ∧
      dateFromTime t ≤ monthLength (yearFromTime t) (monthFromTime t) := by
  have hspec := yearOfDay_spec (day t)
  have hsucc := dayFromYear_succ (yearOfDay (day t))
  have hy12 := monthStart_year (yearOfDay (day t))
  obtain ⟨k, hk⟩ : ∃ k, k = day t - dayFromYear (yearOfDay (day t)) := ⟨_, rfl⟩
  have hex : ∃ m, 0 ≤ m ∧ m ≤ 11 ∧ monthStart m (flag (yearOfDay (day t))) ≤ k ∧
      k < monthStart (m + 1) (flag (yearOfDay (day t))) := by
    have hk0 : 0 ≤ k := by omega
    have hk1 : k < monthStart 12 (flag (yearOfDay (day t))) := by omega
    clear hk hspec hsucc hy12
    generalize flag (yearOfDay (day t)) = b at *
    have pick : ∀ m, 0 ≤ m → m ≤ 11 → (monthStart m b ≤ k ∧ k < monthStart (m + 1) b) →
        ∃ m, 0 ≤ m ∧ m ≤ 11 ∧ monthStart m b ≤ k ∧ k < monthStart (m + 1) b := fun m a c h => ⟨m, a, c, h⟩
    have step : ∀ m : Int, k < monthStart (m + 1) b → k < monthStart m b ∨ monthStart m b ≤ k ∧ k < monthStart (m + 1) b :=
      fun m h => by omega
    rcases step 11 hk1 with h | h
    · rcases step 10 h with h | h
      · rcases step 9 h with h | h
        · rcases step 8 h with h | h
          · rcases step 7 h with h | h
            · rcases step 6 h with h | h
              · rcases step 5 h with h | h
                · rcases step 4 h with h | h
                  · rcases step 3 h with h | h
                    · rcases step 2 h with h | h
                      · rcases step 1 h with h | h
                        · exact pick 0 (by omega) (by omega) ⟨by simpa [monthStart] using hk0, h⟩
                        · exact pick 1 (by omega) (by omega) h
                      · exact pick 2 (by omega) (by omega) h
                    · exact pick 3 (by omega) (by omega) h
                  · exact pick 4 (by omega) (by omega) h
                · exact pick 5 (by omega) (by omega) h
              · exact pick 6 (by omega) (by omega) h
            · exact pick 7 (by omega) (by omega) h
          · exact pick 8 (by omega) (by omega) h
        · exact pick 9 (by omega) (by omega) h
      · exact pick 10 (by omega) (by omega) h
    · exact pick 11 (by omega) (by omega) h
  obtain ⟨m, h0, h1, hm0, hm1⟩ := hex
  have hs := monthStart_succ (yearOfDay (day t)) m h0 h1
  have hday : day t = dateDay (yearOfDay (day t)) m (k - monthStart m (flag (yearOfDay (day t))) + 1) := by
    unfold dateDay flag; omega
  obtain ⟨e1, e2, e3⟩ := fields_of_day h0 h1 (by omega) (by omega) hday
  rw [e1, e2, e3]
  exact ⟨hday, h0, h1, by omega, by omega⟩

/-- Two instants with the same year, month and day of the month are on the same day, and conversely. -/
theorem same_fields_iff (t u : Int) :
    (dateFromTime t = dateFromTime u ∧ monthFromTime t = monthFromTime u ∧ yearFromTime t = yearFromTime u) ↔
      day t = day u := by
  constructor
  · rintro ⟨h1, h2, h3⟩
    rw [(day_eq_fields t).1, (day_eq_fields u).1, h1, h2, h3]
  · intro h
    have hu := day_eq_fields u
    obtain ⟨e1, e2, e3⟩ := fields_of_day hu.2.1 hu.2.2.1 hu.2.2.2.1 hu.2.2.2.2 (h.trans hu.1)
    exact ⟨e3, e2, e1⟩

/-! ## Days and times of day -/

theorem split_day (t : Int) :
    t = day t * msPerDay + timeWithinDay t ∧ 0 ≤ timeWithinDay t ∧ timeWithinDay t < msPerDay := by
  unfold day timeWithinDay
  rw [fdiv_lit _ _ (by decide), fmod_lit _ _ (by decide)]
  unfold msPerDay; omega

theorem day_make (D w : Int) (h0 : 0 ≤ w) (h1 : w < msPerDay) :
    day (D * msPerDay + w) = D ∧ timeWithinDay (D * msPerDay + w) = w := by
  unfold day timeWithinDay
  rw [fdiv_lit _ _ (by decide), fmod_lit _ _ (by decide)]
  unfold msPerDay at *; omega

/-- The local hour, minute, second and millisecond determine the time of day. -/
theorem timeWithinDay_of_fields {t u : Int} (hh : hourFromTime t = hourFromTime u) (hm : minFromTime t = minFromTime u)
    (hs : secFromTime t = secFromTime u) (hms : msFromTime t = msFromTime u) : timeWithinDay t = timeWithinDay u := by
  have key : ∀ t : Int, timeWithinDay t =
      hourFromTime t * 3600000 + minFromTime t * 60000 + secFromTime t * 1000 + msFromTime t := by
    intro t
    unfold timeWithinDay hourFromTime minFromTime secFromTime msFromTime msPerDay msPerHour msPerMinute msPerSecond
    simp only [fdiv_lit _ 3600000 (by decide), fdiv_lit _ 60000 (by decide), fdiv_lit _ 1000 (by decide),
      fmod_lit _ 86400000 (by decide), fmod_lit _ 24 (by decide), fmod_lit _ 60 (by decide), fmod_lit _ 1000 (by decide)]
    omega
  rw [key t, key u, hh, hm, hs, hms]

/-! ## `MakeDay` and `MakeDate` where they do not leave the model -/

variable {ε : Type}

theorem checked_ok {n : Int} (h : JsNum.safeInt n) : (checked n : JsResult ε Int) = pure n := by
  unfold checked; rw [ite_eq_left h]

theorem checked_inv {n v : Int} (h : (checked n : JsResult ε Int) = pure v) : v = n := by
  unfold checked at h
  split at h
  · exact (Spec.pure_inj.mp h).symm
  · cases h

theorem dayFromYear_bound {y : Int} (h0 : -400000 ≤ y) (h1 : y ≤ 400000) :
    -200000000 ≤ dayFromYear y ∧ dayFromYear y ≤ 200000000 := by
  rw [dayFromYear_eq]; omega

theorem makeDay_ok {y m dt : Int} (hy0 : -300000 ≤ y) (hy1 : y ≤ 300000) (hm0 : 0 ≤ m) (hm1 : m ≤ 12)
    (hd0 : -1000000000 ≤ dt) (hd1 : dt ≤ 1000000000) :
    (makeDay y m dt : JsResult ε Int) = pure (dateDay (y + m / 12) (m % 12) dt) := by
  have hr : dayInRange y m = true := by unfold dayInRange; simp only [decide_eq_true_eq]; omega
  have hb := dayFromYear_bound (y := y + m / 12) (by omega) (by omega)
  have hms := monthStart_bound (m % 12) (flag (y + m / 12))
  unfold flag at hms
  unfold makeDay
  simp only [hr, Bool.not_true, Bool.false_eq_true, ite_false, fdiv_lit _ 12 (by decide), fmod_lit _ 12 (by decide)]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)]
  rfl

theorem makeDay_inv {y m dt D : Int} (hm0 : 0 ≤ m) (hm1 : m ≤ 11)
    (h : (makeDay y m dt : JsResult ε Int) = pure D) : D = dateDay y m dt := by
  unfold makeDay at h
  split at h
  · cases h
  · obtain ⟨ym, h1, h⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
    obtain ⟨f, h2, h⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
    obtain ⟨g, h3, h⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
    have e1 := checked_inv h1
    have e2 := checked_inv h2
    have e3 := checked_inv h3
    have e4 := checked_inv h
    rw [fdiv_lit _ 12 (by decide)] at e1
    have : ym = y := by omega
    subst this
    rw [fmod_lit _ 12 (by decide), Int.emod_eq_of_lt hm0 (by omega)] at e2
    unfold dateDay flag; omega

end TempoProofs
