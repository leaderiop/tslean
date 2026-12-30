import TsLean.Result
import TsLean.Num

/-!
`TsLean.Lib.Date` — the time-value model of ECMAScript `Date` (T-P6-32;
ECMA-262 §21.4.1).

A `Date` object holds one *time value* (§21.4.1.1): an integral Number of
milliseconds since the epoch (1970-01-01T00:00:00Z), at most `8.64e15` in
magnitude, or NaN. Everything here is the UTC arithmetic of §21.4.1 over
mathematical integers (`Int`): `Day`, `TimeWithinDay`, the proleptic Gregorian
year/month/date decomposition, `WeekDay`, the hour/minute/second/millisecond
fields, `MakeTime`, `MakeDay`, `MakeDate`, `MakeFullYear` and `TimeClip`.
None of it reads the host: no clock, no time zone, no locale data.

The static `Date.UTC` (§21.4.3.4, the call form `Date.UTC`, `utc` below;
T-P6-32) is the first member the translator emits: tempo's core (`yearDays`,
`dayOfYear`; D-13 §6) reaches it. A `Date` object (T-P6-52, realm assumption 7,
EL-COMP-007 §10) is the cell `Cell` below: one time value with the proof that
it is one (NaN or an integer within `8.64e15`). `new Date(t)` (`ofTime`),
`new Date(d)` (`copy`), `getTime`/`valueOf` (`timeValue`), the UTC getters
and `setTime` / the `setUTC*` setters are modelled, validated against Node by
`lean/TsLean/Tests/GridDateObjects.lean` (`scripts/grids/date-objects.mjs`).
What reads the host is not here: `new Date()` and `Date.now()` read the clock,
a parameter of the translated function (`lean/TsLean/Lib/Clock.lean`), and
`Date.parse` and `new Date(s)` of a non-ISO string are
implementation-defined and fail (`lean/TsLean/Lib/DateParse.lean`). The local-time getters and setters read the host
time zone (`LocalTime`, §21.4.1.25; realm.8): they are modelled over a
parametric zone in `lean/TsLean/Lib/DateZone.lean`, never here. The decomposition functions are
validated against Node by `lean/TsLean/Tests/GridDate.lean`
(`scripts/grids/date.mjs`).

**Arithmetic.** The specification computes `MakeTime`, `MakeDay` and
`MakeDate` with IEEE 754 operations on Numbers. This model computes them
exactly over `Int` and fails `unsafeNumber` when the result of one of those
operations leaves the safe-integer range (EL-COMP-006 §1), where the double
operation could round. Its operands are integral Numbers, whose values are
exact, and an operation is correctly rounded, so a result inside that range
is the exact one: the two agree. A NaN or infinite argument makes the result NaN
(every `Make*` operation checks finiteness first, and `ToNumber` of a Number
runs no code); a finite non-integral argument fails `nonIntegral`, because
`ToIntegerOrInfinity` truncates it, which the model does not do.

**`MakeDay` range.** `MakeDay` returns NaN when the day "is not possible
because some argument is out of range" (§21.4.1.28 step 7): the bound is the
engine's. V8 accepts a year in `[-1000000, 1000000]` and a month in
`[-10000000, 10000000]`; outside them the model fails `unsupported`, so no
claim rests on an engine-defined answer.
-/
namespace TsLean

namespace JsDate

/-- `msPerDay` (§21.4.1.3). -/
def msPerDay : Int := 86400000
/-- `msPerHour` (§21.4.1.13). -/
def msPerHour : Int := 3600000
/-- `msPerMinute` (§21.4.1.13). -/
def msPerMinute : Int := 60000
/-- `msPerSecond` (§21.4.1.13). -/
def msPerSecond : Int := 1000
/-- The largest time value magnitude, 8.64 × 10^15 ms (§21.4.1.1, §21.4.1.31 TimeClip). -/
def maxTimeValue : Int := 8640000000000000

/-- `Day(t)` (§21.4.1.3): the day number containing `t`, `floor(t / msPerDay)`. -/
def day (t : Int) : Int := Int.fdiv t msPerDay

/-- `TimeWithinDay(t)` (§21.4.1.4): `t modulo msPerDay`, in `[0, msPerDay)`. -/
def timeWithinDay (t : Int) : Int := Int.fmod t msPerDay

/-- `DaysInYear(y)` (§21.4.1.5). -/
def daysInYear (y : Int) : Int :=
  if Int.fmod y 4 ≠ 0 then 365
  else if Int.fmod y 100 ≠ 0 then 366
  else if Int.fmod y 400 ≠ 0 then 365
  else 366

/-- `DayFromYear(y)` (§21.4.1.6): the day number of the first day of year `y`. -/
def dayFromYear (y : Int) : Int :=
  365 * (y - 1970) + Int.fdiv (y - 1969) 4 - Int.fdiv (y - 1901) 100 + Int.fdiv (y - 1601) 400

/-- `TimeFromYear(y)` (§21.4.1.7). -/
def timeFromYear (y : Int) : Int := msPerDay * dayFromYear y

/-- The proleptic Gregorian year of a day number (the year `YearFromTime`
names, §21.4.1.8: the largest `y` with `TimeFromYear(y) ≤ t`), by the
400-year-era decomposition (`era` = 146097 days); every division below is of
a non-negative number by a positive one except the era's, which floors. -/
def yearOfDay (d : Int) : Int :=
  let z := d + 719468
  let era := Int.fdiv z 146097
  let doe := z - era * 146097
  let yoe := (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let doy := doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp := (5 * doy + 2) / 153
  yoe + era * 400 + (if mp < 10 then 0 else 1)

/-- `YearFromTime(t)` (§21.4.1.8). -/
def yearFromTime (t : Int) : Int := yearOfDay (day t)

/-- `InLeapYear(t)` (§21.4.1.9): whether the year of `t` has 366 days. -/
def inLeapYear (t : Int) : Bool := daysInYear (yearFromTime t) == 366

/-- `DayWithinYear(t)` (§21.4.1.11): `Day(t) - DayFromYear(YearFromTime(t))`, in `[0, 365]`. -/
def dayWithinYear (t : Int) : Int := day t - dayFromYear (yearFromTime t)

/-- The day within a year on which month `m` (0–11) starts, in a leap year
when `leap` (the table of `MonthFromTime`, §21.4.1.12); 12 is the year's
length. -/
def monthStart (m : Int) (leap : Bool) : Int :=
  let l : Int := if leap then 1 else 0
  match m with
  | 0 => 0
  | 1 => 31
  | 2 => 59 + l
  | 3 => 90 + l
  | 4 => 120 + l
  | 5 => 151 + l
  | 6 => 181 + l
  | 7 => 212 + l
  | 8 => 243 + l
  | 9 => 273 + l
  | 10 => 304 + l
  | 11 => 334 + l
  | _ => 365 + l

/-- `MonthFromTime(t)` (§21.4.1.12): the month, 0 (January) to 11 (December):
the largest `m` whose start is at most `DayWithinYear(t)`. -/
def monthFromTime (t : Int) : Int :=
  let leap := inLeapYear t
  let d := dayWithinYear t
  if d < monthStart 1 leap then 0
  else if d < monthStart 2 leap then 1
  else if d < monthStart 3 leap then 2
  else if d < monthStart 4 leap then 3
  else if d < monthStart 5 leap then 4
  else if d < monthStart 6 leap then 5
  else if d < monthStart 7 leap then 6
  else if d < monthStart 8 leap then 7
  else if d < monthStart 9 leap then 8
  else if d < monthStart 10 leap then 9
  else if d < monthStart 11 leap then 10
  else 11

/-- `DateFromTime(t)` (§21.4.1.13): the day of the month, 1 to 31. -/
def dateFromTime (t : Int) : Int :=
  dayWithinYear t - monthStart (monthFromTime t) (inLeapYear t) + 1

/-- `WeekDay(t)` (§21.4.1.14): 0 (Sunday) to 6; the epoch was a Thursday. -/
def weekDay (t : Int) : Int := Int.fmod (day t + 4) 7

/-- `HourFromTime(t)` (§21.4.1.15). -/
def hourFromTime (t : Int) : Int := Int.fmod (Int.fdiv t msPerHour) 24

/-- `MinFromTime(t)` (§21.4.1.16). -/
def minFromTime (t : Int) : Int := Int.fmod (Int.fdiv t msPerMinute) 60

/-- `SecFromTime(t)` (§21.4.1.17). -/
def secFromTime (t : Int) : Int := Int.fmod (Int.fdiv t msPerSecond) 60

/-- `msFromTime(t)` (§21.4.1.18). -/
def msFromTime (t : Int) : Int := Int.fmod t msPerSecond

/-- `MakeFullYear(year)` (§21.4.1.30) on an integral year: 0 to 99 name 1900 to 1999. -/
def makeFullYear (y : Int) : Int := if 0 ≤ y ∧ y ≤ 99 then 1900 + y else y

/-- Whether `MakeDay`'s engine-defined range admits a year and a month (V8:
`|year| ≤ 10^6`, `|month| ≤ 10^7`; see the module note). -/
def dayInRange (y m : Int) : Bool :=
  decide (-1000000 ≤ y ∧ y ≤ 1000000 ∧ -10000000 ≤ m ∧ m ≤ 10000000)

variable {ε : Type}

/-- `n`, or `unsafeNumber` when it is outside the safe-integer range (the
double operation that produced it could have rounded). Only RESULTS are
checked: every operand is an integral Number, so its value is exact, and a
correctly rounded operation whose exact result is a safe integer returns that
integer. -/
def checked (n : Int) : JsResult ε Int :=
  if JsNum.safeInt n then pure n else failModel .unsafeNumber

/-- `MakeTime(hour, min, sec, ms)` (§21.4.1.27) on integral arguments:
`((h × msPerHour + m × msPerMinute) + s × msPerSecond) + ms`, the result of
each double operation checked. -/
def makeTime (h m s ms : Int) : JsResult ε Int := do
  let hh ← checked (h * msPerHour)
  let mm ← checked (m * msPerMinute)
  let ss ← checked (s * msPerSecond)
  let t1 ← checked (hh + mm)
  let t2 ← checked (t1 + ss)
  checked (t2 + ms)

/-- `MakeDay(year, month, date)` (§21.4.1.28) on integral arguments: the day
number of `date` counted from the first of month `month` of `year`, the month
carried into the year (`ym = year + floor(month / 12)`, `mn = month modulo
12`). Fails `unsupported` outside the engine's range (`dayInRange`). -/
def makeDay (y m dt : Int) : JsResult ε Int := do
  if !dayInRange y m then failModel .unsupported
  else
    let ym ← checked (y + Int.fdiv m 12)
    let mn := Int.fmod m 12
    let first ← checked (dayFromYear ym + monthStart mn (daysInYear ym == 366))
    let d ← checked (first + dt)
    checked (d - 1)

/-- `MakeDate(day, time)` (§21.4.1.29): `day × msPerDay + time`, checked. -/
def makeDate (d time : Int) : JsResult ε Int := do
  let dm ← checked (d * msPerDay)
  checked (dm + time)

/-- `TimeClip(time)` (§21.4.1.31) on an integral time: NaN beyond 8.64 × 10^15
in magnitude. -/
def timeClip (t : Int) : JsNum :=
  if t < -maxTimeValue ∨ maxTimeValue < t then .nan else .int t

/-- The integer that a `Make*` operation reads (ToIntegerOrInfinity, §7.1.5, which makes 0 of -0): `none` for a fraction,
which the model does not truncate, and for what is not finite. -/
def integer? : JsNum → Option Int
  | .int i => some i
  | .negZero => some 0
  | .frac _ | .nan | .posInf | .negInf => none

/-- `Date.UTC(year, month, date, hours, minutes, seconds, ms)` (§21.4.3.4),
with the absent arguments already filled in by the caller (`month` 0,
`date` 1, the time fields 0; step 2 to 8):
`TimeClip(MakeDate(MakeDay(MakeFullYear(y), m, dt), MakeTime(h, min, s, milli)))`.
A NaN or infinite argument gives NaN; a non-integral one fails `nonIntegral`. -/
def utc (y m dt h min s milli : JsNum) : JsResult ε JsNum :=
  let args := [y, m, dt, h, min, s, milli]
  if args.any (fun a => !a.isFinite) then pure .nan
  else
    match args.mapM integer? with
    | some [y, m, dt, h, min, s, milli] => do
        let d ← makeDay (makeFullYear y) m dt
        let t ← makeTime h min s milli
        let tv ← makeDate d t
        pure (timeClip tv)
    | _ => failModel .nonIntegral

/-! ### `Date` objects (T-P6-52, realm.7)

A value typed `Date` is a `Cell`: one time value (§21.4.1.1), NaN or an
integral Number at most `8.64e15` in magnitude, the invariant every
constructor and setter establishes through TimeClip. Realm assumption 7 (spec
007 §10) makes a `Date`-typed value such an object (a [[DateValue]] slot, the
intrinsic prototype chain) and realm.1 its members the intrinsic ones. Only the
members that read no host state are here: the constructor from a Number or a
`Date`, the time value (`getTime`, `valueOf`, number-hint coercion), the UTC
fields and the setters `setTime` / `setUTC*`. A setter returns the new time
value; the verified subset calls one only on a fresh `new Date(…)` (spec 007
§4a, `TSL-E313` elsewhere), so no other name observes the write and the cell is
a value. -/

/-- Whether a Number is a time value (§21.4.1.1): NaN, or an integer at most
`maxTimeValue` in magnitude. -/
def validTime : JsNum → Bool
  | .nan => true
  | .int i => decide (-maxTimeValue ≤ i ∧ i ≤ maxTimeValue)
  | _ => false

/-- TimeClip of an integral time is a time value. -/
theorem timeClip_valid (t : Int) : validTime (timeClip t) = true := by
  unfold timeClip
  split
  · rfl
  · simp only [validTime, decide_eq_true_eq]; omega

/-- A `Date` object's [[DateValue]] slot (§21.4.4): a time value. -/
structure Cell where
  tv : JsNum
  valid : validTime tv = true

instance : DecidableEq Cell := fun a b =>
  if h : a.tv = b.tv then isTrue (by cases a; cases b; simp only at h; subst h; rfl)
  else isFalse (fun e => h (e ▸ rfl))

instance : Repr Cell := ⟨fun d _ => "JsDate.Cell " ++ repr d.tv⟩

/-- The invalid date: time value NaN. -/
def nanCell : Cell := ⟨.nan, rfl⟩

/-- The cell of an integral time, TimeClip-ped (§21.4.1.31). -/
def cellOfInt (t : Int) : Cell := ⟨timeClip t, timeClip_valid t⟩

/-- `TimeClip(ToNumber(t))` of a Number (§21.4.1.31): NaN when not finite;
a finite non-integral Number fails `nonIntegral` (ToIntegerOrInfinity
truncates it, which the model does not do, and so does the magnitude test). -/
def clipNum (t : JsNum) : JsResult ε Cell :=
  match t with
  | .int i => pure (cellOfInt i)
  | .negZero => pure (cellOfInt 0)
  | .frac _ => failModel .nonIntegral
  | .nan | .posInf | .negInf => pure nanCell

/-- `new Date(t)` of a Number (§21.4.2.1 step 4.b-c). -/
def ofTime (t : JsNum) : JsResult ε Cell := clipNum t

/-- `new Date(d)` of a `Date` (§21.4.2.1 step 4.a): the slot is read
directly (`thisTimeValue`, no member is called) and TimeClip-ped, which keeps a
time value as it is: a new cell with the same time value. -/
def copy (d : Cell) : Cell := ⟨d.tv, d.valid⟩

/-- `d.getTime()` / `d.valueOf()` (§21.4.4.10, §21.4.4.44), and the number-hint
coercion of a `Date` (§21.4.4.45, OrdinaryToPrimitive calls `valueOf`). -/
def timeValue (d : Cell) : JsNum := d.tv

/-- A UTC field of a date: `f` of the time value, NaN for an invalid date. -/
def utcField (f : Int → Int) (d : Cell) : JsNum :=
  match d.tv with
  | .int t => .int (f t)
  | _ => .nan

/-- `getUTCFullYear` (§21.4.4.14). -/
def getUTCFullYear (d : Cell) : JsNum := utcField yearFromTime d
/-- `getUTCMonth` (§21.4.4.18). -/
def getUTCMonth (d : Cell) : JsNum := utcField monthFromTime d
/-- `getUTCDate` (§21.4.4.12). -/
def getUTCDate (d : Cell) : JsNum := utcField dateFromTime d
/-- `getUTCDay` (§21.4.4.13). -/
def getUTCDay (d : Cell) : JsNum := utcField weekDay d
/-- `getUTCHours` (§21.4.4.15). -/
def getUTCHours (d : Cell) : JsNum := utcField hourFromTime d
/-- `getUTCMinutes` (§21.4.4.17). -/
def getUTCMinutes (d : Cell) : JsNum := utcField minFromTime d
/-- `getUTCSeconds` (§21.4.4.19). -/
def getUTCSeconds (d : Cell) : JsNum := utcField secFromTime d
/-- `getUTCMilliseconds` (§21.4.4.16). -/
def getUTCMilliseconds (d : Cell) : JsNum := utcField msFromTime d

/-- The arguments of a `Make*` operation as integers, handed to `k`: NaN when
one is not finite (every `Make*` operation checks finiteness first), a
`nonIntegral` failure when a finite one is not an integer. -/
def withInts (args : List JsNum) (k : List Int → JsResult ε JsNum) : JsResult ε JsNum :=
  if args.any (fun a => !a.isFinite) then pure .nan
  else
    match args.mapM integer? with
    | some is => k is
    | none => failModel .nonIntegral

/-- `TimeClip(MakeDate(day, time))` as a Number. -/
def clipDate (d time : Int) : JsResult ε JsNum := do
  let v ← makeDate d time
  pure (timeClip v)

/-- `d.setTime(t)` (§21.4.4.27): `TimeClip(ToNumber(t))`, whatever the old
time value; the new time value. -/
def setTime (_d : Cell) (t : JsNum) : JsResult ε JsNum := do
  let c ← clipNum t
  pure c.tv

/-- `d.setUTCMilliseconds(ms)` (§21.4.4.33). -/
def setUTCMilliseconds (d : Cell) (ms : JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [ms] fun
      | [ms] => do let tm ← makeTime (hourFromTime t) (minFromTime t) (secFromTime t) ms; clipDate (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCSeconds(s, ms?)` (§21.4.4.35): an absent `ms` is the date's. -/
def setUTCSeconds (d : Cell) (s : JsNum) (ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [s, ms.getD (.int (msFromTime t))] fun
      | [s, ms] => do let tm ← makeTime (hourFromTime t) (minFromTime t) s ms; clipDate (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCMinutes(m, s?, ms?)` (§21.4.4.34): absent fields are the date's. -/
def setUTCMinutes (d : Cell) (m : JsNum) (s ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [m, s.getD (.int (secFromTime t)), ms.getD (.int (msFromTime t))] fun
      | [m, s, ms] => do let tm ← makeTime (hourFromTime t) m s ms; clipDate (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCHours(h, m?, s?, ms?)` (§21.4.4.32): absent fields are the date's. -/
def setUTCHours (d : Cell) (h : JsNum) (m s ms : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [h, m.getD (.int (minFromTime t)), s.getD (.int (secFromTime t)), ms.getD (.int (msFromTime t))] fun
      | [h, m, s, ms] => do let tm ← makeTime h m s ms; clipDate (day t) tm
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCDate(dt)` (§21.4.4.30). -/
def setUTCDate (d : Cell) (dt : JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [dt] fun
      | [dt] => do let dd ← makeDay (yearFromTime t) (monthFromTime t) dt; clipDate dd (timeWithinDay t)
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCMonth(m, dt?)` (§21.4.4.36): an absent date is the date's. -/
def setUTCMonth (d : Cell) (m : JsNum) (dt : Option JsNum) : JsResult ε JsNum :=
  match d.tv with
  | .int t => withInts [m, dt.getD (.int (dateFromTime t))] fun
      | [m, dt] => do let dd ← makeDay (yearFromTime t) m dt; clipDate dd (timeWithinDay t)
      | _ => pure .nan
  | _ => pure .nan

/-- `d.setUTCFullYear(y, m?, dt?)` (§21.4.4.31): an invalid date starts from
`+0` (step 4), and absent fields are that time's; no `MakeFullYear`. -/
def setUTCFullYear (d : Cell) (y : JsNum) (m dt : Option JsNum) : JsResult ε JsNum :=
  let t : Int := match d.tv with | .int t => t | _ => 0
  withInts [y, m.getD (.int (monthFromTime t)), dt.getD (.int (dateFromTime t))] fun
    | [y, m, dt] => do let dd ← makeDay y m dt; clipDate dd (timeWithinDay t)
    | _ => pure .nan

end JsDate

end TsLean
