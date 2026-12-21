import TsLean.Lib.DateParse

/-!
The Date Time String Format parse of `lean/TsLean/Lib/DateParse.lean` (ECMA-262 §21.4.1.32, §21.4.3.2; T-P6-55). Every
value below is Node's `Date.parse` (v26, `TZ=UTC` for the UTC section): the date-only and date-time forms, expanded
years, the TimeClip edges, `T24:00`, the illegal element values (NaN). A string outside the format, a day the month does
not have and an offset hour of 24 fail `unsupported` (V8 answers them from its own heuristics). In the hand-built gap
and overlap zones a date-time without an offset is local time: §21.4.1.26's disambiguation, and a date-only form or an
offset reads no zone. The Node rows of every zone of the T-P6-54 matrix run through the translator in
`packages/translate/test/date-string-parse.test.ts`.
-/

namespace TsLean.Tests.DateParse

open TsLean TsLean.JsDate

/-- `Date.parse(s)` as a test value: `some v`, or `none` when the parse fails `unsupported`. -/
def p [Zone] (s : String) : Option JsNum :=
  match (parse (ε := Empty) (JsString.ofString s)).run with
  | some (.ok v) => some v
  | _ => none

/-- Whether the parse fails `unsupported` (and nothing else). -/
def unsupported [Zone] (s : String) : Bool :=
  match (parse (ε := Empty) (JsString.ofString s)).run with
  | some (.error (.model .unsupported)) => true
  | _ => false

@[instance_reducible] def utcZone : Zone := Zone.ofTable 0 []
/-- A spring-forward gap: offset 0 before the instant 0, +1 h from it. -/
@[instance_reducible] def gapZone : Zone := Zone.ofTable 0 [(0, 3600000)]
/-- A fall-back overlap: offset +1 h before the instant 0, 0 from it. -/
@[instance_reducible] def overlapZone : Zone := Zone.ofTable 3600000 [(0, 0)]

section utc
attribute [local instance] utcZone
-- date-only forms (UTC)
#guard p "2020" == some (.int 1577836800000)
#guard p "2020-02" == some (.int 1580515200000)
#guard p "2020-02-29" == some (.int 1582934400000)
-- date-time forms, local time (here UTC), with and without seconds and milliseconds
#guard p "1970-01-01T00:00" == some (.int 0)
#guard p "2020-01-01T10:00" == some (.int 1577872800000)
#guard p "2020-01-01T10:00:05" == some (.int 1577872805000)
#guard p "2020-01-01T10:00:05.123" == some (.int 1577872805123)
#guard p "2020T10:00" == some (.int 1577872800000)
-- offsets, applied exactly
#guard p "2020-01-01T10:00Z" == some (.int 1577872800000)
#guard p "2020-02T10:00Z" == some (.int 1580551200000)
#guard p "2020-01-01T10:00+05:30" == some (.int 1577853000000)
#guard p "2020-01-01T10:00-23:59" == some (.int 1577959140000)
-- `T24:00` is the next day's midnight
#guard p "2020-01-01T24:00" == some (.int 1577923200000)
#guard p "2020-02-29T24:00:00.000Z" == some (.int 1583020800000)
-- expanded years and TimeClip (§21.4.1.31)
#guard p "+275760-09-13T00:00:00.000Z" == some (.int 8640000000000000)
#guard p "+275760-09-13T00:00:00.001Z" == some .nan
#guard p "-271821-04-20T00:00:00.000Z" == some (.int (-8640000000000000))
#guard p "+000000-01-01" == some (.int (-62167219200000))
#guard p "-000001-01-01T00:00Z" == some (.int (-62198755200000))
#guard p "+999999-01-01" == some .nan
-- illegal element values: NaN (§21.4.3.2), as V8
#guard p "2020-13-01" == some .nan
#guard p "2020-00-01" == some .nan
#guard p "2020-01-00" == some .nan
#guard p "2020-01-32" == some .nan
#guard p "2020-01-01T25:00" == some .nan
#guard p "2020-01-01T24:01" == some .nan
#guard p "2020-01-01T24:00:01" == some .nan
#guard p "2020-01-01T24:00:00.001" == some .nan
#guard p "2020-01-01T23:60" == some .nan
#guard p "2020-01-01T23:59:60" == some .nan
#guard p "2020-01-01T10:00+05:60" == some .nan
-- outside the format: unsupported, never V8's lenient value
#guard unsupported "2020-1-1"
#guard unsupported "2020-01-01 10:00"
#guard unsupported "2020-01-01t10:00"
#guard unsupported "2020-01-01T10:00:00.000z"
#guard unsupported "2020-01-01T10:00:00.5"
#guard unsupported "2020-01-01T10:00:00.1234"
#guard unsupported "2020-01-01T10:00:00.000+0530"
#guard unsupported "2020-01-01Z"
#guard unsupported "-000000-01-01"
#guard unsupported "+2020-01-01"
#guard unsupported " 2020-01-01"
#guard unsupported "2020-01-01 "
#guard unsupported "2020-01-01T10"
#guard unsupported "2020-01-01T10:00:00."
#guard unsupported "2020-01-01T"
#guard unsupported "2020-"
#guard unsupported "20200101"
#guard unsupported ""
-- the code units next to the digits (`/` 0x2F, `:` 0x3A), and anything after a complete offset
#guard unsupported "2020-01-0/"
#guard unsupported "2020-01-0:"
#guard unsupported "2020-01-01T10:00+05:300"
#guard unsupported "2020-01-01T10:00ZZ"
-- engine-defined: a day the month does not have, an offset hour of 24
#guard unsupported "2019-02-29"
#guard unsupported "2020-04-31"
#guard unsupported "2020-01-01T10:00+24:00"
#guard unsupported "2020-01-01T10:00-24:00"
-- an illegal element value is NaN even where the day would be engine-defined
#guard p "2019-02-29T25:00" == some .nan
-- `new Date(s)` is the cell of the same time value
#guard (match (ofString (ε := Empty) (JsString.ofString "2020-02-29")).run with
  | some (.ok d) => d.tv == .int 1582934400000 | _ => false)
#guard (match (ofString (ε := Empty) (JsString.ofString "2020-13-01")).run with
  | some (.ok d) => d == nanCell | _ => false)
end utc

section gap
attribute [local instance] gapZone
-- a local date-time in the gap [0, 1 h) is read with the offset before the transition (§21.4.1.26)
#guard p "1970-01-01T00:30" == some (.int 1800000)
#guard p "1970-01-01T01:00" == some (.int 0)
#guard p "1969-12-31T23:59:59.999" == some (.int (-1))
-- a date-only form and an offset read no zone
#guard p "1970-01-02" == some (.int 86400000)
#guard p "1970-01-01T00:30Z" == some (.int 1800000)
#guard p "1970-01-01T00:30+01:00" == some (.int (-1800000))
end gap

section overlap
attribute [local instance] overlapZone
-- a local date-time in the overlap [0, 1 h) is the earliest instant (§21.4.1.26)
#guard p "1970-01-01T00:30" == some (.int (-1800000))
#guard p "1970-01-01T01:30" == some (.int 5400000)
#guard p "1970-01-01" == some (.int 0)
end overlap

-- the zone-free theorem at two zones: a string with an offset, and a date-only string
example : ofString (ε := Empty) (z := gapZone) (JsString.ofString "1970-01-01T00:30Z") = ofString (z := overlapZone) (JsString.ofString "1970-01-01T00:30Z") :=
  ofString_zone_free gapZone overlapZone _ (fun f h => by
    have : scanIso (JsString.ofString "1970-01-01T00:30Z").units.toList = some ⟨1970, 1, 1, 0, 30, 0, 0, true, some (false, 0, 0)⟩ := by decide
    rw [this] at h; cases h; simp)

end TsLean.Tests.DateParse
