import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PolicyRelationshipSignature

/-!
# PolicyRelationshipSignature — proofs over the GENERATED corpus (T-P2-11d)

Theorems about the emitted
`TsLeanCorpus.Apps.PolicyRelationshipSignature.{depthKey, fieldsKey, hasRelationship, hasSignature}`
(INV-PILOT-010/012; fixtures/apps/policy-relationship-signature.ts).

## What is emitted (read first)

* All four are non-recursive `JsResult ε` programs, generic in the fault type `ε`; no
  external and no callback, so no external hypothesis is used in this file.
* **`hasCustom` is NOT in the corpus.**  `fixtures/golden/tsir/manifest.json` lists
  `v:apps/policy-relationship-signature.ts#hasCustom` under `refused` with code
  `TSL-E101` ("a value typed `unknown` cannot be verified in v0"): its `params?: unknown`
  parameter and the `CustomPolicy.params` field are refused, and no Lean definition
  exists to state a theorem about.  The three legacy `hasCustom_*` theorems are
  therefore NOT ported (see the T-P2-11d report; nothing here fakes them).
* `depth` is a `JsNum` that is only ever passed through (`depth === undefined` is an
  `isNone` test on the `Option`), so every statement holds for ARBITRARY `JsNum`
  including `nan`, infinities and the erased `frac`: `depthKey`/`hasRelationship`
  never fault.  No JS-number reasoning (omega/trichotomy) is used.
* The `scope` enum (`"Resource" | "Any"`) is the coarse `JsString` shape; scope facts
  are stated on the field VALUE.

## Divergences from the legacy theorems

* D1: the legacy `hasX` were total pure Lean functions; the emitted ones return
  `JsResult ε _`.  Each legacy equation `f x = v` is stated as `f x = pure v` (total
  and fault-free), the legacy projection form is kept as `∃ r, _ = pure r ∧ _`.
* D2: `JsString`/`JsNum` replace Lean `String`/`Nat` in the statements; `depth` may be
  any `JsNum`, which the legacy `Nat`/opaque model hid.
-/

namespace TsLeanProofs.PolicyRelationshipSignature

open TsLean TsLeanCorpus.Apps.PolicyRelationshipSignature

/-! ## The `xKey` helpers -/

theorem fieldsKey_eq {ε : Type} (fields : Option (List JsString)) :
    (fieldsKey fields : JsResult ε Record_FieldOptions) = pure { fields := fields } := by
  cases fields <;> simp [fieldsKey, Option.getDM]

theorem depthKey_eq {ε : Type} (depth : Option JsNum) :
    (depthKey depth : JsResult ε Record_DepthOption) = pure { depth := depth } := by
  cases depth <;> simp [depthKey, Option.getDM]

/-! ## hasRelationship (SUB-R-154) -/

/-- `hasRelationship` computes: never faults, and `depth`/`fields` are the caller's
own `options?.depth`/`options?.fields`. -/
theorem hasRelationship_eq {ε : Type} (relation : JsString)
    (options : Option Record_MergedDepthFieldsᵤ002D49419af40a50) :
    (hasRelationship relation options : JsResult ε Record_RelationshipPolicy) =
      pure { _tag := JsString.ofUtf16 "HasRelationship", relation := relation,
             depth := options.bind (fun o => o.depth),
             fields := options.bind (fun o => o.fields) } := by
  simp [hasRelationship, depthKey_eq, fieldsKey_eq]

/-- `hasRelationship`'s `depth` is exactly the caller's own `options.depth`, for every
possible `options` (including `none`) and every `JsNum` depth. -/
theorem hasRelationship_depth_preserved {ε : Type} (relation : JsString)
    (options : Option Record_MergedDepthFieldsᵤ002D49419af40a50) :
    ∃ r : Record_RelationshipPolicy,
      (hasRelationship relation options : JsResult ε Record_RelationshipPolicy) = pure r ∧
      r.depth = options.bind (fun o => o.depth) :=
  ⟨_, hasRelationship_eq relation options, rfl⟩

/-- `hasRelationship`'s `fields` is exactly the caller's own `options.fields`. -/
theorem hasRelationship_fields_preserved {ε : Type} (relation : JsString)
    (options : Option Record_MergedDepthFieldsᵤ002D49419af40a50) :
    ∃ r : Record_RelationshipPolicy,
      (hasRelationship relation options : JsResult ε Record_RelationshipPolicy) = pure r ∧
      r.fields = options.bind (fun o => o.fields) :=
  ⟨_, hasRelationship_eq relation options, rfl⟩

/-- INV-PILOT-010a: omitting `options` entirely means both `depth` and `fields` are
`none`. -/
theorem hasRelationship_omitted_is_empty {ε : Type} (relation : JsString) :
    ∃ r : Record_RelationshipPolicy,
      (hasRelationship relation none : JsResult ε Record_RelationshipPolicy) = pure r ∧
      r.depth = none ∧ r.fields = none :=
  ⟨_, hasRelationship_eq relation none, rfl, rfl⟩

/-- Tag and relation survive the spreads (read from field values). -/
theorem hasRelationship_tag_relation {ε : Type} (relation : JsString)
    (options : Option Record_MergedDepthFieldsᵤ002D49419af40a50) :
    ∃ r : Record_RelationshipPolicy,
      (hasRelationship relation options : JsResult ε Record_RelationshipPolicy) = pure r ∧
      r._tag = JsString.ofUtf16 "HasRelationship" ∧ r.relation = relation :=
  ⟨_, hasRelationship_eq relation options, rfl, rfl⟩

/-- JS-number witness: a `NaN` (or erased-`frac`) depth is passed through, not
rejected or normalised: `depth === undefined` is false for `NaN`.  Holds for every
`JsNum`, in particular the ones with no legacy `Nat` counterpart. -/
theorem hasRelationship_any_depth {ε : Type} (relation : JsString) (d : JsNum)
    (fs : Option (List JsString)) :
    (hasRelationship relation (some { depth := some d, fields := fs }) :
        JsResult ε Record_RelationshipPolicy) =
      pure { _tag := JsString.ofUtf16 "HasRelationship", relation := relation,
             depth := some d, fields := fs } := by
  simpa using hasRelationship_eq relation (some { depth := some d, fields := fs })

/-! ## hasSignature (SUB-R-153/155) -/

/-- `hasSignature` computes: never faults; `scope = options?.scope ?? "Resource"`;
`signerRole` and `fields` are the caller's own (the inline conditional spread is
exactly as faithful a passthrough as the helper-built `fields`). -/
theorem hasSignature_eq {ε : Type} (meaning : JsString)
    (options : Option Record_SignatureOptions) :
    (hasSignature meaning options : JsResult ε Record_SignaturePolicy) =
      pure { _tag := JsString.ofUtf16 "HasSignature", meaning := meaning,
             scope := Logic.nullish (options.bind (fun o => o.scope))
                        (fun () => JsString.ofUtf16 "Resource"),
             signerRole := options.bind (fun o => o.signerRole),
             fields := options.bind (fun o => o.fields) } := by
  cases options with
  | none => simp [hasSignature, fieldsKey_eq]
  | some o =>
    cases hs : o.signerRole with
    | none => simp [hasSignature, fieldsKey_eq, hs]
    | some s => simp [hasSignature, fieldsKey_eq, hs, Option.getDM]

/-- Omitting `options` entirely means exactly `"Resource"`. -/
theorem hasSignature_omitted_defaults_to_resource {ε : Type} (meaning : JsString) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning none : JsResult ε Record_SignaturePolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Resource" :=
  ⟨_, hasSignature_eq meaning none, rfl⟩

/-- Omitting `scope` within a present `options` means exactly `"Resource"`. -/
theorem hasSignature_scope_field_omitted_defaults_to_resource {ε : Type} (meaning : JsString)
    (o : Record_SignatureOptions) (h : o.scope = none) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning (some o) : JsResult ε Record_SignaturePolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Resource" :=
  ⟨_, hasSignature_eq meaning (some o), by simp [h, Logic.nullish, Logic.Nullish.unwrap]⟩

/-- An explicit scope is never silently overridden by the default. -/
theorem hasSignature_explicit_scope_preserved {ε : Type} (meaning : JsString)
    (o : Record_SignatureOptions) (s : JsString) (h : o.scope = some s) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning (some o) : JsResult ε Record_SignaturePolicy) = pure r ∧
      r.scope = s :=
  ⟨_, hasSignature_eq meaning (some o), by simp [h, Logic.nullish, Logic.Nullish.unwrap]⟩

/-- INV-PILOT-010b: `signerRole` — built from the INLINE conditional spread
(SUB-R-155) — is exactly the caller's `options?.signerRole`. -/
theorem hasSignature_signerRole_preserved {ε : Type} (meaning : JsString)
    (options : Option Record_SignatureOptions) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning options : JsResult ε Record_SignaturePolicy) = pure r ∧
      r.signerRole = options.bind (fun o => o.signerRole) :=
  ⟨_, hasSignature_eq meaning options, rfl⟩

theorem hasSignature_fields_preserved {ε : Type} (meaning : JsString)
    (options : Option Record_SignatureOptions) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning options : JsResult ε Record_SignaturePolicy) = pure r ∧
      r.fields = options.bind (fun o => o.fields) :=
  ⟨_, hasSignature_eq meaning options, rfl⟩

/-- Tag and meaning survive the spreads (read from field values). -/
theorem hasSignature_tag_meaning {ε : Type} (meaning : JsString)
    (options : Option Record_SignatureOptions) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning options : JsResult ε Record_SignaturePolicy) = pure r ∧
      r._tag = JsString.ofUtf16 "HasSignature" ∧ r.meaning = meaning :=
  ⟨_, hasSignature_eq meaning options, rfl, rfl⟩

/-- Witness (the premises are satisfiable and the outputs differ): an explicit
`"Any"` scope with a `signerRole` is kept, unlike the default. -/
theorem hasSignature_any_scope_witness {ε : Type} (meaning role : JsString) :
    ∃ r : Record_SignaturePolicy,
      (hasSignature meaning (some { fields := none, scope := some (JsString.ofUtf16 "Any"),
                                    signerRole := some role }) :
        JsResult ε Record_SignaturePolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Any" ∧ r.scope ≠ JsString.ofUtf16 "Resource" ∧
      r.signerRole = some role := by
  refine ⟨_, hasSignature_eq _ _, rfl, ?_, rfl⟩
  show JsString.ofUtf16 "Any" ≠ JsString.ofUtf16 "Resource"
  decide

end TsLeanProofs.PolicyRelationshipSignature
