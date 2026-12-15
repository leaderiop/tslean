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

The one member the translator emits today is the static `Date.UTC`
(§21.4.3.4, the call form `Date.UTC`, `utc` below): tempo's core
(`yearDays`, `dayOfYear`; D-13 §6) reaches it and nothing host-dependent in
it. Every `Date` object operation stays refused: `new Date()` and `Date.now()`
read the clock, `Date.parse` of a non-ISO string is implementation-defined,
the local-time getters and setters read the host time zone (`LocalTime`,
§21.4.1.25), and a `Date`-typed value at a function boundary may be any object
of that structural type; modelling those is the owner gate H-17. The
decomposition functions are the model those members will read, validated
now against Node by `lean/TsLean/Tests/GridDate.lean`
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
`ToIntegerOrInfinity` truncates a value the JsNum domain has erased.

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

/-- `Date.UTC(year, month, date, hours, minutes, seconds, ms)` (§21.4.3.4),
with the absent arguments already filled in by the caller (`month` 0,
`date` 1, the time fields 0; step 2 to 8):
`TimeClip(MakeDate(MakeDay(MakeFullYear(y), m, dt), MakeTime(h, min, s, milli)))`.
A NaN or infinite argument gives NaN; a non-integral one fails `nonIntegral`. -/
def utc (y m dt h min s milli : JsNum) : JsResult ε JsNum :=
  let args := [y, m, dt, h, min, s, milli]
  if args.any (fun a => !a.isFinite) then pure .nan
  else
    match args with
    | [.int y, .int m, .int dt, .int h, .int min, .int s, .int milli] => do
        let d ← makeDay (makeFullYear y) m dt
        let t ← makeTime h min s milli
        let tv ← makeDate d t
        pure (timeClip tv)
    | _ => failModel .nonIntegral

end JsDate

end TsLean
