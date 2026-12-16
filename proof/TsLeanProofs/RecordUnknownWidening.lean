import TsLean
import TsLeanCorpus.Apps.RecordUnknownWidening

/-!
# RecordUnknownWidening — proofs over the GENERATED corpus (T-P2-142)

Theorems about the emitted `TsLeanCorpus.Apps.RecordUnknownWidening.{resourceIdentity, stamp}`
(INV-PILOT-024, CCR-EL-076, SUB-R-184; fixtures/apps/record-unknown-widening.ts).

## What is emitted (read first)

* T-P2-25 decided the model of an open record over `unknown`: a `Readonly<Record<string, unknown>>` "open bag" is the
  TSIR `map` from `string` to the one `unknown` carrier (H-14), Lean `TsLean.JsMap TsLean.Unknown`, with NO type-based
  fact about its values. `Readonly<…>` erases.
* T-P0-46 (2026-12-15) admits the passthrough of an `unknown` value: `Stamped` maps (the canonical shape
  `Shape_attributes_id_60d6f2bd`, its `attributes` field the map of the carrier), and `stamp` and `resourceIdentity`
  are extracted. Before it, the module was refused TSL-E101 (`.plan/reports/P2-proof-port/T-P2-25.md`).
* Both are non-recursive `JsResult ε` programs, generic in the fault type `ε`, with no external and no callback, so no
  external hypothesis is used in this file. Neither inspects the bag: every proof is `rfl`.

## Divergences from the legacy theorems (`proof/Proof/RecordUnknownWidening.lean`)

* D1: the legacy `stamp`/`resourceIdentity` were total pure Lean functions; the emitted ones return `JsResult ε _`.
  Each legacy equation `f x = v` is stated as `f x = pure v` (total and fault-free); the legacy projection facts
  (`(stamp id attributes).id = id`) are kept as `∃ r, stamp id attributes = pure r ∧ r.id = id`, and `stamp_eq` gives
  the whole record.
* D2: the legacy bag was the uninterpreted `axiom Unknown` (`Resource` dealiased to it); the emitted bag is the map
  `JsMap Unknown` over the carrier (T-P2-25), so `self`/`attributes` range over every map of carrier values.
  `JsString` replaces Lean `String` for the `id`.
* D3 (`stamp_concrete_id`): the legacy witness `Unknown.witness` was an axiom-backed inhabitant of the opaque type; the
  concrete bag here is a real one-entry map, `{ k: null }`, and the string is the source literal
  `JsString.ofUtf16 "s1"`.
-/

namespace TsLeanProofs.RecordUnknownWidening

open TsLean TsLeanCorpus.Apps.RecordUnknownWidening

/-- `resourceIdentity` returns its argument unchanged, for every bag, and never faults (legacy
`resourceIdentity_id`). -/
theorem resourceIdentity_id {ε : Type} (self : JsMap Unknown) :
    (resourceIdentity self : JsResult ε (JsMap Unknown)) = pure self := rfl

/-- `stamp` computes the record `{ id, attributes }` and never faults. -/
theorem stamp_eq {ε : Type} (id : JsString) (attributes : JsMap Unknown) :
    (stamp id attributes : JsResult ε Record_Stamped) = pure { id := id, attributes := attributes } := rfl

/-- `stamp`'s `id` is the caller's `id` (legacy `stamp_id`). -/
theorem stamp_id {ε : Type} (id : JsString) (attributes : JsMap Unknown) :
    ∃ r : Record_Stamped, (stamp id attributes : JsResult ε Record_Stamped) = pure r ∧ r.id = id :=
  ⟨_, stamp_eq id attributes, rfl⟩

/-- `stamp` stores the bag as it is, uninspected (legacy `stamp_attributes`). -/
theorem stamp_attributes {ε : Type} (id : JsString) (attributes : JsMap Unknown) :
    ∃ r : Record_Stamped,
      (stamp id attributes : JsResult ε Record_Stamped) = pure r ∧ r.attributes = attributes :=
  ⟨_, stamp_eq id attributes, rfl⟩

/-- A concrete instance (legacy `stamp_concrete_id`, divergence D3): `stamp("s1", { k: null })` has the id `"s1"`. -/
theorem stamp_concrete_id {ε : Type} :
    ∃ r : Record_Stamped,
      (stamp (JsString.ofUtf16 "s1") ⟨[(.str (JsString.ofUtf16 "k"), Unknown.null)]⟩ : JsResult ε Record_Stamped) =
        pure r ∧ r.id = JsString.ofUtf16 "s1" :=
  ⟨_, rfl, rfl⟩

end TsLeanProofs.RecordUnknownWidening
