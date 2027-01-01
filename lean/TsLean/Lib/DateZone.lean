import TsLean.Lib.Date

/-!
`TsLean.Lib.DateZone` — local time behind a parametric time zone (T-P6-54,
realm assumption 8, EL-COMP-007 §10; ECMA-262 §21.4.1.25-26).

Realm assumption 8 says: every local-time operation of a run reads one host
time-zone offset function, which does not change during the run, and
`LocalTime` and `UTC` are computed from it as ECMA-262 §21.4.1.25-26 specify.
The model therefore takes the zone as a parameter, `Zone`, and every
local-time member (`getHours`, `setDate`, `getTimezoneOffset`, …) is a
function of it. Every theorem about translated code quantifies over all
zones; only the DRT and the Node grids instantiate one (`Zone.ofTable`).

**What a `Zone` is (D-17).** An offset function `off` (integral milliseconds,
`|off t| < msPerDay`) and a segment hint `next` with `t < next t` on which
`off` is constant from `t` up to `next t`. The hint restricts nothing: every
offset function has one (`next t = t + 1`, `Zone.ofOff`); it only lets the
model walk a window of instants in segments instead of one millisecond at a
time. Whole-minute offsets, a ±14 h range and at most one transition per day
are not assumed.

**`UTC` is derived from `off`.** It is not a second parameter and it is not
`t - off t` (that is wrong in every DST zone). `utcOfLocal` walks the instants that
can have local time `x` (they lie within a day of `x`) and returns, per
§21.4.1.26: the earliest instant whose local time is `x` (an overlap has
several); in a gap (no instant has local time `x`), `x` minus the offset
before the transition: the offset of the last instant whose local time is the
last representable local time before `x`. `utcOfLocal_hit` and `utcOfLocal_gap` prove that
characterisation for every zone; `localTime_utcOfLocal` is the round trip, under the
hypothesis that `x` is a local time at all.
-/
namespace TsLean

namespace JsDate

/-- A host time zone (realm.8): the offset function and its segment hint. -/
class Zone where
  /-- The offset of local time from UTC at an instant, in ms (§21.4.1.25 `offsetMs`). -/
  off : Int → Int
  /-- Every offset is less than a day in magnitude (§21.4.1.20 GetNamedTimeZoneOffsetNanoseconds). -/
  off_bound : ∀ t, -msPerDay < off t ∧ off t < msPerDay
  /-- A segment hint: an instant after `t` up to which the offset does not change. -/
  next : Int → Int
  next_gt : ∀ t, t < next t
  next_const : ∀ t v, t ≤ v → v < next t → off v = off t

/-- Every offset function bounded by a day is a zone: the hint `t + 1` is always valid. -/
@[instance_reducible] def Zone.ofOff (off : Int → Int) (bound : ∀ t, -msPerDay < off t ∧ off t < msPerDay) : Zone where
  off := off
  off_bound := bound
  next := fun t => t + 1
  next_gt := fun t => by omega
  next_const := fun t v h1 h2 => by have : v = t := by omega
                                    rw [this]

/-- The least element of a list of integers. -/
def lmin : List Int → Option Int
  | [] => none
  | x :: xs => some ((lmin xs).elim x (min x))

/-- The greatest element of a list of integers. -/
def lmax : List Int → Option Int
  | [] => none
  | x :: xs => some ((lmax xs).elim x (max x))

theorem lmin_spec : ∀ (l : List Int) (m : Int), lmin l = some m → m ∈ l ∧ ∀ y ∈ l, m ≤ y
  | [], m, h => by simp [lmin] at h
  | x :: xs, m, h => by
    simp only [lmin, Option.some.injEq] at h
    cases hx : lmin xs with
    | none =>
      rw [hx] at h; simp only [Option.elim] at h; subst h
      have : xs = [] := by cases xs with
        | nil => rfl
        | cons _ _ => simp [lmin] at hx
      subst this; simp
    | some m' =>
      rw [hx] at h; simp only [Option.elim] at h; subst h
      obtain ⟨hm, hle⟩ := lmin_spec xs m' hx
      refine ⟨?_, ?_⟩
      · by_cases hc : x ≤ m'
        · rw [Int.min_eq_left hc]; exact List.mem_cons_self ..
        · rw [Int.min_eq_right (by omega)]; exact List.mem_cons_of_mem _ hm
      · intro y hy
        rcases List.mem_cons.mp hy with rfl | hy
        · exact Int.min_le_left _ _
        · exact Int.le_trans (Int.min_le_right _ _) (hle y hy)

theorem lmax_spec : ∀ (l : List Int) (m : Int), lmax l = some m → m ∈ l ∧ ∀ y ∈ l, y ≤ m
  | [], m, h => by simp [lmax] at h
  | x :: xs, m, h => by
    simp only [lmax, Option.some.injEq] at h
    cases hx : lmax xs with
    | none =>
      rw [hx] at h; simp only [Option.elim] at h; subst h
      have : xs = [] := by cases xs with
        | nil => rfl
        | cons _ _ => simp [lmax] at hx
      subst this; simp
    | some m' =>
      rw [hx] at h; simp only [Option.elim] at h; subst h
      obtain ⟨hm, hle⟩ := lmax_spec xs m' hx
      refine ⟨?_, ?_⟩
      · by_cases hc : m' ≤ x
        · rw [Int.max_eq_left hc]; exact List.mem_cons_self ..
        · rw [Int.max_eq_right (by omega)]; exact List.mem_cons_of_mem _ hm
      · intro y hy
        rcases List.mem_cons.mp hy with rfl | hy
        · exact Int.le_max_left _ _
        · exact Int.le_trans (hle y hy) (Int.le_max_right _ _)

theorem lmin_some_of_mem (l : List Int) (y : Int) (h : y ∈ l) : ∃ m, lmin l = some m := by
  cases l with
  | nil => simp at h
  | cons x xs => exact ⟨_, rfl⟩

theorem lmax_some_of_mem (l : List Int) (y : Int) (h : y ∈ l) : ∃ m, lmax l = some m := by
  cases l with
  | nil => simp at h
  | cons x xs => exact ⟨_, rfl⟩

section
variable [z : Zone]

/-- `LocalTime(t)` (§21.4.1.25): `t + offsetMs`. -/
def localTime (t : Int) : Int := t + z.off t

/-- The segments `(start, stop, offset)` covering the instants `[a, hi)`, in order:
`off` is `offset` on each `[start, stop)`. -/
def segs (a hi : Int) : List (Int × Int × Int) :=
  if a < hi then
    (a, min (z.next a) hi, z.off a) :: segs (z.next a) hi
  else []
termination_by (hi - a).toNat
decreasing_by have := z.next_gt a; omega

theorem segs_sound (a hi : Int) :
    ∀ s ∈ segs a hi, ∀ v, s.1 ≤ v → v < s.2.1 → z.off v = s.2.2 := by
  induction a using segs.induct (hi := hi) with
  | case1 a h ih =>
    intro s hs v h1 h2
    rw [segs, ite_eq_left h] at hs
    rcases List.mem_cons.mp hs with rfl | hs
    · simp only at h1 h2 ⊢
      exact z.next_const a v h1 (by omega)
    · exact ih s hs v h1 h2
  | case2 a h =>
    intro s hs
    rw [segs, ite_eq_right h] at hs
    simp at hs

theorem segs_cover (a hi : Int) :
    ∀ v, a ≤ v → v < hi → ∃ s ∈ segs a hi, s.1 ≤ v ∧ v < s.2.1 := by
  induction a using segs.induct (hi := hi) with
  | case1 a h ih =>
    intro v h1 h2
    rw [segs, ite_eq_left h]
    by_cases hv : v < z.next a
    · exact ⟨_, List.mem_cons_self .., by simp only; omega⟩
    · obtain ⟨s, hs, hs'⟩ := ih v (by omega) h2
      exact ⟨s, List.mem_cons_of_mem _ hs, hs'⟩
  | case2 a h =>
    intro v h1 h2
    omega

/-- The instants in the segments whose local time is `x`. -/
def hits (ss : List (Int × Int × Int)) (x : Int) : List Int :=
  ss.filterMap fun s => if s.1 ≤ x - s.2.2 ∧ x - s.2.2 < s.2.1 then some (x - s.2.2) else none

/-- For each segment with a local time before `x`, its last local time before `x`. -/
def below (ss : List (Int × Int × Int)) (x : Int) : List Int :=
  ss.filterMap fun s => if s.1 < s.2.1 ∧ s.1 + s.2.2 < x then some (min (s.2.1 + s.2.2) x - 1) else none

theorem hits_sound (a hi x : Int) : ∀ u ∈ hits (segs a hi) x, u + z.off u = x := by
  intro u hu
  simp only [hits, List.mem_filterMap] at hu
  obtain ⟨s, hs, he⟩ := hu
  split at he
  · rename_i hc
    cases he
    have := segs_sound a hi s hs (x - s.2.2) hc.1 hc.2
    omega
  · cases he

theorem hits_complete (a hi x u : Int) (h1 : a ≤ u) (h2 : u < hi) (hx : u + z.off u = x) :
    u ∈ hits (segs a hi) x := by
  obtain ⟨s, hs, hl, hr⟩ := segs_cover a hi u h1 h2
  have ho := segs_sound a hi s hs u hl hr
  simp only [hits, List.mem_filterMap]
  refine ⟨s, hs, ?_⟩
  rw [ite_eq_left (by omega)]
  congr 1
  omega

theorem below_sound (a hi x : Int) :
    ∀ r ∈ below (segs a hi) x, r < x ∧ ∃ v, a ≤ v ∧ v < hi ∧ v + z.off v = r := by
  intro r hr
  simp only [below, List.mem_filterMap] at hr
  obtain ⟨s, hs, he⟩ := hr
  split at he
  · rename_i hc
    cases he
    refine ⟨by omega, min (s.2.1 + s.2.2) x - 1 - s.2.2, ?_⟩
    have hv := segs_sound a hi s hs (min (s.2.1 + s.2.2) x - 1 - s.2.2) (by omega) (by omega)
    have hs1 : a ≤ s.1 ∧ s.2.1 ≤ hi := segs_range a hi s hs
    omega
  · cases he
where
  segs_range (a hi : Int) : ∀ s ∈ segs a hi, a ≤ s.1 ∧ s.2.1 ≤ hi := by
    induction a using segs.induct (hi := hi) with
    | case1 a h ih =>
      intro s hs
      rw [segs, ite_eq_left h] at hs
      rcases List.mem_cons.mp hs with rfl | hs
      · simp only; omega
      · have := ih s hs; have := z.next_gt a; omega
    | case2 a h =>
      intro s hs
      rw [segs, ite_eq_right h] at hs
      simp at hs

theorem below_complete (a hi x v : Int) (h1 : a ≤ v) (h2 : v < hi) (hx : v + z.off v < x) :
    ∃ r ∈ below (segs a hi) x, v + z.off v ≤ r := by
  obtain ⟨s, hs, hl, hr⟩ := segs_cover a hi v h1 h2
  have ho := segs_sound a hi s hs v hl hr
  refine ⟨min (s.2.1 + s.2.2) x - 1, ?_, by omega⟩
  simp only [below, List.mem_filterMap]
  exact ⟨s, hs, by rw [ite_eq_left (by omega)]⟩

/-- The instants that can have local time `x`, or the last local time before it, all lie in this window. -/
def window (x : Int) : List (Int × Int × Int) := segs (x - 3 * msPerDay) (x + msPerDay)

/-- `UTC(t)` (§21.4.1.26) of an integral local time `x`, derived from `off`: the earliest instant whose local time is
`x`; in a gap, `x` minus the offset of the last instant whose local time is the last local time before `x`. The two
fallbacks to `x` are unreachable (`utcOfLocal_hit`, `utcOfLocal_gap`). -/
def utcOfLocal (x : Int) : Int :=
  let ss := window x
  match lmin (hits ss x) with
  | some u => u
  | none =>
    match lmax (below ss x) with
    | none => x
    | some tb =>
      match lmax (hits ss tb) with
      | some ub => x - z.off ub
      | none => x

/-- An instant whose local time is `x` lies in `window x`. -/
theorem in_window (x u : Int) (h : u + z.off u = x) : x - 3 * msPerDay ≤ u ∧ u < x + msPerDay := by
  have := z.off_bound u
  unfold msPerDay at *
  omega

/-- §21.4.1.26 when `x` is a local time: `utcOfLocal x` is an instant whose local time is `x`, the earliest one (an overlap
has several). -/
theorem utcOfLocal_hit (x u : Int) (h : u + z.off u = x) :
    utcOfLocal x + z.off (utcOfLocal x) = x ∧ utcOfLocal x ≤ u := by
  have hw := in_window x u h
  have hm := hits_complete (x - 3 * msPerDay) (x + msPerDay) x u hw.1 hw.2 h
  obtain ⟨m, hmin⟩ := lmin_some_of_mem _ u hm
  obtain ⟨hmem, hle⟩ := lmin_spec _ m hmin
  have hutc : utcOfLocal x = m := by
    unfold utcOfLocal window
    simp only
    rw [hmin]
  rw [hutc]
  exact ⟨hits_sound _ _ x m hmem, hle u hm⟩

/-- §21.4.1.26 in a gap (no instant has local time `x`): `utcOfLocal x` is `x` minus the offset of `ub`, the last instant
whose local time is `tb`, and `tb` is the last local time before `x` (no local time lies strictly between them). -/
theorem utcOfLocal_gap (x : Int) (h : ∀ u, u + z.off u ≠ x) :
    ∃ tb ub, tb < x ∧ ub + z.off ub = tb ∧ (∀ s, tb < s → s < x → ∀ u, u + z.off u ≠ s) ∧
      (∀ u, u + z.off u = tb → u ≤ ub) ∧ utcOfLocal x = x - z.off ub := by
  have hd : msPerDay = 86400000 := rfl
  let a := x - 3 * msPerDay
  let hi := x + msPerDay
  -- no hits
  have hnone : lmin (hits (segs a hi) x) = none := by
    cases hl : lmin (hits (segs a hi) x) with
    | none => rfl
    | some m =>
      exact absurd (hits_sound a hi x m (lmin_spec _ m hl).1) (h m)
  -- the instant x - msPerDay has a local time before x
  have hb1 := z.off_bound (x - msPerDay)
  obtain ⟨r1, hr1, hr1le⟩ := below_complete a hi x (x - msPerDay) (by omega) (by omega) (by omega)
  obtain ⟨tb, htb⟩ := lmax_some_of_mem _ r1 hr1
  obtain ⟨htbmem, htbmax⟩ := lmax_spec _ tb htb
  obtain ⟨htbx, v, hva, hvhi, hv⟩ := below_sound a hi x tb htbmem
  have htb_lo : x - 2 * msPerDay < tb := by have := htbmax r1 hr1; omega
  -- every instant with local time tb lies in the window
  have hwin : ∀ u, u + z.off u = tb → a ≤ u ∧ u < hi := by
    intro u hu; have := z.off_bound u; constructor <;> omega
  have hvh := hits_complete a hi tb v (hwin v hv).1 (hwin v hv).2 hv
  obtain ⟨ub, hub⟩ := lmax_some_of_mem _ v hvh
  obtain ⟨hubmem, hubmax⟩ := lmax_spec _ ub hub
  refine ⟨tb, ub, htbx, hits_sound a hi tb ub hubmem, ?_, ?_, ?_⟩
  · intro s hs1 hs2 u hu
    have hb := z.off_bound u
    obtain ⟨r, hr, hrle⟩ := below_complete a hi x u (by omega) (by omega) (by omega)
    have := htbmax r hr
    omega
  · intro u hu
    exact hubmax u (hits_complete a hi tb u (hwin u hu).1 (hwin u hu).2 hu)
  · unfold utcOfLocal window
    simp only
    show (match lmin (hits (segs a hi) x) with
      | some u => u
      | none => match lmax (below (segs a hi) x) with
        | none => x
        | some tb => match lmax (hits (segs a hi) tb) with
          | some ub => x - z.off ub
          | none => x) = x - z.off ub
    rw [hnone, htb]
    simp only
    rw [hub]

/-- The round trip `LocalTime(UTC(x)) = x`, for a local time `x` that some instant has (never in a gap). -/
theorem localTime_utcOfLocal (x : Int) (h : ∃ u, localTime u = x) : localTime (utcOfLocal x) = x := by
  obtain ⟨u, hu⟩ := h
  exact (utcOfLocal_hit x u hu).1

/-! ### Local-time members of `Date` (§21.4.4) -/

/-- A local field of a date: `f (LocalTime t)`, NaN for an invalid date. -/
def localField (f : Int → Int) (d : Cell) : JsNum :=
  match d.tv with
  | .int t => .int (f (localTime t))
  | _ => .nan

/-- `getFullYear` (§21.4.4.4). -/
def getFullYear (d : Cell) : JsNum := localField yearFromTime d
/-- `getMonth` (§21.4.4.8). -/
def getMonth (d : Cell) : JsNum := localField monthFromTime d
/-- `getDate` (§21.4.4.2). -/
def getDate (d : Cell) : JsNum := localField dateFromTime d
/-- `getDay` (§21.4.4.3). -/
def getDay (d : Cell) : JsNum := localField weekDay d
/-- `getHours` (§21.4.4.5). -/
def getHours (d : Cell) : JsNum := localField hourFromTime d
/-- `getMinutes` (§21.4.4.7). -/
def getMinutes (d : Cell) : JsNum := localField minFromTime d
/-- `getSeconds` (§21.4.4.9). -/
def getSeconds (d : Cell) : JsNum := localField secFromTime d
/-- `getMilliseconds` (§21.4.4.6). -/
def getMilliseconds (d : Cell) : JsNum := localField msFromTime d

/-- `getTimezoneOffset`, as Node answers it: `(t - LocalTime(t)) / msPerMinute` cut toward zero to whole minutes.
§21.4.4.11 has the exact quotient, which is not whole where the offset of the zone has seconds. V8 divides two integers
(`DateCache::TimezoneOffset`, `src/date/date.h`), so it never gives a fraction or `-0`, and the model follows V8 (spec
007 §10, T-P6-852). NaN for an invalid date. -/
def getTimezoneOffset (d : Cell) : JsNum :=
  match d.tv with
  | .int t => .int (Int.tdiv (t - localTime t) msPerMinute)
  | _ => .nan

/-- `TimeClip(UTC(date))` of a local `MakeDate` result. -/
def clipLocal (d time : Int) : JsResult ε JsNum := do
  let v ← makeDate d time
  pure (timeClip (utcOfLocal v))

/-- `d.setMilliseconds(ms)` (§21.4.4.23): NaN stays NaN. -/
def setMilliseconds (d : Cell) (ms : JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 => withInts [ms] fun
      | [ms] => do
        let t := localTime t0
        let tm ← makeTime (hourFromTime t) (minFromTime t) (secFromTime t) ms
        clipLocal (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setSeconds(s, ms?)` (§21.4.4.26): an absent `ms` is the date's local one. -/
def setSeconds (d : Cell) (s : JsNum) (ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 =>
    let t := localTime t0
    withInts [s, ms.getD (.int (msFromTime t))] fun
      | [s, ms] => do let tm ← makeTime (hourFromTime t) (minFromTime t) s ms; clipLocal (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setMinutes(m, s?, ms?)` (§21.4.4.24): absent fields are the date's local ones. -/
def setMinutes (d : Cell) (m : JsNum) (s ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 =>
    let t := localTime t0
    withInts [m, s.getD (.int (secFromTime t)), ms.getD (.int (msFromTime t))] fun
      | [m, s, ms] => do let tm ← makeTime (hourFromTime t) m s ms; clipLocal (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setHours(h, m?, s?, ms?)` (§21.4.4.22): absent fields are the date's local ones. -/
def setHours (d : Cell) (h : JsNum) (m s ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 =>
    let t := localTime t0
    withInts [h, m.getD (.int (minFromTime t)), s.getD (.int (secFromTime t)), ms.getD (.int (msFromTime t))] fun
      | [h, m, s, ms] => do let tm ← makeTime h m s ms; clipLocal (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setDate(dt)` (§21.4.4.20). -/
def setDate (d : Cell) (dt : JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 =>
    let t := localTime t0
    withInts [dt] fun
      | [dt] => do let dd ← makeDay (yearFromTime t) (monthFromTime t) dt; clipLocal dd (timeWithinDay t)
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setMonth(m, dt?)` (§21.4.4.25): an absent date is the date's local one. -/
def setMonth (d : Cell) (m : JsNum) (dt : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t0 =>
    let t := localTime t0
    withInts [m, dt.getD (.int (dateFromTime t))] fun
      | [m, dt] => do let dd ← makeDay (yearFromTime t) m dt; clipLocal dd (timeWithinDay t)
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setFullYear(y, m?, dt?)` (§21.4.4.21): an invalid date starts from `+0` (step 4: `t` is `+0`, not
`LocalTime(+0)`), a valid one from its local time; absent fields are that time's. -/
def setFullYear (d : Cell) (y : JsNum) (m dt : Option JsNum) : JsResult ε JsNum :=
  let t : Int := match d.tv with | .int t0 => localTime t0 | _ => 0
  withInts [y, m.getD (.int (monthFromTime t)), dt.getD (.int (dateFromTime t))] fun
    | [y, m, dt] => do let dd ← makeDay y m dt; clipLocal dd (timeWithinDay t)
    | _ => pure .nan

end

/-! ### Zones from an offset table (the DRT and the grids) -/

/-- An offset clamped strictly inside a day (a table from the host never needs it; it makes every table a zone). -/
def clampOff (o : Int) : Int := max (-(msPerDay - 1)) (min (msPerDay - 1) o)

/-- The offset of a table at `t`: the offset of the last transition at or before `t` (transitions ascending), else
the initial offset. -/
def tableOff (o0 : Int) (ts : List (Int × Int)) (t : Int) : Int :=
  clampOff ((ts.filter (fun e => decide (e.1 ≤ t))).foldl (fun _ e => e.2) o0)

/-- The first transition after `t`, or a day after `t` when there is none. -/
def tableNext (ts : List (Int × Int)) (t : Int) : Int :=
  (ts.filter (fun e => decide (t < e.1))).foldl (fun acc e => min acc e.1) (t + msPerDay)

theorem foldl_min_gt (t : Int) : ∀ (l : List (Int × Int)) (acc : Int), t < acc → (∀ e ∈ l, t < e.1) →
    t < l.foldl (fun acc e => min acc e.1) acc
  | [], _, h, _ => h
  | e :: l, acc, h, hl => by
    simp only [List.foldl]
    apply foldl_min_gt t l
    · have := hl e (List.mem_cons_self ..); omega
    · intro e' he'; exact hl e' (List.mem_cons_of_mem _ he')

theorem foldl_min_le : ∀ (l : List (Int × Int)) (acc : Int), (l.foldl (fun acc e => min acc e.1) acc) ≤ acc ∧
    ∀ e ∈ l, l.foldl (fun acc e => min acc e.1) acc ≤ e.1
  | [], _ => by simp
  | e :: l, acc => by
    simp only [List.foldl]
    obtain ⟨h1, h2⟩ := foldl_min_le l (min acc e.1)
    refine ⟨by omega, ?_⟩
    intro e' he'
    rcases List.mem_cons.mp he' with rfl | he'
    · omega
    · exact h2 e' he'

theorem tableNext_gt (ts : List (Int × Int)) (t : Int) : t < tableNext ts t := by
  unfold tableNext
  apply foldl_min_gt
  · unfold msPerDay; omega
  · intro e he; simpa using (List.mem_filter.mp he).2

theorem tableNext_le (ts : List (Int × Int)) (t : Int) : ∀ e ∈ ts, t < e.1 → tableNext ts t ≤ e.1 := by
  intro e he hlt
  unfold tableNext
  exact (foldl_min_le _ _).2 e (List.mem_filter.mpr ⟨he, by simpa using hlt⟩)

theorem tableOff_const (o0 : Int) (ts : List (Int × Int)) (t v : Int) (h1 : t ≤ v) (h2 : v < tableNext ts t) :
    tableOff o0 ts v = tableOff o0 ts t := by
  unfold tableOff
  congr 2
  apply List.filter_congr
  intro e he
  have := tableNext_le ts t e he
  by_cases hc : e.1 ≤ t
  · simp only [decide_eq_decide]; omega
  · simp only [decide_eq_decide]; constructor
    · intro hv; have := this (by omega); omega
    · intro ht; omega

theorem clampOff_bound (o : Int) : -msPerDay < clampOff o ∧ clampOff o < msPerDay := by
  unfold clampOff msPerDay; omega

/-- The zone of an offset table: the initial offset `o0` and the transitions `(instant, offset)`, ascending. -/
@[instance_reducible] def Zone.ofTable (o0 : Int) (ts : List (Int × Int)) : Zone where
  off := tableOff o0 ts
  off_bound := fun _ => clampOff_bound _
  next := tableNext ts
  next_gt := tableNext_gt ts
  next_const := fun t v h1 h2 => tableOff_const o0 ts t v h1 h2

/-- The 400-year cycle of the Gregorian calendar in ms (146097 days, a whole number of weeks): a daylight-saving rule
"the last Sunday of March" falls on the same instants, shifted, in every cycle. -/
def gregorianCycle : Int := 146097 * msPerDay

/-- The instant of the cycle starting at `s` that `t` falls on. -/
def cycleAt (s t : Int) : Int := s + (t - s) % gregorianCycle

/-- `z` before the instant `s`, and from `s` on the offsets `tail` has in `[s, s + gregorianCycle)`, repeated for ever:
a host zone after the last instant its table spans, where only its final rules apply (T-P6-80). -/
@[instance_reducible] def Zone.withTail (z : Zone) (s : Int) (tail : Zone) : Zone where
  off t := if t < s then z.off t else tail.off (cycleAt s t)
  off_bound t := by
    split
    · exact z.off_bound t
    · exact tail.off_bound _
  next t := if t < s then min (z.next t) s
    else t + (min (tail.next (cycleAt s t)) (s + gregorianCycle) - cycleAt s t)
  next_gt t := by
    split
    · have := z.next_gt t; omega
    · have := tail.next_gt (cycleAt s t)
      have : cycleAt s t < s + gregorianCycle := by unfold cycleAt gregorianCycle msPerDay; omega
      omega
  next_const t v h1 h2 := by
    split at h2
    · rename_i ht
      rw [ite_eq_left ht, ite_eq_left (by omega)]
      exact z.next_const t v h1 (by omega)
    · rename_i ht
      rw [ite_eq_right ht, ite_eq_right (by omega)]
      have hv : cycleAt s v = cycleAt s t + (v - t) := by unfold cycleAt gregorianCycle msPerDay at *; omega
      exact tail.next_const _ _ (by omega) (by omega)

/-- The zone of an offset table written `o0;t1:o1;t2:o2;…` (integral ms: the initial offset, then each transition's
instant and new offset). -/
def Zone.parseTable (s : String) : Option Zone :=
  match s.splitOn ";" with
  | [] => none
  | first :: rest => do
    let o0 ← first.toInt?
    let ts ← rest.mapM fun p =>
      match p.splitOn ":" with
      | [a, b] => do pure ((← a.toInt?), (← b.toInt?))
      | _ => none
    pure (Zone.ofTable o0 ts)

/-- The zone a DRT run states: an offset table (`Zone.parseTable`), or `table|s|tail`, the table up to the instant `s`
and the table `tail` of the 400 years from `s`, repeated (`Zone.withTail`). -/
def Zone.parse (s : String) : Option Zone :=
  match s.splitOn "|" with
  | [table] => Zone.parseTable table
  | [table, start, tail] => do
    pure (Zone.withTail (← Zone.parseTable table) (← start.toInt?) (← Zone.parseTable tail))
  | _ => none

/-- The zone a DRT oracle runs in (realm.8, T-P6-54): the zone written in the environment variable `TSL_ZONE`
(`Zone.parse`), or UTC when it is unset. Only the DRT instantiates a zone; every theorem quantifies over all of them. -/
def Zone.ofEnv : IO Zone := do
  match (← IO.getEnv "TSL_ZONE") with
  | none => pure (Zone.ofTable 0 [])
  | some s =>
    match Zone.parse s with
    | some z => pure z
    | none => throw (IO.userError "TSL_ZONE is not an offset table `o0;t1:o1;…`, or `table|start|tail`")

end JsDate

end TsLean
