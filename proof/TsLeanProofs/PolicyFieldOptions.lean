import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PolicyFieldOptions

/-!
# PolicyFieldOptions — proofs over the GENERATED corpus (T-P2-11d)

Theorems about the emitted `TsLeanCorpus.Apps.PolicyFieldOptions.{fieldsKey, hasRole}`
(INV-PILOT-002; fixtures/apps/policy-field-options.ts): the optional `fields`
restriction ("Omitted means all") must survive the trailing-spread inlining
(SUB-R-127) composed with the optional-receiver lowering (SUB-R-129).

## What is emitted (read first)

* `Record_FieldOptions`, `Record_RolePolicy` are coarse structures (shape names
  `Shape_fields_1c7206da`, `Shape_tag_fields_role_d716c316`); the `_tag` is an
  ordinary string FIELD and is read from the field value.
* `fieldsKey` and `hasRole` are NOT recursive and not `partial_fixpoint`: they are
  plain `JsResult ε` programs, generic in the fault type `ε`, with no external and no
  callback.  No hypothesis about externals is used anywhere in this file.
* The optional `fields` is threaded through `Option.getDM` (the translator's
  `Option.some` unwrap, faulting `unsupported` on `none`), but only ever on the
  `isNone = false` branch, so the fault is unreachable: `fieldsKey_eq` computes the
  whole function.

## Divergences from the legacy theorems

* D1: the legacy functions were total pure Lean functions (`(hasRole r o).fields`);
  the emitted ones return `JsResult ε _`.  Every legacy equation `f x = v` becomes
  `f x = pure v` (the function is total AND fault-free), which is stronger than the
  legacy field projection and is what `..._eq` states; the legacy field-projection
  form is kept as a corollary.
* D2: strings are `JsString`, not Lean `String` (no effect on the statements).
-/

namespace TsLeanProofs.PolicyFieldOptions

open TsLean TsLeanCorpus.Apps.PolicyFieldOptions

/-- `fieldsKey fields` never faults and returns the singleton record: the emitted
program evaluates `fields === undefined ? {} : { fields }` to `{ fields := fields }`
in both branches. -/
theorem fieldsKey_eq {ε : Type} (fields : Option (List JsString)) :
    (fieldsKey fields : JsResult ε Record_FieldOptions) = pure { fields := fields } := by
  cases fields <;> simp [fieldsKey, Option.getDM]

/-- `fieldsKey` is a pure passthrough of its own optionality: present input in,
present `.fields` out; absent input in, absent `.fields` out (legacy
`fieldsKey_preserves`, now as a total/fault-free statement). -/
theorem fieldsKey_preserves {ε : Type} (fields : Option (List JsString)) :
    ∃ r : Record_FieldOptions, (fieldsKey fields : JsResult ε Record_FieldOptions) = pure r ∧
      r.fields = fields :=
  ⟨_, fieldsKey_eq fields, rfl⟩

/-- `hasRole` computes: it never faults and returns the tagged record whose
`fields` is exactly the caller's `options?.fields`. -/
theorem hasRole_eq {ε : Type} (role : JsString) (options : Option Record_FieldOptions) :
    (hasRole role options : JsResult ε Record_RolePolicy) =
      pure { _tag := JsString.ofUtf16 "HasRole", role := role,
             fields := options.bind (fun o => o.fields) } := by
  simp [hasRole, fieldsKey_eq]

/-- INV-PILOT-002 — the fields-visibility restriction `hasRole` records is exactly
the one it received, for every caller (including one that omits `options`): never
widened (a restriction silently dropped) and never narrowed. -/
theorem hasRole_field_visibility_preserved {ε : Type} (role : JsString)
    (options : Option Record_FieldOptions) :
    ∃ r : Record_RolePolicy, (hasRole role options : JsResult ε Record_RolePolicy) = pure r ∧
      r.fields = options.bind (fun o => o.fields) :=
  ⟨_, hasRole_eq role options, rfl⟩

/-- The `options = none` case named explicitly: "omitted means all fields
visible", i.e. no restriction at all (`fields = none`), not a restriction to zero
fields. -/
theorem hasRole_no_options_means_all_fields {ε : Type} (role : JsString) :
    ∃ r : Record_RolePolicy, (hasRole role none : JsResult ε Record_RolePolicy) = pure r ∧
      r.fields = none :=
  ⟨_, hasRole_eq role none, rfl⟩

/-! ## What the legacy theorems could not say -/

/-- The role and the tag survive too (the `fields` spread does not overwrite them):
`_tag` is the literal `"HasRole"` and `role` is the argument, read from field values. -/
theorem hasRole_tag_role {ε : Type} (role : JsString) (options : Option Record_FieldOptions) :
    ∃ r : Record_RolePolicy, (hasRole role options : JsResult ε Record_RolePolicy) = pure r ∧
      r._tag = JsString.ofUtf16 "HasRole" ∧ r.role = role :=
  ⟨_, hasRole_eq role options, rfl, rfl⟩

/-- An explicit restriction is kept verbatim (a present list is never dropped, even
the empty list: `Some []` stays `Some []`, distinct from omitted). -/
theorem hasRole_explicit_fields {ε : Type} (role : JsString) (fs : List JsString) :
    (hasRole role (some { fields := some fs }) : JsResult ε Record_RolePolicy) =
      pure { _tag := JsString.ofUtf16 "HasRole", role := role, fields := some fs } := by
  simpa using hasRole_eq role (some { fields := some fs })

/-- Witness (satisfiability): the empty explicit restriction is distinguishable from
omitted, so `hasRole_field_visibility_preserved` is not vacuous. -/
theorem hasRole_empty_restriction_ne_omitted {ε : Type} (role : JsString) :
    (hasRole role (some { fields := some [] }) : JsResult ε Record_RolePolicy) ≠
      hasRole role none := by
  intro h
  rw [hasRole_eq, hasRole_eq] at h
  have := congrArg (fun r => r.fields) (TsLean.Spec.pure_inj.1 h)
  simp at this

end TsLeanProofs.PolicyFieldOptions
