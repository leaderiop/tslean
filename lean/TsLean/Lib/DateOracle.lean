import TsLean.Oracle
import TsLean.Lib.Date
/-!
# The `tsl-value/0` codec of a `Date` (T-P6-632, EL-COMP-009 §1)

A `Date` crosses the wire as its time value: `{"date": "<digits>"}`, or `{"date": "NaN"}` for the invalid one. The carrier is the
cell of `TsLean.Lib.Date`, which holds nothing else. The codec lives beside the `Date` model and not in the core runtime
`TsLean.Oracle`, which imports no library model.
-/
namespace TsLean.JsDate

open TsLean.Oracle

/-- The time value of the cell. A cell holds NaN or an integer (`Cell.valid`), so nothing else is taken for the invalid date. -/
def encCell (d : Cell) : TslValue :=
  match d.tv with
  | .int time => .date (some time)
  | _ => .date none

/-- The cell of a time value; one outside the range is none. -/
def decCell : Dec Cell
  | .date none => .ok nanCell
  | .date (some time) =>
    if valid : validTime (.int time) = true then .ok ⟨.int time, valid⟩
    else malformed "a time value" (.date (some time))
  | v => malformed "a Date" v

/-- What is decoded from an encoded cell is the cell. -/
theorem decCell_encCell (d : Cell) : decCell (encCell d) = .ok d := by
  obtain ⟨tv, valid⟩ := d
  cases tv with
  | int time => simp only [encCell, decCell, valid, dite_true]
  | nan => rfl
  | negZero | frac | posInf | negInf => exact absurd valid (by simp [validTime])

end TsLean.JsDate
