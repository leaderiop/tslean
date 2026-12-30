import TsLean
import TsLeanCorpus.Apps.SchemaStructWidening

/-!
# SchemaStructWidening — proofs over the GENERATED corpus (T-P5-04d)

Theorems about the emitted `TsLeanCorpus.Apps.SchemaStructWidening.describeObligation` and `describeSignature`
(INV-PILOT-017, CCR-EL-067, SUB-R-175; fixtures/apps/schema-struct-widening.ts).

## What is emitted (read first)

* `type Obligation = typeof Obligation.Type` over `Schema.Struct({ id: Schema.String, attributes:
  Schema.Record(Schema.String, Schema.Unknown), advisory: Schema.Boolean })` is the record
  `RecordAdvisoryAttributesId-01af014cfaf5`, Lean `Record_RecordAdvisoryAttributesIdᵤ002D01af014cfaf5`, the canonical
  shape `Shapes.Shape_advisory_attributes_id_5a27e42a` (`advisory : Bool`, `attributes : JsMap Unknown`,
  `id : JsString`). The checker gives the type: the open attribute bag is the TSIR `map` from `string` to the `unknown`
  carrier (T-P2-25, H-14), not an opaque axiom.
* `describeObligation` is a non-recursive `JsResult ε` program with no external and no callback. Every proof is `rfl`
  or a rewrite.
* `type Signature = typeof Signature.Type` is the record `RecordMeaningSignedAtSignerIdSignerRole-d25a5d94f7a6`, Lean
  `Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002Dd25a5d94f7a6`, the canonical shape
  `Shapes.Shape_meaning_signedAt_signerId_signerRole_7ef31e17` (`meaning : JsString`, `signedAt : JsNum`,
  `signerId : JsString`, `signerRole : Option JsString`). The branded `segmentBrand("SubjectId")` field
  (`string & Brand.Brand<"SubjectId">`) is its base `JsString` (T-P6-71: a brand is TypeScript-only nominal typing;
  the `Schema.isPattern` check is a decode-boundary constraint, never a fact about the value). T-P5-04d recorded
  `describeSignature_format` BLOCKED on the TSL-E108 refusal T-P6-71 lifted.
* `describeSignature` renders `${s.signedAt}` with `JsNum.toJsString` (`String(n)`), which is total only for the
  numbers that render (safe integers, NaN, the infinities).

## Divergences from the legacy theorems (`proof/Proof/SchemaStructWidening.lean`)

* D1 (result monad): `describeObligation o = s` is stated as `describeObligation o = pure s` (total, fault-free).
* D2 (the bag): the legacy `attributes` was the uninterpreted `axiom Unknown` (with `axiom Unknown.witness`); the
  emitted field is `JsMap Unknown`, so the theorems range over every map of carrier values and need no axiom.
* D3 (strings): `JsString` replaces Lean `String`; `++` is `JsString.append` and the literals are
  `JsString.ofUtf16 "…"`.
* D4 (`signedAt`, T-P6-71): the legacy field was a `Nat` rendered by `toString`, total. The emitted field is a `JsNum`:
  `describeSignature_format` is stated for a safe integer `.int i` (rendered `toString i`, as JavaScript's `String(i)`),
  `describeSignature_eq` for every number that renders, and `describeSignature_frac_faults` records that the erased
  `frac` leaves the model (its digits are unknown).
-/

namespace TsLeanProofs.SchemaStructWidening

open TsLean TsLeanCorpus.Apps.SchemaStructWidening

/-- The emitted `Obligation` record (local abbreviation for readability only). -/
abbrev Obligation := Record_RecordAdvisoryAttributesIdᵤ002D01af014cfaf5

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

/-- The emitted `Signature` record (local abbreviation for readability only). -/
abbrev Signature := Record_RecordMeaningSignedAtSignerIdSignerRoleᵤ002Dd25a5d94f7a6

/-- The branded `signerId` field is carried by `JsString` itself, not by a distinct type (T-P6-71). -/
example (s : Signature) : JsString := s.signerId

/-- `describeSignature` in closed form (new, D4): for every signature whose `signedAt` renders as `str`. -/
theorem describeSignature_eq {ε : Type} (s : Signature) (str : String)
    (hs : (JsNum.toJsString s.signedAt : JsResult ε String) = pure str) :
    (describeSignature s : JsResult ε JsString) =
      pure (JsString.append (JsString.append (JsString.append (JsString.append s.signerId (JsString.ofUtf16 " attested "))
        s.meaning) (JsString.ofUtf16 " at ")) (JsString.ofUtf16 str)) := by
  unfold describeSignature
  rw [hs]; rfl

/-- Legacy `describeSignature_format` (T-P6-71, D1/D3/D4): a signature signed at a safe integer `i` is rendered
`signerId ++ " attested " ++ meaning ++ " at " ++ toString i`, whatever its `signerRole`. -/
theorem describeSignature_format {ε : Type} (signerId meaning : JsString) (signerRole : Option JsString) (i : Int)
    (hi : JsNum.safeInt i) :
    (describeSignature ({ signerId := signerId, meaning := meaning, signerRole := signerRole, signedAt := .int i } : Signature)
        : JsResult ε JsString) =
      pure (JsString.append (JsString.append (JsString.append (JsString.append signerId (JsString.ofUtf16 " attested "))
        meaning) (JsString.ofUtf16 " at ")) (JsString.ofUtf16 (toString i))) :=
  describeSignature_eq _ _ (by simp [JsNum.toJsString, JsNum.toJsStringDigits, hi])

/-- D4 witness: an erased-`frac` `signedAt` leaves the model (JavaScript would print digits the model does not keep). -/
theorem describeSignature_frac_faults {ε : Type} (signerId meaning : JsString) (signerRole : Option JsString) :
    (describeSignature ({ signerId := signerId, meaning := meaning, signerRole := signerRole, signedAt := (.frac .oneHalf) } : Signature)
        : JsResult ε JsString) = failModel .nonIntegral := rfl

end TsLeanProofs.SchemaStructWidening
