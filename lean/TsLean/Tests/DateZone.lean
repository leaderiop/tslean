import TsLean.Lib.DateZone

/-!
The parametric zone of `lean/TsLean/Lib/DateZone.lean` (realm.8, spec 007 §10, T-P6-54) on hand-built offset
tables: §21.4.1.26's disambiguation in a gap (the offset before the transition) and an overlap (the earliest
instant), the round trip `LocalTime (UTC x) = x` failing in a gap (so no lemma states it without a hypothesis), a
table whose offset has seconds (`getTimezoneOffset` cut toward zero, as V8 cuts it), the `TSL_ZONE` text form with its repeated tail (T-P6-80), and the theorems
instantiated at a zone, which they quantify over. The Node-derived rows of every zone of the matrix are
`GridDateZones.lean`.
-/

namespace TsLean.Tests.DateZone

open TsLean TsLean.JsDate

/-- A spring-forward gap: offset 0 before the instant 0, +1 h from it. Local times [0, 1 h) do not exist. -/
@[instance_reducible] def gapZone : Zone := Zone.ofTable 0 [(0, 3600000)]
/-- A fall-back overlap: offset +1 h before the instant 0, 0 from it. Local times [0, 1 h) happen twice. -/
@[instance_reducible] def overlapZone : Zone := Zone.ofTable 3600000 [(0, 0)]
/-- A sub-minute LMT offset (Amsterdam's 0:19:32.13 before 1937 has this shape): +1172130 ms, then +20 min. -/
@[instance_reducible] def lmtZone : Zone := Zone.ofTable 1172130 [(0, 1200000)]

section gap
attribute [local instance] gapZone
-- a local time in the gap is read with the offset before the transition (§21.4.1.26)
#guard utcOfLocal 1800000 == 1800000
-- and its local time is not the one asked for: the round trip fails in a gap
#guard localTime (utcOfLocal 1800000) == 5400000
-- either side of the gap round-trips
#guard utcOfLocal (-1) == -1
#guard utcOfLocal 3600000 == 0
#guard localTime (utcOfLocal 3600000) == 3600000
-- a local setter landing in the gap: setHours(0, 30) on the instant 2 h (local 03:00) gives 00:30 UTC
#guard (match (setHours (ε := Empty) (cellOfInt 7200000) (JsNum.int 0) (some (.int 30)) none none).run with
  | some (.ok v) => v == .int 1800000 | _ => false)
#guard getHours (cellOfInt 1800000) == .int 1
#guard getTimezoneOffset (cellOfInt 0) == .int (-60)
#guard getTimezoneOffset (cellOfInt (-1)) == .int 0
end gap

section overlap
attribute [local instance] overlapZone
-- a local time in the overlap is its earliest instant
#guard utcOfLocal 1800000 == -1800000
#guard localTime (-1800000) == 1800000
#guard localTime 1800000 == 1800000
#guard localTime (utcOfLocal 1800000) == 1800000
-- both instants of local 00:30 read the same hour
#guard getHours (cellOfInt (-1800000)) == .int 0
#guard getHours (cellOfInt 1800000) == .int 0
-- and setMinutes(30) on the later one goes to the earlier one
#guard (match (setMinutes (ε := Empty) (cellOfInt 1800000) (.int 30) none none).run with
  | some (.ok v) => v == .int (-1800000) | _ => false)
end overlap

section lmt
attribute [local instance] lmtZone
-- (t - LocalTime t) / msPerMinute is -19.5355, east of Greenwich: V8 cuts it toward zero
#guard getTimezoneOffset (cellOfInt (-1)) == .int (-19)
#guard getTimezoneOffset (cellOfInt 0) == .int (-20)
#guard getSeconds (cellOfInt (-1)) == .int 32
#guard getMilliseconds (cellOfInt (-1)) == .int 129
end lmt

section monrovia
/-- Liberia until 1972: 44 minutes and 30 seconds behind UTC. -/
@[instance_reducible] def monrovia : Zone := Zone.ofTable (-2670000) [(63593070000, 0)]
attribute [local instance] monrovia
-- 44.5 minutes, west of Greenwich: cut toward zero too
#guard getTimezoneOffset (cellOfInt 0) == .int 44
#guard getTimezoneOffset (cellOfInt 63593069999) == .int 44
#guard getTimezoneOffset (cellOfInt 63593070000) == .int 0
-- the offset is whole minutes and the local seconds are not those of UTC (finding G0-3: the exact fraction let the
-- contrary be proved for every zone)
#guard getSeconds (cellOfInt 0) == .int 30
/-- `!Number.isInteger(d.getTimezoneOffset()) || d.getSeconds() === d.getUTCSeconds()` does not hold in every zone. -/
theorem seconds_do_not_stay : ¬ ∀ (_ : Zone) (t : Int),
    (getTimezoneOffset (cellOfInt t)).isInteger = false ∨ getSeconds (cellOfInt t) = getUTCSeconds (cellOfInt t) :=
  fun h => absurd (h monrovia 0) (by decide)
end monrovia

-- NaN dates: getters NaN, setters keep NaN; UTC: the local fields are the UTC ones
@[instance_reducible] def utcZone : Zone := Zone.ofTable 0 []
section utc
attribute [local instance] utcZone
#guard getHours nanCell == JsNum.nan
#guard getTimezoneOffset nanCell == JsNum.nan
#guard (match (setDate (ε := Empty) nanCell (.int 1)).run with | some (.ok v) => v == JsNum.nan | _ => false)
#guard getFullYear (cellOfInt 0) == .int 1970
#guard getDay (cellOfInt 0) == .int 4
#guard getTimezoneOffset (cellOfInt 0) == .int 0
end utc

-- the `TSL_ZONE` text form of a table
#guard (match Zone.parse "0;0:3600000" with
  | some z => (@utcOfLocal z 1800000) == 1800000 | none => false)
#guard (Zone.parse "0;x").isNone
#guard (Zone.parse "1;2").isNone

-- a zone after its table (T-P6-80): offset 0, then from the instant 1000 the 400 years from there, repeated: +1 h from
-- 5000 to 9000, else 0
def tailText : String := "0;500:60000|1000|0;5000:3600000;9000:0"
def offIn (text : String) (t : Int) : Option Int := (Zone.parse text).map (·.off t)
-- the table before 1000, the tail from it
#guard [499, 500, 999, 1000, 4999, 5000, 8999, 9000].map (offIn tailText) ==
  [0, 60000, 60000, 0, 0, 3600000, 3600000, 0].map some
-- the same offsets one cycle later, and 700 cycles later (past the last time value)
#guard [1, 700].all fun k => [1000, 4999, 5000, 8999, 9000].map (fun t => offIn tailText (t + k * gregorianCycle)) ==
  [0, 0, 3600000, 3600000, 0].map some
-- the last instant of a cycle has the tail's last offset
#guard offIn "0|0|0;5000:3600000" (gregorianCycle - 1) == some 3600000
#guard offIn "0|0|0;5000:3600000" gregorianCycle == some 0
-- the segments stop at the start of the tail and at the end of a cycle
#guard (Zone.parse tailText).map (fun z => [z.next 600, z.next 5000]) == some [1000, 9000]
#guard (Zone.parse "0|0|0;5000:3600000").map (·.next (3 * gregorianCycle - 7)) == some (3 * gregorianCycle)
-- 400 years are 146097 days, whole weeks
#guard gregorianCycle == timeFromYear 2400 - timeFromYear 2000 && gregorianCycle % (7 * msPerDay) == 0
-- a malformed tail is no zone
#guard ["0|0", "0|x|0", "0|0|x", "x|0|0", "0|0|0|0", ""].all fun text => (Zone.parse text).isNone

-- the theorems hold in every zone; instantiated, they speak of that zone
example : @localTime overlapZone (@utcOfLocal overlapZone 1800000) = 1800000 :=
  @localTime_utcOfLocal overlapZone 1800000 ⟨1800000, by decide⟩
example (z : Zone) (x u : Int) (h : u + z.off u = x) : @utcOfLocal z x ≤ u :=
  (@utcOfLocal_hit z x u h).2

end TsLean.Tests.DateZone
