import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.VoidAndReturnRecord

/-!
# VoidAndReturnRecord — proofs over the GENERATED corpus (T-P2-11f)

Theorems about `TsLeanCorpus.Apps.VoidAndReturnRecord` (INV-PILOT-027, SUB-R-187/188;
fixtures/apps/void-and-return-record.ts): a `void` function-typed field (`Sink`) and
an inline `{ ...fields }` RETURN type (`fieldsKey`).

## What is emitted (read first)

* `Record_Sink` is the coarse structure `{ record : JsString → JsResult TslValue Unit }`:
  the field is a function whose fault type is `TslValue` (the emitted shape fixes it),
  `void` is `Unit`.
* `fieldsKey` is a non-recursive `JsResult ε _` program generic in `ε`; the
  `Option.getDM` unwrap sits on the `isNone = false` branch, so its fault is
  unreachable.  No external, no callback, no hypothesis.

## Divergences from the legacy theorems

* D1: the legacy `fieldsKey` was a total pure function; each equation `f x = v` becomes
  `f x = pure v` (total and fault-free), stronger than the legacy projection.
* D2: the `Sink` field is monadic (`JsResult`), so its inhabitant is `fun _ => pure ()`
  instead of the legacy `fun _ => ()`; a sink that throws is also inhabited (see
  `sink_throwing_inhabited`) which the legacy pure model could not express.
-/

namespace TsLeanProofs.VoidAndReturnRecord

open TsLean TsLeanCorpus.Apps.VoidAndReturnRecord

/-- `Sink` is constructible: the `void` function-typed field compiles and is
inhabited (the emitted structure is not empty/uninhabitable). -/
theorem sink_inhabited : Nonempty Record_Sink :=
  ⟨{ record := fun _ => pure () }⟩

/-- `fieldsKey undefined` is the empty record `{ fields := none }`. -/
theorem fieldsKey_none {ε : Type} :
    (fieldsKey none : JsResult ε Record_RecordFieldsᵤ002D85e551a45c08) = pure { fields := none } := by
  simp [fieldsKey]

/-- `fieldsKey xs` for a present list is `{ fields := some xs }`. -/
theorem fieldsKey_some {ε : Type} (xs : List JsString) :
    (fieldsKey (some xs) : JsResult ε Record_RecordFieldsᵤ002D85e551a45c08) = pure { fields := some xs } := by
  simp [fieldsKey, Option.getDM]

theorem fieldsKey_some_reads_back {ε : Type} (xs : List JsString) :
    ∃ r : Record_RecordFieldsᵤ002D85e551a45c08, (fieldsKey (some xs) : JsResult ε Record_RecordFieldsᵤ002D85e551a45c08) = pure r ∧
      r.fields = some xs :=
  ⟨_, fieldsKey_some xs, rfl⟩

/-! ## What the legacy theorems could not say -/

/-- `fieldsKey` never faults and is a pure passthrough of its optionality (both cases
in one statement). -/
theorem fieldsKey_eq {ε : Type} (fields : Option (List JsString)) :
    (fieldsKey fields : JsResult ε Record_RecordFieldsᵤ002D85e551a45c08) = pure { fields := fields } := by
  cases fields
  · exact fieldsKey_none
  · exact fieldsKey_some _

/-- An empty present list is distinct from absent (`{}` vs `{ fields: [] }`). -/
theorem fieldsKey_empty_ne_none {ε : Type} :
    (fieldsKey (some []) : JsResult ε Record_RecordFieldsᵤ002D85e551a45c08) ≠ fieldsKey none := by
  intro h
  rw [fieldsKey_some, fieldsKey_none] at h
  have := congrArg (fun r : Record_RecordFieldsᵤ002D85e551a45c08 => r.fields) (TsLean.Spec.pure_inj.1 h)
  simp at this

/-- A `void` sink whose call throws is also a `Sink` (the callback's fault type is the
model's `TslValue`): the type does not force a total callback. -/
theorem sink_throwing_inhabited : ∃ s : Record_Sink, ∀ l, s.record l = TsLean.failModel TsLean.ModelError.unsupported :=
  ⟨{ record := fun _ => TsLean.failModel TsLean.ModelError.unsupported }, fun _ => rfl⟩

end TsLeanProofs.VoidAndReturnRecord
