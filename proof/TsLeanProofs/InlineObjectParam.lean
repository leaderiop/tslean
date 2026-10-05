import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.InlineObjectParam

/-!
# InlineObjectParam — proofs over the GENERATED corpus (T-P2-11f)

Theorems about the emitted `TsLeanCorpus.Apps.InlineObjectParam.{makeStamp, stampLabel}`
(INV-PILOT-025, SUB-R-185; fixtures/apps/inline-object-param.ts): parameters typed by
an inline anonymous object literal type read like parameters typed by a declared
interface.

## What is emitted (read first)

* `makeStamp`/`stampLabel` are non-recursive `JsResult ε _` programs, generic in the
  fault type `ε`; no external, no callback: no hypothesis about externals is used.
* The inline types are the coarse structural shapes `Record_RecordCountIdᵤ002D0627b86fe527
  {count : Option JsNum, id : JsString}` and `Record_RecordLabelᵤ002Dc9d2fa5039c9 {label : JsString}`.
* `options?.label ?? "unlabeled"` is `Logic.nullish (Option.map (·.label) options) _`.

## Divergences from the legacy theorems

* D1: legacy functions were total pure Lean functions; each legacy equation `f x = v`
  becomes `f x = pure v` (total and fault-free), which is stronger.
* D2: `JsString` replaces Lean `String`; the optional `count : number` is a `JsNum`
  that `makeStamp` never reads, so the results hold for every `JsNum` (incl. NaN).
-/

namespace TsLeanProofs.InlineObjectParam

open TsLean TsLeanCorpus.Apps.InlineObjectParam

/-- `makeStamp` returns the config's `id` (never faults, whatever `count` is). -/
theorem makeStamp_reads_id {ε : Type} (config : Record_RecordCountIdᵤ002D0627b86fe527) :
    (makeStamp config : JsResult ε JsString) = pure config.id := rfl

theorem makeStamp_concrete {ε : Type} :
    (makeStamp ({ count := none, id := JsString.ofUtf16 "s1" } : Record_RecordCountIdᵤ002D0627b86fe527) :
      JsResult ε JsString) = pure (JsString.ofUtf16 "s1") := rfl

/-- `count` is never read: even a `NaN` (or erased-`frac`) count does not change or
fault the result. -/
theorem makeStamp_ignores_count {ε : Type} (c : JsNum) (id : JsString) :
    (makeStamp ({ count := some c, id := id } : Record_RecordCountIdᵤ002D0627b86fe527) : JsResult ε JsString) =
      pure id := rfl

/-- A present `options` returns its label. -/
theorem stampLabel_some {ε : Type} (label : JsString) :
    (stampLabel (some ({ label := label } : Record_RecordLabelᵤ002Dc9d2fa5039c9)) : JsResult ε JsString) =
      pure label := rfl

/-- An absent `options` returns the default `"unlabeled"`. -/
theorem stampLabel_none {ε : Type} :
    (stampLabel none : JsResult ε JsString) = pure (JsString.ofUtf16 "unlabeled") := rfl

/-! ## What the legacy theorems could not say -/

/-- `??` (not `||`): an EMPTY label is a present value and is kept, not replaced by the
default.  (JS: `"" ?? "unlabeled"` is `""`.) -/
theorem stampLabel_empty_label_kept {ε : Type} :
    (stampLabel (some ({ label := JsString.ofUtf16 "" } : Record_RecordLabelᵤ002Dc9d2fa5039c9)) :
      JsResult ε JsString) = pure (JsString.ofUtf16 "") := rfl

/-- The two branches are distinguishable (the premises of `stampLabel_some` are
satisfiable and its result differs from the default when the label does). -/
theorem stampLabel_some_ne_none {ε : Type} :
    (stampLabel (some ({ label := JsString.ofUtf16 "x" } : Record_RecordLabelᵤ002Dc9d2fa5039c9)) :
      JsResult ε JsString) ≠ stampLabel none := by
  intro h
  rw [stampLabel_some, stampLabel_none] at h
  have := TsLean.Spec.pure_inj.1 h
  revert this
  decide

end TsLeanProofs.InlineObjectParam
