import TsLean.Lib.DateZone

/-!
The parametric zone of `lean/TsLean/Lib/DateZone.lean` (realm.8, spec 007 §10, T-P6-54) on hand-built offset
tables: §21.4.1.26's disambiguation in a gap (the offset before the transition) and an overlap (the earliest
instant), the round trip `LocalTime (UTC x) = x` failing in a gap (so no lemma states it without a hypothesis), a
table whose offset has seconds (`getTimezoneOffset` exact, not rounded), the `TSL_ZONE` text form, and the theorems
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
-- §21.4.4.11: (t - LocalTime t) / msPerMinute is -19.5355, not an integer: the exact Number is non-integral
#guard getTimezoneOffset (cellOfInt (-1)) == .frac
#guard getTimezoneOffset (cellOfInt 0) == .int (-20)
#guard getSeconds (cellOfInt (-1)) == .int 32
#guard getMilliseconds (cellOfInt (-1)) == .int 129
end lmt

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

-- the theorems hold in every zone; instantiated, they speak of that zone
example : @localTime overlapZone (@utcOfLocal overlapZone 1800000) = 1800000 :=
  @localTime_utcOfLocal overlapZone 1800000 ⟨1800000, by decide⟩
example (z : Zone) (x u : Int) (h : u + z.off u = x) : @utcOfLocal z x ≤ u :=
  (@utcOfLocal_hit z x u h).2

end TsLean.Tests.DateZone
