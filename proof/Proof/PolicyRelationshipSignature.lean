/-!
# PolicyRelationshipSignature — INV-PILOT-010/012 (CCR-EL-058/061, SUB-R-153/154/155/158)

Completes Policy.ts's `hasX` combinator family — all 10 of 10 now extract.
Three extraction mechanisms land here, each earning its own proof:

- SUB-R-154 (`hasRelationship`): an intersection-typed `options` parameter
  (`FieldOptions & { readonly depth?: number }`), synthesized into
  `DepthFieldsOptions`. Proves `depth`/`fields` both survive unchanged
  regardless of what the other one is, and that omitting `options`
  entirely means both are `none` — never silently something else.
- SUB-R-153/155 (`hasSignature`): a `string | SignatureMeaning` parameter
  widened to plain `String`, and the SAME optional-field ternary written
  inline at the spread site (`...(options?.signerRole === undefined ? {} :
  { signerRole: options.signerRole })`) instead of factored into a named
  helper like `fieldsKey`. Proves the inline form is exactly as faithful a
  passthrough as the helper form already proven in
  PolicyFieldOptions.lean/PolicyHistoryOptions.lean, plus the same
  `scope` default/preservation pair INV-PILOT-003 already proves for
  `hasActed`.
- SUB-R-158 (`hasCustom`): an `unknown`-typed `params` parameter, lowered
  to `Option Unknown` (`Unknown` a bare, uninterpreted Lean type — `axiom
  Unknown : Type`, generated/emitLean.ts). Proves the SAME passthrough
  property every other combinator's optional field gets — the proof
  doesn't need to know, and never claims, anything about what `Unknown`
  actually is.
-/

open EL.PolicyRelationshipSignature

/-- `hasRelationship`'s `depth` is exactly the caller's own `options.depth`,
for every possible `options` — including `none`. -/
theorem hasRelationship_depth_preserved (relation : String) (options : Option DepthFieldsOptions) :
    (hasRelationship relation options).depth = options.bind (fun o => o.depth) := rfl

/-- `hasRelationship`'s `fields` is exactly the caller's own
`options.fields`, for every possible `options` — including `none`. -/
theorem hasRelationship_fields_preserved (relation : String) (options : Option DepthFieldsOptions) :
    (hasRelationship relation options).fields = options.bind (fun o => o.fields) := rfl

/-- INV-PILOT-010a: omitting `options` entirely means both `depth` and
`fields` are `none` — never silently something else. -/
theorem hasRelationship_omitted_is_empty (relation : String) :
    (hasRelationship relation none).depth = none ∧ (hasRelationship relation none).fields = none :=
  ⟨rfl, rfl⟩

/-- Omitting `options` entirely (or omitting `scope` within it) means
exactly "Resource" — never silently something else. -/
theorem hasSignature_omitted_defaults_to_resource (meaning : String) :
    (hasSignature meaning none).scope = "Resource" := rfl

theorem hasSignature_scope_field_omitted_defaults_to_resource (meaning : String) (o : SignatureOptions)
    (h : o.scope = none) : (hasSignature meaning (some o)).scope = "Resource" := by
  simp [hasSignature, h]

/-- An explicit scope is never silently overridden by the default. -/
theorem hasSignature_explicit_scope_preserved (meaning : String) (o : SignatureOptions) (s : String)
    (h : o.scope = some s) : (hasSignature meaning (some o)).scope = s := by
  simp [hasSignature, h]

/-- INV-PILOT-010b: `signerRole` — built from the INLINE ternary form
(SUB-R-155), not a helper call — is exactly as faithful a passthrough as
`fields`/`depth` (built from a helper call). The two extraction paths
produce identical semantics. -/
theorem hasSignature_signerRole_preserved (meaning : String) (options : Option SignatureOptions) :
    (hasSignature meaning options).signerRole = options.bind (fun o => o.signerRole) := rfl

theorem hasSignature_fields_preserved (meaning : String) (options : Option SignatureOptions) :
    (hasSignature meaning options).fields = options.bind (fun o => o.fields) := rfl

/-- INV-PILOT-012: `hasCustom`'s `params` is exactly the caller's own value,
for EVERY possible `params` — including `none` — and the proof never
inspects what `Unknown` actually is. The opaque type is load-bearing here:
this is the strongest passthrough statement possible without assuming any
structure on the payload. -/
theorem hasCustom_params_preserved (name : String) (params : Option Unknown) (options : Option FieldOptions) :
    (hasCustom name params options).params = params := rfl

theorem hasCustom_omitted_params_is_none (name : String) (options : Option FieldOptions) :
    (hasCustom name none options).params = none := rfl

/-- `fields` survives independently of whatever `params` is — the two
optional fields don't interfere. -/
theorem hasCustom_fields_preserved (name : String) (params : Option Unknown) (options : Option FieldOptions) :
    (hasCustom name params options).fields = options.bind (fun o => o.fields) := rfl

#print axioms hasRelationship_depth_preserved
#print axioms hasRelationship_fields_preserved
#print axioms hasRelationship_omitted_is_empty
#print axioms hasSignature_omitted_defaults_to_resource
#print axioms hasSignature_scope_field_omitted_defaults_to_resource
#print axioms hasSignature_explicit_scope_preserved
#print axioms hasSignature_signerRole_preserved
#print axioms hasSignature_fields_preserved
#print axioms hasCustom_params_preserved
#print axioms hasCustom_omitted_params_is_none
#print axioms hasCustom_fields_preserved
