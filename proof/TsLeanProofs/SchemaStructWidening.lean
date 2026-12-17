import TsLean
import TsLeanCorpus.Apps.SchemaStructWidening

/-!
# SchemaStructWidening — proofs over the GENERATED corpus (T-P5-04d)

Theorems about the emitted `TsLeanCorpus.Apps.SchemaStructWidening.describeObligation` (INV-PILOT-017, CCR-EL-067,
SUB-R-175; fixtures/apps/schema-struct-widening.ts).

## What is emitted (read first)

* `type Obligation = typeof Obligation.Type` over `Schema.Struct({ id: Schema.String, attributes:
  Schema.Record(Schema.String, Schema.Unknown), advisory: Schema.Boolean })` is the record
  `RecordAdvisoryAttributesId-fd7d62be5bda`, Lean `Record_RecordAdvisoryAttributesIdᵤ002Dfd7d62be5bda`, the canonical
  shape `Shapes.Shape_advisory_attributes_id_5a27e42a` (`advisory : Bool`, `attributes : JsMap Unknown`,
  `id : JsString`). The checker gives the type: the open attribute bag is the TSIR `map` from `string` to the `unknown`
  carrier (T-P2-25, H-14), not an opaque axiom.
* `describeObligation` is a non-recursive `JsResult ε` program with no external and no callback. Every proof is `rfl`
  or a rewrite.
* `Signature` and `describeSignature` are refused (TSL-E108, the branded `segmentBrand("SubjectId")` field is an
  intersection with a non-object member): `describeSignature_format` is BLOCKED, see the report
  `.plan/reports/P5-proof-port/T-P5-04d.md`.

## Divergences from the legacy theorems (`proof/Proof/SchemaStructWidening.lean`)

* D1 (result monad): `describeObligation o = s` is stated as `describeObligation o = pure s` (total, fault-free).
* D2 (the bag): the legacy `attributes` was the uninterpreted `axiom Unknown` (with `axiom Unknown.witness`); the
  emitted field is `JsMap Unknown`, so the theorems range over every map of carrier values and need no axiom.
* D3 (strings): `JsString` replaces Lean `String`; `++` is `JsString.append` and the literals are
  `JsString.ofUtf16 "…"`.
-/

namespace TsLeanProofs.SchemaStructWidening

open TsLean TsLeanCorpus.Apps.SchemaStructWidening

/-- The emitted `Obligation` record (local abbreviation for readability only). -/
abbrev Obligation := Record_RecordAdvisoryAttributesIdᵤ002Dfd7d62be5bda

/-- Legacy `describeObligation_advisory`: an advisory obligation is rendered `"advisory: " ++ id`. -/
theorem describeObligation_advisory {ε : Type} (id : JsString) (attrs : JsMap Unknown) :
    (describeObligation ({ id := id, attributes := attrs, advisory := true } : Obligation) : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "advisory: ") id) := rfl

/-- Legacy `describeObligation_binding`: a binding obligation is rendered `"binding: " ++ id`. -/
theorem describeObligation_binding {ε : Type} (id : JsString) (attrs : JsMap Unknown) :
    (describeObligation ({ id := id, attributes := attrs, advisory := false } : Obligation) : JsResult ε JsString) =
      pure (JsString.append (JsString.ofUtf16 "binding: ") id) := rfl

/-- Legacy `describeObligation_ignores_attributes`: the result is decided by `id` and `advisory` alone; the attribute
bag never affects it. -/
theorem describeObligation_ignores_attributes {ε : Type} (o1 o2 : Obligation)
    (hid : o1.id = o2.id) (hadv : o1.advisory = o2.advisory) :
    (describeObligation o1 : JsResult ε JsString) = describeObligation o2 := by
  unfold describeObligation
  rw [hid, hadv]

/-- New (no legacy counterpart): the general form of the two legacy instances, for every obligation. -/
theorem describeObligation_eq {ε : Type} (o : Obligation) :
    (describeObligation o : JsResult ε JsString) =
      pure (if o.advisory then JsString.append (JsString.ofUtf16 "advisory: ") o.id
            else JsString.append (JsString.ofUtf16 "binding: ") o.id) := rfl

end TsLeanProofs.SchemaStructWidening
