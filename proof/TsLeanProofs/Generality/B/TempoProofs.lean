import TsLeanProject.Src.MonthDays
import TsLeanProject.Src.YearDays
import TsLeanProject.Src.SameDay
import TsLeanProject.Src.AddDay
import TsLeanProject.Src.DiffDays
import TempoProofs.Calendar

/-!
# @formkit/tempo (generality library B, T-P6-03b): properties of the translated date functions

Every theorem is about the definitions `ts-lean verify --project` emits for `fixtures/generality/tempo@e80e7f2/src`
(namespace `TsLeanProject.Src`), not about a hand-written model. Run:

```sh
pnpm -s ts-lean verify --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json \
  --proofs TempoProofs --proof-dir proof/TsLeanProofs/Generality/B --report .tmp/tempo/report.json --gate
```

The properties are the four that D-13 §6 registered for the library:

| D-13 §6 | Upstream test | Theorem |
| --- | --- | --- |
| 1 | `monthDays.spec.ts`, Feb days on leap / non leap years (and December, April) | `monthDays_february`, `monthDays_eq` |
| 2 | `yearDays.spec.ts`, "can find the number of days in a year" | `yearDays_eq`, `yearDays_leap_iff` |
| 3 | `sameDay.spec.ts`, "the exact same", "two adjacent days" | `sameDay_refl`, `sameDay_addDay` |
| 4 | `diffDays.spec.ts`, "difference is 3 days", "across a DST change" | `diffDays_addDay` |

## Assumptions and premises (D-17)

* **Every zone.** Each theorem quantifies over every lawful `Zone` (realm.8), with DST changes, skipped days and offsets
  with seconds. No premise restricts the zone. In property 4 the model gives no answer when `getTimezoneOffset` of one of
  the two dates is not a whole number of minutes (`JsNum` erases a fraction): `diffDays_addDay_outcome` states that
  outcome, and `diffDays_addDay` excludes it by its premise `minutes`, about the two dates.
* **Every clock.** The inputs are `Date` objects, for which `date()` reads no clock (`date_object`); the theorems hold for
  every `Clock` (H-18) and none relates two reads.
* **realm.7 and realm.8.** The inputs are `Date`-typed values and the functions read their local fields, so each theorem
  rests on `a:realm.7`, `a:realm.8` and the located reliances of the functions it is about; the report lists them per
  theorem, and `.plan/reports/P6-generality-b.md` names them.
* **Premises are about instants.** `WallClock` and `DaysLater` say that a wall-clock time the function asks for is not in a
  gap of the zone (D-13's "away from a DST change"). They are needed: with Pacific/Apia's skipped 30 December 2011,
  `diffDays(addDay(d, 1), d)` is 2 at noon on the 29th.
* `yearDays_eq` excludes five local years, and `yearDays_defects` proves what `yearDays` answers there.
-/

namespace TempoProofs

open TsLean TsLean.JsDate TsLeanProject.Src

variable {ε : Type}

/-! ## Time values and number steps that read no zone -/

theorem ofTime_clip (v : Int) : (ofTime (timeClip v) : JsResult ε Cell) = pure (cellOfInt v) := by
  unfold ofTime clipNum cellOfInt
  by_cases h : v < -maxTimeValue ∨ maxTimeValue < v
  · have h' : timeClip v = .nan := by unfold timeClip; rw [ite_eq_left h]
    simp only [h', nanCell]
  · have h' : timeClip v = .int v := by unfold timeClip; rw [ite_eq_right h]
    simp only [h']

theorem cellOfInt_tv {v : Int} (h0 : -maxTimeValue ≤ v) (h1 : v ≤ maxTimeValue) : (cellOfInt v).tv = .int v := by
  show timeClip v = .int v
  unfold timeClip; rw [ite_eq_right (by omega)]

theorem cell_range {d : Cell} {t : Int} (h : d.tv = .int t) : -maxTimeValue ≤ t ∧ t ≤ maxTimeValue := by
  have := d.valid; rw [h] at this; simpa [validTime] using this

theorem cell_cases (d : Cell) : d.tv = .nan ∨ ∃ t, d.tv = .int t := by
  have := d.valid
  cases h : d.tv <;> rw [h] at this <;> simp_all [validTime]

theorem sub_ok {a b : Int} (ha : JsNum.safeInt a) (hb : JsNum.safeInt b) (h : JsNum.safeInt (a - b)) :
    (JsNum.sub (.int a) (.int b) : JsResult ε JsNum) = pure (.int (a - b)) := by
  show (if JsNum.safeInt a ∧ JsNum.safeInt (-b) ∧ JsNum.safeInt (a + -b) then pure (.int (a + -b)) else failModel .unsafeNumber : JsResult ε JsNum) = _
  unfold JsNum.safeInt JsNum.MAX_SAFE at *
  rw [ite_eq_left (by omega)]; rfl

theorem add_ok {a b : Int} (ha : JsNum.safeInt a) (hb : JsNum.safeInt b) (h : JsNum.safeInt (a + b)) :
    (JsNum.add (.int a) (.int b) : JsResult ε JsNum) = pure (.int (a + b)) := by
  show (if JsNum.safeInt a ∧ JsNum.safeInt b ∧ JsNum.safeInt (a + b) then pure (.int (a + b)) else failModel .unsafeNumber : JsResult ε JsNum) = _
  rw [ite_eq_left ⟨ha, hb, h⟩]

theorem add_inv {a b : Int} {r : JsNum} (h : (JsNum.add (.int a) (.int b) : JsResult ε JsNum) = pure r) :
    r = .int (a + b) := by
  change (if JsNum.safeInt a ∧ JsNum.safeInt b ∧ JsNum.safeInt (a + b) then pure (.int (a + b))
    else failModel .unsafeNumber : JsResult ε JsNum) = _ at h
  split at h
  · exact (Spec.pure_inj.mp h).symm
  · cases h

theorem mul_ok {a b : Int} (ha : JsNum.safeInt a) (hb : JsNum.safeInt b) (h : JsNum.safeInt (a * b)) :
    (JsNum.mul (.int a) (.int b) : JsResult ε JsNum) = pure (.int (a * b)) := by
  show (if JsNum.safeInt a ∧ JsNum.safeInt b ∧ JsNum.safeInt (a * b) then pure (.int (a * b)) else failModel .unsafeNumber : JsResult ε JsNum) = _
  rw [ite_eq_left ⟨ha, hb, h⟩]

/-- A whole number of days in ms, divided by `86400000`. -/
theorem div_days {k : Int} (h : JsNum.safeInt (k * 86400000)) :
    (JsNum.div (.int (k * 86400000)) (.int 86400000) : JsResult ε JsNum) = pure (.int k) := by
  show (if ¬JsNum.safeInt (k * 86400000) ∨ ¬JsNum.safeInt 86400000 then failModel .unsafeNumber
    else if (86400000 : Int) = 0 then _
    else if (86400000 : Int) ∣ k * 86400000 then pure (.int (Int.tdiv (k * 86400000) 86400000))
    else pure (JsNum.ofRatio (decide (k * 86400000 < 0) != decide ((86400000 : Int) < 0)) (k * 86400000).natAbs (86400000 : Int).natAbs) :
      JsResult ε JsNum) = _
  rw [ite_eq_right (by simp only [h, not_true, false_or, Decidable.not_not]; decide),
    ite_eq_right (by decide), ite_eq_left (Int.dvd_mul_left ..), Int.mul_tdiv_cancel _ (by decide)]

theorem dateDay_new_year (y : Int) : dateDay (y + 0 / 12) (0 % 12) 0 = dayFromYear y - 1 := by
  show dateDay (y + 0) 0 0 = _
  rw [Int.add_zero]
  unfold dateDay
  show dayFromYear y + 0 + 0 - 1 = _
  omega

/-- `Date.UTC(y, 0, 0)`: the last day of the year before `MakeFullYear(y)`, while it is a time value. -/
theorem utc_year {y : Int} (h0 : -271821 < makeFullYear y) (h1 : makeFullYear y < 275761) :
    (utc (.int y) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) : JsResult ε JsNum) =
      pure (.int ((dayFromYear (makeFullYear y) - 1) * msPerDay)) := by
  have hb : -100000000 ≤ dayFromYear (makeFullYear y) - 1 ∧ dayFromYear (makeFullYear y) - 1 ≤ 100000000 := by
    rw [dayFromYear_eq]; omega
  show (makeDay (makeFullYear y) 0 0 >>= fun d => makeTime 0 0 0 0 >>= fun t => makeDate d t >>= fun tv =>
    pure (timeClip tv)) = _
  rw [makeDay_ok (by omega) (by omega) (by decide) (by decide) (by decide) (by decide)]
  rw [dateDay_new_year]
  have ht : (makeTime 0 0 0 0 : JsResult ε Int) = pure 0 := rfl
  simp only [pure_bind, ht]
  unfold makeDate
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)]
  simp only [pure_bind, Int.add_zero]
  unfold timeClip
  rw [ite_eq_right (by unfold maxTimeValue msPerDay; omega)]

/-- `Date.UTC(y, 0, 0)` outside the time values is NaN. -/
theorem utc_year_nan {y : Int} (hr0 : -272000 ≤ makeFullYear y) (hr1 : makeFullYear y ≤ 276000)
    (h : makeFullYear y ≤ -271821 ∨ 275761 ≤ makeFullYear y) :
    (utc (.int y) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) : JsResult ε JsNum) = pure .nan := by
  have hb : (-104000000 ≤ dayFromYear (makeFullYear y) - 1 ∧ dayFromYear (makeFullYear y) - 1 < -100000000) ∨
      (100000000 < dayFromYear (makeFullYear y) - 1 ∧ dayFromYear (makeFullYear y) - 1 < 104000000) := by
    rw [dayFromYear_eq]; omega
  show (makeDay (makeFullYear y) 0 0 >>= fun d => makeTime 0 0 0 0 >>= fun t => makeDate d t >>= fun tv =>
    pure (timeClip tv)) = _
  rw [makeDay_ok (by omega) (by omega) (by decide) (by decide) (by decide) (by decide)]
  rw [dateDay_new_year]
  have ht : (makeTime 0 0 0 0 : JsResult ε Int) = pure 0 := rfl
  simp only [pure_bind, ht]
  unfold makeDate
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)]
  simp only [pure_bind, Int.add_zero]
  unfold timeClip
  rw [ite_eq_left (by unfold maxTimeValue msPerDay; omega)]

theorem year_bound {L : Int} (h0 : -100000001 ≤ day L) (h1 : day L ≤ 100000000) :
    -271821 ≤ yearFromTime L ∧ yearFromTime L ≤ 275760 := by
  have h := yearOfDay_spec (day L)
  rw [dayFromYear_eq, dayFromYear_eq] at h
  unfold yearFromTime
  omega

/-- No month starts in the two days around the first time value (20 April of the year -271821). -/
theorem first_day_bound {y m : Int} (h0 : 0 ≤ m) (h1 : m ≤ 11) (h : -100000001 ≤ dateDay y m 1) :
    -99999999 ≤ dateDay y m 1 := by
  have hl := monthLength_bound y m
  have aux : ∀ dt, 19 ≤ dt → dt ≤ 20 → dateDay y m 1 ≠ dateDay (-271821) 3 dt := by
    intro dt hd0 hd1 he
    have hd := day_make (dateDay y m 1) 0 (by decide) (by decide)
    have f1 := fields_of_day h0 h1 (by omega) (by omega) hd.1
    have hl' : monthLength (-271821) 3 = 30 := by decide
    have f2 := fields_of_day (t := dateDay y m 1 * msPerDay + 0) (y := -271821) (m := 3) (dt := dt)
      (by decide) (by decide) (by omega) (by omega) (hd.1.trans he)
    omega
  have a1 := aux 19 (by decide) (by decide)
  have a2 := aux 20 (by decide) (by decide)
  have e1 : dateDay (-271821) 3 19 = -100000001 := by decide
  have e2 : dateDay (-271821) 3 20 = -100000000 := by decide
  omega

/-- Day 0 of the next month is the last day of the month. -/
theorem next_month {y m : Int} (h0 : 0 ≤ m) (h1 : m ≤ 11) :
    dateDay (y + (m + 1) / 12) ((m + 1) % 12) 0 = dateDay y m (monthLength y m) := by
  have hs := monthStart_succ y m h0 h1
  unfold dateDay
  by_cases h : m = 11
  · subst h
    have h12 := monthStart_year y
    have hy := dayFromYear_succ y
    have hz : monthStart 0 (flag (y + 1)) = 0 := rfl
    show dayFromYear (y + 1) + monthStart 0 (flag (y + 1)) + 0 - 1 = _
    rw [hz, hy]
    have : (11 : Int) + 1 = 12 := rfl
    rw [this] at hs
    omega
  · rw [show (m + 1) / 12 = 0 by omega, show (m + 1) % 12 = m + 1 by omega]
    simp only [Int.add_zero]
    omega

theorem dateDay_shift (y m a n : Int) : dateDay y m (a + n) = dateDay y m a + n := by unfold dateDay; omega

theorem cellOfInt_valid {v : Int} (h : (cellOfInt v).tv ≠ .nan) :
    (cellOfInt v).tv = .int v ∧ -maxTimeValue ≤ v ∧ v ≤ maxTimeValue := by
  have hc : (cellOfInt v).tv = timeClip v := rfl
  rw [hc] at h ⊢
  unfold timeClip at h ⊢
  split at h
  · exact absurd rfl h
  · rename_i hv
    rw [ite_eq_right hv]
    exact ⟨rfl, by omega, by omega⟩

theorem diffRound_int [Zone] (n : Int) : (DiffRound.diffRound (.int n) none : JsResult ε JsNum) = pure (.int n) := by
  have h : (DiffRound.diffRound (.int n) none : JsResult ε JsNum) =
      pure (if decide (n = 0) then .int 0 else .int n) := rfl
  rw [h]
  by_cases h0 : n = 0 <;> simp [h0]

section
variable [z : Zone]

/-! ## The local-time steps of the translated code -/

theorem localTime_near (t : Int) : t - msPerDay < localTime t ∧ localTime t < t + msPerDay := by
  have := z.off_bound t; unfold localTime; omega

/-- `date(d)` of a `Date` is a copy of it: no clock read, no parse. -/
theorem date_object (c : Clock) (d : Cell) :
    Date.date c (.val (.object d)) = pure d := rfl

/-- `TimeClip(UTC(MakeDate(D, w)))` for a local time the model computes. -/
theorem clipLocal_ok {D w : Int} (hw0 : 0 ≤ w) (hw1 : w < msPerDay)
    (h0 : -(maxTimeValue + 2 * msPerDay) ≤ D * msPerDay + w) (h1 : D * msPerDay + w ≤ maxTimeValue + 2 * msPerDay) :
    (clipLocal D w : JsResult ε JsNum) = pure (timeClip (utcOfLocal (D * msPerDay + w))) := by
  unfold clipLocal makeDate
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; unfold msPerDay maxTimeValue at *; omega)]
  simp only [pure_bind]
  rw [checked_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; unfold msPerDay maxTimeValue at *; omega)]
  rfl

theorem clipLocal_inv {D w : Int} {r : JsNum} (h : (clipLocal D w : JsResult ε JsNum) = pure r) :
    r = timeClip (utcOfLocal (D * msPerDay + w)) := by
  unfold clipLocal makeDate at h
  obtain ⟨v, h1, h⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
  obtain ⟨dm, h2, h1⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h1
  have e1 := checked_inv h2
  have e2 := checked_inv h1
  subst e1; subst e2
  exact (Spec.pure_inj.mp h).symm

theorem day_bound {t : Int} (h0 : -maxTimeValue ≤ t) (h1 : t ≤ maxTimeValue) :
    -100000001 ≤ day (localTime t) ∧ day (localTime t) ≤ 100000000 := by
  have := localTime_near t
  have := split_day (localTime t)
  unfold msPerDay maxTimeValue at *; omega

/-- `d.setDate(dt)`: the same local year, month and time of day, on day `dt` of the month. -/
theorem setDate_ok {d : Cell} {t dt : Int} (hd : d.tv = .int t)
    (hdt : -1000000000 ≤ dt ∧ dt ≤ 1000000000)
    (h : -(maxTimeValue + 2 * msPerDay) ≤ dateDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt * msPerDay
        + timeWithinDay (localTime t) ∧
      dateDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt * msPerDay
        + timeWithinDay (localTime t) ≤ maxTimeValue + 2 * msPerDay) :
    (ofTime =<< setDate d (.int dt) : JsResult ε Cell) =
      pure (cellOfInt (utcOfLocal (dateDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt * msPerDay
        + timeWithinDay (localTime t)))) := by
  have hr := cell_range hd
  have hb := day_bound hr.1 hr.2
  have hy := year_bound hb.1 hb.2
  have hm := day_eq_fields (localTime t)
  have hw := split_day (localTime t)
  have hset : (setDate d (.int dt) : JsResult ε JsNum) =
      (makeDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt >>= fun dd =>
        clipLocal dd (timeWithinDay (localTime t))) := by
    unfold setDate; rw [hd]; rfl
  simp only [Bind.bindLeft]
  rw [hset, makeDay_ok (by omega) (by omega) (by omega) (by omega) hdt.1 hdt.2]
  simp only [pure_bind]
  rw [show monthFromTime (localTime t) / 12 = 0 by omega, Int.add_zero,
    show monthFromTime (localTime t) % 12 = monthFromTime (localTime t) by omega,
    clipLocal_ok hw.2.1 hw.2.2 h.1 h.2]
  simp only [pure_bind]
  exact ofTime_clip _

theorem setDate_inv {d e : Cell} {t dt : Int} (hd : d.tv = .int t)
    (h : (ofTime =<< setDate d (.int dt) : JsResult ε Cell) = pure e) :
    e = cellOfInt (utcOfLocal (dateDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt * msPerDay
        + timeWithinDay (localTime t))) := by
  have hm := day_eq_fields (localTime t)
  have hset : (setDate d (.int dt) : JsResult ε JsNum) =
      (makeDay (yearFromTime (localTime t)) (monthFromTime (localTime t)) dt >>= fun dd =>
        clipLocal dd (timeWithinDay (localTime t))) := by
    unfold setDate; rw [hd]; rfl
  simp only [Bind.bindLeft] at h
  rw [hset] at h
  obtain ⟨r, h1, h2⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
  obtain ⟨D, h3, h4⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h1
  rw [makeDay_inv hm.2.1 hm.2.2.1 h3] at h4
  rw [clipLocal_inv h4, ofTime_clip] at h2
  exact (Spec.pure_inj.mp h2).symm

/-- `d.setMonth(m + 1)` for the month `m` of a date: the same day of the month and time of day, a month later. -/
theorem setMonth_ok {d : Cell} {t mm : Int} (hd : d.tv = .int t) (h0 : 0 ≤ mm) (h1 : mm ≤ 12)
    (h : -(maxTimeValue + 2 * msPerDay) ≤ dateDay (yearFromTime (localTime t) + mm / 12) (mm % 12)
        (dateFromTime (localTime t)) * msPerDay + timeWithinDay (localTime t) ∧
      dateDay (yearFromTime (localTime t) + mm / 12) (mm % 12)
        (dateFromTime (localTime t)) * msPerDay + timeWithinDay (localTime t) ≤ maxTimeValue + 2 * msPerDay) :
    (ofTime =<< setMonth d (.int mm) none : JsResult ε Cell) =
      pure (cellOfInt (utcOfLocal (dateDay (yearFromTime (localTime t) + mm / 12) (mm % 12)
        (dateFromTime (localTime t)) * msPerDay + timeWithinDay (localTime t)))) := by
  have hr := cell_range hd
  have hb := day_bound hr.1 hr.2
  have hy := year_bound hb.1 hb.2
  have hm := day_eq_fields (localTime t)
  have hl := monthLength_bound (yearFromTime (localTime t)) (monthFromTime (localTime t))
  have hw := split_day (localTime t)
  have hset : (setMonth d (.int mm) none : JsResult ε JsNum) =
      (makeDay (yearFromTime (localTime t)) mm (dateFromTime (localTime t)) >>= fun dd =>
        clipLocal dd (timeWithinDay (localTime t))) := by
    unfold setMonth; rw [hd]; rfl
  simp only [Bind.bindLeft]
  rw [hset, makeDay_ok (by omega) (by omega) h0 h1 (by omega) (by omega)]
  simp only [pure_bind]
  rw [clipLocal_ok hw.2.1 hw.2.2 h.1 h.2]
  simp only [pure_bind]
  exact ofTime_clip _

/-! ## Dates and wall clocks -/

theorem localField_int {f : Int → Int} {d : Cell} {v : Int} (h : localField f d = .int v) :
    ∃ t, d.tv = .int t ∧ f (localTime t) = v := by
  unfold localField at h
  rcases cell_cases d with hd | ⟨t, hd⟩ <;> rw [hd] at h
  · cases h
  · exact ⟨t, hd, by simpa using h⟩

theorem localField_of {f : Int → Int} {d : Cell} {t : Int} (h : d.tv = .int t) :
    localField f d = .int (f (localTime t)) := by
  unfold localField; rw [h]

/-- Some `Date` shows, on the wall clock, the date `y`-`m`-`dt` (month 0 is January) at `d`'s local time of day:
that wall-clock time is not in a gap of the zone. Stated with the members TypeScript reads. -/
def WallClock (d : Cell) (y m dt : Int) : Prop :=
  ∃ e : Cell, getFullYear e = .int y ∧ getMonth e = .int m ∧ getDate e = .int dt ∧ getHours e = getHours d ∧
    getMinutes e = getMinutes d ∧ getSeconds e = getSeconds d ∧ getMilliseconds e = getMilliseconds d

/-- Some instant's wall clock is `n` calendar days after `d`'s, at the same time of day: that wall-clock time is not in a
gap of the zone. -/
def DaysLater (d : Cell) (n : Int) : Prop :=
  ∃ t u : Int, d.tv = .int t ∧ localTime u = localTime t + n * msPerDay

/-- The premise is satisfiable, and says nothing where the offset does not change: in a zone with one offset it always
holds. (No theorem below assumes such a zone.) -/
theorem daysLater_of_constant {k : Int} (hk : ∀ t, z.off t = k) {d : Cell} {t : Int} (hd : d.tv = .int t) (n : Int) :
    DaysLater d n :=
  ⟨t, t + n * msPerDay, hd, by unfold localTime; rw [hk, hk]; omega⟩

theorem WallClock.instant {d : Cell} {t y m dt : Int} (hd : d.tv = .int t) (h : WallClock d y m dt) :
    ∃ u, -maxTimeValue ≤ u ∧ u ≤ maxTimeValue ∧
      localTime u = dateDay y m dt * msPerDay + timeWithinDay (localTime t) := by
  obtain ⟨e, h1, h2, h3, h4, h5, h6, h7⟩ := h
  obtain ⟨u, hu, e1⟩ := localField_int h1
  have hr := cell_range hu
  unfold getMonth at h2; unfold getDate at h3
  unfold getHours at h4; unfold getMinutes at h5; unfold getSeconds at h6; unfold getMilliseconds at h7
  simp only [localField_of hu, localField_of hd, JsNum.int.injEq] at h2 h3 h4 h5 h6 h7
  refine ⟨u, hr.1, hr.2, ?_⟩
  have hs := (split_day (localTime u)).1
  rw [timeWithinDay_of_fields h4 h5 h6 h7, (day_eq_fields (localTime u)).1, e1, h2, h3] at hs
  exact hs

/-- A setter whose target wall clock some instant shows lands on it, at a time value. -/
theorem land {X u : Int} (hu : localTime u = X) (h1 : u ≤ maxTimeValue) (h0 : -maxTimeValue + msPerDay ≤ X) :
    localTime (utcOfLocal X) = X ∧ (cellOfInt (utcOfLocal X)).tv = .int (utcOfLocal X) := by
  have hh := utcOfLocal_hit X u hu
  have hl : localTime (utcOfLocal X) = X := hh.1
  have hn := localTime_near (utcOfLocal X)
  exact ⟨hl, cellOfInt_tv (by omega) (by omega)⟩

theorem wall_range {X u : Int} (hu : localTime u = X) (a : -maxTimeValue ≤ u) (b : u ≤ maxTimeValue) :
    -(maxTimeValue + 2 * msPerDay) ≤ X ∧ X ≤ maxTimeValue + 2 * msPerDay := by
  have := localTime_near u; unfold msPerDay at *; omega

/-! ## `monthDays` (D-13 §6, property 1) -/

theorem monthDays_run (c : Clock) (d : Cell) :
    MonthDays.monthDays c (.val (.object d)) =
      ((ofTime =<< setDate d (.int 1)) >>= fun d1 => JsNum.add (getMonth d1) (.int 1) >>= fun mm =>
        (ofTime =<< setMonth d1 mm none) >>= fun d2 => (ofTime =<< setDate d2 (.int 0)) >>= fun d3 =>
          pure (getDate d3)) := by
  unfold MonthDays.monthDays MonthEnd.monthEnd
  simp only [Nilable.map, date_object, pure_bind, bind_assoc]

/-- **`monthDays` is the length of the month.** For a `Date` in the local month `m` of the year `y`, when none of the
three wall-clock times `monthEnd` sets (the first of the month, the first of the next one, the last of the month, at the
date's time of day) is in a gap of the zone. -/
theorem monthDays_eq (c : Clock) (d : Cell) (y m : Int) (hy : getFullYear d = .int y) (hm : getMonth d = .int m)
    (first : WallClock d y m 1) (next : WallClock d (y + (m + 1) / 12) ((m + 1) % 12) 1)
    (last : WallClock d y m (monthLength y m)) :
    MonthDays.monthDays c (.val (.object d)) = pure (.int (monthLength y m)) := by
  obtain ⟨t, hd, ey⟩ := localField_int hy
  unfold getMonth at hm
  rw [localField_of hd, JsNum.int.injEq] at hm
  have hf := day_eq_fields (localTime t)
  rw [ey, hm] at hf
  obtain ⟨-, m0, m1, -, -⟩ := hf
  have hw := split_day (localTime t)
  have hl := monthLength_bound y m
  have hl' := monthLength_bound (y + (m + 1) / 12) ((m + 1) % 12)
  obtain ⟨u1, a1, b1, i1⟩ := first.instant hd
  obtain ⟨u2, a2, b2, i2⟩ := next.instant hd
  obtain ⟨u3, a3, b3, i3⟩ := last.instant hd
  obtain ⟨w, ew⟩ : ∃ w, timeWithinDay (localTime t) = w := ⟨_, rfl⟩
  rw [ew] at hw i1 i2 i3
  have r1 := wall_range i1 a1 b1
  have r2 := wall_range i2 a2 b2
  have r3 := wall_range i3 a3 b3
  have n1 := localTime_near u1
  have hD : -99999999 ≤ dateDay y m 1 := by
    refine first_day_bound m0 m1 ?_
    clear r1 r2 r3 i2 i3 hl hl'
    unfold msPerDay maxTimeValue at *; omega
  have hnext := next_month (y := y) m0 m1
  have hD2 : dateDay (y + (m + 1) / 12) ((m + 1) % 12) 0 = dateDay (y + (m + 1) / 12) ((m + 1) % 12) 1 - 1 := by
    unfold dateDay; omega
  have hD3 : dateDay y m (monthLength y m) = dateDay y m 1 + monthLength y m - 1 := by unfold dateDay; omega
  have low : ∀ D : Int, -99999999 ≤ D → -maxTimeValue + msPerDay ≤ D * msPerDay + w := by
    intro D h; have := hw.2.1; unfold msPerDay maxTimeValue; omega
  -- the three setters
  obtain ⟨l1, v1⟩ := land i1 b1 (low _ hD)
  obtain ⟨l2, v2⟩ := land i2 b2 (low _ (by omega))
  obtain ⟨l3, v3⟩ := land i3 b3 (low _ (by omega))
  clear n1 low a1 a2 a3 b1 b2 b3 i1 i2 i3 hD hD2 hD3
  have f1 := day_make (dateDay y m 1) w hw.2.1 hw.2.2
  have f2 := day_make (dateDay (y + (m + 1) / 12) ((m + 1) % 12) 1) w hw.2.1 hw.2.2
  have f3 := day_make (dateDay y m (monthLength y m)) w hw.2.1 hw.2.2
  have g1 := fields_of_day m0 m1 (by omega) (by omega) f1.1
  have g2 := fields_of_day (y := y + (m + 1) / 12) (m := (m + 1) % 12) (by omega) (by omega) (by omega) (by omega) f2.1
  have g3 := fields_of_day m0 m1 (by omega) (by omega) f3.1
  have s1 : (ofTime =<< setDate d (.int 1) : JsResult TslValue Cell) =
      pure (cellOfInt (utcOfLocal (dateDay y m 1 * msPerDay + w))) := by
    have h := setDate_ok (ε := TslValue) hd (dt := 1) (by decide)
      (by rw [ey, hm, ew]; exact r1)
    rw [ey, hm, ew] at h; exact h
  have s2 : (ofTime =<< setMonth (cellOfInt (utcOfLocal (dateDay y m 1 * msPerDay + w))) (.int (m + 1)) none :
        JsResult TslValue Cell) =
      pure (cellOfInt (utcOfLocal (dateDay (y + (m + 1) / 12) ((m + 1) % 12) 1 * msPerDay + w))) := by
    have h := setMonth_ok (ε := TslValue) v1 (mm := m + 1) (by omega) (by omega)
      (by rw [l1, g1.1, g1.2.2, f1.2]; exact r2)
    rw [l1, g1.1, g1.2.2, f1.2] at h; exact h
  have s3 : (ofTime =<< setDate (cellOfInt (utcOfLocal (dateDay (y + (m + 1) / 12) ((m + 1) % 12) 1 * msPerDay + w)))
        (.int 0) : JsResult TslValue Cell) =
      pure (cellOfInt (utcOfLocal (dateDay y m (monthLength y m) * msPerDay + w))) := by
    have h := setDate_ok (ε := TslValue) v2 (dt := 0) (by decide)
      (by rw [l2, g2.1, g2.2.1, f2.2, hnext]; exact r3)
    rw [l2, g2.1, g2.2.1, f2.2, hnext] at h; exact h
  have hm1 : getMonth (cellOfInt (utcOfLocal (dateDay y m 1 * msPerDay + w))) = .int m := by
    unfold getMonth; rw [localField_of v1, l1, g1.2.1]
  have hd3 : getDate (cellOfInt (utcOfLocal (dateDay y m (monthLength y m) * msPerDay + w))) =
      .int (monthLength y m) := by
    unfold getDate; rw [localField_of v3, l3, g3.2.2]
  rw [monthDays_run, s1, pure_bind, hm1, add_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by decide)
    (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind, s2, pure_bind, s3, pure_bind, hd3]

/-- **D-13 §6, property 1** (`monthDays.spec.ts`, "gets the correct number of Feb days on leap years / non leap years"):
February has 29 days in a leap year and 28 in any other. -/
theorem monthDays_february (c : Clock) (d : Cell) (y : Int) (hy : getFullYear d = .int y) (hm : getMonth d = .int 1)
    (first : WallClock d y 1 1) (next : WallClock d y 2 1) (last : WallClock d y 1 (if Leap y then 29 else 28)) :
    MonthDays.monthDays c (.val (.object d)) = pure (.int (if Leap y then 29 else 28)) := by
  have hl : monthLength y 1 = if Leap y then 29 else 28 := rfl
  rw [← hl] at last ⊢
  exact monthDays_eq c d y 1 hy hm first (by rw [show y + (1 + 1) / 12 = y by omega]; exact next) last

/-! ## `yearDays` (D-13 §6, property 2) -/

theorem yearDays_run (c : Clock) (d : Cell) :
    YearDays.yearDays c (.val (.object d)) =
      (JsNum.add (getFullYear d) (.int 1) >>= fun y1 =>
        utc y1 (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) >>= fun a =>
        utc (getFullYear d) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) (.int 0) >>= fun b =>
        JsNum.sub a b >>= fun r => JsNum.div r (.int 86400000)) := by
  unfold YearDays.yearDays
  simp only [Nilable.map, date_object, pure_bind]

theorem getFullYear_bound {d : Cell} {y : Int} (hy : getFullYear d = .int y) : -271821 ≤ y ∧ y ≤ 275760 := by
  obtain ⟨t, hd, ey⟩ := localField_int hy
  have hr := cell_range hd
  have hb := day_bound hr.1 hr.2
  rw [← ey]; exact year_bound hb.1 hb.2

/-- `yearDays` as a function of the local year: the days between the two years `Date.UTC` is asked for. -/
theorem yearDays_of_year (c : Clock) (d : Cell) (y : Int) (hy : getFullYear d = .int y) (h0 : -271821 < y)
    (h1 : y < 275760) :
    YearDays.yearDays c (.val (.object d)) =
      pure (.int (dayFromYear (makeFullYear (y + 1)) - dayFromYear (makeFullYear y))) := by
  have b0 : -271821 < makeFullYear y ∧ makeFullYear y < 275761 := by unfold makeFullYear; split <;> omega
  have b1 : -271821 < makeFullYear (y + 1) ∧ makeFullYear (y + 1) < 275761 := by unfold makeFullYear; split <;> omega
  have n0 : -100000000 ≤ dayFromYear (makeFullYear y) - 1 ∧ dayFromYear (makeFullYear y) - 1 ≤ 100000000 := by
    rw [dayFromYear_eq]; omega
  have n1 : -100000000 ≤ dayFromYear (makeFullYear (y + 1)) - 1 ∧
      dayFromYear (makeFullYear (y + 1)) - 1 ≤ 100000000 := by rw [dayFromYear_eq]; omega
  have n2 : -1000000 ≤ dayFromYear (makeFullYear (y + 1)) - dayFromYear (makeFullYear y) ∧
      dayFromYear (makeFullYear (y + 1)) - dayFromYear (makeFullYear y) ≤ 1000000 := by
    rw [dayFromYear_eq, dayFromYear_eq]; unfold makeFullYear; split <;> split <;> omega
  rw [yearDays_run, hy, add_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by decide)
    (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind, utc_year b1.1 b1.2, pure_bind, utc_year b0.1 b0.2,
    pure_bind, sub_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)
      (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega)
      (by unfold JsNum.safeInt JsNum.MAX_SAFE msPerDay; omega), pure_bind,
    show (dayFromYear (makeFullYear (y + 1)) - 1) * msPerDay - (dayFromYear (makeFullYear y) - 1) * msPerDay =
      (dayFromYear (makeFullYear (y + 1)) - dayFromYear (makeFullYear y)) * 86400000 by unfold msPerDay; omega]
  exact div_days (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)

/-- The local years on which `yearDays` is the length of the year: all but five of those a `Date` can have. -/
def YearDaysExact (y : Int) : Prop := y ≠ -271821 ∧ y ≠ -1 ∧ y ≠ 0 ∧ y ≠ 99 ∧ y ≠ 275760

/-- **D-13 §6, property 2** (`yearDays.spec.ts`, "can find the number of days in a year", "returns whole days in zones
with DST changes at midnight or skipped days"): 366 days in a leap year, 365 in any other, in every zone. The five
excluded local years are those of `yearDays_defects`. -/
theorem yearDays_eq (c : Clock) (d : Cell) (y : Int) (hy : getFullYear d = .int y) (hx : YearDaysExact y) :
    YearDays.yearDays c (.val (.object d)) = pure (.int (if Leap y then 366 else 365)) := by
  have hb := getFullYear_bound hy
  obtain ⟨x1, x2, x3, x4, x5⟩ := hx
  rw [yearDays_of_year c d y hy (by omega) (by omega)]
  have hs := dayFromYear_succ y
  have hl : daysInYear y = if Leap y then 366 else 365 := daysInYear_eq y
  rw [← hl]
  by_cases h : 0 ≤ y ∧ y ≤ 99
  · have e0 : makeFullYear y = 1900 + y := by unfold makeFullYear; rw [ite_eq_left h]
    have e1 : makeFullYear (y + 1) = 1900 + y + 1 := by unfold makeFullYear; rw [ite_eq_left (by omega)]; omega
    have hs' := dayFromYear_succ (1900 + y)
    have : daysInYear (1900 + y) = daysInYear y := by
      rw [daysInYear_eq, daysInYear_eq]; split <;> split <;> omega
    rw [e0, e1]; congr 2; omega
  · have e0 : makeFullYear y = y := by unfold makeFullYear; rw [ite_eq_right h]
    have e1 : makeFullYear (y + 1) = y + 1 := by unfold makeFullYear; rw [ite_eq_right (by omega)]
    rw [e0, e1]; congr 2; omega

/-- Property 2 as registered: 366 if and only if the local year is a leap year. -/
theorem yearDays_leap_iff (c : Clock) (d : Cell) (y : Int) (hy : getFullYear d = .int y) (hx : YearDaysExact y) :
    YearDays.yearDays c (.val (.object d)) = pure (.int 366) ↔ Leap y := by
  rw [yearDays_eq c d y hy hx, Spec.pure_inj]
  by_cases h : Leap y <;> simp [h]

/-- The exclusions of `yearDays_eq` are needed: in each of the five local years `yearDays` is not the length of the year,
in every zone. `Date.UTC` reads the years 0 to 99 as 1900 to 1999, so the years -1, 0 and 99 are wrong (0 is a leap
year), and one of the two boundaries of the years -271821 and 275760 is not a time value. -/
theorem yearDays_defects (c : Clock) (d : Cell) :
    (getFullYear d = .int (-1) → YearDays.yearDays c (.val (.object d)) = pure (.int 694326)) ∧
    (getFullYear d = .int 0 → YearDays.yearDays c (.val (.object d)) = pure (.int 365)) ∧
    (getFullYear d = .int 99 → YearDays.yearDays c (.val (.object d)) = pure (.int (-693595))) ∧
    (getFullYear d = .int (-271821) → YearDays.yearDays c (.val (.object d)) = pure .nan) ∧
    (getFullYear d = .int 275760 → YearDays.yearDays c (.val (.object d)) = pure .nan) := by
  refine ⟨fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_⟩
  · rw [yearDays_of_year c d _ h (by decide) (by decide)]; rfl
  · rw [yearDays_of_year c d _ h (by decide) (by decide)]; rfl
  · rw [yearDays_of_year c d _ h (by decide) (by decide)]; rfl
  · rw [yearDays_run, h, add_ok (by decide) (by decide) (by decide), pure_bind,
      utc_year (by decide) (by decide), pure_bind, utc_year_nan (by decide) (by decide) (by decide)]; rfl
  · rw [yearDays_run, h, add_ok (by decide) (by decide) (by decide), pure_bind,
      utc_year_nan (by decide) (by decide) (by decide), pure_bind, utc_year (by decide) (by decide)]; rfl

/-! ## `sameDay` (D-13 §6, property 3) -/

theorem sameDay_run (c : Clock) (a b : Cell) {t u : Int} (ha : a.tv = .int t) (hb : b.tv = .int u) :
    SameDay.sameDay c (some (.object a)) (.val (.object b)) =
      pure (decide (dateFromTime (localTime t) = dateFromTime (localTime u) ∧
        monthFromTime (localTime t) = monthFromTime (localTime u) ∧
        yearFromTime (localTime t) = yearFromTime (localTime u))) := by
  unfold SameDay.sameDay getDate getMonth getFullYear
  simp only [Option.map, Nilable.ofNullOption, Nilable.map, date_object, pure_bind, localField_of ha, localField_of hb,
    JsNum.strictEq]
  by_cases h1 : dateFromTime (localTime t) = dateFromTime (localTime u) <;>
    by_cases h2 : monthFromTime (localTime t) = monthFromTime (localTime u) <;>
    by_cases h3 : yearFromTime (localTime t) = yearFromTime (localTime u) <;> simp [h1, h2, h3]

/-- `sameDay` compares local calendar days: on two valid dates it answers whether their wall clocks are on the same day,
whatever the times and the offsets. -/
theorem sameDay_eq (c : Clock) (a b : Cell) {t u : Int} (ha : a.tv = .int t) (hb : b.tv = .int u) :
    SameDay.sameDay c (some (.object a)) (.val (.object b)) =
      pure (decide (day (localTime t) = day (localTime u))) := by
  rw [sameDay_run c a b ha hb]
  congr 1
  exact decide_eq_decide.mpr (same_fields_iff _ _)

/-- **D-13 §6, property 3, first half** (`sameDay.spec.ts`, "can determine two dates are the exact same"): a valid date is
on the same day as itself. -/
theorem sameDay_refl (c : Clock) (d : Cell) (valid : d.tv ≠ .nan) :
    SameDay.sameDay c (some (.object d)) (.val (.object d)) = pure true := by
  rcases cell_cases d with h | ⟨t, h⟩
  · exact absurd h valid
  · rw [sameDay_eq c d d h h]; simp

/-- The validity premise of `sameDay_refl` is needed: an invalid date is not on the same day as itself. -/
theorem sameDay_invalid (c : Clock) (a b : Cell) (h : a.tv = .nan ∨ b.tv = .nan) :
    SameDay.sameDay c (some (.object a)) (.val (.object b)) = pure false := by
  have hg : (JsNum.strictEq (getDate a) (getDate b) : JsResult TslValue Bool) = pure false := by
    unfold getDate localField
    rcases h with h | h <;> rw [h]
    · rfl
    · rcases cell_cases a with h' | ⟨t, h'⟩ <;> rw [h'] <;> rfl
  unfold SameDay.sameDay
  simp only [Option.map, Nilable.ofNullOption, Nilable.map, date_object, pure_bind, hg]
  rfl

/-! ## `addDay` -/

theorem addDay_run (c : Clock) (d : Cell) (n : JsNum) :
    AddDay.addDay c (.val (.object d)) (some n) =
      (JsNum.add (getDate d) n >>= fun k => ofTime =<< setDate d k) := by
  unfold AddDay.addDay
  simp only [Nilable.map, date_object, pure_bind, bind_pure]
  rfl

/-- The local time `addDay(d, n)` asks for: `n` days after `d`'s. -/
theorem shifted_wall (L n : Int) :
    dateDay (yearFromTime L) (monthFromTime L) (dateFromTime L + n) * msPerDay + timeWithinDay L = L + n * msPerDay := by
  have hs := (split_day L).1
  rw [dateDay_shift, ← (day_eq_fields L).1, Int.add_mul]
  omega

theorem addDay_value {c : Clock} {d e : Cell} {t n : Int} (hd : d.tv = .int t)
    (h : AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e) :
    e = cellOfInt (utcOfLocal (localTime t + n * msPerDay)) := by
  rw [addDay_run] at h
  obtain ⟨k, h1, h2⟩ := (Spec.bind_eq_pure_iff _ _ _).mp h
  unfold getDate at h1
  rw [localField_of hd] at h1
  rw [add_inv h1] at h2
  have := setDate_inv hd h2
  rw [shifted_wall] at this
  exact this

/-- `addDay.spec.ts` ("gets the next day by providing specified positive / negative number of days"): the wall clock of
`addDay(d, n)` is `n` calendar days after `d`'s, at the same time of day, when that wall-clock time is not in a gap. -/
theorem addDay_wallClock {c : Clock} {d e : Cell} {n : Int} (gap : DaysLater d n)
    (h : AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e) (valid : e.tv ≠ .nan) :
    ∃ t u, d.tv = .int t ∧ e.tv = .int u ∧ localTime u = localTime t + n * msPerDay := by
  obtain ⟨t, u, hd, hu⟩ := gap
  have he := addDay_value hd h
  rw [he] at valid ⊢
  exact ⟨t, _, hd, (cellOfInt_valid valid).1, (utcOfLocal_hit _ u hu).1⟩

/-- `addDay(d, n)` returns a date (no throw, no model fault) whenever the wall-clock time it asks for is within a day of
the time values. -/
theorem addDay_returns (c : Clock) (d : Cell) {t n : Int} (hd : d.tv = .int t)
    (h0 : -(maxTimeValue + msPerDay) ≤ localTime t + n * msPerDay)
    (h1 : localTime t + n * msPerDay ≤ maxTimeValue + msPerDay) :
    ∃ e, AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e := by
  have hr := cell_range hd
  have hn := localTime_near t
  have hf := day_eq_fields (localTime t)
  have hl := monthLength_bound (yearFromTime (localTime t)) (monthFromTime (localTime t))
  have hn' : -300000000 ≤ n ∧ n ≤ 300000000 := by unfold msPerDay maxTimeValue at *; omega
  refine ⟨cellOfInt (utcOfLocal (localTime t + n * msPerDay)), ?_⟩
  rw [addDay_run]
  unfold getDate
  rw [localField_of hd, add_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)
    (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind]
  have hs := setDate_ok (ε := TslValue) hd (dt := dateFromTime (localTime t) + n) (by omega)
    (by rw [shifted_wall]; unfold msPerDay maxTimeValue at *; omega)
  rw [shifted_wall] at hs
  exact hs

/-- **D-13 §6, property 3, second half** (`sameDay.spec.ts`, "evaluates false for two adjacent days"): a date and the date
`addDay` gives for `n ≠ 0` days later (one, in the registered property) are not on the same day, when the wall-clock time
asked for is not in a gap. -/
theorem sameDay_addDay (c c' : Clock) (d e : Cell) (n : Int) (hn : n ≠ 0) (gap : DaysLater d n)
    (h : AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e) :
    SameDay.sameDay c' (some (.object d)) (.val (.object e)) = pure false := by
  by_cases valid : e.tv = .nan
  · exact sameDay_invalid c' d e (Or.inr valid)
  · obtain ⟨t, u, hd, he, hw⟩ := addDay_wallClock gap h valid
    rw [sameDay_eq c' d e hd he]
    congr 1
    refine decide_eq_false ?_
    rw [hw]
    have hs := split_day (localTime t)
    have := day_make (day (localTime t) + n) (timeWithinDay (localTime t)) hs.2.1 hs.2.2
    rw [show localTime t + n * msPerDay = (day (localTime t) + n) * msPerDay + timeWithinDay (localTime t) by
      rw [Int.add_mul]; omega, this.1]
    omega

/-! ## `diffDays` (D-13 §6, property 4) -/

/-- `getTimezoneOffset` is a whole number of minutes, or a fraction. -/
theorem offset_cases {d : Cell} {t : Int} (hd : d.tv = .int t) (rt : -maxTimeValue ≤ t ∧ t ≤ maxTimeValue)
    (nt : t - msPerDay < localTime t ∧ localTime t < t + msPerDay) :
    ∃ f, getTimezoneOffset d =
      if (t - localTime t) % msPerMinute = 0 then .int ((t - localTime t) / msPerMinute) else .frac f := by
  unfold getTimezoneOffset; rw [hd]
  by_cases a : (t - localTime t) % msPerMinute = 0
  · exact ⟨.oneHalf, by simp only [a, ite_true]⟩
  · obtain ⟨f, hf⟩ := JsNum.ofRatio_frac (decide (t - localTime t < 0)) (t - localTime t).natAbs msPerMinute.natAbs
      (by unfold msPerDay at nt; omega) (by decide) (by decide)
      (by rw [Int.natAbs_dvd_natAbs]; exact fun h => a (Int.emod_eq_zero_of_dvd h))
    exact ⟨f, by simp only [a, ite_false, hf]⟩

/-- **`diffDays(addDay(d, n), d)`, with no premise on the offsets**: `n`, except that the model stops (it does not answer)
when `getTimezoneOffset` of one of the two dates is not a whole number of minutes: `JsNum` does no arithmetic on a fraction. -/
theorem diffDays_addDay_outcome (c c' : Clock) (d e : Cell) (n : Int) (hn : -100000000 ≤ n ∧ n ≤ 100000000)
    (gap : DaysLater d n) (h : AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e) (valid : e.tv ≠ .nan) :
    DiffDays.diffDays c' (some (.object e)) (.val (.object d)) none =
      if (getTimezoneOffset d).isFraction ∨ (getTimezoneOffset e).isFraction then failModel .nonIntegral else pure (.int n) := by
  obtain ⟨t, u, hd, he, hw⟩ := addDay_wallClock gap h valid
  have rt := cell_range hd
  have ru := cell_range he
  have nt := localTime_near t
  have nu := localTime_near u
  have run : DiffDays.diffDays c' (some (.object e)) (.val (.object d)) none =
      (JsNum.sub (getTimezoneOffset d) (getTimezoneOffset e) >>= fun o => JsNum.mul o (.int 60000) >>= fun o =>
        JsNum.sub (.int u) (.int t) >>= fun r => JsNum.add r o >>= fun r => JsNum.div r (.int 86400000) >>= fun q =>
          DiffRound.diffRound q none) := by
    unfold DiffDays.diffDays
    simp only [Option.map, Nilable.ofNullOption, Nilable.map, date_object, pure_bind, timeValue, hd, he]
  obtain ⟨f, zd⟩ := offset_cases hd rt nt
  obtain ⟨g, ze⟩ := offset_cases he ru nu
  rw [run, zd, ze]
  by_cases a : (t - localTime t) % msPerMinute = 0 <;> by_cases b : (u - localTime u) % msPerMinute = 0
  · simp only [a, b, ite_true, JsNum.isFraction_int, Bool.false_eq_true, or_self, ite_false]
    obtain ⟨p, hp⟩ : ∃ p, p = (t - localTime t) / msPerMinute := ⟨_, rfl⟩
    obtain ⟨q, hq⟩ : ∃ q, q = (u - localTime u) / msPerMinute := ⟨_, rfl⟩
    have ep : p * 60000 = t - localTime t := by unfold msPerMinute at *; omega
    have eq' : q * 60000 = u - localTime u := by unfold msPerMinute at *; omega
    rw [← hp, ← hq]
    clear hp hq zd ze run a b
    unfold msPerDay maxTimeValue at *
    rw [sub_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)
      (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind,
      mul_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by decide)
        (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind,
      sub_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)
        (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind,
      add_ok (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega) (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega)
        (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind,
      show u - t + (p - q) * 60000 = n * 86400000 by omega,
      div_days (by unfold JsNum.safeInt JsNum.MAX_SAFE; omega), pure_bind, diffRound_int]
  · simp only [a, b, ite_true, ite_false, JsNum.isFraction_frac, or_true]; rfl
  · simp only [a, b, ite_true, ite_false, JsNum.isFraction_frac, true_or]; rfl
  · simp only [a, b, ite_false, JsNum.isFraction_frac, or_self, ite_true]; rfl

/-- **D-13 §6, property 4** (`diffDays.spec.ts`, "difference is 3 days", "counts whole days across a DST change",
`diffDays(addDay(…, -28))` is -28): `diffDays(addDay(d, n), d) = n` in every zone, also when the offset changes between
the two dates. -/
theorem diffDays_addDay (c c' : Clock) (d e : Cell) (n : Int) (hn : -100000000 ≤ n ∧ n ≤ 100000000)
    (gap : DaysLater d n) (h : AddDay.addDay c (.val (.object d)) (some (.int n)) = pure e) (valid : e.tv ≠ .nan)
    (minutes : (getTimezoneOffset d).isFraction = false ∧ (getTimezoneOffset e).isFraction = false) :
    DiffDays.diffDays c' (some (.object e)) (.val (.object d)) none = pure (.int n) := by
  rw [diffDays_addDay_outcome c c' d e n hn gap h valid, ite_eq_right (by simp [minutes.1, minutes.2])]

end

end TempoProofs
