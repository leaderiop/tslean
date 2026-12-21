import TsLean.Lib.DateZone
import TsLean.String

/-!
`TsLean.Lib.DateParse` — the Date Time String Format (ECMA-262 §21.4.1.32) read
by `new Date(s)` and `Date.parse(s)` (§21.4.2.1 step 4.b.ii, §21.4.3.2; T-P6-55,
D-17).

**The format.** `YYYY-MM-DDTHH:mm:ss.sssZ` and its prefixes:

* a *date-only* form `YYYY`, `YYYY-MM` or `YYYY-MM-DD`;
* a *date-time* form: a date-only form, `T`, then `HH:mm`, `HH:mm:ss` or
  `HH:mm:ss.sss`, then optionally a UTC offset `Z`, `+HH:mm` or `-HH:mm`.

`YYYY` is four digits, or an *expanded year*: `+` or `-` and six digits
(`-000000` is invalid, the year 0 is `+000000`). The milliseconds are exactly
three digits. An absent month or day is `01`, an absent time field `00`.

**Which instant.** A date-only form is UTC. A date-time form with an offset is
that offset applied exactly. A date-time form without one is *local time*
(§21.4.3.2's note): `UTC(t)` of §21.4.1.26 over the parametric zone of
`lean/TsLean/Lib/DateZone.lean` (`utcOfLocal`: in a gap the offset before the
transition, in an overlap the earliest instant). That is a realm.8 read
(EL-COMP-007 §10): every theorem quantifies over the zone, and
`ofString_zone_free` proves the other forms read none. The time value is
computed exactly over `Int` (the format describes a time value, not double
arithmetic) and TimeClip-ped (§21.4.1.31), so an expanded year beyond
±275760 gives NaN.

**What is NaN, what fails.** A field outside its range in the format's table
(month 00 or 13+, day 00 or 32+, hour 25+, minute or second 60+, `24:00` with
a non-zero minute, second or millisecond) is an *illegal element value*:
`Date.parse` returns NaN (§21.4.3.2), and V8 agrees. `T24:00` is the end of
the day, the next day's midnight (the format's note). Three cases are not
claimed, and fail `unsupported`:

* a string outside the format: §21.4.3.2 lets an engine fall back to "any
  implementation-specific heuristics", and V8 does (`2020-1-1`,
  `2020-01-01 10:00`, `2020-01-01T10:00:00.5`, `-000000-01-01`, a lower-case
  `t` or `z`, an offset `+0530`, a date-only form with `Z`, white space), so
  no value stands for it in the model;
* a day the month does not have (`2019-02-29`, `2020-04-31`): within the
  table's 01–31, but not a calendar date; V8 rolls it into the next month;
* an offset hour of 24 or more: the format's offset is a time `HH:mm`, whose
  hour runs to 24, while V8 returns NaN.
-/

namespace TsLean

namespace JsDate

variable {ε : Type}

/-! ### The scanner: syntax only -/

/-- The fields of a string in the format, as written (§21.4.1.32). `offset` is
`(negative, hours, minutes)`; `Z` is `(false, 0, 0)`. -/
structure IsoFields where
  year : Int
  month : Nat
  day : Nat
  hour : Nat
  minute : Nat
  second : Nat
  ms : Nat
  /-- A date-time form (a `T` and a time). -/
  time : Bool
  offset : Option (Bool × Nat × Nat)
  deriving Repr, DecidableEq

/-- The value of an ASCII digit code unit. -/
def digitOf (c : UInt16) : Option Nat :=
  if 48 ≤ c.toNat ∧ c.toNat ≤ 57 then some (c.toNat - 48) else none

/-- Exactly `n` digits, accumulated onto `acc`, and the rest. -/
def takeDigits : Nat → Nat → List UInt16 → Option (Nat × List UInt16)
  | 0, acc, cs => some (acc, cs)
  | n + 1, acc, c :: cs => do let d ← digitOf c; takeDigits n (acc * 10 + d) cs
  | _ + 1, _, [] => none

/-- The code unit `u`, then the rest. -/
def expectUnit (u : UInt16) : List UInt16 → Option (List UInt16)
  | c :: cs => if c = u then some cs else none
  | [] => none

/-- `YYYY` or an expanded year `±YYYYYY` (`-000000` is not one). -/
def scanYear : List UInt16 → Option (Int × List UInt16)
  | c :: cs =>
    if c = 43 then do let (y, r) ← takeDigits 6 0 cs; pure (Int.ofNat y, r)
    else if c = 45 then do
      let (y, r) ← takeDigits 6 0 cs
      if y = 0 then none else pure (-Int.ofNat y, r)
    else takeDigits 4 0 (c :: cs) |>.map fun (y, r) => (Int.ofNat y, r)
  | [] => none

/-- `-MM`, then (only after a month) `-DD`: absent ones are `01`. -/
def scanMonthDay (cs : List UInt16) : Nat × Nat × List UInt16 :=
  match expectUnit 45 cs >>= takeDigits 2 0 with
  | none => (1, 1, cs)
  | some (m, r) =>
    match expectUnit 45 r >>= takeDigits 2 0 with
    | none => (m, 1, r)
    | some (d, r') => (m, d, r')

/-- `Z`, `+HH:mm` or `-HH:mm`, then the end; or the end alone. -/
def scanOffset : List UInt16 → Option (Option (Bool × Nat × Nat))
  | [] => some none
  | [90] => some (some (false, 0, 0))
  | c :: cs =>
    if c = 43 ∨ c = 45 then do
      let (h, r) ← takeDigits 2 0 cs
      let r ← expectUnit 58 r
      let (m, r) ← takeDigits 2 0 r
      if r.isEmpty then pure (some (c = 45, h, m)) else none
    else none

/-- The fields of a string in the Date Time String Format, or `none` when it is
outside the format (§21.4.1.32). -/
def scanIso (s : List UInt16) : Option IsoFields := do
  let (y, r) ← scanYear s
  let (mo, d, r) := scanMonthDay r
  match r with
  | [] => pure ⟨y, mo, d, 0, 0, 0, 0, false, none⟩
  | c :: r =>
    if c ≠ 84 then none
    else
      let (h, r) ← takeDigits 2 0 r
      let r ← expectUnit 58 r
      let (mi, r) ← takeDigits 2 0 r
      -- `:ss`, then (only after seconds) `.sss`: exactly three digits
      let (sec, ms, r) ← match expectUnit 58 r with
        | none => some (0, 0, r)
        | some r => do
          let (sec, r) ← takeDigits 2 0 r
          match expectUnit 46 r with
          | none => pure (sec, 0, r)
          | some r => do let (ms, r) ← takeDigits 3 0 r; pure (sec, ms, r)
      let off ← scanOffset r
      pure ⟨y, mo, d, h, mi, sec, ms, true, off⟩

/-! ### The time value of the fields -/

/-- The number of days of month `m` (1–12) of year `y`. -/
def daysInMonth (y : Int) (m : Nat) : Int :=
  let leap := daysInYear y == 366
  monthStart (Int.ofNat m) leap - monthStart (Int.ofNat m - 1) leap

/-- Whether every field is within the format's table (§21.4.1.32): else the
string holds an illegal element value and the time value is NaN (§21.4.3.2). -/
def legalFields (f : IsoFields) : Bool :=
  decide (1 ≤ f.month ∧ f.month ≤ 12 ∧ 1 ≤ f.day ∧ f.day ≤ 31 ∧ f.hour ≤ 24 ∧ f.minute ≤ 59 ∧ f.second ≤ 59 ∧
    (f.hour = 24 → f.minute = 0 ∧ f.second = 0 ∧ f.ms = 0)) &&
  (match f.offset with | some (_, _, m) => decide (m ≤ 59) | none => true)

/-- The fields' date and time read as UTC, in ms (exact; `T24:00` is the next day's midnight). -/
def fieldsMs (f : IsoFields) : Int :=
  let days := dayFromYear f.year + monthStart (Int.ofNat f.month - 1) (daysInYear f.year == 366) + (Int.ofNat f.day - 1)
  days * msPerDay + ((Int.ofNat f.hour * 60 + Int.ofNat f.minute) * 60 + Int.ofNat f.second) * 1000 + Int.ofNat f.ms

section
variable [z : Zone]

/-- The instant the fields name: UTC for a date-only form, the offset applied for a date-time form with one, and
`UTC(t)` of the local time (§21.4.1.26, realm.8) for a date-time form without one. -/
def fieldsInstant (f : IsoFields) : Int :=
  match f.offset with
  | some (neg, h, m) => fieldsMs f - (if neg then -1 else 1) * (Int.ofNat h * 60 + Int.ofNat m) * msPerMinute
  | none => if f.time then utcOfLocal (fieldsMs f) else fieldsMs f

/-- The `Date` of scanned fields: NaN for an illegal element value; `unsupported` for a day the month does not have
or an offset hour of 24 or more (engine-defined, see the module note); else the TimeClip-ped instant. -/
def ofFields (f : IsoFields) : JsResult ε Cell :=
  if !legalFields f then pure nanCell
  else if (match f.offset with | some (_, h, _) => decide (24 ≤ h) | none => false) then failModel .unsupported
  else if daysInMonth f.year f.month < Int.ofNat f.day then failModel .unsupported
  else pure (cellOfInt (fieldsInstant f))

/-- `new Date(s)` of a string (§21.4.2.1 step 4.b.ii: `parse(v)` as if by `Date.parse`, §21.4.3.2): the date the
Date Time String Format names; `unsupported` outside the format (no implementation-specific fallback). -/
def ofString (s : JsString) : JsResult ε Cell :=
  match scanIso s.units.toList with
  | some f => ofFields f
  | none => failModel .unsupported

/-- `Date.parse(s)` (§21.4.3.2): the time value of `new Date(s)`. -/
def parse (s : JsString) : JsResult ε JsNum := do
  let d ← ofString s
  pure d.tv

end

/-- A date-only form, or a date-time form with an offset, reads no zone: `ofFields` agrees in every two zones. Only a
date-time form without an offset is local time (realm.8). -/
theorem ofFields_zone_free (z1 z2 : Zone) (f : IsoFields) (h : f.offset.isSome ∨ f.time = false) :
    @ofFields ε z1 f = @ofFields ε z2 f := by
  unfold ofFields fieldsInstant
  cases ho : f.offset with
  | some o => rfl
  | none =>
    rw [ho] at h
    simp only [Option.isSome_none, Bool.false_eq_true, false_or] at h
    simp only [h]
    rfl

/-- A string with no zone read (`ofFields_zone_free`) gives the same `Date` in every zone. -/
theorem ofString_zone_free (z1 z2 : Zone) (s : JsString)
    (h : ∀ f, scanIso s.units.toList = some f → f.offset.isSome ∨ f.time = false) :
    @ofString ε z1 s = @ofString ε z2 s := by
  unfold ofString
  cases hs : scanIso s.units.toList with
  | none => rfl
  | some f => exact ofFields_zone_free z1 z2 f (h f hs)

end JsDate

end TsLean
