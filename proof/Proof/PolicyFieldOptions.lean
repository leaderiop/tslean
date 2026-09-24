/-!
# PolicyFieldOptions — INV-PILOT-002 (CCR-EL-048 follow-through, SUB-R-127
+ SUB-R-129)

qadi's `FieldOptions.fields` doc: "Restricts the fields visible when this
policy allows. Omitted means all." — this proves the dialect's trailing-
spread inlining (SUB-R-127) composed with the optional-receiver lowering
(SUB-R-129, `options?.fields` → `Option.bind`) never drops or corrupts that
restriction, for every role and every `options : Option FieldOptions` —
including `options = none` itself, not just a concrete FieldOptions a
differential grid happens to enumerate.
-/

open EL.PolicyFieldOptions

/-- `fieldsKey` is a pure passthrough of its own optionality: present input
in, present `.fields` out; absent input in, absent `.fields` out. This is
the soundness obligation SUB-R-127's inlining rule depends on — the emitted
`hasRole` below assigns `options.bind (fun x => x.fields)` directly, never
calling `fieldsKey` at all, so this theorem is what justifies that the
inlining and an actual `fieldsKey` call would have agreed. -/
theorem fieldsKey_preserves (fields : Option (List String)) :
    (fieldsKey fields).fields = fields := by
  unfold fieldsKey
  cases fields <;> rfl

/-- INV-PILOT-002 — the fields-visibility restriction `hasRole` receives is
exactly the restriction it records, for every possible caller (including one
that omits `options` entirely): never widened (a caller's restriction
silently dropped — the information-disclosure shape qadi's own doc warns
about), never narrowed (a caller's "all fields" silently restricted). -/
theorem hasRole_field_visibility_preserved (role : String) (options : Option FieldOptions) :
    (hasRole role options).fields = options.bind (fun o => (fieldsKey o.fields).fields) := by
  simp only [hasRole, fieldsKey_preserves]

/-- The `options = none` case named explicitly — "omitted means all [fields
visible]" (qadi's own doc), i.e. no restriction at all, not an accidental
restriction to zero fields. -/
theorem hasRole_no_options_means_all_fields (role : String) :
    (hasRole role none).fields = none := rfl

#print axioms fieldsKey_preserves
#print axioms hasRole_field_visibility_preserved
#print axioms hasRole_no_options_means_all_fields
