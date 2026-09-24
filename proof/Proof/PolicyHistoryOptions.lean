/-!
# PolicyHistoryOptions — INV-PILOT-003 (CCR-EL-048 follow-through,
SUB-R-131 + SUB-R-132)

qadi's `HistoryOptions.scope` doc: "Defaults to \"Resource\"." Two ways to
get this wrong, both real information-scope defects: silently applying the
default over a caller's EXPLICIT choice, or silently landing on something
other than "Resource" when the caller says nothing at all. This proves
neither happens, for every possible caller — plus, mirroring INV-PILOT-002,
that the fields-visibility restriction survives regardless of which scope
branch is taken.
-/

open EL.PolicyHistoryOptions

/-- Omitting `options` entirely (or omitting `scope` within it) means
exactly "Resource" — never silently something else. -/
theorem hasActed_omitted_defaults_to_resource (event : String) :
    (hasActed event none).scope = "Resource" := rfl

theorem hasActed_scope_field_omitted_defaults_to_resource (event : String) (o : HistoryOptions)
    (h : o.scope = none) : (hasActed event (some o)).scope = "Resource" := by
  simp [hasActed, h]

/-- An explicit scope is never silently overridden by the default. -/
theorem hasActed_explicit_scope_preserved (event : String) (o : HistoryOptions) (s : String)
    (h : o.scope = some s) : (hasActed event (some o)).scope = s := by
  simp [hasActed, h]

/-- `fieldsKey` is a pure passthrough of its own optionality (mirrors
PolicyFieldOptions.lean's lemma of the same name, re-proved here because
each `check` unit is one fixture's generated model plus one proof file). -/
theorem fieldsKey_preserves (fields : Option (List String)) :
    (fieldsKey fields).fields = fields := by
  unfold fieldsKey
  cases fields <;> rfl

/-- INV-PILOT-003 — the fields-visibility restriction survives regardless
of which scope branch `hasActed` took, for every possible caller. -/
theorem hasActed_field_visibility_preserved (event : String) (options : Option HistoryOptions) :
    (hasActed event options).fields = options.bind (fun o => (fieldsKey o.fields).fields) := by
  simp only [hasActed, fieldsKey_preserves]

#print axioms hasActed_omitted_defaults_to_resource
#print axioms hasActed_scope_field_omitted_defaults_to_resource
#print axioms hasActed_explicit_scope_preserved
#print axioms fieldsKey_preserves
#print axioms hasActed_field_visibility_preserved
